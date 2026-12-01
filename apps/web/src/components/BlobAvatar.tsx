import type { AvatarId } from '@ramean/shared';

interface BlobAvatarProps {
  avatar: AvatarId;
  size?: number;
  className?: string;
}

export function BlobAvatar({ avatar, size = 48, className = '' }: BlobAvatarProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {avatar === 'ceria' && (
        <>
          <path
            d="M32 5C14 5 6 19 6 35C6 50 18 58 32 58C48 58 58 48 58 34C58 17 46 5 32 5Z"
            fill="#FF6B4A"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <ellipse cx="23" cy="28" rx="3.5" ry="4.5" fill="#111111" />
          <ellipse cx="41" cy="28" rx="3.5" ry="4.5" fill="#111111" />
          <path
            d="M22 38C24 44 40 44 42 38"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <ellipse cx="16" cy="34" rx="3.2" ry="1.8" fill="#FFD23F" />
          <ellipse cx="48" cy="34" rx="3.2" ry="1.8" fill="#FFD23F" />
        </>
      )}

      {avatar === 'centil' && (
        <>
          <path
            d="M30 6C16 6 8 20 8 36C8 52 20 58 34 58C48 58 56 46 56 32C56 18 44 6 30 6Z"
            fill="#FFD23F"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <path
            d="M19 28L27 28"
            stroke="#111111"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="41" cy="27" r="4" fill="#111111" />
          <path
            d="M25 40C28 45 36 45 39 40"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </>
      )}

      {avatar === 'kaget' && (
        <>
          <path
            d="M32 5C14 5 7 19 7 35C7 51 21 59 33 59C49 59 57 47 57 33C57 15 47 5 32 5Z"
            fill="#4CC9F0"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <circle cx="23" cy="25" r="4.5" fill="#111111" />
          <circle cx="41" cy="25" r="4.5" fill="#111111" />
          <circle cx="24.5" cy="23.5" r="1.5" fill="#FFFFFF" />
          <circle cx="42.5" cy="23.5" r="1.5" fill="#FFFFFF" />
          <ellipse cx="32" cy="41" rx="5" ry="7" fill="#111111" />
        </>
      )}

      {avatar === 'melet' && (
        <>
          <path
            d="M33 5C17 5 8 18 8 33C8 49 19 57 32 57C47 57 56 48 56 31C56 16 45 5 33 5Z"
            fill="#A7E957"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <path
            d="M19 25L27 28"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M45 25L37 28"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M24 36C27 42 37 42 40 36"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M30 40C30 46 35 48 37 44C39 41 35 40 30 40Z"
            fill="#FF6B4A"
            stroke="#111111"
            strokeWidth="2.2"
          />
        </>
      )}

      {avatar === 'kalem' && (
        <>
          <path
            d="M32 6C15 6 6 21 6 36C6 51 17 58 32 58C47 58 58 49 58 35C58 17 48 6 32 6Z"
            fill="#B388FF"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <rect x="14" y="23" width="15" height="10" rx="2.5" fill="#111111" />
          <rect x="35" y="23" width="15" height="10" rx="2.5" fill="#111111" />
          <rect x="29" y="26" width="6" height="3" fill="#111111" />
          <path
            d="M26 43C30 46 34 46 38 43"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </>
      )}

      {avatar === 'malu' && (
        <>
          <path
            d="M31 7C16 7 8 21 8 36C8 51 19 57 32 57C45 57 56 49 56 34C56 17 46 7 31 7Z"
            fill="#FF80AB"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <circle cx="23" cy="27" r="3.5" fill="#111111" />
          <circle cx="41" cy="27" r="3.5" fill="#111111" />
          <ellipse cx="16" cy="34" rx="4" ry="2.2" fill="#D81B60" />
          <ellipse cx="48" cy="34" rx="4" ry="2.2" fill="#D81B60" />
          <path
            d="M28 38C30 41 34 41 36 38"
            stroke="#111111"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </>
      )}

      {avatar === 'ambis' && (
        <>
          <path
            d="M22 12L28 4L34 11L42 5L40 14"
            fill="#FF453A"
            stroke="#111111"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M32 9C16 9 8 22 8 36C8 50 18 57 32 57C46 57 56 49 56 36C56 20 46 9 32 9Z"
            fill="#FF453A"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <path
            d="M19 26L27 29"
            stroke="#111111"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M45 26L37 29"
            stroke="#111111"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M24 42C28 38 36 38 40 42"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </>
      )}

      {avatar === 'hype' && (
        <>
          <path
            d="M33 6C15 6 7 20 7 36C7 52 19 58 33 58C48 58 57 48 57 34C57 16 47 6 33 6Z"
            fill="#2EC4B6"
            stroke="#111111"
            strokeWidth="3.5"
          />
          <path
            d="M23 22L25 27L30 27L26 30L27 35L23 32L19 35L20 30L16 27L21 27Z"
            fill="#111111"
          />
          <path
            d="M41 22L43 27L48 27L44 30L45 35L41 32L37 35L38 30L34 27L39 27Z"
            fill="#111111"
          />
          <path
            d="M24 41C26 48 38 48 40 41"
            stroke="#111111"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
