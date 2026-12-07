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
    replaceExisting: boolean
  ) =>
    request<{ inserted: number; skippedDuplicates: number; total: number }>('/api/participants/import', {
      method: 'POST',
      body: JSON.stringify({ rows, replaceExisting }),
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
