import type { EnduranceProfile } from '../core/types';

export type SkinId = 'classic' | 'drama' | 'tasca';

export interface SkinMeta {
  id: SkinId;
  label: string;
  blurb: string;
}

export const SKINS: SkinMeta[] = [
  { id: 'classic', label: 'Classic', blurb: 'Plato · comic pastel' },
  { id: 'drama', label: 'Swole Mates', blurb: 'sunset island drama' },
  { id: 'tasca', label: 'Tasca', blurb: '16-bit tavern night' },
];

export interface Palette {
  ink: string;
  muted: string;
  white: string;
  canvas: string;
  grey: string;
  sky: string;
  butter: string;
  pink: string;
  cream: string;
  mint: string;
  lilac: string;
  orange: string;
  orangeDeep: string;
  peach: string;
  lime: string;
  blue: string;
  green: string;
  red: string;
  inputFill: string;
  shadow: string;
  onAccent: string;
  scrim: string;
}

export const PALETTES: Record<SkinId, Palette> = {
  classic: {
    ink: '#141824',
    muted: '#4A5368',
    white: '#FFFFFF',
    canvas: '#D6E7FC',
    grey: '#E6ECF5',
    sky: '#D4E7FC',
    butter: '#FFE066',
    pink: '#FBBAC6',
    cream: '#FBF0CE',
    mint: '#CFF1DC',
    lilac: '#E1D7FC',
    orange: '#FF7F47',
    orangeDeep: '#AD390E',
    peach: '#FFB08A',
    lime: '#C2EC54',
    blue: '#2563EB',
    green: '#1C8248',
    red: '#D93838',
    inputFill: '#FAF5DE',
    shadow: '#141824',
    onAccent: '#141824',
    scrim: '#D6E7FC',
  },
  drama: {
    ink: '#260D2E',
    muted: '#583861',
    white: '#FFFDF9',
    canvas: '#FFE5D9',
    grey: '#F0E3F2',
    sky: '#FFD7C2',
    butter: '#FFE45E',
    pink: '#FFC6DC',
    cream: '#FFF1E4',
    mint: '#CCF3E2',
    lilac: '#EAD9FA',
    orange: '#FF528E',
    orangeDeep: '#B41451',
    peach: '#FFB090',
    lime: '#D0F05C',
    blue: '#168CA8',
    green: '#1A855C',
    red: '#D62F69',
    inputFill: '#FFF4E6',
    shadow: '#260D2E',
    onAccent: '#260D2E',
    scrim: 'rgba(255, 240, 232, 0.64)',
  },
  tasca: {
    ink: '#EEF2FF',
    muted: '#B8C8FF',
    white: '#1D2A73',
    canvas: '#090E2B',
    grey: '#283685',
    sky: '#11194A',
    butter: '#E8B838',
    pink: '#732A52',
    cream: '#101845',
    mint: '#1A5E4B',
    lilac: '#2B3B91',
    orange: '#FFD54A',
    orangeDeep: '#FFD54A',
    peach: '#FFAE78',
    lime: '#5EE09E',
    blue: '#7DA8FF',
    green: '#228752',
    red: '#D94358',
    inputFill: '#0E153B',
    shadow: '#04071A',
    onAccent: '#171104',
    scrim: 'rgba(9, 14, 43, 0.72)',
  },
};

export const CAPTION_YELLOW = '#FFE45E';
export const HOT_PINK = '#FF3D7F';
export const TASCA_NIGHT = '#080C26';
export const TASCA_NAVY = '#121A52';
export const TASCA_GOLD = '#FFD54A';

export function hexLuminance(hex: string): number {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{3,8}$/.test(clean)) return 1;
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const chan = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

/** Accessible foreground color on any fill across all skins (WCAG AA compliant). */
export function contentOn(skin: SkinId, fill: string, fallback?: string): string {
  const pal = PALETTES[skin];
  if (fallback) return fallback;
  const lum = hexLuminance(fill);
  if (skin === 'tasca') {
    return lum > 0.36 ? pal.onAccent : pal.ink;
  }
  return lum < 0.28 ? pal.white : pal.ink;
}

