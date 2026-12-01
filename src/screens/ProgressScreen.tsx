import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { fmtKg } from '../core/engine';
import type { DecisionEntry, E1rmPoint } from '../core/types';
import {
  ChunkyField,
  Pill,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, muscleColor, mutedOn, skinRadius } from '../theme/skins';

function fmtSets(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(1).replace(/0+$/, '').replace(/\.$/, '');
}

export const ProgressScreen: React.FC<{
  onVolume: () => void;
}> = ({ onVolume }) => {
  const {
    palette,
    voice,
    paintsBackground,
    totals,
    decisions,
    exercises,
    statsExerciseId,
    e1rm,
    selectStatsExercise,
  } = useLiftBuddy();

  const seenNames = Array.from(new Set(decisions.map((d) => d.exercise_name)));
  const withHistory = seenNames
    .map((name) => exercises.find((e) => e.name === name))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const selected = exercises.find((e) => e.id === statsExerciseId);

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.cream } : undefined}
      className="flex-1 overflow-y-auto px-4 md:px-6 pt-4 pb-6 space-y-4 anim-enter lb-textured-canvas"
    >
      <div className="space-y-1">
        <div className="text-[12px] font-bold tracking-wide" style={{ color: palette.muted }}>
          Last 8 sessions
        </div>
        <h1 className="font-title font-bold text-[30px] leading-tight">
          {totals.sessions > 0 ? 'Look at you go.' : 'Nothing logged yet.'}
        </h1>
      </div>

      {withHistory.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {withHistory.map((e) => (
            <ToggleChip
              key={e.id}
              selected={e.id === statsExerciseId}
              onClick={() => selectStatsExercise(e.id)}
            >
              {e.name}
            </ToggleChip>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
          {selected && e1rm.length > 0 && <E1rmCard name={selected.name} points={e1rm} />}

          <div className="grid grid-cols-3 gap-2.5">
            <StatCard value={String(totals.sessions)} label="logged" color={palette.sky} />
            <StatCard value={String(totals.increases)} label="weight ups" color={palette.lime} />
            <StatCard value={String(totals.deloads)} label="deloads" color={palette.pink} />
          </div>

          <BodyweightCard />
        </div>

        <div className="space-y-4">
          <SetsPerMuscleCard onVolume={onVolume} />

          {decisions.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="font-title font-bold text-[20px]">{voice.decidedTitle}</h2>
              <div className="space-y-2">
                {decisions.map((d, i) => (
                  <DecisionRow key={`${d.exercise_name}-${d.date}-${i}`} d={d} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const E1rmCard: React.FC<{ name: string; points: E1rmPoint[] }> = ({ name, points }) => {
  const { skin, palette } = useLiftBuddy();
  const first = points[0].e1rm_kg;
  const last = points[points.length - 1].e1rm_kg;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;
  const lo = Math.min(...points.map((p) => p.e1rm_kg)) * 0.95;
  const hi = Math.max(...points.map((p) => p.e1rm_kg));

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
      className="p-4 space-y-2.5"
    >
      <div className="flex items-center gap-2">
        <span className="font-bold text-[15px] flex-1 truncate">{name} · est. 1RM</span>
        {points.length > 1 && (
          <Pill color={change >= 0 ? palette.lime : palette.peach}>
            {change >= 0 ? '+' : ''}
            {Math.round(change)}%
          </Pill>
        )}
      </div>
      <div className="font-numbers text-[30px] leading-tight font-bold">{fmtKg(last)} kg</div>
      <div className="flex items-end gap-2 h-[108px] pt-2">
        {points.map((p, i) => {
          const frac = hi > lo ? (p.e1rm_kg - lo) / (hi - lo) : 1;
          const pct = Math.max(15, Math.round(frac * 100));
          const isLast = i === points.length - 1;
          return (
            <div
              key={i}
              title={`${fmtKg(p.e1rm_kg)} kg`}
              style={{
                height: `${pct}%`,
                backgroundColor: isLast ? palette.orange : palette.lime,
                border: `2px solid ${palette.ink}`,
                borderRadius: `${skinRadius(skin, 8)}px`,
                boxShadow: `0 2px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, 0.4)`,
              }}
              className="flex-1 transition-[height] duration-200"
            />
          );
        })}
      </div>
    </div>
  );
};

const StatCard: React.FC<{ value: string; label: string; color: string }> = ({
  value,
  label,
  color,
}) => {
  const { skin, palette } = useLiftBuddy();
  return (
    <div style={outlinedStyle(skin, palette, color, { radius: 16 })} className="p-3">
      <div className="font-numbers text-[24px] font-bold leading-tight">{value}</div>
      <div
        className="text-[12px] font-semibold leading-tight mt-0.5"
        style={{ color: mutedOn(skin, color) }}
      >
        {label}
      </div>
    </div>
  );
};

const DecisionRow: React.FC<{ d: DecisionEntry }> = ({ d }) => {
  const { skin, palette } = useLiftBuddy();
  const sym =
    d.kind === 'increase' ? '↑' : d.kind === 'hold' ? '=' : d.kind === 'retry' ? '↻' : '↓';
  const color =
    d.kind === 'increase'
      ? palette.lime
      : d.kind === 'hold'
        ? palette.grey
        : d.kind === 'retry'
          ? palette.butter
          : palette.peach;
  return (
    <div
      style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
      className="px-3.5 py-2.5 flex items-center gap-3"
    >
      <span
        style={{
          backgroundColor: color,
          color: contentOn(skin, color),
          border: `2px solid ${palette.ink}`,
          boxShadow: `0 2px 0 ${palette.shadow}`,
        }}
        className="w-[34px] h-[34px] rounded-full shrink-0 flex items-center justify-center font-bold text-[15px]"
      >
        {sym}
      </span>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[14px] leading-snug truncate">{d.exercise_name}</div>
        <div
          className="text-[12px] line-clamp-2 mt-0.5"
          style={{ color: mutedOn(skin, palette.white) }}
        >
          {d.reason}
        </div>
      </div>
      <span className="font-numbers text-[12px] font-semibold shrink-0">
        {d.from_kg !== d.to_kg ? `${fmtKg(d.from_kg)}→${fmtKg(d.to_kg)}` : `${fmtKg(d.from_kg)} kg`}
      </span>
    </div>
  );
};

const SetsPerMuscleCard: React.FC<{ onVolume: () => void }> = ({ onVolume }) => {
  const { skin, palette, weeklySets } = useLiftBuddy();
  const [picked, setPicked] = useState(0);
  if (weeklySets.length === 0) return null;

  const week = weeklySets[picked] ?? weeklySets[0];
  const prev = weeklySets[picked + 1];
  const max = Math.max(
    1,
    ...weeklySets.flatMap((w) => w.muscles.map((m) => m.sets))
  );

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
      className="p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <h3 className="font-title font-bold text-[19px] flex-1">Sets per muscle</h3>
        <Pill color={palette.lime} onClick={onVolume}>
          Plan & optimize ✦
        </Pill>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {weeklySets.slice(0, 4).map((_, i) => {
          const label = i === 0 ? 'This week' : i === 1 ? 'Last week' : `${i} weeks ago`;
          return (
            <ToggleChip key={i} selected={i === picked} onClick={() => setPicked(i)}>
              {label}
            </ToggleChip>
          );
        })}
      </div>

      {week.muscles.length === 0 ? (
        <p className="text-[14px]" style={{ color: mutedOn(skin, palette.white) }}>
          No sets logged this week yet.
        </p>
      ) : (
        <div className="space-y-2">
          {week.muscles.map((m) => {
            const before = prev?.muscles.find((x) => x.muscle === m.muscle)?.sets ?? 0;
            const widthPct = Math.min(100, Math.max(5, (m.sets / max) * 100));
            return (
              <div key={m.muscle} className="flex items-center gap-2.5">
                <span className="text-[12px] font-bold w-[92px] truncate">{m.muscle}</span>
                <div className="flex-1 h-[16px]">
                  <div
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: muscleColor(skin, m.muscle),
                      border: `2px solid ${palette.ink}`,
                      boxShadow: `0 1.5px 0 ${palette.shadow}`,
                    }}
                    className="h-full rounded-[6px] transition-[width] duration-200"
                  />
                </div>
                <span className="font-numbers text-[13px] font-semibold w-9 text-right">
                  {fmtSets(m.sets)}
                </span>
                <span
                  className="font-numbers text-[11px] w-11 text-right"
                  style={{ color: mutedOn(skin, palette.white) }}
                >
                  {prev ? `${m.sets >= before ? '▲' : '▼'}${fmtSets(before)}` : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[12px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
        Main muscle = 1 set, helpers = ½ (fractional counting, Pelland et al. 2024). Right column: the week before.
      </p>
    </div>
  );
};

const BodyweightCard: React.FC = () => {
  const { skin, palette, bodyweights, logBodyweight, deleteBodyweight } = useLiftBuddy();
  const [input, setInput] = useState('');
  const pts = bodyweights;
  const change = pts.length > 1 ? pts[pts.length - 1].kg - pts[0].kg : 0;

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
      className="p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <h3 className="font-title font-bold text-[19px] flex-1">Bodyweight</h3>
        {pts.length > 1 && (
          <span
            className="text-[12px] font-numbers font-bold"
            style={{ color: mutedOn(skin, palette.white) }}
          >
            {change >= 0 ? '+' : ''}
            {change.toFixed(1)} kg
          </span>
        )}
      </div>

      {pts.length > 0 && (
        <div className="font-numbers text-[30px] leading-tight font-bold">
          {fmtKg(pts[pts.length - 1].kg)} kg
        </div>
      )}

      {pts.length > 1 && <BodyweightSvg points={pts} />}

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <ChunkyField
            value={input}
            onChange={(v) => setInput(v.slice(0, 6))}
            label="Today (kg)"
            placeholder="81.4"
            inputMode="decimal"
          />
        </div>
        <div className="pb-0.5">
          <Pill
            color={palette.orange}
            onClick={() => {
              logBodyweight(input);
              setInput('');
            }}
          >
            Save
          </Pill>
        </div>
      </div>

      {pts
        .slice(-3)
        .reverse()
        .map((b) => (
          <div key={b.date} className="flex items-center gap-2 pt-0.5">
            <span
              className="font-numbers text-[13px] flex-1"
              style={{ color: mutedOn(skin, palette.white) }}
            >
              {b.date}
            </span>
            <span className="font-numbers text-[13px] font-semibold">{fmtKg(b.kg)} kg</span>
            <button
              type="button"
              aria-label={`Delete ${b.date}`}
              onClick={() => deleteBodyweight(b.date)}
              className="p-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
    </div>
  );
};

const BodyweightSvg: React.FC<{ points: { date: string; kg: number }[] }> = ({ points }) => {
  const { palette } = useLiftBuddy();
  const w = 320;
  const h = 100;
  const pad = 10;
  const lo = Math.min(...points.map((p) => p.kg)) - 0.5;
  const hi = Math.max(...points.map((p) => p.kg)) + 0.5;
  const stepX = (w - pad * 2) / (points.length - 1);
  const y = (kg: number) => h - pad - ((kg - lo) / (hi - lo)) * (h - pad * 2);

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${pad + i * stepX} ${y(p.kg)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[100px]">
      <path d={pathD} fill="none" stroke={palette.ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle
          key={p.date}
          cx={pad + i * stepX}
          cy={y(p.kg)}
          r="5"
          fill={i === points.length - 1 ? palette.orange : palette.lime}
          stroke={palette.ink}
          strokeWidth="2"
        />
      ))}
    </svg>
  );
};
