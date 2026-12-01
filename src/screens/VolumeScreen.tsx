import React, { useEffect, useState } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { fmtKg } from '../core/engine';
import type {
  PlannedVolume,
  SetChange,
  VolumeOptimization,
  VolumeSuggestion,
} from '../core/types';
import {
  ChunkyButton,
  Pill,
  RoundButton,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, mutedOn } from '../theme/skins';

function fmtSets(v: number): string {
  return fmtKg(v);
}

function setsLabel(sets: number, max?: number): string {
  return max && max > sets ? `${sets}–${max}` : `${sets}`;
}

export const VolumeScreen: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => {
  const {
    skin,
    palette,
    paintsBackground,
    plannedVolume,
    optimization,
    declined,
    optimizing,
    refreshPlannedVolume,
    startOptimize,
    toggleSuggestion,
    cancelOptimize,
    applyOptimize,
  } = useLiftBuddy();
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    refreshPlannedVolume();
  }, [refreshPlannedVolume]);

  const opt = optimization;
  const afterMap = new Map(opt?.after.map((v) => [v.muscle, v]) ?? []);
  const rows = opt?.before ?? plannedVolume;

  const grouped = new Map<string, PlannedVolume[]>();
  for (const r of rows) {
    const arr = grouped.get(r.group) ?? [];
    arr.push(r);
    grouped.set(r.group, arr);
  }

  const declinedList = Array.from(declined);

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.cream } : undefined}
      className="flex-1 flex flex-col min-h-0 anim-enter lb-textured-canvas"
    >
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pt-4 pb-6 space-y-4">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <RoundButton ariaLabel="Back" onClick={onBack} size={42}>
              <ArrowLeft className="w-5 h-5" />
            </RoundButton>
            <h1 className="font-title font-bold text-[28px] leading-tight flex-1">
              Muscle volume
            </h1>
            <RoundButton
              ariaLabel={showInfo ? 'Hide how this works' : 'How this works'}
              onClick={() => setShowInfo((s) => !s)}
              size={40}
            >
              <Info className="w-4 h-4" />
            </RoundButton>
          </div>

          {showInfo && <InfoCard />}

          {!opt ? (
            <div
              style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
              className="px-4 py-3 flex items-center gap-3"
            >
              <span className="font-bold text-[15px] flex-1">
                {rows.filter((r) => r.status === 'ok').length} of {rows.length} muscles in range
              </span>
              <ChunkyButton
                enabled={!optimizing && rows.length > 0}
                height={44}
                fontSize={15}
                onClick={startOptimize}
              >
                {optimizing ? 'Thinking…' : '✦ Optimize'}
              </ChunkyButton>
            </div>
          ) : (
            <div className="space-y-3">
              <PreviewHeader opt={opt} />
              {opt.changes.length > 0 && (
                <div className="space-y-2">
                  <h2 className="font-title font-bold text-[20px] pt-1">Set changes</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {opt.changes.map((c) => (
                      <ChangeRow key={`${c.plan_id}:${c.exercise_id}`} change={c} />
                    ))}
                  </div>
                </div>
              )}
              {(opt.suggestions.length > 0 || declinedList.length > 0) && (
                <div className="space-y-2">
                  <h2 className="font-title font-bold text-[20px] pt-1">Suggestions</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {opt.suggestions.map((s) => (
                      <SuggestionRow
                        key={s.id}
                        suggestion={s}
                        on={!declined.has(s.id)}
                        onToggle={() => toggleSuggestion(s.id)}
                      />
                    ))}
                    {declinedList.map((id) => (
                      <DeclinedRow key={id} id={id} onToggle={() => toggleSuggestion(id)} />
                    ))}
                  </div>
                </div>
              )}
              <h2 className="font-title font-bold text-[20px] pt-1">Weekly sets after</h2>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {Array.from(grouped.entries()).map(([group, muscles]) => (
              <div key={group} className="space-y-2">
                <h3 className="font-bold text-[15px]">{group}</h3>
                {muscles.map((v) => (
                  <VolumeRow key={v.muscle} v={v} after={afterMap.get(v.muscle)} />
                ))}
              </div>
            ))}
          </div>

          {opt && opt.not_measured.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="font-bold text-[15px]">Not measured by your plans</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {opt.not_measured.map((name) => (
                  <div
                    key={name}
                    style={outlinedStyle(skin, palette, palette.white)}
                    className="p-3 text-[14px]"
                  >
                    {name}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {opt && (
        <div
          style={{ backgroundColor: palette.white, borderTop: `2.5px solid ${palette.ink}` }}
          className="px-4 md:px-6 py-3 shrink-0"
        >
          <div className="max-w-4xl mx-auto flex gap-2.5">
            <ChunkyButton
              color={palette.white}
              onClick={cancelOptimize}
              className="flex-1"
              height={48}
            >
              Cancel
            </ChunkyButton>
            <ChunkyButton
              enabled={
                opt.changes.length > 0 || opt.suggestions.some((s) => Boolean(s.exercise_id))
              }
              onClick={applyOptimize}
              className="flex-[1.4]"
              height={48}
            >
              Apply
            </ChunkyButton>
          </div>
        </div>
      )}
    </div>
  );
};

const InfoCard: React.FC = () => {
  const { skin, palette } = useLiftBuddy();
  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 16, shadow: 3 })}
      className="p-4 space-y-2 text-[14px] leading-relaxed"
    >
      <div className="font-bold text-[15px]">How this works</div>
      <p style={{ color: mutedOn(skin, palette.white) }}>
        Planned sets per week from your plans, your rotation and workouts per week. A set counts 1 for the main muscle and ½ for helpers (fractional counting, Pelland et al. 2024). The extra sets the growth rules add when your reps hold up come on top.
      </p>
      <p style={{ color: mutedOn(skin, palette.white) }}>
        Target: 10–20 sets a week for most muscles, aiming at 12 (lower for upper traps, lower back and abs, which get lots of indirect work). No workout gives one muscle more than about 11 sets: beyond that, extra sets in the same session add little (Remmert, Pelland et al. 2025).
      </p>
      <p style={{ color: mutedOn(skin, palette.white) }}>
        Optimize moves sets where they&apos;re needed and adjusts the weight to match: more sets, a little lighter; fewer, a little heavier. Your rep ranges stay the same, since heavy and light ranges grow muscle about equally when sets are taken close to failure.
      </p>
    </div>
  );
};

