import React, { useEffect, useRef } from 'react';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import {
  CAPTION_YELLOW,
  HOT_PINK,
  PALETTES,
  TASCA_GOLD,
  TASCA_NAVY,
  TASCA_NIGHT,
} from '../theme/skins';

export type Mood = 'happy' | 'tired';

// ---------- Plato (Classic) ----------

export const Plato: React.FC<{
  mood?: Mood;
  size?: number;
  inkColor?: string;
  orangeColor?: string;
  blueColor?: string;
  whiteColor?: string;
  className?: string;
}> = ({ mood = 'happy', size = 120, inkColor, orangeColor, blueColor, whiteColor, className = '' }) => {
  const { palette, motion } = useLiftBuddy();
  const ink = inkColor ?? palette.ink;
  const orange = orangeColor ?? palette.orange;
  const blue = blueColor ?? palette.blue;
  const white = whiteColor ?? palette.white;
  const tired = mood === 'tired';
  const cy = tired ? 84 : 80;
  const top = cy - 28;
  const height = Math.round(size * (170 / 160));

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 160 170"
      aria-label={tired ? 'Plato looking tired and sweaty' : 'Plato, the weight-plate mascot'}
      className={`shrink-0 ${motion && !tired ? 'anim-bob' : ''} ${className}`}
    >
      {/* shadow */}
      <ellipse cx="80" cy="161" rx="48" ry="7" fill={ink} opacity="0.14" />

      {/* legs + arms */}
      {tired ? (
        <g stroke={ink} strokeWidth="5" strokeLinecap="round">
          <line x1="60" y1="130" x2="48" y2="158" />
          <line x1="100" y1="130" x2="112" y2="158" />
          <line x1="40" y1="158" x2="54" y2="158" />
          <line x1="106" y1="158" x2="120" y2="158" />
          <line x1="22" y1="96" x2="10" y2="122" />
          <line x1="138" y1="96" x2="150" y2="122" />
        </g>
      ) : (
        <g>
          <g stroke={ink} strokeWidth="5" strokeLinecap="round">
            <line x1="62" y1="128" x2="56" y2="156" />
            <line x1="98" y1="128" x2="104" y2="156" />
            <line x1="48" y1="156" x2="62" y2="156" />
            <line x1="98" y1="156" x2="112" y2="156" />
            <line x1="22" y1="86" x2="6" y2="62" />
            <line x1="138" y1="86" x2="154" y2="62" />
          </g>
          <rect x="0" y="50" width="14" height="22" rx="3" fill={ink} />
          <rect x="146" y="50" width="14" height="22" rx="3" fill={ink} />
        </g>
      )}

      {/* weight plate */}
      <circle cx="80" cy={cy} r="62" fill={orange} stroke={ink} strokeWidth="5" />
      <circle cx="80" cy={cy} r="46" fill="none" stroke={ink} strokeWidth="2.5" opacity="0.32" />

      {/* headband */}
      <path
        d={`M24 ${top} Q80 ${top - 30} 136 ${top} L132 ${top + 12} Q80 ${top - 14} 28 ${top + 12} Z`}
        fill={blue}
        stroke={ink}
        strokeWidth="4"
        strokeLinejoin="round"
      />

      {tired ? (
        <g>
          <path
            d={`M50 ${cy} Q62 ${cy + 8} 74 ${cy} M86 ${cy} Q98 ${cy + 8} 110 ${cy}`}
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d={`M66 ${cy + 30} Q80 ${cy + 20} 94 ${cy + 30}`}
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M140 40 Q146.3 51.7 140 56.2 Q133.7 51.7 140 40 Z"
            fill="#7FC4F5"
            stroke={ink}
            strokeWidth="2.5"
          />
          <path
            d="M150 64 Q154.2 71.8 150 74.8 Q145.8 71.8 150 64 Z"
            fill="#7FC4F5"
            stroke={ink}
            strokeWidth="2.5"
          />
        </g>
      ) : (
        <g>
          {[62, 98].map((x) => (
            <g key={x}>
              <circle cx={x} cy={cy} r="11" fill={white} stroke={ink} strokeWidth="4" />
              <circle cx={x + 3} cy={cy + 1} r="5" fill={ink} />
            </g>
          ))}
          <path
            d={`M64 ${cy + 24} Q80 ${cy + 38} 96 ${cy + 24}`}
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};

// ---------- Swole Mates (Drama) ----------

export const HeartHost: React.FC<{ mood?: Mood; size?: number; className?: string }> = ({
  mood = 'happy',
  size = 110,
  className = '',
}) => {
  const { palette, motion } = useLiftBuddy();
  const ink = palette.ink;
  const body = mood === 'happy' ? HOT_PINK : '#B79DE0';
  const heartD = 'M50 83 C-7 50 23 11 50 39.5 C77 11 107 50 50 83 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-label={
        mood === 'happy'
          ? "The show's host, a smiling heart"
          : "The show's host, a cracked heart, crying a little"
      }
      className={`shrink-0 ${motion && mood === 'happy' ? 'anim-heartbeat' : ''} ${className}`}
    >
      <path d={heartD} fill={body} stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      {mood === 'happy' ? (
        <g>
          <line
            x1="24"
            y1="34"
            x2="30"
            y2="28"
            stroke="#FFFFFF"
            strokeOpacity="0.7"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {[39, 61].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="52.5" rx="5" ry="6.5" fill={ink} />
              <circle cx={x + 1.5} cy="50" r="2.6" fill="#FFFFFF" />
            </g>
          ))}
          <ellipse cx="31.5" cy="62.5" rx="4.5" ry="2.5" fill="#FFB3CF" />
          <ellipse cx="68.5" cy="62.5" rx="4.5" ry="2.5" fill="#FFB3CF" />
          <path
            d="M43 63 Q50 71 57 63"
            fill="none"
            stroke={ink}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g>
          <path
            d="M50 30 L46 42 L53 50 L47 60 L51 70"
            fill="none"
            stroke={ink}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M32 46 L40 50 L32 54 M68 46 L60 50 L68 54"
            fill="none"
            stroke={ink}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M43 68 Q46.5 64 50 68 Q53.5 64 57 68"
            fill="none"
            stroke={ink}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {[35, 65].map((x) => (
            <path
              key={x}
              d={`M${x} 56 Q${x - 4} 63 ${x} 65 Q${x + 4} 63 ${x} 56 Z`}
              fill="#36CFDB"
            />
          ))}
        </g>
      )}
    </svg>
  );
};

