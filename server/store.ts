import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AppBootstrapData,
  AuditLog,
  GameSession,
  LotteryDraw,
  LotteryResult,
  Participant,
  Prize,
  UserRole,
} from '../src/types/index.ts';
import type { CredentialRecord } from './auth.ts';
import { createInitialBootstrapData } from './seed.ts';

interface PersistedDatabase extends AppBootstrapData {
  credentials: {
    admin?: CredentialRecord;
    operator?: CredentialRecord;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'crazy-race-db.json');

let dbCache: PersistedDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let lotteryExecutionMutex = false;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDatabase(): PersistedDatabase {
  if (dbCache) return dbCache;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedDatabase;
      if (parsed && parsed.event && Array.isArray(parsed.participants)) {
        dbCache = {
          ...createInitialBootstrapData(),
          ...parsed,
          credentials: parsed.credentials || {},
        };
        return dbCache;
      }
    } catch (err) {
      console.error('Failed to read DB file, re-seeding:', err);
    }
  }

  const initial: PersistedDatabase = {
    ...createInitialBootstrapData(),
    credentials: {},
  };
  dbCache = initial;
  saveDatabaseSync(initial);
  return initial;
}

function saveDatabaseSync(db: PersistedDatabase) {
  ensureDataDir();
  const tmpPath = path.join(DATA_DIR, `crazy-race-db.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

export async function withTransaction<T>(fn: (db: PersistedDatabase) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = loadDatabase();
    const result = await fn(db);
    saveDatabaseSync(db);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function appendAuditLog(
  db: PersistedDatabase,
  actorRole: UserRole,
  actorLabel: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
): AuditLog {
  const entry: AuditLog = {
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorRole,
    actorLabel,
    action,
    entityType,
    entityId,
    details,
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  return entry;
}

export function getPublicBootstrap(db: PersistedDatabase): AppBootstrapData {
  return {
    event: db.event,
    participants: db.participants,
    racers: db.racers,
    track: db.track,
    gameConfig: db.gameConfig,
    prizes: db.prizes,
    lotteryDraws: db.lotteryDraws,
    lotteryResults: db.lotteryResults,
    raceAwardedWinners: db.raceAwardedWinners || [],
    auditLogs: db.auditLogs,
    gameSessions: db.gameSessions,
  };
}

export function computeEligibleParticipants(db: PersistedDatabase, prize: Prize): Participant[] {
  const priorWinnerIds = new Set(
    db.lotteryResults.filter((r) => r.isOfficial).map((r) => r.participantId)
  );

  return db.participants.filter((p) => {
    if (!p.active || !p.eligibleForLottery) return false;
    if (prize.departmentFilter !== 'ALL' && p.department !== prize.departmentFilter) {
      return false;
    }
    if (!prize.allowMultipleWins && priorWinnerIds.has(p.id)) {
      return false;
    }
    return true;
  });
}

export function computeSnapshotHash(prizeId: string, participantIds: string[]): string {
  const sorted = [...participantIds].sort();
  return crypto
    .createHash('sha256')
    .update(`${prizeId}::${sorted.join(',')}`)
    .digest('hex');
}

export async function prepareLotteryDraw(
  prizeId: string,
  actorRole: UserRole,
  actorLabel: string
): Promise<LotteryDraw> {
  return withTransaction((db) => {
    const prize = db.prizes.find((p) => p.id === prizeId);
    if (!prize) {
      throw new Error('Không tìm thấy giải thưởng được chọn.');
    }
    if (prize.winnersCount >= prize.quantity) {
      throw new Error(`Giải "${prize.name}" đã trao đủ ${prize.quantity} suất.`);
    }

    // Reuse existing LOCKED draw for same prize if already prepared and still valid, or lock new one
    const existingLocked = db.lotteryDraws.find(
      (d) => d.prizeId === prizeId && d.status === 'LOCKED'
    );
    if (existingLocked) {
      return existingLocked;
    }

    const eligible = computeEligibleParticipants(db, prize);
    const remainingSlots = prize.quantity - prize.winnersCount;
    if (eligible.length < remainingSlots) {
      throw new Error(
        `Không đủ người tham gia hợp lệ (${eligible.length}) cho ${remainingSlots} suất giải còn lại.`
      );
    }

    const snapshotIds = eligible.map((p) => p.id);
    const snapshotHash = computeSnapshotHash(prizeId, snapshotIds);
    const now = new Date().toISOString();

    const draw: LotteryDraw = {
      id: `draw-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      prizeId: prize.id,
      prizeName: prize.name,
      eligibleCount: snapshotIds.length,
      snapshotHash,
      snapshotParticipantIds: snapshotIds,
      lockedAt: now,
      executedAt: null,
      executedBy: actorLabel,
      status: 'LOCKED',
      isOfficial: true,
    };

    db.lotteryDraws.unshift(draw);
    appendAuditLog(
      db,
      actorRole,
      actorLabel,
      'LOTTERY_SNAPSHOT_LOCKED',
      'LOTTERY_DRAW',
      draw.id,
      `Khóa danh sách ${snapshotIds.length} người hợp lệ cho ${prize.name}. SHA-256: ${snapshotHash.slice(0, 16)}...`
    );

    return draw;
  });
}

