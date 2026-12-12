import {
  hasMazeWall,
  type BombColor,
  type MazeBlueprint,
  type MazeCoord,
  type SymbolId,
} from '@games-mabar/jinak-bom/modules';

/**
 * 21 distinct vector glyphs designed specifically for verbal description
 * ("kayak keris bengkok", "mata dalam segitiga", "garpu tiga", "jam pasir").
 * Intentionally rendered WITHOUT text labels on the Technician's bomb panel!
 */
export function SymbolGlyph({
  id,
  size = 42,
  className = '',
}: {
  id: SymbolId;
  size?: number;
  className?: string;
}) {
  const stroke = 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {id === 'keris' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 6 C29 12 19 17 25 23 C30 28 19 33 24 38" />
          <path d="M16 37 L32 37" />
          <path d="M24 38 L24 44" />
          <circle cx="24" cy="43" r="2" fill={stroke} />
        </g>
      )}
      {id === 'mata' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="24,7 42,39 6,39" />
          <path d="M15 29 Q24 21 33 29 Q24 36 15 29 Z" />
          <circle cx="24" cy="29" r="3" fill={stroke} />
        </g>
      )}
      {id === 'sabit' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M31 9 A16 16 0 1 0 31 39 A11.5 11.5 0 1 1 31 9 Z" />
          <circle cx="34" cy="24" r="2.6" fill={stroke} />
        </g>
      )}
      {id === 'gerhana' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="14" />
          <circle cx="24" cy="24" r="7" fill={stroke} />
          <path d="M6 24 L10 24 M38 24 L42 24 M24 6 L24 10 M24 38 L24 42" />
        </g>
      )}
      {id === 'spiral' && (
        <path
          d="M24 24 C24 20 29 20 29 24 C29 30 18 30 18 23 C18 14 35 14 35 24 C35 36 12 37 12 23 C12 11 26 7 37 12"
          stroke={stroke}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      {id === 'jangkar' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="11" r="4" />
          <path d="M24 15 L24 40" />
          <path d="M15 22 L33 22" />
          <path d="M10 30 C11 38 18 41 24 41 C30 41 37 38 38 30" />
          <path d="M8 32 L10 29 L13 32 M35 32 L38 29 L40 32" />
        </g>
      )}
      {id === 'trisula' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 8 L24 42" />
          <path d="M12 13 L12 22 C12 27 17 29 24 29 C31 29 36 27 36 22 L36 13" />
          <path d="M20 12 L24 7 L28 12 M9 16 L12 11 L15 16 M33 16 L36 11 L39 16" />
        </g>
      )}
      {id === 'candi' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 40 L9 24 L15 24 L15 16 L19 16 L19 9 L21 9 L21 40" />
          <path d="M39 40 L39 24 L33 24 L33 16 L29 16 L29 9 L27 9 L27 40" />
          <path d="M6 40 L42 40" />
        </g>
      )}
      {id === 'topeng' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 12 Q24 6 38 12 L36 30 Q24 42 12 30 Z" />
          <path d="M16 20 L21 22 L16 24 M32 20 L27 22 L32 24" />
          <path d="M18 32 Q24 28 30 32" />
        </g>
      )}
      {id === 'petir' && (
        <polygon
          points="27,6 12,26 23,26 19,42 36,21 25,21"
          stroke={stroke}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}
      {id === 'bintang6' && (
        <g stroke={stroke} strokeWidth="3" strokeLinejoin="round">
          <polygon points="24,7 39,33 9,33" />
          <polygon points="24,41 9,15 39,15" />
        </g>
      )}
      {id === 'kunci' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="17" r="8" />
          <circle cx="16" cy="17" r="2.5" fill={stroke} />
          <path d="M22 23 L39 40 M32 33 L37 28 M36 37 L41 32" />
        </g>
      )}
      {id === 'mahkota' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 36 L10 16 L18 25 L24 12 L30 25 L38 16 L40 36 Z" />
          <path d="M8 40 L40 40" />
          <circle cx="24" cy="9" r="2" fill={stroke} />
        </g>
      )}
      {id === 'padi' && (
        <g stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 41 C24 28 24 16 24 8" />
          <path d="M24 15 C18 14 14 11 13 8 M24 15 C30 14 34 11 35 8" />
          <path d="M24 23 C17 22 13 19 11 15 M24 23 C31 22 35 19 37 15" />
          <path d="M24 31 C17 30 13 27 11 23 M24 31 C31 30 35 27 37 23" />
        </g>
      )}
      {id === 'perisai' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 7 L38 12 L36 27 C34 34 29 38 24 41 C19 38 14 34 12 27 L10 12 Z" />
          <path d="M24 13 L24 34 M16 22 L32 22" />
        </g>
      )}
      {id === 'jaring' && (
        <g stroke={stroke} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="15" />
          <circle cx="24" cy="24" r="8" />
          <path d="M24 7 L24 41 M7 24 L41 24 M12 12 L36 36 M36 12 L12 36" />
        </g>
      )}
      {id === 'tetes' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 7 C33 18 37 24 37 30 A13 13 0 0 1 11 30 C11 24 15 18 24 7 Z" />
          <path d="M24 21 C28 26 29 29 29 32 A5 5 0 0 1 19 32 C19 29 20 26 24 21 Z" />
        </g>
      )}
      {id === 'awan' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 32 H35 A7 7 0 0 0 36 18 A10 10 0 0 0 17 15 A8 8 0 0 0 14 32 Z" />
          <path d="M16 37 L14 41 M24 37 L22 41 M32 37 L30 41" />
        </g>
      )}
      {id === 'sayap' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 14 Q18 16 24 26 Q30 16 40 14" />
          <path d="M10 22 Q19 23 24 32 Q29 23 38 22" />
          <path d="M14 30 Q20 31 24 38 Q28 31 34 30" />
          <circle cx="24" cy="14" r="3.5" />
        </g>
      )}
      {id === 'pasir' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 8 H36 M12 40 H36" />
          <path d="M15 8 L15 14 L24 24 L15 34 L15 40" />
          <path d="M33 8 L33 14 L24 24 L33 34 L33 40" />
          <path d="M20 36 L24 32 L28 36 Z" fill={stroke} />
        </g>
      )}
      {id === 'timbangan' && (
        <g stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 9 L24 39 M14 39 L34 39" />
          <path d="M10 16 L38 16" />
          <path d="M10 16 L6 27 L14 27 Z" />
          <path d="M38 16 L34 27 L42 27 Z" />
        </g>
      )}
    </svg>
  );
}