export const Caption: React.FC<{
  text: string;
  fontSize?: number;
  fill?: string;
  outline?: string;
  font?: 'jua' | 'blackhan';
  align?: 'left' | 'center';
  className?: string;
}> = ({
  text,
  fontSize = 22,
  fill = CAPTION_YELLOW,
  outline,
  font = 'jua',
  align = 'left',
  className = '',
}) => {
  const { palette } = useLiftBuddy();
  const strokeCol = outline ?? palette.ink;
  const fontClass = font === 'blackhan' ? 'font-blackhan' : 'font-jua';
  // Clean 8-direction outline + hard drop shadow that never smears glyph counters
  const shadow = [
    `-1.5px -1.5px 0 ${strokeCol}`,
    `1.5px -1.5px 0 ${strokeCol}`,
    `-1.5px 1.5px 0 ${strokeCol}`,
    `1.5px 1.5px 0 ${strokeCol}`,
    `0 -1.5px 0 ${strokeCol}`,
    `0 1.5px 0 ${strokeCol}`,
    `-1.5px 0 0 ${strokeCol}`,
    `1.5px 0 0 ${strokeCol}`,
    `0 3.5px 0 ${strokeCol}`,
  ].join(', ');

  return (
    <div
      className={`leading-[1.22] ${
        align === 'center' ? 'text-center w-full' : 'text-left'
      } ${fontClass} ${className}`}
      style={{
        fontSize: `${fontSize}px`,
        color: fill,
        textShadow: shadow,
        textWrap: 'balance',
      }}
    >
      {text}
    </div>
  );
};

export const Sticker: React.FC<{ text: string; fontSize?: number; className?: string }> = ({
  text,
  fontSize = 20,
  className = '',
}) => {
  const { motion } = useLiftBuddy();
  return (
    <div
      className={`inline-block -rotate-3 ${motion ? 'anim-sticker' : ''} ${className}`}
    >
      <Caption text={text} fontSize={fontSize} fill="#FFFFFF" outline={HOT_PINK} font="blackhan" />
    </div>
  );
};