export async function executeLotteryDraw(
  drawId: string,
  requestedCount: number,
  actorRole: UserRole,
  actorLabel: string
): Promise<{ draw: LotteryDraw; results: LotteryResult[]; prize: Prize }> {
  if (lotteryExecutionMutex) {
    throw new Error('Hệ thống đang thực hiện một lượt quay thưởng khác. Vui lòng đợi hoàn tất.');
  }
  lotteryExecutionMutex = true;

  try {
    return await withTransaction((db) => {
      const draw = db.lotteryDraws.find((d) => d.id === drawId);
      if (!draw) {
        throw new Error('Không tìm thấy phiên bốc thăm đã khóa.');
      }
      if (draw.status === 'COMPLETED') {
        throw new Error('Phiên bốc thăm này đã hoàn tất và bị khóa vĩnh viễn (chống bấm trùng).');
      }

      const prize = db.prizes.find((p) => p.id === draw.prizeId);
      if (!prize) {
        throw new Error('Không tìm thấy cấu hình giải thưởng.');
      }

      const remainingSlots = prize.quantity - prize.winnersCount;
      if (remainingSlots <= 0) {
        throw new Error('Giải thưởng này đã đủ số lượng người trúng.');
      }

      const drawCount = Math.min(Math.max(1, requestedCount || 1), remainingSlots);

      // Re-verify snapshot hash integrity before selecting
      const recomputedHash = computeSnapshotHash(draw.prizeId, draw.snapshotParticipantIds);
      if (recomputedHash !== draw.snapshotHash) {
        throw new Error('Phát hiện sai lệch mã băm snapshot! Đã hủy lượt quay để bảo vệ tính toàn vẹn.');
      }

      // Filter snapshot against anyone who won in the meantime if allowMultipleWins is false
      const priorWinners = new Set(
        db.lotteryResults.filter((r) => r.isOfficial).map((r) => r.participantId)
      );
      const poolIds = draw.snapshotParticipantIds.filter((id) =>
        prize.allowMultipleWins ? true : !priorWinners.has(id)
      );

      if (poolIds.length < drawCount) {
        throw new Error(`Số lượng ứng viên hợp lệ trong snapshot (${poolIds.length}) không đủ.`);
      }

      const selectedResults: LotteryResult[] = [];
      const mutablePool = [...poolIds];
      const now = new Date().toISOString();

      for (let i = 0; i < drawCount; i++) {
        // CSPRNG selection via Node crypto.randomInt
        const randomIndex = crypto.randomInt(0, mutablePool.length);
        const winnerId = mutablePool.splice(randomIndex, 1)[0];
        const participant = db.participants.find((p) => p.id === winnerId);
        if (!participant) continue;

        const proofSeed = crypto
          .createHash('sha256')
          .update(`${draw.id}:${winnerId}:${now}:${crypto.randomBytes(16).toString('hex')}`)
          .digest('hex')
          .slice(0, 20);

        const resultRecord: LotteryResult = {
          id: `win-${Date.now()}-${i}-${crypto.randomBytes(3).toString('hex')}`,
          drawId: draw.id,
          prizeId: prize.id,
          prizeName: prize.name,
          participantId: participant.id,
          employeeId: participant.employeeId,
          fullName: participant.fullName,
          department: participant.department,
          racerId: participant.racerId,
          csprngSeedProof: proofSeed,
          drawnAt: now,
          isOfficial: true,
        };

        db.lotteryResults.unshift(resultRecord);
        selectedResults.push(resultRecord);
      }

      prize.winnersCount += selectedResults.length;
      draw.status = 'COMPLETED';
      draw.executedAt = now;
      draw.executedBy = actorLabel;

      const winnerSummary = selectedResults
        .map((w) => `${w.employeeId} - ${w.fullName}`)
        .join(', ');

      appendAuditLog(
        db,
        actorRole,
        actorLabel,
        'LOTTERY_DRAW_EXECUTED',
        'LOTTERY_DRAW',
        draw.id,
        `Quay CSPRNG thành công giải "${prize.name}" (${selectedResults.length} người): ${winnerSummary}`
      );

      return { draw, results: selectedResults, prize };
    });
  } finally {
    lotteryExecutionMutex = false;
  }
}

export async function recordGameSession(
  session: GameSession,
  actorRole: UserRole,
  actorLabel: string
): Promise<GameSession> {
  return withTransaction((db) => {
    const existingIdx = db.gameSessions.findIndex((s) => s.id === session.id);
    if (existingIdx >= 0) {
      db.gameSessions[existingIdx] = session;
    } else {
      db.gameSessions.unshift(session);
    }
    if (session.status === 'COMPLETED' && session.podium.length > 0) {
      const top1 = session.podium[0];
      appendAuditLog(
        db,
        actorRole,
        actorLabel,
        'RACE_COMPLETED',
        'GAME_SESSION',
        session.id,
        `Cuộc đua hoàn tất (${session.laps} vòng, ${session.racerCount} tay đua). Vô địch: ${top1.racerId} - ${top1.displayName} (${top1.participantName}).`
      );
    }
    return session;
  });
}