const PreviewHeader: React.FC<{ opt: VolumeOptimization }> = ({ opt }) => {
  const { skin, palette } = useLiftBuddy();
  const okBefore = opt.before.filter((v) => v.status === 'ok').length;
  const okAfter = opt.after.filter((v) => v.status === 'ok').length;
  const adds = opt.suggestions.filter((s) => Boolean(s.exercise_id)).length;
  return (
    <div
      style={chunkyStyle(skin, palette, palette.lime, { radius: 16, shadow: 3 })}
      className="p-4 space-y-1"
    >
      <div className="text-[12px] font-bold" style={{ color: mutedOn(skin, palette.lime) }}>
        Preview · nothing saved yet
      </div>
      <div className="font-title font-bold text-[20px]">
        {okBefore} → {okAfter} of {opt.after.length} muscles in range
      </div>
      <div className="text-[14px]">
        {opt.changes.length} set change{opt.changes.length === 1 ? '' : 's'}
        {adds > 0 ? ` · ${adds} exercise${adds === 1 ? '' : 's'} to add` : ''}
      </div>
    </div>
  );
};

const ChangeRow: React.FC<{ change: SetChange }> = ({ change }) => {
  const { skin, palette } = useLiftBuddy();
  const setsFrom = setsLabel(change.sets_from, change.sets_max_from);
  const setsTo = setsLabel(change.sets_to, change.sets_max_to);
  const weight =
    change.weight_to !== change.weight_from
      ? `${fmtKg(change.weight_from)} → ${fmtKg(change.weight_to)} kg`
      : `${fmtKg(change.weight_from)} kg`;
  return (
    <div
      style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
      className="p-3.5 space-y-1"
    >
      <div className="flex items-center gap-2">
        <Pill>{change.plan_letter}</Pill>
        <span className="font-bold text-[15px] flex-1 truncate">
          {change.exercise_name}
        </span>
      </div>
      <div className="font-numbers text-[14px] font-semibold">
        {setsFrom} → {setsTo} sets · {weight}
      </div>
      <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
        {change.reason}
      </p>
    </div>
  );
};