/** Accessible muted secondary text color on any fill. */
export function mutedOn(skin: SkinId, fill: string): string {
  const pal = PALETTES[skin];
  const lum = hexLuminance(fill);
  if (skin === 'tasca') {
    return lum > 0.36 ? '#3D3010' : pal.muted;
  }
  return lum < 0.28 ? '#D6DCE8' : pal.muted;
}

export function skinRadius(skin: SkinId, radiusPx: number): number {
  return skin === 'tasca' ? Math.min(radiusPx, 6) : radiusPx;
}

export function muscleColor(skin: SkinId, muscle: string): string {
  const p = PALETTES[skin];
  const m = muscle.toLowerCase();
  if (m === 'back' || m === 'lats' || m === 'lower back') return skin === 'tasca' ? '#3654B3' : '#BDE0FD';
  if (m === 'chest') return p.pink;
  if (
    m === 'legs' ||
    m === 'quads' ||
    m === 'hamstrings' ||
    m === 'glutes' ||
    m === 'calves' ||
    m.startsWith('calves')
  ) {
    return p.butter;
  }
  if (m === 'shoulders' || m === 'rear delts' || m === 'side delts' || m === 'upper traps') {
    return skin === 'tasca' ? '#4C3D99' : '#D9CCFC';
  }
  if (m === 'arms' || m === 'biceps' || m === 'triceps' || m === 'forearms') return p.lime;
  if (m === 'core' || m === 'abs') return p.peach;
  return p.grey;
}

export function enduranceLabel(profile: EnduranceProfile): string {
  switch (profile) {
    case 'low_rep':
      return 'Low-rep · fast-twitch';
    case 'balanced':
      return 'Balanced';
    case 'high_rep':
      return 'High-rep · endurance';
  }
}

export function enduranceColor(skin: SkinId, profile: EnduranceProfile): string {
  const p = PALETTES[skin];
  switch (profile) {
    case 'low_rep':
      return p.pink;
    case 'balanced':
      return p.butter;
    case 'high_rep':
      return p.lime;
  }
}

function pick<T>(skin: SkinId, classic: T, drama: T, tasca: T): T {
  return skin === 'classic' ? classic : skin === 'drama' ? drama : tasca;
}

export function voiceFor(skin: SkinId) {
  return {
    coach: pick(skin, 'Plato', 'Coach', 'O Tasqueiro'),
    coachPicks: pick(skin, 'PLATO PICKS', 'COACH PICK', 'ESCOLHA DA CASA'),
    decidedTitle: pick(skin, 'What Plato decided', 'Who chose whom 💘', 'O que a casa decidiu'),
    workoutDone: (n: number) =>
      pick(
        skin,
        `Workout done! ${n} exercises crushed. Plato is proud. Tap to close.`,
        `That's a wrap on tonight's episode! ${n} dates, zero regrets. Tap to close.`,
        `ISSO É QUE É! ${n} exercícios despachados. A próxima mini é por conta da casa. Toca para fechar.`
      ),
    noPlan: () =>
      pick(
        skin,
        "Hi! I'm Plato. Let's make a plan.",
        'Welcome to the island! First, make a plan.',
        'Bem-vindo à tasca! Primeiro, faz um plano.'
      ),
    doneToday: (letter: string) =>
      pick(
        skin,
        `Done for today! Up next: ${letter}. Or go again, I won't stop you.`,
        `Tonight's episode is over. Next week on… Plan ${letter} ♥`,
        `Hoje já está, amigo. A seguir: ${letter}. Senta-te, bebe uma água.`
      ),
    alternative: (name: string) =>
      pick(
        skin,
        `${name} version today. Making do, like a champ.`,
        `Surprise date location tonight: ${name}.`,
        `Hoje é à moda de ${name}. Desenrasca-te!`
      ),
    tonight: (letter: string, name: string) =>
      pick(
        skin,
        `Tonight's date is… Plan ${letter}: ${name} ♥`,
        `Tonight's date is… Plan ${letter}: ${name} ♥`,
        `Hoje há Plano ${letter}: ${name}. BORA!`
      ),
    adviceOneMore: pick(skin, 'One more?', 'One more set…?', 'MAIS UMA, CARALHO!'),
    adviceStop: pick(skin, 'Fine to stop here', "It's okay to walk away", 'Chega, amigo. Já está.'),
    adviceComplete: pick(skin, 'All sets done', 'A perfect match!', 'ISSO É QUE É! 🍺'),
    sfxOneMore: pick(skin, '두근두근', '두근두근', '30, CARALHO!'),
    sfxStop: pick(skin, '헉…', '헉…', 'ufa…'),
    sfxComplete: pick(skin, '대박!', '대박!', 'SAÚDE!'),
    roughHeadline: (exercise: string, offDay: boolean) => {
      if (skin === 'tasca' && offDay) return 'Dia mau na tasca. Acontece.';
      if (skin === 'tasca') return `O ${exercise} deu-te uma coça.`;
      if (skin === 'drama' && offDay) return 'Bad day on the island. It happens.';
      if (skin === 'drama') return `${exercise} sent you a late-night text 💌`;
      if (offDay) return 'Rough day noted. It happens.';
      return 'Oof. That one fought back.';
    },
    nextTimePrompt: pick(skin, 'So next time we…', 'Your reply…', 'Então para a próxima…'),
    deloadCta: (deload: boolean) => {
      if (skin === 'tasca') return deload ? 'OK, ALIVIA LÁ O PESO' : 'OK, VOLTAMOS A TENTAR';
      if (skin === 'drama') return deload ? "OKAY, LET'S TAKE IT SLOW 💌" : 'ONE MORE CHANCE 💌';
      return deload ? 'OK, DELOAD ME' : 'OK, AGAIN NEXT TIME';
    },
  };
}

