import { AnimalType, VehicleType } from '../types';

export interface AnimalPreset {
  animal: AnimalType;
  viLabel: string;
  titlePrefix: string;
  furColor: string;
  accentColor: string;
  earStyle: 'rabbit' | 'round' | 'pointed' | 'horn' | 'beak' | 'mane';
}

export const ANIMAL_PRESETS: AnimalPreset[] = [
  { animal: 'Rabbit', viLabel: 'Thỏ Tốc Độ', titlePrefix: 'Thỏ', furColor: '#f8fafc', accentColor: '#ef4444', earStyle: 'rabbit' },
  { animal: 'Panda', viLabel: 'Gấu Trúc Ú', titlePrefix: 'Gấu Trúc', furColor: '#f1f5f9', accentColor: '#1e293b', earStyle: 'round' },
  { animal: 'Fox', viLabel: 'Cáo Lửa', titlePrefix: 'Cáo', furColor: '#f97316', accentColor: '#fef3c7', earStyle: 'pointed' },
  { animal: 'Tiger', viLabel: 'Hổ Sấm Sét', titlePrefix: 'Hổ', furColor: '#f59e0b', accentColor: '#18181b', earStyle: 'pointed' },
  { animal: 'Duck', viLabel: 'Vịt Siêu Quậy', titlePrefix: 'Vịt', furColor: '#facc15', accentColor: '#ea580c', earStyle: 'beak' },
  { animal: 'Monkey', viLabel: 'Khỉ Tinh Nghịch', titlePrefix: 'Khỉ', furColor: '#b45309', accentColor: '#fde68a', earStyle: 'round' },
  { animal: 'Bear', viLabel: 'Gấu Bão Táp', titlePrefix: 'Gấu Nâu', furColor: '#78350f', accentColor: '#d97706', earStyle: 'round' },
  { animal: 'Crocodile', viLabel: 'Cá Sấu Bốc', titlePrefix: 'Cá Sấu', furColor: '#22c55e', accentColor: '#bef264', earStyle: 'horn' },
  { animal: 'Ninja Cat', viLabel: 'Mèo Ninja', titlePrefix: 'Mèo', furColor: '#6366f1', accentColor: '#c084fc', earStyle: 'pointed' },
  { animal: 'Elephant', viLabel: 'Voi Bền Bỉ', titlePrefix: 'Voi', furColor: '#60a5fa', accentColor: '#dbeafe', earStyle: 'round' },
  { animal: 'Lion', viLabel: 'Sư Tử Vàng', titlePrefix: 'Sư Tử', furColor: '#eab308', accentColor: '#9a3412', earStyle: 'mane' },
  { animal: 'Sheep', viLabel: 'Cừu Tia Chớp', titlePrefix: 'Cừu', furColor: '#e2e8f0', accentColor: '#38bdf8', earStyle: 'round' },
  { animal: 'Squirrel', viLabel: 'Sóc Siêu Tốc', titlePrefix: 'Sóc', furColor: '#c2410c', accentColor: '#fed7aa', earStyle: 'pointed' },
  { animal: 'Rooster', viLabel: 'Gà Turbo', titlePrefix: 'Gà', furColor: '#f8fafc', accentColor: '#dc2626', earStyle: 'beak' },
];

export const VEHICLE_TYPES: VehicleType[] = [
  'Mini Racing Car',
  'Monster Truck',
  'Formula Cartoon',
  'Rocket Car',
  'Off-road Buggy',
];

export const KART_PALETTE: { primary: string; accent: string }[] = [
  { primary: '#ef4444', accent: '#fde047' }, // Racing Red
  { primary: '#2563eb', accent: '#38bdf8' }, // Neon Blue
  { primary: '#22c55e', accent: '#fef08a' }, // Toxic Lime
  { primary: '#f59e0b', accent: '#1e293b' }, // Turbo Gold
  { primary: '#9333ea', accent: '#f472b6' }, // Royal Purple
  { primary: '#06b6d4', accent: '#f8fafc' }, // Cyan Surge
  { primary: '#ec4899', accent: '#fde047' }, // Hot Pink
  { primary: '#ea580c', accent: '#fed7aa' }, // Blaze Orange
  { primary: '#14b8a6', accent: '#0f172a' }, // Teal Viper
  { primary: '#eab308', accent: '#dc2626' }, // Championship Yellow
];

export const VIETNAMESE_DEPARTMENTS = [
  'Kỹ thuật & Công nghệ',
  'Sản xuất Nhà máy A',
  'Sản xuất Nhà máy B',
  'Kinh doanh & Đối tác',
  'Vận hành & Chuỗi cung ứng',
  'Nhân sự & Đào tạo',
  'Tài chính & Kế toán',
  'Kiểm soát Chất lượng (QC)',
];

export function getAnimalPreset(animal: AnimalType): AnimalPreset {
  return ANIMAL_PRESETS.find((a) => a.animal === animal) ?? ANIMAL_PRESETS[0];
}