export const RecBadge: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { palette, motion } = useLiftBuddy();
  return (
    <div
      style={{ backgroundColor: `${palette.ink}E6` }}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${className}`}
      aria-label="Recording, interview cam"
    >
      <span
        className={`w-2 h-2 rounded-full bg-[#FF3333] ${motion ? 'anim-rec' : ''}`}
      />
      <span className="font-blackhan text-[12px] text-white tracking-wider">
        REC · INTERVIEW
      </span>
    </div>
  );
};

// ---------- Tasca Musculada ----------

const PX_COLORS: Record<string, string> = {
  k: '#1A1020',
  h: '#3A2418',
  H: '#5A3A26',
  s: '#F2B48A',
  S: '#C98760',
  e: '#1A1020',
  m: '#2A1810',
  w: '#F8F4E8',
  W: '#B9B2A6',
  g: '#783E12',
  G: '#AA601E',
  l: '#F2C230',
  r: '#962828',
  f: '#FFF6D6',
  p: '#2E46B8',
  P: '#172170',
  t: '#8BD3FF',
};

const CHEERS = [
  '..........................',
  '...................kk.....',
  '..................kffk....',
  '..................kggk....',
  '.......kkkkkk.....kGgk....',
  '......khhhhhHk...kGGgk....',
  '.....khhhhhhhHk..klllk....',
  '.....khhhhhhhhk..klllk....',
  '.....ksssssssSk..kGGgk....',
  '....kssekssekSSk.kGGgk....',
  '....kssekssekSSk..kkk.....',
  '....kssssSssssSk.kssk.....',
  '.....kmmmmmmmmk..kssk.....',
  '.....ksmmrrmmSk.kssk......',
  '......ksssssSk..kssk......',
  '.......kkSSkk..kssk.......',
  '.....kkwwwwwwkkkssk.......',
  '....kwwwwwwwwwwkk.........',
  '...kwwwwwwwwwwWWk.........',
  '..kssk.wwwwwwwWWk.........',
  '..kssk.wwwwwwwWWk.........',
  '..kssk.wwwwwwwWWk.........',
  '..kSSkwwwwwwwwWWk.........',
  '...kkkpppppppppPk.........',
  '......kpppppppPPk.........',
  '......kppPk.kppPk.........',
];

const KNACKERED = [
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '.......kkkkkk.............',
  '......khhhhhHk............',
  '.....khhhhhhhHk...t.......',
  '.....khhhhhhhhk..ttt......',
  '.....ksssssssSk...t.......',
  '....kssssssssSSk..........',
  '....ksskkskkSSSk..t.......',
  '....kssssSssssSk..........',
  '.....kmmmmmmmmk...........',
  '.....ksmmmmmmSk...........',
  '......ksrrrrSk............',
  '.......kkSSkk.............',
  '.....kkwwwwwwkk...........',
  '....kwwwwwwwwwWk..........',
  '...kwwwwwwwwwwWWk.........',
  '..kssk.wwwwwwwWWkssk......',
  '..kssk.wwwwwwwWWkssk......',
  '..kssk.wwwwwwwWWkssk..kk..',
  '..kSSkwwwwwwwwWWkSSk.kffk.',
  '...kkkpppppppppPkkk..kGgk.',
  '......kpppppppPPk....klgk.',
  '......kppPk.kppPk....kkkk.',
];

export const Tasqueiro: React.FC<{ mood?: Mood; size?: number; className?: string }> = ({
  mood = 'happy',
  size = 110,
  className = '',
}) => {
  const { motion } = useLiftBuddy();
  const grid = mood === 'happy' ? CHEERS : KNACKERED;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 26 26"
      shapeRendering="crispEdges"
      aria-label={
        mood === 'happy' ? 'Tavern host raising a mini' : 'Tavern host, out of breath'
      }
      className={`shrink-0 ${motion && mood === 'happy' ? 'anim-pixel-bob' : ''} ${className}`}
    >
      {grid.map((row, r) =>
        row.split('').map((ch, c) => {
          const fill = PX_COLORS[ch];
          if (!fill) return null;
          return <rect key={`${r}-${c}`} x={c} y={r} width="1.03" height="1.03" fill={fill} />;
        })
      )}
    </svg>
  );
};