/**
 * Renders a 6×6 Maze either as:
 * - Expert Blueprint (`showWalls = true`): full walls + green beacon rings + coordinates A-F / 1-6
 * - Technician Radar (`showWalls = false`): dark sonar phosphor screen with beacons, white player dot, red triangle target
 */
export function MazeSvg({
  blueprint,
  markers,
  playerPos,
  goalPos,
  showWalls,
  compact = false,
}: {
  blueprint?: MazeBlueprint;
  markers: [MazeCoord, MazeCoord];
  playerPos?: MazeCoord;
  goalPos?: MazeCoord;
  showWalls: boolean;
  compact?: boolean;
}) {
  const cell = compact ? 22 : 34;
  const pad = compact ? 14 : 22;
  const gridSize = cell * 6;
  const total = gridSize + pad * 2;
  const cols = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="w-full h-auto max-w-[260px] mx-auto block select-none"
      role="img"
      aria-label={blueprint ? blueprint.name : 'Radar Labirin Gelap'}
    >
      {/* Background */}
      <rect
        x={0}
        y={0}
        width={total}
        height={total}
        rx={12}
        fill={showWalls ? '#FFFDF5' : '#0B1A14'}
        stroke="#1C1B29"
        strokeWidth={3}
      />

      {/* Coordinate labels */}
      {cols.map((letter, idx) => (
        <text
          key={letter}
          x={pad + idx * cell + cell / 2}
          y={pad - 5}
          textAnchor="middle"
          fontSize={compact ? 8 : 10}
          fontWeight="900"
          fill={showWalls ? '#475569' : '#4ADE80'}
        >
          {letter}
        </text>
      ))}
      {[1, 2, 3, 4, 5, 6].map((num, idx) => (
        <text
          key={num}
          x={pad - 6}
          y={pad + idx * cell + cell / 2 + 3.5}
          textAnchor="end"
          fontSize={compact ? 8 : 10}
          fontWeight="900"
          fill={showWalls ? '#475569' : '#4ADE80'}
        >
          {num}
        </text>
      ))}

      {/* Subtle grid dots */}
      {Array.from({ length: 6 }, (_, y) =>
        Array.from({ length: 6 }, (_, x) => (
          <circle
            key={`${x}-${y}`}
            cx={pad + x * cell + cell / 2}
            cy={pad + y * cell + cell / 2}
            r={compact ? 1.5 : 2.3}
            fill={showWalls ? '#CBD5E1' : '#1E4633'}
          />
        )),
      )}

      {/* Outer maze frame */}
      <rect
        x={pad}
        y={pad}
        width={gridSize}
        height={gridSize}
        fill="none"
        stroke={showWalls ? '#1C1B29' : '#22C55E'}
        strokeWidth={showWalls ? 3 : 2}
      />

      {/* Internal Walls (EXPERT MANUAL ONLY!) */}
      {showWalls &&
        blueprint &&
        Array.from({ length: 6 }, (_, y) =>
          Array.from({ length: 6 }, (_, x) => (
            <g key={`w-${x}-${y}`}>
              {x < 5 && hasMazeWall(blueprint, x, y, 'right') && (
                <line
                  x1={pad + (x + 1) * cell}
                  y1={pad + y * cell}
                  x2={pad + (x + 1) * cell}
                  y2={pad + (y + 1) * cell}
                  stroke="#1C1B29"
                  strokeWidth={compact ? 2.6 : 3.4}
                  strokeLinecap="round"
                />
              )}
              {y < 5 && hasMazeWall(blueprint, x, y, 'down') && (
                <line
                  x1={pad + x * cell}
                  y1={pad + (y + 1) * cell}
                  x2={pad + (x + 1) * cell}
                  y2={pad + (y + 1) * cell}
                  stroke="#1C1B29"
                  strokeWidth={compact ? 2.6 : 3.4}
                  strokeLinecap="round"
                />
              )}
            </g>
          )),
        )}

      {/* Two green beacon marker rings */}
      {markers.map((m, idx) => (
        <circle
          key={idx}
          cx={pad + m.x * cell + cell / 2}
          cy={pad + m.y * cell + cell / 2}
          r={cell * 0.37}
          fill="none"
          stroke="#22C55E"
          strokeWidth={compact ? 2.4 : 3.2}
        />
      ))}

      {/* Red Goal Triangle (Technician radar) */}
      {goalPos && (
        <polygon
          points={`${pad + goalPos.x * cell + cell / 2},${pad + goalPos.y * cell + cell * 0.18} ${
            pad + goalPos.x * cell + cell * 0.82
          },${pad + goalPos.y * cell + cell * 0.8} ${pad + goalPos.x * cell + cell * 0.18},${
            pad + goalPos.y * cell + cell * 0.8
          }`}
          fill="#FF4D4D"
          stroke="#FFF"
          strokeWidth={1.5}
        />
      )}

      {/* White Glowing Player Dot (Technician radar) */}
      {playerPos && (
        <g>
          <circle
            cx={pad + playerPos.x * cell + cell / 2}
            cy={pad + playerPos.y * cell + cell / 2}
            r={cell * 0.28}
            fill="#FFFFFF"
            stroke="#38BDF8"
            strokeWidth={2}
          />
          <circle
            cx={pad + playerPos.x * cell + cell / 2}
            cy={pad + playerPos.y * cell + cell / 2}
            r={cell * 0.11}
            fill="#0EA5E9"
          />
        </g>
      )}
    </svg>
  );
}

