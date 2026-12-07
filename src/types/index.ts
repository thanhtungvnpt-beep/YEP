export type UserRole = 'ADMIN' | 'OPERATOR' | 'DISPLAY';

export type VehicleType =
  | 'Mini Racing Car'
  | 'Monster Truck'
  | 'Formula Cartoon'
  | 'Rocket Car'
  | 'Off-road Buggy';

export type AnimalType =
  | 'Rabbit'
  | 'Panda'
  | 'Fox'
  | 'Tiger'
  | 'Duck'
  | 'Monkey'
  | 'Bear'
  | 'Crocodile'
  | 'Ninja Cat'
  | 'Elephant'
  | 'Lion'
  | 'Sheep'
  | 'Squirrel'
  | 'Rooster';

export type TrackZoneId = 'JUNGLE_ZONE' | 'CRAZY_BRIDGE' | 'TURBO_ZONE' | 'FINAL_CHAOS_ZONE';

export type RacePhase = 'INTRO' | 'COUNTDOWN' | 'LIVE_RACE' | 'FINAL_LAP' | 'FINISH';

export type GraphicsQuality = 'HIGH' | 'BALANCED' | 'ECO';

export type CameraMode = 'BROADCAST' | 'LEADER' | 'PACK_AERIAL' | 'FOLLOW_RACER';

export type SkillType = 'BANANA' | 'NITRO' | 'LIGHTNING' | 'TORNADO' | 'SHIELD' | 'ROCKET';

export interface EventRecord {
  id: string;
  name: string;
  subtitle: string;
  date: string;
  location: string;
  status: 'DRAFT' | 'READY' | 'LIVE' | 'COMPLETED';
  createdAt: string;
}

export interface Participant {
  id: string;
  employeeId: string;
  fullName: string;
  department: string;
  vendorOrFactory: string;
  racerId: string | null;
  characterName: string | null;
  active: boolean;
  eligibleForLottery: boolean;
  createdAt: string;
}

export interface RacerConfig {
  racerId: string;
  participantId: string | null;
  participantName: string;
  department: string;
  displayName: string;
  animal: AnimalType;
  vehicle: VehicleType;
  primaryColor: string;
  accentColor: string;
  avatarBg: string;
}

export interface RacerLiveState {
  racerId: string;
  displayName: string;
  participantName: string;
  animal: AnimalType;
  vehicle: VehicleType;
  primaryColor: string;
  rank: number;
  previousRank: number;
  rankDelta: number;
  lap: number;
  splineT: number; // 0..1 on current lap
  totalProgress: number; // 0..1 across all laps
  progressPercent: number; // 0..100
  speed: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  laneOffset: number;
  activeSkill: SkillType | null;
  stunnedUntil: number;
  shieldUntil: number;
  nitroUntil: number;
  finished: boolean;
  finishTimeMs: number | null;
}

export interface RaceTickerEvent {
  id: string;
  timestamp: number;
  type: SkillType | 'OVERTAKE' | 'COLLISION' | 'SYSTEM' | 'FINISH';
  icon: string;
  message: string;
  racerId?: string;
  targetRacerId?: string;
}

export interface TrackConfig {
  id: string;
  name: string;
  totalLengthMeters: number;
  zones: {
    id: TrackZoneId;
    name: string;
    description: string;
    startT: number;
    endT: number;
    color: string;
  }[];
}

export interface GameConfig {
  racerCount: number;
  laps: number;
  targetDurationSec: number;
  baseSpeed: number;
  bananaFrequency: number; // 0..100
  nitroFrequency: number; // 0..100
  enableCollision: boolean;
  enablePowerUps: boolean;
  soundEnabled: boolean;
  graphicsQuality: GraphicsQuality;
}

export interface Prize {
  id: string;
  name: string;
  tier: 'SPECIAL' | 'FIRST' | 'SECOND' | 'THIRD' | 'CONSOLATION';
  imageUrl?: string;
  quantity: number;
  winnersCount: number;
  conditionText: string;
  departmentFilter: string; // 'ALL' or department name
  drawOrder: number;
  raceLaps?: number;
  allowMultipleWins: boolean;
}

export interface RacePrizeWinner {
  id: string;
  prizeId: string;
  prizeName: string;
  prizeTier: Prize['tier'];
  roundOrder: number;
  rankInRound: number;
  racerId: string;
  participantId: string | null;
  participantName: string;
  department: string;
  displayName: string;
  finishTimeMs: number;
  awardedAt: string;
}

export type LotteryDrawStatus = 'READY' | 'LOCKED' | 'COMPLETED';

export interface LotteryDraw {
  id: string;
  prizeId: string;
  prizeName: string;
  eligibleCount: number;
  snapshotHash: string;
  snapshotParticipantIds: string[];
  lockedAt: string;
  executedAt: string | null;
  executedBy: string;
  status: LotteryDrawStatus;
  isOfficial: boolean;
}

export interface LotteryResult {
  id: string;
  drawId: string;
  prizeId: string;
  prizeName: string;
  participantId: string;
  employeeId: string;
  fullName: string;
  department: string;
  racerId: string | null;
  csprngSeedProof: string;
  drawnAt: string;
  isOfficial: boolean;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}

export interface GameSession {
  id: string;
  eventId: string;
  startedAt: string;
  endedAt: string | null;
  laps: number;
  racerCount: number;
  status: 'RUNNING' | 'COMPLETED';
  prizeId?: string;
  prizeName?: string;
  roundOrder?: number;
  topWinnersCount?: number;
  podium: {
    rank: number;
    racerId: string;
    displayName: string;
    participantName: string;
    finishTimeMs: number;
  }[];
}

export interface AuthState {
  authenticated: boolean;
  role: UserRole;
  displayName: string;
  adminClaimed: boolean;
  envPasscodeConfigured: boolean;
}

export interface AppBootstrapData {
  event: EventRecord;
  participants: Participant[];
  racers: RacerConfig[];
  track: TrackConfig;
  gameConfig: GameConfig;
  prizes: Prize[];
  lotteryDraws: LotteryDraw[];
  lotteryResults: LotteryResult[];
  raceAwardedWinners: RacePrizeWinner[];
  auditLogs: AuditLog[];
  gameSessions: GameSession[];
}