export const TascaDialog: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const { motion } = useLiftBuddy();

  return (
    <div
      style={{
        background: 'linear-gradient(180deg, #253A99 0%, #141E61 100%)',
        border: '2px solid #DDE4FF',
        borderRadius: '6px',
        boxShadow: '0 4px 0 #060A21',
      }}
      className={`relative px-4 py-3 pr-8 ${className}`}
    >
      <p
        className="font-pixel font-medium text-[18px] leading-[1.32] text-white"
        style={{ textShadow: '0 2px 0 #05081E' }}
      >
        {text}
      </p>
      <span
        aria-hidden="true"
        className={`absolute bottom-2 right-2.5 text-[11px] ${motion ? 'anim-rec' : ''}`}
        style={{ color: TASCA_GOLD }}
      >
        ▼
      </span>
    </div>
  );
};

export const Mascot: React.FC<{ mood?: Mood; size?: number; className?: string }> = ({
  mood = 'happy',
  size = 110,
  className = '',
}) => {
  const { isDrama, isTasca } = useLiftBuddy();
  if (isDrama) return <HeartHost mood={mood} size={size} className={className} />;
  if (isTasca) return <Tasqueiro mood={mood} size={size} className={className} />;
  return <Plato mood={mood} size={size} className={className} />;
};

// ---------- Animated Canvas Backgrounds ----------

const PALM_LEAVES = [
  [50, 52, 18, 58, 0, 88, 28, 72, 52, 72],
  [66, 40, 34, 26, 10, 34, 40, 42, 62, 58],
  [96, 40, 128, 28, 150, 40, 122, 44, 102, 58],
  [114, 62, 142, 72, 150, 100, 126, 84, 106, 82],
  [84, 46, 78, 20, 64, 4, 88, 22, 92, 50],
];

function drawPalm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: number,
  degrees: number,
  color: string,
  mirror: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  if (mirror) {
    ctx.translate(75 * k, 0);
    ctx.scale(-k, k);
    ctx.translate(-75, 0);
  } else {
    ctx.scale(k, k);
  }
  ctx.translate(78, 300);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.translate(-78, -300);

  ctx.strokeStyle = color;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(78, 300);
  ctx.bezierCurveTo(74, 230, 66, 160, 82, 80);
  ctx.stroke();

  ctx.fillStyle = color;
  for (const leaf of PALM_LEAVES) {
    ctx.beginPath();
    ctx.moveTo(82, 80);
    ctx.bezierCurveTo(leaf[0], leaf[1], leaf[2], leaf[3], leaf[4], leaf[5]);
    ctx.bezierCurveTo(leaf[6], leaf[7], leaf[8], leaf[9], 82, 80);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.9, cy - s * 0.2, cx - s * 0.9, cy - s * 1.5, cx, cy - s * 0.55);
  ctx.bezierCurveTo(cx + s * 0.9, cy - s * 1.5, cx + s * 1.9, cy - s * 0.2, cx, cy + s * 0.9);
  ctx.closePath();
  ctx.fill();
}