const WIRE_HEX: Record<BombColor, { main: string; shine: string; dark: string; label: string }> = {
  merah: { main: '#EF4444', shine: '#FCA5A5', dark: '#991B1B', label: 'MERAH' },
  biru: { main: '#3B82F6', shine: '#93C5FD', dark: '#1E3A8A', label: 'BIRU' },
  kuning: { main: '#FACC15', shine: '#FEF08A', dark: '#A16207', label: 'KUNING' },
  hijau: { main: '#22C55E', shine: '#86EFAC', dark: '#166534', label: 'HIJAU' },
  putih: { main: '#F8FAFC', shine: '#FFFFFF', dark: '#64748B', label: 'PUTIH' },
};

/**
 * Realistic curved copper-terminal wire row for Kabel Berwarna.
 */
export function WireRowSvg({
  color,
  index,
  isCut,
}: {
  color: BombColor;
  index: number;
  isCut: boolean;
}) {
  const palette = WIRE_HEX[color];
  const bend = index % 2 === 0 ? -5 : 5;

  return (
    <svg viewBox="0 0 280 34" className="w-full h-8 block overflow-visible" aria-hidden="true">
      {/* Left & Right Brass Sockets */}
      <rect x="2" y="7" width="16" height="20" rx="4" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />
      <rect x="262" y="7" width="16" height="20" rx="4" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />
      <circle cx="10" cy="17" r="3" fill="#CBD5E1" />
      <circle cx="270" cy="17" r="3" fill="#CBD5E1" />

      {isCut ? (
        <>
          {/* Left severed stub */}
          <path
            d={`M18 17 Q68 ${17 + bend} 112 ${17 - bend}`}
            stroke="#0F172A"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M18 17 Q68 ${17 + bend} 112 ${17 - bend}`}
            stroke={palette.main}
            strokeWidth="7.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.65"
          />
          {/* Exposed copper strands */}
          <path d={`M112 ${17 - bend} L123 ${14 - bend} M112 ${17 - bend} L121 ${20 - bend}`} stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
          {/* Right severed stub */}
          <path
            d={`M168 ${17 + bend} Q212 ${17 - bend} 262 17`}
            stroke="#0F172A"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M168 ${17 + bend} Q212 ${17 - bend} 262 17`}
            stroke={palette.main}
            strokeWidth="7.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.65"
          />
          <path d={`M168 ${17 + bend} L157 ${14 + bend} M168 ${17 + bend} L159 ${21 + bend}`} stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
          <text
            x="140"
            y="21"
            textAnchor="middle"
            fontSize="10"
            fontWeight="900"
            fill="#FDE047"
          >
            ✂️ PUTUS
          </text>
        </>
      ) : (
        <>
          {/* Outer ink outline */}
          <path
            d={`M18 17 Q140 ${17 + bend * 1.6} 262 17`}
            stroke="#0F172A"
            strokeWidth="14"
            strokeLinecap="round"
            fill="none"
          />
          {/* Insulated wire body */}
          <path
            d={`M18 17 Q140 ${17 + bend * 1.6} 262 17`}
            stroke={palette.main}
            strokeWidth="9.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Specular glossy cable highlight */}
          <path
            d={`M24 14.5 Q140 ${14.5 + bend * 1.6} 256 14.5`}
            stroke={palette.shine}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
          {/* Crisp color label pill in center for colorblind safety */}
          <rect
            x="108"
            y="8"
            width="64"
            height="18"
            rx="9"
            fill="#0F172A"
            fillOpacity="0.82"
            stroke={palette.shine}
            strokeWidth="1.2"
          />
          <text
            x="140"
            y="20.5"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="900"
            fill="#FFFFFF"
            letterSpacing="0.8"
          >
            {palette.label}
          </text>
        </>
      )}
    </svg>
  );
}
