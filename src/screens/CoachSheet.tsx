import React, { useEffect, useState } from 'react';
import type { CoachMode, CoachSuggestion, SuggestionKind } from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  Pill,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { mutedOn } from '../theme/skins';

function modeTitle(m: CoachMode): string {
  switch (m) {
    case 'mid_session':
      return "Today's workout";
    case 'next_session':
      return 'Next session';
    case 'plan':
      return 'My plan';
    case 'after_workout':
      return 'Workout review';
  }
}

function suggestionBadge(k: SuggestionKind): string {
  switch (k) {
    case 'today':
      return 'today';
    case 'next_session':
      return 'next time';
    case 'plan_update':
      return 'plan';
    case 'plan_add':
      return 'plan · add';
    case 'plan_remove':
      return 'plan · remove';
    case 'plan_swap':
      return 'plan · swap';
  }
}

const ALL_MODES: CoachMode[] = ['mid_session', 'next_session', 'plan', 'after_workout'];

export const CoachSheet: React.FC<{ onSettings: () => void }> = ({ onSettings }) => {
  const {
    skin,
    palette,
    motion,
    coach,
    ai,
    workout,
    reviewWorkout,
    coachLog,
    openCoach,
    closeCoach,
    askCoach,
    applySuggestion,
  } = useLiftBuddy();

  const [question, setQuestion] = useState('');
  const [recentOpen, setRecentOpen] = useState(false);

  useEffect(() => {
    setQuestion('');
  }, [coach?.mode]);

  if (!coach) return null;

  const quick =
    coach.mode === 'mid_session'
      ? ["I'm tired today", 'Only 20 min left', 'Something hurts', 'Felt too easy']
      : coach.mode === 'next_session'
        ? ["I've stalled", 'Recovering badly', 'Push me harder']
        : coach.mode === 'plan'
          ? ['Is my volume right?', 'Shorter sessions', 'Bring up my weak points']
          : ['Was that enough?', 'Why did I stall?', 'How do I beat this next time?'];

  const visibleModes = ALL_MODES.filter((m) => {
    if (m === 'mid_session') return Boolean(workout);
    if (m === 'after_workout') return Boolean(reviewWorkout);
    return true;
  });

  const filteredLog = coachLog.filter(
    (e) => !coach.reply?.suggestions.some((s) => s.label === e.label)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={closeCoach}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 5 })}
        className={`w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 space-y-3.5 ${motion ? 'anim-pop' : ''}`}
      >
        <div className="flex items-center gap-2">
          <h2 className="font-title font-bold text-[22px] flex-1">✦ Coach</h2>
          <Pill color={palette.white} bold={false} onClick={closeCoach}>
            Close
          </Pill>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {visibleModes.map((m) => (
            <ToggleChip
              key={m}
              selected={coach.mode === m}
              onClick={() => coach.mode !== m && openCoach(m)}
            >
              {modeTitle(m)}
            </ToggleChip>
          ))}
        </div>

        {!ai?.ready ? (
          <div className="space-y-3">
            <p className="text-[14px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
              Pick an AI (Gemini, Claude, ChatGPT, or your own server) and add its key in Settings to use the coach.
            </p>
            <ChunkyButton
              onClick={() => {
                closeCoach();
                onSettings();
              }}
              className="w-full"
            >
              Open settings
            </ChunkyButton>
          </div>
        ) : (
          <>
            <ChunkyField
              value={question}
              onChange={(v) => setQuestion(v.slice(0, 300))}
              label="Ask something (optional)"
              placeholder="e.g. my left knee feels off"
            />
            <div className="flex flex-wrap gap-1.5">
              {quick.map((q) => (
                <Pill
                  key={q}
                  color={palette.butter}
                  bold={false}
                  onClick={() => setQuestion(q)}
                >
                  {q}
                </Pill>
              ))}
            </div>
            <ChunkyButton
              enabled={!coach.loading}
              onClick={() => askCoach(question)}
              className="w-full"
            >
              {coach.reply
                ? 'Ask again'
                : `Ask ${ai.provider_name || 'AI'}`}
            </ChunkyButton>

            {coach.loading && (
              <div className="flex items-center gap-2.5 py-1">
                <span
                  style={{
                    borderColor: `${palette.ink} transparent ${palette.ink} ${palette.ink}`,
                  }}
                  className="w-5 h-5 rounded-full border-[2.5px] animate-spin inline-block"
                />
                <span className="text-[14px]">Reading your logs…</span>
              </div>
            )}

            {coach.error && (
              <div
                style={chunkyStyle(skin, palette, palette.pink, { radius: 14, shadow: 3 })}
                className="p-3.5 text-[13px] font-medium space-y-2.5"
              >
                <p>{coach.error}</p>
                <Pill
                  color={palette.white}
                  onClick={() => {
                    closeCoach();
                    onSettings();
                  }}
                >
                  Test &amp; fix in Settings
                </Pill>
              </div>
            )}

            {coach.reply && (
              <div className="space-y-2.5">
                <p className="font-bold text-[15px] leading-snug">{coach.reply.summary}</p>
                {coach.reply.suggestions.length === 0 && (
                  <p className="text-[14px]" style={{ color: mutedOn(skin, palette.white) }}>
                    No changes needed. Keep going as planned.
                  </p>
                )}
                {coach.reply.suggestions.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    suggestion={s}
                    applied={coach.applied.has(s.label)}
                    onApply={() => applySuggestion(s)}
                  />
                ))}
                {coach.reply.dropped > 0 && (
                  <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
                    {coach.reply.dropped} suggestion(s) skipped: they named exercises or plans you don&apos;t have.
                  </p>
                )}
              </div>
            )}

            {filteredLog.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <Pill
                  color={palette.white}
                  bold={false}
                  onClick={() => setRecentOpen((o) => !o)}
                >
                  {recentOpen
                    ? 'Recent advice ▾'
                    : `Recent advice (${Math.min(filteredLog.length, 8)}) ▸`}
                </Pill>
                {recentOpen && (
                  <div className="space-y-2 pt-1">
                    {filteredLog.slice(0, 8).map((e) => (
                      <div key={e.id} className="flex items-start gap-2">
                        <span className="font-bold w-4">{e.applied ? '✓' : '–'}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px]">{e.label}</div>
                          <div className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
                            {e.date} · {e.applied ? 'applied' : 'not applied'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const SuggestionCard: React.FC<{
  suggestion: CoachSuggestion;
  applied: boolean;
  onApply: () => void;
}> = ({ suggestion, applied, onApply }) => {
  const { skin, palette } = useLiftBuddy();
  return (
    <div
      style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
      className="p-3.5 space-y-2"
    >
      <div className="flex items-center gap-2">
        <span className="font-bold text-[15px] flex-1">{suggestion.label}</span>
        <span className="text-[12px] font-medium" style={{ color: mutedOn(skin, palette.white) }}>
          {suggestionBadge(suggestion.kind)}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
        {suggestion.reason}
      </p>
      <ChunkyButton
        enabled={!applied}
        color={applied ? palette.lime : palette.orange}
        fontSize={14}
        height={42}
        onClick={onApply}
        className="w-full"
      >
        {applied ? 'Applied ✓' : 'Apply'}
      </ChunkyButton>
    </div>
  );
};