export const IslandBackground: React.FC<{ night?: boolean; className?: string }> = ({
  night = false,
  className = '',
}) => {
  const { motion } = useLiftBuddy();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      if (document.hidden && motion) {
        raf = requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || window.innerWidth;
      const h = rect.height || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const t = motion ? ((now - start) % 18000) / 18000 : 0.3;
      const wave = (cycles: number, off = 0) => Math.sin(2 * Math.PI * (t * cycles + off));
      const horizon = h * 0.7;
      const u = Math.min(w, 600) / 390;

      // Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
      if (night) {
        skyGrad.addColorStop(0, '#3B1F6E');
        skyGrad.addColorStop(0.5, '#7A3B8F');
        skyGrad.addColorStop(1, '#C4577F');
      } else {
        skyGrad.addColorStop(0, '#FFC4D8');
        skyGrad.addColorStop(0.5, '#FFD3B8');
        skyGrad.addColorStop(1, '#FFE6BE');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizon);

      // Sun
      const sunX = w * 0.78;
      const sunY = horizon - 24 * u;
      const r = 64 * u;
      const glow = 0.5 + 0.5 * wave(3);
      const glowR = r * (1.9 + 0.25 * glow);
      const glowGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, glowR);
      glowGrad.addColorStop(0, 'rgba(255, 192, 122, 0.55)');
      glowGrad.addColorStop(1, 'rgba(255, 192, 122, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, glowR, 0, Math.PI * 2);
      ctx.fill();

      const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, r);
      if (night) {
        sunGrad.addColorStop(0, '#FFD6E0');
        sunGrad.addColorStop(0.55, '#FF8FA8');
        sunGrad.addColorStop(1, '#D94F7A');
      } else {
        sunGrad.addColorStop(0, '#FFF7D6');
        sunGrad.addColorStop(0.55, '#FFC56B');
        sunGrad.addColorStop(1, '#FF936B');
      }
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
      ctx.fill();

      // Sea
      const seaGrad = ctx.createLinearGradient(0, horizon, 0, h);
      if (night) {
        seaGrad.addColorStop(0, '#6E8FD6');
        seaGrad.addColorStop(1, '#4E6FB8');
      } else {
        seaGrad.addColorStop(0, '#9AE9EE');
        seaGrad.addColorStop(1, '#58CDDF');
      }
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, horizon, w, h - horizon);

      // Foam
      const len = Math.max(220, w / 4);
      const shift = motion ? t * 3 * len : 0;
      ctx.fillStyle = night ? 'rgba(196, 87, 127, 0.85)' : 'rgba(255, 236, 198, 0.88)';
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 8) {
        ctx.lineTo(x, horizon + 7 * u + 4 * u * Math.sin(2 * Math.PI * ((x + shift) / len)));
      }
      ctx.lineTo(w, horizon);
      ctx.closePath();
      ctx.fill();

      // Wave line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.5 * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, horizon + 36 * u);
      for (let x = 0; x <= w; x += 8) {
        ctx.lineTo(
          x,
          horizon + 36 * u + 3.5 * u * Math.sin(2 * Math.PI * ((x - shift * 0.66) / (len * 1.3)))
        );
      }
      ctx.stroke();

      // Glints
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = 0.4 + 0.4 * wave(4, i * 0.37);
        const gx = ((i * 157 + 30) % Math.max(300, w - 40));
        const gy = horizon + (55 + ((i * 41) % 160)) * u;
        if (gy < h) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
          ctx.lineWidth = 2.5 * u;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + (12 + (i % 3) * 8) * u, gy);
          ctx.stroke();
        }
      }

      // Palms framing the edges
      const palmColor = night ? '#1E0B2E' : 'rgba(74, 28, 74, 0.85)';
      const sway = motion ? 2.4 * wave(2) : 0;
      drawPalm(ctx, -36 * u, horizon - 190 * u, u, sway, palmColor, false);
      drawPalm(ctx, w - 110 * u, horizon - 155 * u, u * 0.85, -sway * 0.8, palmColor, true);

      // Gentle floating hearts
      if (motion) {
        for (let i = 0; i < 6; i++) {
          const p = (t * 1.2 + i / 6) % 1;
          const hx = ((i * 193 + 40) % Math.max(300, w - 40)) + 10 * u * wave(2, i / 6);
          const hy = h + 20 * u - p * (h * 0.95);
          const alpha = (p < 0.12 ? p / 0.12 : p > 0.8 ? (1 - p) / 0.2 : 1) * 0.55;
          const s = (8 + (i % 3) * 4) * u;
          const col = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(255,61,127,${alpha})`;
          drawHeart(ctx, hx, hy, s, col);
        }
      }

      if (motion) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [motion, night]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 w-full h-full pointer-events-none ${className}`}
    />
  );
};

const TILE_PATTERN = [
  'b..x..b',
  '..xxx..',
  '.x.b.x.',
  'xxbbbxx',
  '.x.b.x.',
  '..xxx..',
  'b..x..b',
];

