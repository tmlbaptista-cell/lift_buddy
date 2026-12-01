import React, { useState } from 'react';
import { Play, Plus } from 'lucide-react';
import { limitsLabel, loadLabel } from '../core/engine';
import {
  ChunkyField,
  RoundButton,
  ToggleChip,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, enduranceColor, muscleColor, mutedOn, skinRadius } from '../theme/skins';

export const LibraryScreen: React.FC<{
  onOpen: (id: string) => void;
  onAdd: () => void;
}> = ({ onOpen, onAdd }) => {
  const { skin, palette, paintsBackground, exercises } = useLiftBuddy();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('All');

  const muscles = ['All', ...Array.from(new Set(exercises.map((e) => e.muscle))).sort()];
  const shown = exercises.filter((e) => {
    const matchesMuscle = muscle === 'All' || e.muscle === muscle;
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || e.name.toLowerCase().includes(q);
    return matchesMuscle && matchesQuery;
  });

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.mint } : undefined}
      className="flex-1 flex flex-col px-4 md:px-6 pt-4 pb-2 gap-3.5 min-h-0 anim-enter lb-textured-canvas"
    >
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-title font-bold text-[30px] leading-tight">The Moves</h1>
          <p className="text-[13px]" style={{ color: palette.muted }}>
            {shown.length} of {exercises.length} exercises
          </p>
        </div>
        <RoundButton ariaLabel="Add exercise" onClick={onAdd} color={palette.orange} size={44}>
          <Plus className="w-5 h-5" />
        </RoundButton>
      </div>

      <div className="flex flex-col md:flex-row md:items-end gap-3 shrink-0">
        <div className="md:w-72 shrink-0">
          <ChunkyField
            value={query}
            onChange={setQuery}
            label="Search"
            placeholder={`Search ${exercises.length} exercises…`}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar flex-1">
          {muscles.map((m) => (
            <ToggleChip key={m} selected={m === muscle} onClick={() => setMuscle(m)}>
              {m}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-4 min-h-0">
        {shown.length === 0 ? (
          <div
            style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
            className="p-5 text-center text-[14px]"
          >
            No exercises match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {shown.map((e) => {
              const badgeBg = muscleColor(skin, e.muscle);
              const calBg = e.calibration
                ? enduranceColor(skin, e.calibration.muscle_endurance_profile)
                : undefined;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onOpen(e.id)}
                  style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
                  className="w-full px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <div
                    style={{
                      backgroundColor: badgeBg,
                      color: contentOn(skin, badgeBg),
                      border: `2.5px solid ${palette.ink}`,
                      borderRadius: `${skinRadius(skin, 12)}px`,
                      boxShadow: `0 2.5px 0 ${palette.shadow}`,
                      textShadow: '0 1px 0 rgba(255, 255, 255, 0.35)',
                    }}
                    className="w-[42px] h-[42px] shrink-0 flex items-center justify-center font-title font-bold text-[18px]"
                  >
                    {e.name.slice(0, 1)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-[15px] leading-snug truncate">{e.name}</div>
                    <div
                      className="text-[12px] truncate mt-0.5"
                      style={{ color: mutedOn(skin, palette.white) }}
                    >
                      {e.muscle} · {loadLabel(e.load)} · {limitsLabel(e)}
                    </div>
                  </div>
                  {e.calibration && calBg && (
                    <span
                      style={{
                        backgroundColor: calBg,
                        color: contentOn(skin, calBg),
                        border: `2px solid ${palette.ink}`,
                        borderRadius: `${skinRadius(skin, 999)}px`,
                        boxShadow: `0 1.5px 0 ${palette.shadow}`,
                      }}
                      className="px-2.5 py-0.5 text-[12px] font-numbers font-bold whitespace-nowrap shrink-0"
                    >
                      {e.calibration.custom_rep_range.min_reps}–
                      {e.calibration.custom_rep_range.max_reps}
                    </span>
                  )}
                  {e.video_url && (
                    <span
                      style={{
                        backgroundColor: palette.red,
                        color: contentOn(skin, palette.red),
                        border: `2px solid ${palette.ink}`,
                        boxShadow: `0 2px 0 ${palette.shadow}`,
                      }}
                      aria-label="Has video"
                      className="w-[30px] h-[30px] rounded-full shrink-0 flex items-center justify-center"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
