import React from 'react';
import type { AnimalType } from '../types';
import { getAnimalPreset } from '../utils/racerPresets';

interface AnimalAvatarProps {
  animal: AnimalType;
  primaryColor?: string;
  size?: number;
}

export const AnimalAvatar: React.FC<AnimalAvatarProps> = ({
  animal,
  primaryColor = '#38bdf8',
  size = 34,
}) => {
  const preset = getAnimalPreset(animal);

  return (
    <div
      className="relative shrink-0 rounded-full flex items-center justify-center overflow-hidden border-2 shadow-sm"
      style={{
        width: size,
        height: size,
        borderColor: primaryColor,
        background: `radial-gradient(circle at 35% 30%, ${preset.furColor}, #1e293b 135%)`,
      }}
      aria-label={preset.viLabel}
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        {/* Ears by animal type */}
        {preset.earStyle === 'rabbit' && (
          <>
            <ellipse cx="14" cy="9" rx="3.4" ry="8" fill={preset.furColor} stroke="#0f172a" strokeWidth="1.2" />
            <ellipse cx="26" cy="9" rx="3.4" ry="8" fill={preset.furColor} stroke="#0f172a" strokeWidth="1.2" />
            <ellipse cx="14" cy="9" rx="1.6" ry="5" fill="#fda4af" />
            <ellipse cx="26" cy="9" rx="1.6" ry="5" fill="#fda4af" />
          </>
        )}
        {preset.earStyle === 'round' && (
          <>
            <circle cx="10" cy="12" r="4.8" fill={preset.accentColor} stroke="#0f172a" strokeWidth="1.2" />
            <circle cx="30" cy="12" r="4.8" fill={preset.accentColor} stroke="#0f172a" strokeWidth="1.2" />
          </>
        )}
        {preset.earStyle === 'pointed' && (
          <>
            <polygon points="8,16 12,6 17,13" fill={preset.furColor} stroke="#0f172a" strokeWidth="1.2" />
            <polygon points="32,16 28,6 23,13" fill={preset.furColor} stroke="#0f172a" strokeWidth="1.2" />
          </>
        )}
        {preset.earStyle === 'mane' && (
          <circle cx="20" cy="22" r="13.5" fill={preset.accentColor} />
        )}
        {preset.earStyle === 'horn' && (
          <>
            <circle cx="13" cy="13" r="3" fill={preset.accentColor} />
            <circle cx="27" cy="13" r="3" fill={preset.accentColor} />
          </>
        )}
        {preset.earStyle === 'beak' && (
          <polygon points="17,7 20,2 23,7" fill={preset.accentColor} />
        )}

        {/* Head */}
        <circle cx="20" cy="22" r="10.5" fill={preset.furColor} stroke="#0f172a" strokeWidth="1.3" />

        {/* Panda eye patches */}
        {animal === 'Panda' && (
          <>
            <ellipse cx="15.5" cy="20.5" rx="3.1" ry="2.5" fill="#1e293b" transform="rotate(-15 15.5 20.5)" />
            <ellipse cx="24.5" cy="20.5" rx="3.1" ry="2.5" fill="#1e293b" transform="rotate(15 24.5 20.5)" />
          </>
        )}

        {/* Ninja headband */}
        {animal === 'Ninja Cat' && (
          <rect x="9.5" y="14.5" width="21" height="3.2" rx="1.5" fill="#ec4899" />
        )}

        {/* Eyes */}
        <circle cx="15.6" cy="20.5" r="1.8" fill={animal === 'Panda' ? '#ffffff' : '#0f172a'} />
        <circle cx="24.4" cy="20.5" r="1.8" fill={animal === 'Panda' ? '#ffffff' : '#0f172a'} />
        <circle cx="16.1" cy="19.9" r="0.6" fill="#ffffff" />
        <circle cx="24.9" cy="19.9" r="0.6" fill="#ffffff" />

        {/* Nose / Beak */}
        {preset.earStyle === 'beak' ? (
          <polygon points="16.5,23.5 23.5,23.5 20,28.5" fill="#f97316" stroke="#0f172a" strokeWidth="1" />
        ) : (
          <ellipse cx="20" cy="24.5" rx="2.4" ry="1.6" fill={preset.accentColor === '#f8fafc' ? '#fb7185' : '#0f172a'} />
        )}
      </svg>
    </div>
  );
};
