import {
  AppBootstrapData,
  AuditLog,
  EventRecord,
  GameConfig,
  Participant,
  Prize,
  RacerConfig,
  TrackConfig,
} from '../src/types/index.ts';
import {
  ANIMAL_PRESETS,
  KART_PALETTE,
  VEHICLE_TYPES,
  VIETNAMESE_DEPARTMENTS,
} from '../src/utils/racerPresets.ts';

const FIRST_NAMES = [
  'Nguyễn Minh', 'Trần Thu', 'Lê Hoàng', 'Phạm Ngọc', 'Hoàng Đức',
  'Vũ Thị', 'Đặng Quang', 'Bùi Hải', 'Đỗ Thanh', 'Hồ Bảo',
  'Ngô Tuấn', 'Dương Khánh', 'Lý Gia', 'Mai Phương', 'Trịnh Công',
  'Phan Anh', 'Võ Kim', 'Tạ Hữu', 'Châu Mỹ', 'Lưu Xuân',
];

const LAST_NAMES = [
  'Anh', 'Hương', 'Nam', 'Linh', 'Tú',
  'Lan', 'Huy', 'Trang', 'Long', 'Vy',
  'Khang', 'Nhi', 'Phúc', 'Thảo', 'Sơn',
  'Dũng', 'Hà', 'Khoa', 'My', 'Tài',
  'Đạt', 'Ngọc', 'Quân', 'Yến', 'Vinh',
];

const SPECIAL_RACER_NAMES: Record<number, { animalIdx: number; customTitle: string }> = {
  0: { animalIdx: 0, customTitle: 'Thỏ Tốc Độ' },
  1: { animalIdx: 1, customTitle: 'Gấu Trúc Ú' },
  2: { animalIdx: 2, customTitle: 'Cáo Lửa' },
  3: { animalIdx: 3, customTitle: 'Hổ Sấm Sét' },
  4: { animalIdx: 4, customTitle: 'Vịt Siêu Quậy' },
  5: { animalIdx: 5, customTitle: 'Khỉ Tinh Nghịch' },
  6: { animalIdx: 6, customTitle: 'Gấu Bão Táp' },
  7: { animalIdx: 7, customTitle: 'Cá Sấu Bốc' },
  8: { animalIdx: 11, customTitle: 'Cừu Tia Chớp' },
  11: { animalIdx: 0, customTitle: 'Thỏ Tốc Độ' },
  17: { animalIdx: 8, customTitle: 'Mèo Ninja' },
  22: { animalIdx: 1, customTitle: 'Gấu Trúc Ú' },
  26: { animalIdx: 10, customTitle: 'Sư Tử Vàng' },
  32: { animalIdx: 9, customTitle: 'Voi Bền Bỉ' },
  35: { animalIdx: 12, customTitle: 'Sóc Siêu Tốc' },
  40: { animalIdx: 7, customTitle: 'Cá Sấu Bốc' },
};