const SuggestionRow: React.FC<{
  suggestion: VolumeSuggestion;
  on: boolean;
  onToggle: () => void;
}> = ({ suggestion, on, onToggle }) => {
  const { skin, palette } = useLiftBuddy();
  const actionable = Boolean(suggestion.exercise_id);
  const bg = actionable ? palette.white : palette.butter;
  const style = outlinedStyle(skin, palette, bg, {
    radius: 16,
  });

  if (!actionable) {
    return (
      <div style={style} className="p-3.5">
        <div className="font-bold text-[15px]">{suggestion.muscle}</div>
        <p className="text-[12px]" style={{ color: mutedOn(skin, bg) }}>
          {suggestion.reason}
        </p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      style={style}
      className="w-full p-3.5 flex items-center gap-2.5 text-left cursor-pointer"
    >
      <input
        type="checkbox"
        checked={on}
        readOnly
        className="w-4 h-4 accent-current pointer-events-none"
      />
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[15px]">
          {suggestion.exercise_name} · plan {suggestion.plan_letter} · {suggestion.sets} sets
        </div>
        <p className="text-[12px]" style={{ color: mutedOn(skin, bg) }}>
          {suggestion.reason}
        </p>
      </div>
    </button>
  );
};

const DeclinedRow: React.FC<{ id: string; onToggle: () => void }> = ({ id, onToggle }) => {
  const { skin, palette } = useLiftBuddy();
  const raw = id.replace(/^add:/, '').split(':')[0].replace(/-/g, ' ');
  const name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : id;
  return (
    <button
      type="button"
      onClick={onToggle}
      style={{
        ...outlinedStyle(skin, palette, palette.white, { radius: 16 }),
        opacity: 0.72,
      }}
      className="w-full p-3.5 flex items-center gap-2.5 text-left cursor-pointer"
    >
      <input type="checkbox" checked={false} readOnly className="w-4 h-4 pointer-events-none" />
      <span className="text-[14px]">{name} (left out)</span>
    </button>
  );
};

const VolumeRow: React.FC<{ v: PlannedVolume; after?: PlannedVolume }> = ({ v, after }) => {
  const { skin, palette } = useLiftBuddy();
  const fill =
    v.status === 'low' ? palette.peach : v.status === 'ok' ? palette.lime : palette.orange;
  const scale = Math.max(24, v.sets, after?.sets ?? 0);
  const pct = (s: number) => Math.min(100, Math.max(0, (s / scale) * 100));

  return (
    <div
      style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
      className="px-3.5 py-2.5 space-y-1.5"
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold text-[14px] flex-1">{v.muscle}</span>
        <span className="font-numbers text-[14px] font-semibold" style={{ color: contentOn(skin, palette.white) }}>
          {fmtSets(v.sets)} sets
        </span>
        {after && Math.abs(after.sets - v.sets) > 0.01 && (
          <span className="font-numbers font-bold text-[14px]">→ {fmtSets(after.sets)}</span>
        )}
      </div>
      <div
        style={{
          backgroundColor: palette.grey,
          border: `2px solid ${palette.ink}`,
          boxShadow: `0 1.5px 0 ${palette.shadow}`,
        }}
        className="relative w-full h-3.5 rounded-full overflow-hidden"
      >
        <div
          style={{
            left: `${pct(v.min)}%`,
            width: `${pct(v.max) - pct(v.min)}%`,
            backgroundColor: palette.lime,
            opacity: 0.35,
          }}
          className="absolute top-0 bottom-0"
        />
        <div
          style={{
            width: `${Math.max(5, pct(v.sets))}%`,
            backgroundColor: fill,
          }}
          className="relative h-full rounded-full transition-[width] duration-200"
        />
        <div
          style={{
            left: `${pct(v.target)}%`,
            backgroundColor: palette.ink,
          }}
          className="absolute top-0 bottom-0 w-0.5"
        />
        {after && Math.abs(after.sets - v.sets) > 0.01 && (
          <div
            style={{
              left: `${pct(after.sets)}%`,
              backgroundColor: palette.ink,
            }}
            className="absolute top-0 bottom-0 w-[3px]"
          />
        )}
      </div>
      {v.max_session > 11.01 && (
        <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
          One workout gives this muscle {fmtSets(v.max_session)} sets; past ~11 in a session adds little.
        </p>
      )}
    </div>
  );
};