const SKIN_STORAGE_KEY = 'liftbuddy_skin';
const MOTION_STORAGE_KEY = 'liftbuddy_motion';

export function loadStoredSkin(): SkinId {
  try {
    const v = localStorage.getItem(SKIN_STORAGE_KEY);
    if (v === 'classic' || v === 'drama' || v === 'tasca') return v;
  } catch {
    // ignore
  }
  return 'classic';
}

export function persistSkin(skin: SkinId) {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, skin);
  } catch {
    // ignore
  }
}

export function loadStoredMotion(): boolean {
  try {
    const v = localStorage.getItem(MOTION_STORAGE_KEY);
    if (v === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

export function persistMotion(on: boolean) {
  try {
    localStorage.setItem(MOTION_STORAGE_KEY, String(on));
  } catch {
    // ignore
  }
}

export function applySkinCssVars(skin: SkinId) {
  const p = PALETTES[skin];
  const root = document.documentElement;
  root.setAttribute('data-skin', skin);
  root.style.setProperty('--lb-ink', p.ink);
  root.style.setProperty('--lb-muted', p.muted);
  root.style.setProperty('--lb-white', p.white);
  root.style.setProperty('--lb-canvas', p.canvas);
  root.style.setProperty('--lb-grey', p.grey);
  root.style.setProperty('--lb-sky', p.sky);
  root.style.setProperty('--lb-butter', p.butter);
  root.style.setProperty('--lb-pink', p.pink);
  root.style.setProperty('--lb-cream', p.cream);
  root.style.setProperty('--lb-mint', p.mint);
  root.style.setProperty('--lb-lilac', p.lilac);
  root.style.setProperty('--lb-orange', p.orange);
  root.style.setProperty('--lb-orange-deep', p.orangeDeep);
  root.style.setProperty('--lb-peach', p.peach);
  root.style.setProperty('--lb-lime', p.lime);
  root.style.setProperty('--lb-blue', p.blue);
  root.style.setProperty('--lb-green', p.green);
  root.style.setProperty('--lb-red', p.red);
  root.style.setProperty('--lb-input-fill', p.inputFill);
  root.style.setProperty('--lb-shadow', p.shadow);
  root.style.setProperty('--lb-on-accent', p.onAccent);
  const titleFont =
    skin === 'drama'
      ? '"Jua", "Fredoka", system-ui, sans-serif'
      : skin === 'tasca'
        ? '"PixelifySans", "JetBrains Mono", monospace'
        : '"Fredoka", "DM Sans", system-ui, sans-serif';
  root.style.setProperty('--lb-font-title', titleFont);
}
