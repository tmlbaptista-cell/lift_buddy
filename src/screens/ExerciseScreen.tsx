import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { limitsLabel, loadLabel, myoEligible, setsRepsLabel } from '../core/engine';
import type { Exercise } from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  Pill,
  RoundButton,
  Switch,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, enduranceColor, enduranceLabel, mutedOn } from '../theme/skins';

export const ExerciseScreen: React.FC<{
  id: string;
  onBack: () => void;
  onEdit: (id: string) => void;
  onCalibrate: (id: string) => void;
}> = ({ id, onBack, onEdit, onCalibrate }) => {
  const {
    skin,
    palette,
    voice,
    paintsBackground,
    exercises,
    plans,
    loadCalibration,
    saveExercise,
    setMyoEverywhere,
  } = useLiftBuddy();

  const ex = exercises.find((e) => e.id === id);
  const cal = useMemo(() => (ex ? loadCalibration(ex.id) : null), [ex, loadCalibration]);
  const [editingLink, setEditingLink] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');

  const openLinkModal = () => {
    setLinkDraft(ex?.video_url ?? '');
    setEditingLink(true);
  };

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.lilac } : undefined}
      className="flex-1 overflow-y-auto px-4 md:px-6 py-4 anim-enter lb-textured-canvas"
    >
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <RoundButton ariaLabel="Back" onClick={onBack} size={42}>
            <ArrowLeft className="w-5 h-5" />
          </RoundButton>
          {ex && (
            <Pill color={palette.white} onClick={() => onEdit(ex.id)}>
              Edit
            </Pill>
          )}
        </div>

        {!ex ? (
          <p className="font-title font-bold text-[20px]">Exercise not found.</p>
        ) : (
          <>
            <div className="space-y-1">
              <h1 className="font-title font-bold text-[30px] leading-tight">{ex.name}</h1>
              {/* Clean unboxed metadata strip */}
              <div className="text-[13px] font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: palette.muted }}>
                <span className="font-bold" style={{ color: palette.ink }}>{ex.muscle}</span>
                <span aria-hidden="true">·</span>
                <span>{loadLabel(ex.load)}</span>
                <span aria-hidden="true">·</span>
                <span>{limitsLabel(ex)}</span>
                {myoEligible(ex) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Myo-reps eligible</span>
                  </>
                )}
                {ex.tags.map((t) => (
                  <React.Fragment key={t}>
                    <span aria-hidden="true">·</span>
                    <span>{t}</span>
                  </React.Fragment>
                ))}
              </div>
              {ex.secondary.length > 0 && (
                <div className="text-[12px]" style={{ color: palette.muted }}>
                  Also works: {ex.secondary.join(', ')}
                </div>
              )}
            </div>

            {/* 80% 1RM Calibration card */}
            {(() => {
              const calFill = cal
                ? enduranceColor(skin, cal.calibration.muscle_endurance_profile)
                : palette.white;
              return (
                <button
                  type="button"
                  onClick={() => onCalibrate(ex.id)}
                  style={chunkyStyle(skin, palette, calFill, { radius: 18, shadow: 3 })}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left cursor-pointer active:translate-y-[1px] transition-transform"
                >
                  <div className="flex-1 min-w-0">
                    {!cal ? (
                      <>
                        <div className="font-bold text-[15px]">Find your rep range</div>
                        <div className="text-[12px] mt-0.5" style={{ color: mutedOn(skin, calFill) }}>
                          One all-out set at 80% of your 1RM shows whether this lift likes low, medium, or high reps.
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-bold text-[15px]">
                          {cal.calibration.custom_rep_range.min_reps}–
                          {cal.calibration.custom_rep_range.max_reps} reps ·{' '}
                          {enduranceLabel(cal.calibration.muscle_endurance_profile)}
                        </div>
                        <div className="text-[12px] mt-0.5" style={{ color: mutedOn(skin, calFill) }}>
                          {cal.own
                            ? `${cal.calibration.tested_80pct_reps} reps at 80% on ${cal.calibration.date}. Tap to retest.`
                            : `From ${cal.from_exercise} (same muscle). Tap to test this one.`}
                        </div>
                      </>
                    )}
                  </div>
                  <Pill>{cal?.own ? 'Retest' : '80% test'}</Pill>
                </button>
              );
            })()}

            {/* Myo-reps card */}
            <MyoCard ex={ex} plans={plans} onToggle={(on) => setMyoEverywhere(ex.id, on)} />

            {/* Video Card */}
            <div
              style={chunkyStyle(skin, palette, '#252630', { radius: 18, shadow: 3 })}
              className="relative w-full h-[172px] flex items-center justify-center overflow-hidden"
            >
              {ex.video_url ? (
                <a
                  href={ex.video_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Watch the video"
                  className="flex items-center justify-center w-full h-full"
                >
                  <span
                    style={{
                      backgroundColor: palette.red,
                      color: contentOn(skin, palette.red),
                      border: `2.5px solid ${palette.ink}`,
                      boxShadow: `0 3px 0 ${palette.shadow}`,
                    }}
                    className="w-14 h-14 rounded-full flex items-center justify-center"
                  >
                    <Play className="w-6 h-6 fill-current" />
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={openLinkModal}
                  aria-label="Add a video link"
                  className="flex items-center justify-center w-full h-full cursor-pointer"
                >
                  <span
                    style={{
                      backgroundColor: palette.red,
                      color: contentOn(skin, palette.red),
                      border: `2.5px solid ${palette.ink}`,
                      boxShadow: `0 3px 0 ${palette.shadow}`,
                    }}
                    className="w-14 h-14 rounded-full flex items-center justify-center"
                  >
                    <Play className="w-6 h-6 fill-current" />
                  </span>
                </button>
              )}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                {ex.video_url ? (
                  <a
                    href={ex.video_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pointer-events-auto"
                  >
                    <Pill>Watch video</Pill>
                  </a>
                ) : (
                  <div className="pointer-events-auto">
                    <Pill onClick={openLinkModal}>Add video link</Pill>
                  </div>
                )}
                {ex.video_url && (
                  <div className="pointer-events-auto">
                    <Pill color={palette.butter} onClick={openLinkModal}>
                      Change link
                    </Pill>
                  </div>
                )}
              </div>
            </div>

            {ex.instructions.length > 0 && (
              <div
                style={outlinedStyle(skin, palette, palette.white, { radius: 18 })}
                className="p-4 space-y-2.5"
              >
                <h3 className="font-bold text-[15px]">How to do it</h3>
                {ex.instructions.map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span
                      style={{
                        backgroundColor: palette.lilac,
                        color: contentOn(skin, palette.lilac),
                        border: `2px solid ${palette.ink}`,
                        boxShadow: `0 1.5px 0 ${palette.shadow}`,
                      }}
                      className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[12px] font-bold"
                    >
                      {i + 1}
                    </span>
                    <p className="text-[14px] leading-relaxed flex-1">{step}</p>
                  </div>
                ))}
              </div>
            )}

            {ex.mistakes.length > 0 && (
              <div
                style={outlinedStyle(skin, palette, palette.pink, { radius: 18 })}
                className="p-4 space-y-1.5"
              >
                <h3 className="font-bold text-[15px]">{voice.coach} says don&apos;t:</h3>
                {ex.mistakes.map((m, i) => (
                  <p key={i} className="text-[14px] leading-relaxed">
                    • {m}
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {editingLink && ex && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setEditingLink(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 5 })}
            className="w-full max-w-sm p-5 space-y-4 anim-pop"
          >
            <h3 className="font-title font-bold text-[20px]">Video link</h3>
            <ChunkyField
              value={linkDraft}
              onChange={setLinkDraft}
              label="YouTube or any https link"
              placeholder="https://youtube.com/watch?v=…"
              type="url"
            />
            <div className="flex gap-2.5">
              <ChunkyButton
                color={palette.white}
                fontSize={15}
                height={46}
                onClick={() => setEditingLink(false)}
                className="flex-1"
              >
                Cancel
              </ChunkyButton>
              <ChunkyButton
                fontSize={15}
                height={46}
                onClick={() => {
                  const saved = saveExercise({
                    ...ex,
                    video_url: linkDraft.trim() || undefined,
                  });
                  if (saved) setEditingLink(false);
                }}
                className="flex-1"
              >
                Save
              </ChunkyButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MyoCard: React.FC<{
  ex: Exercise;
  plans: ReturnType<typeof useLiftBuddy>['plans'];
  onToggle: (on: boolean) => void;
}> = ({ ex, plans, onToggle }) => {
  const { skin, palette } = useLiftBuddy();
  const uses = plans.flatMap((p) =>
    p.exercises.filter((pe) => pe.exercise_id === ex.id).map((pe) => ({ letter: p.letter, pe }))
  );
  const myoCount = uses.filter((u) => u.pe.prescription.myo !== undefined).length;
  const on = uses.length > 0 && myoCount === uses.length;
  const eligible = myoEligible(ex);
  const fill = on ? palette.butter : palette.white;

  return (
    <div
      style={chunkyStyle(skin, palette, fill, {
        radius: 18,
        shadow: 3,
      })}
      className="px-4 py-3.5 space-y-1.5"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex-1 min-w-0">
          <div className="font-bold text-[15px]">Myo-reps</div>
          <p className="text-[12px] mt-0.5 leading-relaxed" style={{ color: mutedOn(skin, fill) }}>
            {!eligible
              ? `Not offered: ${ex.name} is a compound lift. Mini-sets would end from whole-body fatigue, not the target muscle.`
              : uses.length === 0
                ? 'Not in any plan yet. Add it to a plan, then switch it on here.'
                : on
                  ? `On in ${uses.length} plan entr${uses.length === 1 ? 'y' : 'ies'}: 1 activation set (12–20 reps) + up to 4 mini-sets of 3–5.`
                  : myoCount > 0
                    ? `On in ${myoCount} of ${uses.length} plan entries. Switch to use it everywhere.`
                    : `Same growth in less time: 1 activation set, then quick mini-sets. Used in ${uses.length} plan entr${uses.length === 1 ? 'y' : 'ies'}.`}
          </p>
        </div>
        {eligible && uses.length > 0 && (
          <Switch
            checked={on}
            onChange={onToggle}
            ariaLabel={`Myo-reps for ${ex.name}`}
          />
        )}
      </div>
      {uses.length > 0 && eligible && (
        <div className="text-[12px] font-numbers" style={{ color: mutedOn(skin, fill) }}>
          {uses.map((u) => `${u.letter}: ${setsRepsLabel(u.pe.prescription)}`).join(' · ')}
        </div>
      )}
    </div>
  );
};
