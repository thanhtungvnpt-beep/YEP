import type {
  AppBootstrapData,
  AuthState,
  EventRecord,
  GameConfig,
  GameSession,
  LotteryDraw,
  LotteryResult,
  Participant,
  Prize,
  RacerConfig,
  RacePrizeWinner,
  UserRole,
} from '../types';

let inMemoryBearerToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryBearerToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryBearerToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryBearerToken) {
    headers['Authorization'] = `Bearer ${inMemoryBearerToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const errMsg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || `Lỗi hệ thống (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const apiClient = {
  getBootstrap: () => request<AppBootstrapData>('/api/bootstrap'),

  getAuthStatus: () => request<AuthState>('/api/auth/status'),

  claimAdmin: (passcode: string, displayName?: string) =>
    request<{ token: string; role: UserRole; displayName: string }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ passcode, displayName }),
    }),

  login: (role: UserRole, passcode: string, displayName?: string) =>
    request<{ token: string; role: UserRole; displayName: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role, passcode, displayName }),
    }),

  updateOperatorPasscode: (passcode: string) =>
    request<{ ok: boolean }>('/api/auth/operator-passcode', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  updateEvent: (payload: Partial<EventRecord>) =>
    request<EventRecord>('/api/event', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateGameConfig: (payload: Partial<GameConfig>) =>
    request<GameConfig>('/api/game-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createParticipant: (payload: Partial<Participant>) =>
    request<Participant>('/api/participants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateParticipant: (id: string, payload: Partial<Participant>) =>
    request<Participant>(`/api/participants/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteParticipant: (id: string) =>
    request<{ ok: boolean }>(`/api/participants/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  importParticipants: (
    rows: { employeeId: string; fullName: string; department: string; vendorOrFactory: string; eligibleForLottery?: boolean }[],
    replaceExisting: boolean,
    autoAssignToRacers = false
  ) =>
    request<{ inserted: number; skippedDuplicates: number; total: number }>('/api/participants/import', {
      method: 'POST',
      body: JSON.stringify({ rows, replaceExisting, autoAssignToRacers }),
    }),

  importRacers: (
    rows: { racerId: string; fullName: string; department?: string }[],
    replaceAll = true
  ) =>
    request<{ imported: number; racerCount: number }>('/api/racers/import', {
      method: 'POST',
      body: JSON.stringify({ rows, replaceAll }),
    }),

  autoAssignRacers: () =>
    request<{ racers: RacerConfig[]; participants: Participant[] }>('/api/racers/auto-assign', {
      method: 'POST',
    }),

  updateRacer: (racerId: string, payload: Partial<RacerConfig>) =>
    request<{ racer: RacerConfig; participants: Participant[] }>(
      `/api/racers/${encodeURIComponent(racerId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  createPrize: (payload: Partial<Prize>) =>
    request<Prize>('/api/prizes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePrize: (id: string, payload: Partial<Prize>) =>
    request<Prize>(`/api/prizes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePrize: (id: string) =>
    request<{ ok: boolean }>(`/api/prizes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  prepareLotteryDraw: (prizeId: string) =>
    request<LotteryDraw>('/api/lottery/draws/prepare', {
      method: 'POST',
      body: JSON.stringify({ prizeId }),
    }),

  executeLotteryDraw: (drawId: string, count: number) =>
    request<{ draw: LotteryDraw; results: LotteryResult[]; prize: Prize }>(
      `/api/lottery/draws/${encodeURIComponent(drawId)}/execute`,
      {
        method: 'POST',
        body: JSON.stringify({ count }),
      }
    ),

  recordSession: (session: GameSession) =>
    request<GameSession>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(session),
    }),

  applyTournamentPreset: (prizes?: Partial<Prize>[]) =>
    request<{ prizes: Prize[] }>('/api/prizes/apply-tournament-preset', {
      method: 'POST',
      body: JSON.stringify({ prizes }),
    }),

  recordRacePrizeRound: (
    prizeId: string,
    standings: {
      racerId: string;
      participantId?: string | null;
      participantName: string;
      department?: string;
      displayName: string;
      finishTimeMs: number | null;
    }[],
    elapsedMs: number
  ) =>
    request<{ recorded: RacePrizeWinner[]; raceAwardedWinners: RacePrizeWinner[] }>(
      '/api/race-prizes/record-round',
      {
        method: 'POST',
        body: JSON.stringify({ prizeId, standings, elapsedMs }),
      }
    ),

  resetRacePrizeWinners: () =>
    request<{ ok: boolean }>('/api/race-prizes/reset', {
      method: 'POST',
    }),
};

export function parseCsvOrTsv(rawText: string) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const rows: {
    employeeId: string;
    fullName: string;
    department: string;
    vendorOrFactory: string;
    eligibleForLottery: boolean;
  }[] = [];

  lines.forEach((line, index) => {
    const cols = line.split(delimiter).map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 2) return;
    // Skip header row if detected
    if (
      index === 0 &&
      /employee|mã|id|stt/i.test(cols[0]) &&
      /name|họ|tên/i.test(cols[1])
    ) {
      return;
    }
    rows.push({
      employeeId: cols[0],
      fullName: cols[1],
      department: cols[2] || 'Chung',
      vendorOrFactory: cols[3] || 'Trụ sở Chính',
      eligibleForLottery: cols[4] ? !/false|0|không/i.test(cols[4]) : true,
    });
  });
  return rows;
}

export function parseRacerIdNameList(rawText: string) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: { racerId: string; fullName: string; department: string }[] = [];

  lines.forEach((line, index) => {
    let cols: string[];
    if (line.includes('\t')) {
      cols = line.split('\t');
    } else if (line.includes(',')) {
      cols = line.split(',');
    } else if (line.includes(';')) {
      cols = line.split(';');
    } else if (line.includes('|')) {
      cols = line.split('|');
    } else if (/\s+-\s+/.test(line)) {
      cols = line.split(/\s+-\s+/);
    } else {
      // Split first whitespace token as ID, remainder as name
      const firstSpace = line.search(/\s+/);
      if (firstSpace > 0) {
        cols = [line.slice(0, firstSpace), line.slice(firstSpace + 1)];
      } else {
        cols = [line];
      }
    }

    const cleaned = cols.map((c) => c.replace(/^"|"$/g, '').trim()).filter(Boolean);
    if (cleaned.length < 2) return;

    if (
      index === 0 &&
      /^(id|số id|mã|racer|stt|code)/i.test(cleaned[0]) &&
      /(tên|name|họ|tay đua)/i.test(cleaned[1])
    ) {
      return;
    }

    rows.push({
      racerId: cleaned[0],
      fullName: cleaned[1],
      department: cleaned[2] || 'Chung',
    });
  });

  return rows;
}