export const TascaBackground: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { motion } = useLiftBuddy();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      if (document.hidden && motion) {
        raf = requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || window.innerWidth;
      const h = rect.height || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const t = motion ? ((now - start) % 9000) / 9000 : 0.25;

      // Night gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, TASCA_NAVY);
      grad.addColorStop(1, TASCA_NIGHT);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Azulejos band
      const bandHeight = 56;
      const tile = 14;
      const px = tile / 7;
      for (let y = 0; y < bandHeight; y += tile) {
        for (let x = 0; x < w; x += tile) {
          ctx.fillStyle = 'rgba(221, 228, 255, 0.08)';
          ctx.fillRect(x, y, tile, tile);
          TILE_PATTERN.forEach((row, r) => {
            for (let c = 0; c < row.length; c++) {
              const ch = row[c];
              if (ch === 'x') {
                ctx.fillStyle = 'rgba(46, 70, 184, 0.45)';
                ctx.fillRect(x + c * px, y + r * px, px, px);
              } else if (ch === 'b') {
                ctx.fillStyle = 'rgba(221, 228, 255, 0.2)';
                ctx.fillRect(x + c * px, y + r * px, px, px);
              }
            }
          });
        }
      }
      const fade = ctx.createLinearGradient(0, 0, 0, bandHeight);
      fade.addColorStop(0, 'rgba(18, 26, 82, 0)');
      fade.addColorStop(1, TASCA_NAVY);
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, bandHeight);

      // String lights
      const y0 = 58;
      const n = Math.max(9, Math.round(w / 55));
      const step = w / n;
      const sag = 10;
      const bulb = 6;
      for (let i = 0; i <= n; i++) {
        const x = i * step;
        const y = y0 + sag * Math.sin((Math.PI * (x % (step * 3))) / (step * 3));
        ctx.fillStyle = '#05081E';
        ctx.fillRect(x, y, step, 2);
        if (i < n) {
          const bx = x + step / 2 - bulb / 2;
          const by =
            y0 + sag * Math.sin((Math.PI * ((x + step / 2) % (step * 3))) / (step * 3)) + 3;
          const rawSin = Math.sin(2 * Math.PI * (t + i * 0.37));
          const glow = 0.55 + 0.45 * Math.min(1, Math.max(-1, rawSin));
          const isPink = i % 3 === 1;
          ctx.fillStyle = isPink
            ? `rgba(255, 138, 152, ${(0.14 * glow).toFixed(2)})`
            : `rgba(255, 213, 74, ${(0.14 * glow).toFixed(2)})`;
          ctx.fillRect(bx - bulb, by - bulb, bulb * 3, bulb * 3);
          ctx.fillStyle = isPink
            ? `rgba(255, 138, 152, ${(0.55 + 0.35 * glow).toFixed(2)})`
            : `rgba(255, 213, 74, ${(0.55 + 0.35 * glow).toFixed(2)})`;
          ctx.fillRect(bx, by, bulb, bulb);
        }
      }

      if (motion) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [motion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 w-full h-full pointer-events-none ${className}`}
    />
  );
};

/** Small preview swatch used on SettingsScreen */
export const SkinPreviewBox: React.FC<{ skinId: 'classic' | 'drama' | 'tasca' }> = ({
  skinId,
}) => {
  const { palette } = useLiftBuddy();
  return (
    <div
      style={{ border: `2px solid ${palette.ink}`, borderRadius: '12px' }}
      className="relative w-full h-[84px] overflow-hidden flex items-center justify-center"
    >
      {skinId === 'classic' && (
        <div
          style={{ backgroundColor: PALETTES.classic.sky }}
          className="w-full h-full flex items-center justify-center"
        >
          <Plato
            mood="happy"
            size={52}
            inkColor={PALETTES.classic.ink}
            orangeColor={PALETTES.classic.orange}
            blueColor={PALETTES.classic.blue}
            whiteColor={PALETTES.classic.white}
          />
        </div>
      )}
      {skinId === 'drama' && (
        <div
          style={{
            background:
              'linear-gradient(180deg, #FFC4D8 0%, #FFE6BE 60%, #9AE9EE 60%, #58CDDF 100%)',
          }}
          className="w-full h-full flex items-center justify-center px-1"
        >
          <Caption text="두근두근 ♥" fontSize={17} outline={PALETTES.drama.ink} align="center" />
        </div>
      )}
      {skinId === 'tasca' && (
        <div
          style={{
            background: `linear-gradient(180deg, ${TASCA_NAVY} 0%, ${TASCA_NIGHT} 100%)`,
          }}
          className="w-full h-full flex items-center justify-center"
        >
          <Tasqueiro mood="happy" size={64} />
        </div>
      )}
    </div>
  );
};