export function createInitialBootstrapData(): AppBootstrapData {
  const now = new Date().toISOString();

  const event: EventRecord = {
    id: 'evt-2025-main',
    name: 'Đại Hội Tri Ân Nhân Viên 2025',
    subtitle: 'THE ULTIMATE LUCKY CHAMPIONSHIP',
    date: '2025-12-20',
    location: 'Trung Tâm Hội Nghị Quốc Gia · Sân Khấu Chính',
    status: 'LIVE',
    createdAt: now,
  };

  const participants: Participant[] = [];
  const racers: RacerConfig[] = [];

  for (let i = 0; i < 50; i++) {
    const num = String(i + 1).padStart(3, '0');
    const racerId = `R${num}`;
    const empId = `NV${String(1001 + i)}`;
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 3 + 5) % LAST_NAMES.length];
    const fullName = `${first} ${last}`;
    const dept = VIETNAMESE_DEPARTMENTS[i % VIETNAMESE_DEPARTMENTS.length];
    const factory = i % 3 === 0 ? 'Trụ sở Chính' : i % 3 === 1 ? 'Nhà máy Bình Dương' : 'Nhà máy Bắc Ninh';

    const override = SPECIAL_RACER_NAMES[i];
    const preset = ANIMAL_PRESETS[override ? override.animalIdx : i % ANIMAL_PRESETS.length];
    const vehicle = VEHICLE_TYPES[i % VEHICLE_TYPES.length];
    const palette = KART_PALETTE[i % KART_PALETTE.length];
    const displayName = override ? override.customTitle : preset.viLabel;

    const participantId = `part-${num}`;
    participants.push({
      id: participantId,
      employeeId: empId,
      fullName,
      department: dept,
      vendorOrFactory: factory,
      racerId,
      characterName: `${displayName} (${preset.animal})`,
      active: true,
      eligibleForLottery: true,
      createdAt: now,
    });

    racers.push({
      racerId,
      participantId,
      participantName: fullName,
      department: dept,
      displayName,
      animal: preset.animal,
      vehicle,
      primaryColor: palette.primary,
      accentColor: palette.accent,
      avatarBg: preset.furColor,
    });
  }

  const track: TrackConfig = {
    id: 'trk-championship-01',
    name: 'Đấu Trường Nhiệt Đới Crazy Pro',
    totalLengthMeters: 1650,
    zones: [
      {
        id: 'JUNGLE_ZONE',
        name: '1. JUNGLE ZONE',
        description: 'Rừng nhiệt đới, thác nước khổng lồ và tượng Gorilla cổ đại.',
        startT: 0,
        endT: 0.25,
        color: '#22c55e',
      },
      {
        id: 'CRAZY_BRIDGE',
        name: '2. CRAZY BRIDGE',
        description: 'Cầu vượt trên cao uốn lượn với hàng rào neon phát sáng.',
        startT: 0.25,
        endT: 0.5,
        color: '#3b82f6',
      },
      {
        id: 'TURBO_ZONE',
        name: '3. TURBO ZONE',
        description: 'Đại lộ sân vận động với bảng LED khổng lồ và thảm tăng tốc Nitro.',
        startT: 0.5,
        endT: 0.75,
        color: '#a855f7',
      },
      {
        id: 'FINAL_CHAOS_ZONE',
        name: '4. FINAL CHAOS ZONE',
        description: 'Khu vực hỗn chiến cuối cùng: hộp bí ẩn, lốc xoáy và vạch đích vinh quang.',
        startT: 0.75,
        endT: 1,
        color: '#f59e0b',
      },
    ],
  };

  const gameConfig: GameConfig = {
    racerCount: 50,
    laps: 3,
    targetDurationSec: 80,
    baseSpeed: 1.0,
    bananaFrequency: 65,
    nitroFrequency: 70,
    enableCollision: true,
    enablePowerUps: true,
    soundEnabled: true,
    graphicsQuality: 'BALANCED',
  };

  const prizes: Prize[] = [
    {
      id: 'prz-special',
      name: 'Giải Đặc Biệt — Xe Máy Điện VinFast Vento S',
      tier: 'SPECIAL',
      quantity: 1,
      winnersCount: 0,
      conditionText: 'Tất cả nhân viên tham gia sự kiện · Không trùng giải',
      departmentFilter: 'ALL',
      drawOrder: 5,
      allowMultipleWins: false,
    },
    {
      id: 'prz-first',
      name: 'Giải Nhất — iPhone 16 Pro Max 256GB',
      tier: 'FIRST',
      quantity: 2,
      winnersCount: 0,
      conditionText: 'Tất cả nhân viên tham gia · Không trùng giải',
      departmentFilter: 'ALL',
      drawOrder: 4,
      allowMultipleWins: false,
    },
    {
      id: 'prz-second',
      name: 'Giải Nhì — iPad Air M3 & Bút Cảm Ứng',
      tier: 'SECOND',
      quantity: 3,
      winnersCount: 0,
      conditionText: 'Tất cả nhân viên chính thức',
      departmentFilter: 'ALL',
      drawOrder: 3,
      allowMultipleWins: false,
    },
    {
      id: 'prz-third',
      name: 'Giải Ba — Apple Watch Series 10',
      tier: 'THIRD',
      quantity: 5,
      winnersCount: 0,
      conditionText: 'Tất cả nhân viên đủ điều kiện',
      departmentFilter: 'ALL',
      drawOrder: 2,
      allowMultipleWins: false,
    },
    {
      id: 'prz-consolation',
      name: 'Giải Khuyến Khích — Phiếu Quà Tặng 2.000.000đ',
      tier: 'CONSOLATION',
      quantity: 10,
      winnersCount: 0,
      conditionText: 'Quay mở màn · Tất cả nhân viên có mặt',
      departmentFilter: 'ALL',
      drawOrder: 1,
      allowMultipleWins: false,
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-init-001',
      timestamp: now,
      actorRole: 'ADMIN',
      actorLabel: 'System Bootstrap',
      action: 'SYSTEM_INITIALIZED',
      entityType: 'EVENT',
      entityId: event.id,
      details: 'Khởi tạo dữ liệu sự kiện Đại Hội Tri Ân Nhân Viên 2025 với 50 tay đua và 5 hạng mục giải thưởng.',
    },
  ];

  return {
    event,
    participants,
    racers,
    track,
    gameConfig,
    prizes,
    lotteryDraws: [],
    lotteryResults: [],
    auditLogs,
    gameSessions: [],
  };
}
