import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  hashPassword,
  requireRoles,
  signSessionToken,
  verifyPassword,
  verifyPlainPasscodeConstantTime,
  verifySessionToken,
} from './server/auth.ts';
import {
  appendAuditLog,
  executeLotteryDraw,
  getPublicBootstrap,
  loadDatabase,
  prepareLotteryDraw,
  recordGameSession,
  withTransaction,
} from './server/store.ts';
import type { GameSession, Participant, Prize, RacerConfig, UserRole } from './src/types/index.ts';
import { ANIMAL_PRESETS, KART_PALETTE, VEHICLE_TYPES } from './src/utils/racerPresets.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'crazy-race-pro', time: new Date().toISOString() });
  });

  // Bootstrap public read-only state (safe for DISPLAY mode)
  app.get('/api/bootstrap', (_req, res) => {
    const db = loadDatabase();
    res.json(getPublicBootstrap(db));
  });

  // Auth status & session inspection
  app.get('/api/auth/status', (req, res) => {
    const db = loadDatabase();
    const envAdmin = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const adminClaimed = Boolean(db.credentials.admin) || envAdmin;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const session = verifySessionToken(authHeader.slice(7).trim());
      if (session) {
        res.json({
          authenticated: true,
          role: session.role,
          displayName: session.displayName,
          adminClaimed,
          envPasscodeConfigured: envAdmin,
        });
        return;
      }
    }

    res.json({
      authenticated: false,
      role: 'DISPLAY' as UserRole,
      displayName: 'Màn hình Trình chiếu (DISPLAY)',
      adminClaimed,
      envPasscodeConfigured: envAdmin,
    });
  });

  // First-run atomic Admin claim when ADMIN_PASSCODE env var is unset and no hash is persisted yet
  app.post('/api/auth/claim-admin', async (req, res) => {
    const { passcode, displayName } = req.body ?? {};
    const envAdmin = process.env.ADMIN_PASSCODE?.trim();
    if (envAdmin) {
      res.status(403).json({
        error: 'Mật khẩu Quản trị đã được cấu hình qua biến môi trường. Vui lòng đăng nhập trực tiếp.',
      });
      return;
    }
    if (typeof passcode !== 'string' || passcode.trim().length < 4) {
      res.status(400).json({ error: 'Mật khẩu quản trị phải có ít nhất 4 ký tự.' });
      return;
    }

    try {
      const result = await withTransaction((db) => {
        if (db.credentials.admin) {
          throw new Error('Tài khoản Quản trị đã được thiết lập trước đó.');
        }
        db.credentials.admin = hashPassword(passcode.trim());
        const label =
          typeof displayName === 'string' && displayName.trim()
            ? displayName.trim().slice(0, 60)
            : 'Quản trị viên Sự kiện';
        appendAuditLog(
          db,
          'ADMIN',
          label,
          'ADMIN_CLAIMED',
          'AUTH',
          'admin',
          'Thiết lập mật khẩu Quản trị lần đầu thành công.'
        );
        return { label };
      });

      const token = signSessionToken('ADMIN', result.label);
      res.json({
        token,
        role: 'ADMIN' as UserRole,
        displayName: result.label,
      });
    } catch (err) {
      res.status(409).json({ error: (err as Error).message });
    }
  });

  // Login for ADMIN or OPERATOR
  app.post('/api/auth/login', async (req, res) => {
    const { role, passcode, displayName } = req.body ?? {};
    if (role === 'DISPLAY') {
      res.json({
        token: signSessionToken('DISPLAY', 'Màn hình Trình chiếu'),
        role: 'DISPLAY' as UserRole,
        displayName: 'Màn hình Trình chiếu',
      });
      return;
    }

    if (role !== 'ADMIN' && role !== 'OPERATOR') {
      res.status(400).json({ error: 'Vai trò không hợp lệ.' });
      return;
    }
    if (typeof passcode !== 'string' || passcode.length === 0) {
      res.status(400).json({ error: 'Vui lòng nhập mật khẩu.' });
      return;
    }

    const db = loadDatabase();
    let valid = false;

    if (role === 'ADMIN') {
      const envAdmin = process.env.ADMIN_PASSCODE?.trim();
      if (envAdmin) {
        valid = verifyPlainPasscodeConstantTime(passcode, envAdmin);
      } else if (db.credentials.admin) {
        valid = verifyPassword(passcode, db.credentials.admin);
      } else {
        res.status(400).json({ error: 'Chưa thiết lập mật khẩu Quản trị lần đầu.' });
        return;
      }
    } else if (role === 'OPERATOR') {
      const envOp = process.env.OPERATOR_PASSCODE?.trim();
      if (envOp) {
        valid = verifyPlainPasscodeConstantTime(passcode, envOp);
      } else if (db.credentials.operator) {
        valid = verifyPassword(passcode, db.credentials.operator);
      } else {
        // Fallback: Admin passcode can also authenticate as Operator if separate Operator passcode wasn't set
        const envAdmin = process.env.ADMIN_PASSCODE?.trim();
        if (envAdmin) {
          valid = verifyPlainPasscodeConstantTime(passcode, envAdmin);
        } else if (db.credentials.admin) {
          valid = verifyPassword(passcode, db.credentials.admin);
        }
      }
    }

    if (!valid) {
      res.status(401).json({ error: 'Mật khẩu không chính xác.' });
      return;
    }

    const label =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 60)
        : role === 'ADMIN'
        ? 'Quản trị viên (ADMIN)'
        : 'Điều hành viên (OPERATOR)';

    await withTransaction((txDb) => {
      appendAuditLog(txDb, role, label, 'AUTH_LOGIN', 'AUTH', role, `${label} đã đăng nhập hệ thống.`);
    });

    const token = signSessionToken(role, label);
    res.json({ token, role, displayName: label });
  });

  // Admin can set/update Operator passcode
  app.post('/api/auth/operator-passcode', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.trim().length < 4) {
      res.status(400).json({ error: 'Mật khẩu Operator phải có ít nhất 4 ký tự.' });
      return;
    }
    await withTransaction((db) => {
      db.credentials.operator = hashPassword(passcode.trim());
      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'OPERATOR_PASSCODE_UPDATED',
        'AUTH',
        'operator',
        'Cập nhật mật khẩu cho vai trò Điều hành viên (OPERATOR).'
      );
    });
    res.json({ ok: true });
  });

  // Event update (ADMIN)
  app.put('/api/event', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { name, subtitle, date, location, status } = req.body ?? {};
    if (!name || typeof name !== 'string') {
      res.status(400).json({ error: 'Tên sự kiện không được để trống.' });
      return;
    }
    const updated = await withTransaction((db) => {
      db.event = {
        ...db.event,
        name: name.trim().slice(0, 120),
        subtitle: typeof subtitle === 'string' ? subtitle.trim().slice(0, 120) : db.event.subtitle,
        date: typeof date === 'string' ? date.trim() : db.event.date,
        location: typeof location === 'string' ? location.trim().slice(0, 160) : db.event.location,
        status: ['DRAFT', 'READY', 'LIVE', 'COMPLETED'].includes(status) ? status : db.event.status,
      };
      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'EVENT_UPDATED',
        'EVENT',
        db.event.id,
        `Cập nhật thông tin sự kiện: ${db.event.name}`
      );
      return db.event;
    });
    res.json(updated);
  });

  // Game config update (ADMIN or OPERATOR)
  app.put('/api/game-config', requireRoles('ADMIN', 'OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const updated = await withTransaction((db) => {
      db.gameConfig = {
        racerCount: Math.min(50, Math.max(5, Number(body.racerCount ?? db.gameConfig.racerCount))),
        laps: Math.min(10, Math.max(1, Number(body.laps ?? db.gameConfig.laps))),
        targetDurationSec: Math.min(300, Math.max(25, Number(body.targetDurationSec ?? db.gameConfig.targetDurationSec))),
        baseSpeed: Math.min(2.5, Math.max(0.5, Number(body.baseSpeed ?? db.gameConfig.baseSpeed))),
        bananaFrequency: Math.min(100, Math.max(0, Number(body.bananaFrequency ?? db.gameConfig.bananaFrequency))),
        nitroFrequency: Math.min(100, Math.max(0, Number(body.nitroFrequency ?? db.gameConfig.nitroFrequency))),
        enableCollision: Boolean(body.enableCollision ?? db.gameConfig.enableCollision),
        enablePowerUps: Boolean(body.enablePowerUps ?? db.gameConfig.enablePowerUps),
        soundEnabled: Boolean(body.soundEnabled ?? db.gameConfig.soundEnabled),
        graphicsQuality: ['HIGH', 'BALANCED', 'ECO'].includes(body.graphicsQuality)
          ? body.graphicsQuality
          : db.gameConfig.graphicsQuality,
      };
      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'GAME_CONFIG_UPDATED',
        'GAME_CONFIG',
        'default',
        `Cập nhật cấu hình đua: ${db.gameConfig.racerCount} tay đua, ${db.gameConfig.laps} vòng, ~${db.gameConfig.targetDurationSec}s.`
      );
      return db.gameConfig;
    });
    res.json(updated);
  });

  // Participant CRUD (ADMIN)
  app.post('/api/participants', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { employeeId, fullName, department, vendorOrFactory, eligibleForLottery } = req.body ?? {};
    if (!employeeId || !fullName) {
      res.status(400).json({ error: 'Mã nhân viên và Họ tên là bắt buộc.' });
      return;
    }

    try {
      const created = await withTransaction((db) => {
        const cleanEmpId = String(employeeId).trim();
        if (db.participants.some((p) => p.employeeId.toLowerCase() === cleanEmpId.toLowerCase())) {
          throw new Error(`Mã nhân viên "${cleanEmpId}" đã tồn tại trong danh sách.`);
        }
        const participant: Participant = {
          id: `part-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          employeeId: cleanEmpId,
          fullName: String(fullName).trim(),
          department: String(department || 'Khác').trim(),
          vendorOrFactory: String(vendorOrFactory || 'Trụ sở Chính').trim(),
          racerId: null,
          characterName: null,
          active: true,
          eligibleForLottery: eligibleForLottery !== false,
          createdAt: new Date().toISOString(),
        };
        db.participants.push(participant);
        appendAuditLog(
          db,
          req.user!.role,
          req.user!.displayName,
          'PARTICIPANT_CREATED',
          'PARTICIPANT',
          participant.id,
          `Thêm người tham gia: ${participant.employeeId} - ${participant.fullName}`
        );
        return participant;
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(409).json({ error: (err as Error).message });
    }
  });

  app.put('/api/participants/:id', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    try {
      const updated = await withTransaction((db) => {
        const idx = db.participants.findIndex((p) => p.id === id);
        if (idx < 0) throw new Error('Không tìm thấy người tham gia.');
        const current = db.participants[idx];
        const nextEmpId = body.employeeId ? String(body.employeeId).trim() : current.employeeId;
        if (
          nextEmpId.toLowerCase() !== current.employeeId.toLowerCase() &&
          db.participants.some((p) => p.id !== id && p.employeeId.toLowerCase() === nextEmpId.toLowerCase())
        ) {
          throw new Error(`Mã nhân viên "${nextEmpId}" bị trùng.`);
        }

        const next: Participant = {
          ...current,
          employeeId: nextEmpId,
          fullName: body.fullName ? String(body.fullName).trim() : current.fullName,
          department: body.department ? String(body.department).trim() : current.department,
          vendorOrFactory: body.vendorOrFactory ? String(body.vendorOrFactory).trim() : current.vendorOrFactory,
          active: typeof body.active === 'boolean' ? body.active : current.active,
          eligibleForLottery:
            typeof body.eligibleForLottery === 'boolean' ? body.eligibleForLottery : current.eligibleForLottery,
        };
        db.participants[idx] = next;

        // Sync linked racer name/department
        if (next.racerId) {
          const r = db.racers.find((rc) => rc.racerId === next.racerId);
          if (r) {
            r.participantName = next.fullName;
            r.department = next.department;
          }
        }
        return next;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/participants/:id', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    try {
      await withTransaction((db) => {
        const idx = db.participants.findIndex((p) => p.id === id);
        if (idx < 0) throw new Error('Không tìm thấy người tham gia.');
        const removed = db.participants[idx];
        db.participants.splice(idx, 1);
        if (removed.racerId) {
          const racer = db.racers.find((r) => r.racerId === removed.racerId);
          if (racer) {
            racer.participantId = null;
            racer.participantName = 'Tay đua Tự do';
          }
        }
        appendAuditLog(
          db,
          req.user!.role,
          req.user!.displayName,
          'PARTICIPANT_DELETED',
          'PARTICIPANT',
          id,
          `Xóa người tham gia ${removed.employeeId} - ${removed.fullName}`
        );
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // Bulk import participants from CSV/Excel-exported rows
  app.post('/api/participants/import', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { rows, replaceExisting } = req.body ?? {};
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Danh sách import trống.' });
      return;
    }

    const summary = await withTransaction((db) => {
      if (replaceExisting) {
        db.participants = [];
        for (const r of db.racers) {
          r.participantId = null;
          r.participantName = 'Chưa gán';
        }
      }

      const existingIds = new Set(db.participants.map((p) => p.employeeId.toLowerCase()));
      let inserted = 0;
      let skippedDuplicates = 0;

      for (const row of rows) {
        const empId = String(row.employeeId || '').trim();
        const fullName = String(row.fullName || '').trim();
        if (!empId || !fullName) continue;
        if (existingIds.has(empId.toLowerCase())) {
          skippedDuplicates++;
          continue;
        }
        existingIds.add(empId.toLowerCase());
        db.participants.push({
          id: `part-${Date.now()}-${inserted}-${crypto.randomBytes(2).toString('hex')}`,
          employeeId: empId,
          fullName,
          department: String(row.department || 'Chung').trim(),
          vendorOrFactory: String(row.vendorOrFactory || 'Trụ sở Chính').trim(),
          racerId: null,
          characterName: null,
          active: true,
          eligibleForLottery: row.eligibleForLottery !== false,
          createdAt: new Date().toISOString(),
        });
        inserted++;
      }

      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'PARTICIPANTS_IMPORTED',
        'PARTICIPANT',
        'batch',
        `Import ${inserted} nhân viên (bỏ qua ${skippedDuplicates} mã trùng).`
      );

      return { inserted, skippedDuplicates, total: db.participants.length };
    });

    res.json(summary);
  });

  // Auto-assign racers to active participants
  app.post('/api/racers/auto-assign', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const result = await withTransaction((db) => {
      const activeParticipants = db.participants.filter((p) => p.active);
      // Clear previous links
      for (const p of db.participants) {
        p.racerId = null;
        p.characterName = null;
      }

      const updatedRacers: RacerConfig[] = db.racers.map((racer, idx) => {
        const p = activeParticipants[idx] || null;
        const preset = ANIMAL_PRESETS[idx % ANIMAL_PRESETS.length];
        const vehicle = VEHICLE_TYPES[idx % VEHICLE_TYPES.length];
        const palette = KART_PALETTE[idx % KART_PALETTE.length];

        if (p) {
          p.racerId = racer.racerId;
          p.characterName = `${preset.viLabel} (${preset.animal})`;
        }

        return {
          ...racer,
          participantId: p ? p.id : null,
          participantName: p ? p.fullName : `Tay đua Máy #${idx + 1}`,
          department: p ? p.department : 'Khách mời',
          animal: racer.animal || preset.animal,
          vehicle: racer.vehicle || vehicle,
          primaryColor: racer.primaryColor || palette.primary,
          accentColor: racer.accentColor || palette.accent,
        };
      });

      db.racers = updatedRacers;
      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'RACERS_AUTO_ASSIGNED',
        'RACER',
        'all',
        `Tự động ghép ${Math.min(50, activeParticipants.length)} nhân viên vào 50 tay đua 3D.`
      );
      return { racers: db.racers, participants: db.participants };
    });

    res.json(result);
  });

  // Update single racer customization (ADMIN)
  app.put('/api/racers/:racerId', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { racerId } = req.params;
    const body = req.body ?? {};

    try {
      const result = await withTransaction((db) => {
        const racer = db.racers.find((r) => r.racerId === racerId);
        if (!racer) throw new Error('Không tìm thấy tay đua.');

        if (body.participantId !== undefined) {
          // Detach previous participant on this racer
          if (racer.participantId) {
            const prevP = db.participants.find((p) => p.id === racer.participantId);
            if (prevP) {
              prevP.racerId = null;
              prevP.characterName = null;
            }
          }
          if (body.participantId) {
            const nextP = db.participants.find((p) => p.id === body.participantId);
            if (!nextP) throw new Error('Không tìm thấy nhân viên được gán.');
            // Detach from old racer if already assigned
            if (nextP.racerId && nextP.racerId !== racerId) {
              const oldR = db.racers.find((r) => r.racerId === nextP.racerId);
              if (oldR) {
                oldR.participantId = null;
                oldR.participantName = 'Chưa gán';
              }
            }
            nextP.racerId = racerId;
            nextP.characterName = body.displayName || racer.displayName;
            racer.participantId = nextP.id;
            racer.participantName = nextP.fullName;
            racer.department = nextP.department;
          } else {
            racer.participantId = null;
            racer.participantName = 'Chưa gán';
          }
        }

        if (body.displayName) racer.displayName = String(body.displayName).trim();
        if (body.animal) racer.animal = body.animal;
        if (body.vehicle) racer.vehicle = body.vehicle;
        if (body.primaryColor) racer.primaryColor = body.primaryColor;
        if (body.accentColor) racer.accentColor = body.accentColor;

        return { racer, participants: db.participants };
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Prize Management (ADMIN)
  app.post('/api/prizes', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.name) {
      res.status(400).json({ error: 'Tên giải thưởng là bắt buộc.' });
      return;
    }
    const created = await withTransaction((db) => {
      const prize: Prize = {
        id: `prz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: String(body.name).trim(),
        tier: body.tier || 'CONSOLATION',
        imageUrl: body.imageUrl ? String(body.imageUrl) : undefined,
        quantity: Math.max(1, Number(body.quantity || 1)),
        winnersCount: 0,
        conditionText: String(body.conditionText || 'Tất cả nhân viên tham gia'),
        departmentFilter: String(body.departmentFilter || 'ALL'),
        drawOrder: Number(body.drawOrder || db.prizes.length + 1),
        allowMultipleWins: Boolean(body.allowMultipleWins),
      };
      db.prizes.push(prize);
      appendAuditLog(
        db,
        req.user!.role,
        req.user!.displayName,
        'PRIZE_CREATED',
        'PRIZE',
        prize.id,
        `Tạo giải thưởng: ${prize.name} (SL: ${prize.quantity})`
      );
      return prize;
    });
    res.status(201).json(created);
  });

  app.put('/api/prizes/:id', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    try {
      const updated = await withTransaction((db) => {
        const prize = db.prizes.find((p) => p.id === id);
        if (!prize) throw new Error('Không tìm thấy giải thưởng.');
        if (body.name) prize.name = String(body.name).trim();
        if (body.tier) prize.tier = body.tier;
        if (body.quantity !== undefined) {
          prize.quantity = Math.max(prize.winnersCount, Math.max(1, Number(body.quantity)));
        }
        if (body.conditionText !== undefined) prize.conditionText = String(body.conditionText);
        if (body.departmentFilter !== undefined) prize.departmentFilter = String(body.departmentFilter);
        if (body.drawOrder !== undefined) prize.drawOrder = Number(body.drawOrder);
        if (body.allowMultipleWins !== undefined) prize.allowMultipleWins = Boolean(body.allowMultipleWins);
        return prize;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/prizes/:id', requireRoles('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    try {
      await withTransaction((db) => {
        const prize = db.prizes.find((p) => p.id === id);
        if (!prize) throw new Error('Không tìm thấy giải thưởng.');
        if (prize.winnersCount > 0) {
          throw new Error('Không thể xóa giải thưởng đã có kết quả bốc thăm chính thức.');
        }
        db.prizes = db.prizes.filter((p) => p.id !== id);
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Official Secure Lottery Endpoints (ADMIN or OPERATOR)
  app.post('/api/lottery/draws/prepare', requireRoles('ADMIN', 'OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const { prizeId } = req.body ?? {};
    if (!prizeId) {
      res.status(400).json({ error: 'Vui lòng chọn giải thưởng.' });
      return;
    }
    try {
      const draw = await prepareLotteryDraw(prizeId, req.user!.role, req.user!.displayName);
      res.json(draw);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/lottery/draws/:drawId/execute', requireRoles('ADMIN', 'OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const { drawId } = req.params;
    const { count } = req.body ?? {};
    try {
      const outcome = await executeLotteryDraw(
        drawId,
        Number(count || 1),
        req.user!.role,
        req.user!.displayName
      );
      res.json(outcome);
    } catch (err) {
      res.status(409).json({ error: (err as Error).message });
    }
  });

  // Record completed race session (ADMIN or OPERATOR)
  app.post('/api/sessions', requireRoles('ADMIN', 'OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const session = req.body as GameSession;
    if (!session || !session.id) {
      res.status(400).json({ error: 'Dữ liệu phiên đua không hợp lệ.' });
      return;
    }
    const saved = await recordGameSession(session, req.user!.role, req.user!.displayName);
    res.json(saved);
  });

  // Dev vs Production static/Vite serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CRAZY RACE PRO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
