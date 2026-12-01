import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { defaultIncrement, fmtKg, loadLabel } from '../core/engine';
import {
  LOAD_KINDS,
  type Exercise,
  type Focus,
  type LoadKind,
  type Movement,
} from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  RoundButton,
  SectionTitle,
  ToggleChip,
  chunkyStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { mutedOn } from '../theme/skins';

const MUSCLES = [
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves (Gastrocnemius)',
  'Calves (Soleus)',
  'Lats',
  'Chest',
  'Biceps',
  'Triceps',
  'Rear Delts',
  'Side Delts',
  'Upper Traps',
  'Lower Back',
  'Abs',
  'Forearms',
];

const SHARE_STEPS = [0.5, 0.25, 0.75, 1];

function shareLabel(x: number): string {
  if (x === 1) return '1';
  if (x === 0.5) return '½';
  if (x === 0.25) return '¼';
  if (x === 0.75) return '¾';
  return fmtKg(x);
}

function parseKg(s: string): number | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export const ExerciseEditScreen: React.FC<{
  id: string;
  onDone: (savedId?: string) => void;
}> = ({ id, onDone }) => {
  const { skin, palette, voice, paintsBackground, exercises, saveExercise } = useLiftBuddy();
  const existing = exercises.find((e) => e.id === id);

  const start: Exercise = existing ?? {
    id: '',
    name: '',
    muscle: 'Quads',
    secondary: [],
    shares: [],
    load: 'machine',
    focus: 'growth',
    tags: [],
    instructions: [],
    mistakes: [],
  };

  const [name, setName] = useState(start.name);
  const [muscle, setMuscle] = useState(start.muscle);
  const [secondary, setSecondary] = useState<string[]>(start.secondary);
  const [shares, setShares] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const m of start.secondary) {
      map[m] = start.shares.find((s) => s.muscle === m)?.share ?? 0.5;
    }
    return map;
  });
  const [load, setLoad] = useState<LoadKind>(start.load);
  const [focus, setFocus] = useState<Focus>(start.focus);
  const [movement, setMovement] = useState<Movement | undefined>(start.movement);
  const [step, setStep] = useState(start.increment_kg !== undefined ? fmtKg(start.increment_kg) : '');
  const [min, setMin] = useState(start.min_kg !== undefined ? fmtKg(start.min_kg) : '');
  const [max, setMax] = useState(start.max_kg !== undefined ? fmtKg(start.max_kg) : '');
  const [tags, setTags] = useState(start.tags.join(', '));
  const [video, setVideo] = useState(start.video_url ?? '');
  const [howTo, setHowTo] = useState(start.instructions.join('\n'));
  const [donts, setDonts] = useState(start.mistakes.join('\n'));

  const parsedStep = parseKg(step);
  const stepKg = parsedStep && parsedStep > 0 ? parsedStep : defaultIncrement(load);
  const minKg = parseKg(min);
  const maxKg = parseKg(max);

  let problem: string | null = null;
  if (!name.trim()) problem = 'Give it a name';
  else if (step.trim() && (parsedStep === undefined || parsedStep <= 0 || parsedStep > 50))
    problem = 'Weight step must be between 0 and 50 kg';
  else if (min.trim() && minKg === undefined) problem = "Lightest weight isn't a number";
  else if (max.trim() && maxKg === undefined) problem = "Heaviest weight isn't a number";
  else if (minKg !== undefined && maxKg !== undefined && minKg > maxKg)
    problem = 'Lightest is above heaviest';
  else if (video.trim() && !video.trim().startsWith('http'))
    problem = 'Video link must start with https://';

  const muscleOptions = Array.from(new Set([...MUSCLES, muscle]));
  const secondaryOptions = Array.from(new Set([...MUSCLES, ...secondary])).filter(
    (m) => m !== muscle
  );

  const loPreview = Math.max(0, minKg ?? 0);
  const firstThree = [0, 1, 2]
    .map((i) => loPreview + i * stepKg)
    .filter((v) => maxKg === undefined || v <= maxKg + 0.001);
  const shownPreview = firstThree.map(fmtKg).join(', ');
  const tailPreview =
    maxKg === undefined
      ? ' … no upper limit'
      : firstThree.length > 0 && firstThree[firstThree.length - 1] < maxKg - 0.001
        ? ` … ${fmtKg(maxKg)} kg`
        : ' kg';

  const handleSave = () => {
    const cleanLines = (t: string) =>
      t
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
    const filteredSec = secondary.filter((m) => m !== muscle);
    const saved = saveExercise({
      ...start,
      name: name.trim(),
      muscle,
      secondary: filteredSec,
      shares: filteredSec
        .map((m) =>
          shares[m] !== undefined && shares[m] !== 0.5 ? { muscle: m, share: shares[m] } : null
        )
        .filter((x): x is { muscle: string; share: number } => x !== null),
      load,
      focus,
      movement,
      increment_kg: parsedStep,
      min_kg: minKg,
      max_kg: maxKg,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      video_url: video.trim() || undefined,
      instructions: cleanLines(howTo),
      mistakes: cleanLines(donts),
    });
    if (saved) onDone(saved.id);
  };

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.lilac } : undefined}
      className="flex-1 flex flex-col min-h-0 anim-enter lb-textured-canvas"
    >
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <RoundButton ariaLabel="Back without saving" onClick={() => onDone(undefined)} size={42}>
              <ArrowLeft className="w-5 h-5" />
            </RoundButton>
            <h1 className="font-title font-bold text-[28px] leading-tight">
              {existing ? 'Edit exercise' : 'New exercise'}
            </h1>
          </div>

          <ChunkyField
            value={name}
            onChange={(v) => setName(v.slice(0, 60))}
            label="Name"
            placeholder="Hack squat"
          />

          <div className="space-y-2">
            <SectionTitle>Main muscle</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {muscleOptions.map((m) => (
                <ToggleChip key={m} selected={m === muscle} onClick={() => setMuscle(m)}>
                  {m}
                </ToggleChip>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <SectionTitle>Also works</SectionTitle>
            <p className="text-[12px]" style={{ color: palette.muted }}>
              Each set counts 1 for the main muscle and ½ for these (Pelland et al., 2024). Tap a chip to cycle its share.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {secondaryOptions.map((m) => {
                const on = secondary.includes(m);
                return (
                  <ToggleChip
                    key={m}
                    selected={on}
                    onClick={() => {
                      if (!on) {
                        setSecondary([...secondary, m]);
                        setShares({ ...shares, [m]: 0.5 });
                      } else {
                        const cur = shares[m] ?? 0.5;
                        const idx = SHARE_STEPS.indexOf(cur);
                        if (idx === SHARE_STEPS.length - 1) {
                          setSecondary(secondary.filter((x) => x !== m));
                          const nextShares = { ...shares };
                          delete nextShares[m];
                          setShares(nextShares);
                        } else {
                          setShares({ ...shares, [m]: SHARE_STEPS[Math.max(0, idx + 1)] });
                        }
                      }
                    }}
                  >
                    {on ? `${m} · ${shareLabel(shares[m] ?? 0.5)}` : m}
                  </ToggleChip>
                );
              })}
            </div>
            <p className="text-[13px] font-semibold">
              Per set: {muscle} 1
              {secondary
                .filter((m) => m !== muscle)
                .map((m) => ` · ${m} ${shareLabel(shares[m] ?? 0.5)}`)
                .join('')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <SectionTitle>Goal</SectionTitle>
              <div className="flex gap-1.5">
                <ToggleChip selected={focus === 'growth'} onClick={() => setFocus('growth')}>
                  Growth
                </ToggleChip>
                <ToggleChip selected={focus === 'strength'} onClick={() => setFocus('strength')}>
                  Strength
                </ToggleChip>
              </div>
              <p className="text-[12px] leading-relaxed" style={{ color: palette.muted }}>
                {focus === 'growth'
                  ? `Reps → sets → weight. ${voice.coach} adds sets while your reps hold up.`
                  : 'Reps → weight. Goes heavier as soon as planned sets hit the top of the range.'}
              </p>
            </div>

            <div className="space-y-2">
              <SectionTitle>Movement</SectionTitle>
              <div className="flex gap-1.5 flex-wrap">
                <ToggleChip selected={movement === undefined} onClick={() => setMovement(undefined)}>
                  Auto
                </ToggleChip>
                <ToggleChip selected={movement === 'compound'} onClick={() => setMovement('compound')}>
                  Compound
                </ToggleChip>
                <ToggleChip selected={movement === 'isolation'} onClick={() => setMovement('isolation')}>
                  Isolation
                </ToggleChip>
              </div>
              <p className="text-[12px] leading-relaxed" style={{ color: palette.muted }}>
                Isolation exercises get the myo-reps option. Big compound lifts stay straight sets.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <SectionTitle>Equipment</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {LOAD_KINDS.map((k) => (
                <ToggleChip key={k} selected={k === load} onClick={() => setLoad(k)}>
                  {loadLabel(k)}
                </ToggleChip>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <SectionTitle>Weights this machine can do</SectionTitle>
            <ChunkyField
              value={step}
              onChange={setStep}
              label="Weight step (kg)"
              placeholder={`${fmtKg(defaultIncrement(load))} (default for ${loadLabel(load).toLowerCase()})`}
              inputMode="decimal"
            />
            <div className="flex gap-2.5">
              <ChunkyField
                value={min}
                onChange={setMin}
                label="Lightest (kg)"
                placeholder="e.g. 5"
                inputMode="decimal"
              />
              <ChunkyField
                value={max}
                onChange={setMax}
                label="Heaviest (kg)"
                placeholder="e.g. 120"
                inputMode="decimal"
              />
            </div>
            <div
              style={chunkyStyle(skin, palette, palette.white, { radius: 14, shadow: 2 })}
              className="p-3 text-[13px] font-medium"
            >
              <span style={{ color: mutedOn(skin, palette.white) }}>{voice.coach} will pick from: </span>
              <span className="font-numbers font-bold">
                {shownPreview}
                {tailPreview}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <ChunkyField
              value={tags}
              onChange={setTags}
              label="Setup notes (comma separated)"
              placeholder="Wide bar, Seat pin 4"
            />
            <ChunkyField
              value={video}
              onChange={setVideo}
              label="Video link (optional)"
              placeholder="https://youtube.com/watch?v=…"
              type="url"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <ChunkyField
              value={howTo}
              onChange={setHowTo}
              label="How to do it (one step per line)"
              multiline
            />
            <ChunkyField
              value={donts}
              onChange={setDonts}
              label="Don't (one per line)"
              multiline
            />
          </div>
        </div>
      </div>

      <div
        style={{ backgroundColor: palette.white, borderTop: `2.5px solid ${palette.ink}` }}
        className="px-4 md:px-6 py-3 shrink-0"
      >
        <div className="max-w-3xl mx-auto space-y-1.5">
          {problem && (
            <p className="text-[13px] font-bold" style={{ color: palette.orangeDeep }}>
              {problem}
            </p>
          )}
          <ChunkyButton enabled={!problem} onClick={handleSave} className="w-full">
            Save exercise
          </ChunkyButton>
        </div>
      </div>
    </div>
  );
};
