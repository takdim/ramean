import { useState } from 'react';

interface GamePreviewThumbProps {
  gameId: string;
  title: string;
  badge?: string;
  accentColor?: string;
  compact?: boolean;
}

export function getGamePreviewSrc(gameId: string): string {
  return `/previews/${gameId}.jpg`;
}

export function GamePreviewThumb({
  gameId,
  title,
  badge,
  accentColor = '#FFD23F',
  compact = false,
}: GamePreviewThumbProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative w-full overflow-hidden border-[2.5px] border-ink bg-[#151828] select-none ${
        compact ? 'aspect-[16/9] rounded-xl' : 'aspect-[16/9] rounded-2xl shadow-brutal-xs'
      }`}
    >
      {!failed ? (
        <img
          src={getGamePreviewSrc(gameId)}
          alt={`Preview gameplay ${title}`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover block transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-4 text-center"
          style={{
            background: `linear-gradient(135deg, ${accentColor} 0%, #FFFDF5 100%)`,
          }}
        >
          <span className="font-display text-2xl text-ink">{title}</span>
          {badge && (
            <span className="brutal-pill bg-white text-ink px-2.5 py-0.5 text-xs mt-1">
              {badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
