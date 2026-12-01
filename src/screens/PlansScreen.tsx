import React, { useState } from 'react';
import { ArrowLeft, Trash2, X } from 'lucide-react';
import { clampExerciseKg, exerciseIncrement, fmtKg, limitsLabel, myoEligible } from '../core/engine';
import type { Exercise, Plan, PlannedExercise, Prescription } from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  ConfirmDialog,
  Pill,
  ReorderableList,
  RoundButton,
  SectionTitle,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { moved, useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, muscleColor, mutedOn, skinRadius } from '../theme/skins';

export const PlansScreen: React.FC<{
  onEdit: (id: string) => void;
  onNew: () => void;
}> = ({ onEdit, onNew }) => {
  const { skin, palette, paintsBackground, plans, exercises } = useLiftBuddy();
  const names = new Map(exercises.map((e) => [e.id, e.name]));
  const byId = new Map(plans.map((p) => [p.id, p]));

  const ordered: Plan[] = [
    ...plans
      .filter((p) => !p.alternative_for)
      .flatMap((m) => [m, ...plans.filter((p) => p.alternative_for === m.id)]),
    ...plans.filter((p) => p.alternative_for && !byId.has(p.alternative_for)),
  ];

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.lilac } : undefined}
      className="flex-1 overflow-y-auto px-4 md:px-6 pt-4 pb-6 space-y-4 anim-enter lb-textured-canvas"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-title font-bold text-[30px] leading-tight">Your plans</h1>
        <div className="hidden md:block">
          <ChunkyButton onClick={onNew} height={44} fontSize={15}>
            + New plan
          </ChunkyButton>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[360px_1fr] gap-5 items-start">
        <RotationCard />

        <div className="space-y-3">
          <SectionTitle>All plans</SectionTitle>
          <div className="space-y-2.5">
            {ordered.map((p) => {
              const main = p.alternative_for ? byId.get(p.alternative_for) : undefined;
              const cardFill = main ? palette.butter : palette.white;
              const badgeFill = palette.ink;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onEdit(p.id)}
                  style={chunkyStyle(skin, palette, cardFill, {
                    radius: 16,
                    shadow: 3,
                  })}
                  className={`w-full p-3.5 flex items-center gap-3 text-left cursor-pointer active:translate-y-[1px] transition-transform ${
                    main ? 'ml-5 !w-[calc(100%-1.25rem)]' : ''
                  }`}
                >
                  <div
                    style={{
                      backgroundColor: badgeFill,
                      color: contentOn(skin, badgeFill),
                      borderRadius: `${skinRadius(skin, 12)}px`,
                      boxShadow: `0 2.5px 0 ${palette.shadow}`,
                    }}
                    className="w-11 h-11 shrink-0 flex items-center justify-center font-title font-bold text-[19px]"
                  >
                    {p.letter}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-title font-bold text-[18px] leading-snug truncate">
                      {p.name}
                    </div>
                    {main && (
                      <div className="text-[12px] font-bold">
                        Alternative for {main.letter} · {main.name}
                      </div>
                    )}
                    <div
                      className="text-[12px] line-clamp-2 mt-0.5"
                      style={{ color: mutedOn(skin, cardFill) }}
                    >
                      {p.exercises.length > 0
                        ? p.exercises
                            .map((pe) => names.get(pe.exercise_id) ?? pe.exercise_id)
                            .join(' · ')
                        : 'No exercises yet'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="md:hidden pt-1">
            <ChunkyButton onClick={onNew} className="w-full">
              + New plan
            </ChunkyButton>
          </div>
        </div>
      </div>
    </div>
  );
};

const RotationCard: React.FC = () => {
  const { skin, palette, plans, schedule, saveSchedule } = useLiftBuddy();
  const byId = new Map(plans.map((p) => [p.id, p]));
  const rotation = schedule.rotation.filter((id) => byId.has(id));
  const perWeek = schedule.per_week;

  const seenCount: Record<string, number> = {};
  const rows = rotation.map((id) => {
    const nth = seenCount[id] ?? 0;
    seenCount[id] = nth + 1;
    return { id, nth };
  });

  const mains = plans.filter((p) => !p.alternative_for);

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
      className="p-4 space-y-3"
    >
      <div>
        <h2 className="font-title font-bold text-[20px]">Rotation</h2>
        <p className="text-[12px] mt-0.5 leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
          You do these in order, then start over. Missed a day? Nothing moves: the next plan waits for you.
        </p>
      </div>

      <ReorderableList
        items={rows}
        keyOf={(slot) => `${slot.id}#${slot.nth}`}
        onMove={(from, to) => saveSchedule(moved(rotation, from, to), perWeek)}
        spacing={6}
        renderItem={(slot, i, dragging, handle) => {
          const p = byId.get(slot.id);
          return (
            <div
              style={
                dragging
                  ? chunkyStyle(skin, palette, palette.lilac, {
                      radius: 14,
                      shadow: 3,
                      shadowColor: palette.orange,
                    })
                  : outlinedStyle(skin, palette, palette.lilac, { radius: 14 })
              }
              className="flex items-center pr-1.5 py-1"
            >
              {handle}
              <span className="font-numbers w-7 text-[14px] font-bold">{i + 1}.</span>
              <span className="font-bold text-[14px] flex-1 truncate">
                {p?.letter} · {p?.name}
              </span>
              <button
                type="button"
                aria-label={`Remove ${p?.letter ?? ''} from rotation`}
                onClick={() =>
                  saveSchedule(
                    rotation.filter((_, j) => j !== i),
                    perWeek
                  )
                }
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        }}
      />

      {mains.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[12px] font-bold mr-1" style={{ color: mutedOn(skin, palette.white) }}>
            Add:
          </span>
          {mains.map((m) => (
            <Pill key={m.id} onClick={() => saveSchedule([...rotation, m.id], perWeek)}>
              + {m.letter}
            </Pill>
          ))}
        </div>
      )}

      <div
        style={{ borderTop: `1.5px solid ${palette.grey}` }}
        className="flex items-center pt-3"
      >
        <span className="font-bold text-[14px] flex-1">Workouts per week</span>
        <StepDot
          text="−"
          description="Fewer workouts per week"
          onClick={() => perWeek > 1 && saveSchedule(rotation, perWeek - 1)}
        />
        <span className="font-numbers text-[19px] px-3 font-bold">{perWeek}</span>
        <StepDot
          text="+"
          description="More workouts per week"
          onClick={() => perWeek < 14 && saveSchedule(rotation, perWeek + 1)}
        />
      </div>
    </div>
  );
};

export const PlanEditorScreen: React.FC<{
  id: string;
  onDone: () => void;
}> = ({ id, onDone }) => {
  const {
    skin,
    palette,
    paintsBackground,
    plans,
    exercises,
    convertTechnique,
    startingPrescription,
    savePlan,
    deletePlan,
  } = useLiftBuddy();

  const existing = plans.find((p) => p.id === id);
  const nextLetter =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      .split('')
      .find((c) => !plans.some((p) => p.letter === c)) ?? '?';

  const [plan, setPlan] = useState<Plan>(
    existing ?? {
      id: '',
      letter: nextLetter,
      name: '',
      exercises: [],
    }
  );
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const byId = new Map(exercises.map((e) => [e.id, e]));

  const setEntry = (idx: number, pe: PlannedExercise) => {
    setPlan((prev) => ({
      ...prev,
      exercises: prev.exercises.map((x, j) => (j === idx ? pe : x)),
    }));
  };

  const hasOwnAlternatives = Boolean(existing && plans.some((p) => p.alternative_for === existing.id));
  const mains = plans.filter((p) => !p.alternative_for && p.id !== plan.id);

  const seen: Record<string, number> = {};
  const keyedEntries = plan.exercises.map((pe) => {
    const nth = seen[pe.exercise_id] ?? 0;
    seen[pe.exercise_id] = nth + 1;
    return { pe, nth };
  });

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.lilac } : undefined}
      className="flex-1 flex flex-col min-h-0 anim-enter lb-textured-canvas"
    >
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <RoundButton ariaLabel="Back without saving" onClick={onDone} size={42}>
              <ArrowLeft className="w-5 h-5" />
            </RoundButton>
            {existing && (
              <RoundButton
                ariaLabel="Delete plan"
                onClick={() => setConfirmDelete(true)}
                color={palette.pink}
                size={42}
              >
                <Trash2 className="w-5 h-5" />
              </RoundButton>
            )}
          </div>

          <h1 className="font-title font-bold text-[30px] leading-tight">
            {existing ? 'Edit plan' : 'New plan'}
          </h1>

          <div className="flex gap-3">
            <div className="w-24 shrink-0">
              <ChunkyField
                value={plan.letter}
                onChange={(v) => setPlan({ ...plan, letter: v.slice(0, 2).toUpperCase() })}
                label="Letter"
              />
            </div>
            <div className="flex-1">
              <ChunkyField
                value={plan.name}
                onChange={(v) => setPlan({ ...plan, name: v.slice(0, 24) })}
                label="Name"
                placeholder="Pull"
              />
            </div>
          </div>

          {!hasOwnAlternatives && mains.length > 0 && (
            <div className="space-y-1.5">
              <SectionTitle>Alternative for</SectionTitle>
              <p className="text-[12px]" style={{ color: palette.muted }}>
                For days without your usual gym. Doing it counts as that plan&apos;s turn in the rotation.
              </p>
              <div className="flex flex-wrap gap-1.5">
                <ToggleChip
                  selected={!plan.alternative_for}
                  onClick={() => setPlan({ ...plan, alternative_for: undefined })}
                >
                  Regular plan
                </ToggleChip>
                {mains.map((m) => (
                  <ToggleChip
                    key={m.id}
                    selected={plan.alternative_for === m.id}
                    onClick={() => setPlan({ ...plan, alternative_for: m.id })}
                  >
                    {m.letter} · {m.name}
                  </ToggleChip>
                ))}
              </div>
            </div>
          )}

          {plan.exercises.length > 1 && (
            <p className="text-[12px]" style={{ color: palette.muted }}>
              Drag handle or use arrows to reorder.
            </p>
          )}

          <ReorderableList
            items={keyedEntries}
            keyOf={(k) => `${k.pe.exercise_id}#${k.nth}`}
            onMove={(from, to) =>
              setPlan((prev) => ({ ...prev, exercises: moved(prev.exercises, from, to) }))
            }
            spacing={12}
            renderItem={(keyed, i, dragging, handle) => {
              const pe = keyed.pe;
              const ex = byId.get(pe.exercise_id);
              const p = pe.prescription;
              const myo = p.myo;
              const maxSets = p.sets_max && p.sets_max > p.sets ? p.sets_max : p.sets;
              const withSets = (min: number, max: number): PlannedExercise => ({
                ...pe,
                prescription: {
                  ...p,
                  sets: min,
                  sets_max: max > min ? max : undefined,
                },
              });
              const inc = ex ? exerciseIncrement(ex) : 2.5;
              const clamp = (kg: number) => (ex ? clampExerciseKg(ex, kg) : Math.max(0, kg));

              return (
                <div
                  style={
                    dragging
                      ? chunkyStyle(skin, palette, palette.white, {
                          radius: 18,
                          shadow: 4,
                          shadowColor: palette.orange,
                        })
                      : outlinedStyle(skin, palette, palette.white, { radius: 18 })
                  }
                  className="p-3 pr-3.5 space-y-2.5"
                >
                  <div className="flex items-center">
                    {handle}
                    <span className="font-bold text-[15px] flex-1 truncate">
                      {i + 1}. {ex?.name ?? pe.exercise_id}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${ex?.name ?? 'exercise'}`}
                      onClick={() =>
                        setPlan((prev) => ({
                          ...prev,
                          exercises: prev.exercises.filter((_, j) => j !== i),
                        }))
                      }
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="pl-2 space-y-2.5">
                    {ex && myoEligible(ex) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-bold" style={{ color: mutedOn(skin, palette.white) }}>
                          Technique
                        </span>
                        <ToggleChip
                          selected={!myo}
                          onClick={() => {
                            if (!myo) return;
                            const np = convertTechnique(ex.id, p, false);
                            if (np) setEntry(i, { ...pe, prescription: np });
                          }}
                        >
                          Straight sets
                        </ToggleChip>
                        <ToggleChip
                          selected={Boolean(myo)}
                          onClick={() => {
                            if (myo) return;
                            const np = convertTechnique(ex.id, p, true);
                            if (np) {
                              setEntry(i, {
                                ...pe,
                                prescription: np,
                                rest_seconds: Math.max(pe.rest_seconds ?? 90, 90),
                              });
                            }
                          }}
                        >
                          Myo-reps
                        </ToggleChip>
                      </div>
                    )}

                    {myo && (
                      <>
                        <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
                          Each cluster: 1 activation set ({p.rep_min}–{p.rep_max} reps, ~1 rep left), then up to {myo.mini_max} mini-sets of {myo.mini_reps} with 3–5 breaths between. Counts as ≈{(1 + 0.5 * myo.mini_max).toFixed(1)} sets.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <Stepper
                            label="Clusters"
                            value={String(p.sets)}
                            onMinus={() =>
                              p.sets > 1 &&
                              setEntry(i, {
                                ...pe,
                                prescription: { ...p, sets: p.sets - 1, sets_max: undefined },
                              })
                            }
                            onPlus={() =>
                              p.sets < 5 &&
                              setEntry(i, {
                                ...pe,
                                prescription: { ...p, sets: p.sets + 1, sets_max: undefined },
                              })
                            }
                          />
                          <Stepper
                            label="Mini-sets"
                            value={String(myo.mini_max)}
                            onMinus={() =>
                              myo.mini_max > 1 &&
                              setEntry(i, {
                                ...pe,
                                prescription: {
                                  ...p,
                                  myo: { ...myo, mini_max: myo.mini_max - 1 },
                                },
                              })
                            }
                            onPlus={() =>
                              myo.mini_max < 8 &&
                              setEntry(i, {
                                ...pe,
                                prescription: {
                                  ...p,
                                  myo: { ...myo, mini_max: myo.mini_max + 1 },
                                },
                              })
                            }
                          />
                        </div>
                        <Stepper
                          label="Reps per mini-set"
                          value={String(myo.mini_reps)}
                          onMinus={() =>
                            myo.mini_reps > 1 &&
                            setEntry(i, {
                              ...pe,
                              prescription: {
                                ...p,
                                myo: { ...myo, mini_reps: myo.mini_reps - 1 },
                              },
                            })
                          }
                          onPlus={() =>
                            myo.mini_reps < 10 &&
                            setEntry(i, {
                              ...pe,
                              prescription: {
                                ...p,
                                myo: { ...myo, mini_reps: myo.mini_reps + 1 },
                              },
                            })
                          }
                        />
                      </>
                    )}

                    {!myo && (
                      <div className="grid grid-cols-2 gap-2">
                        <Stepper
                          label="Min sets"
                          value={String(p.sets)}
                          onMinus={() => p.sets > 1 && setEntry(i, withSets(p.sets - 1, maxSets))}
                          onPlus={() =>
                            p.sets < 10 &&
                            setEntry(i, withSets(p.sets + 1, Math.max(maxSets, p.sets + 1)))
                          }
                        />
                        <Stepper
                          label="Max sets"
                          value={String(maxSets)}
                          onMinus={() =>
                            maxSets > p.sets && setEntry(i, withSets(p.sets, maxSets - 1))
                          }
                          onPlus={() => maxSets < 10 && setEntry(i, withSets(p.sets, maxSets + 1))}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Stepper
                        label={myo ? 'Activation min' : 'Min reps'}
                        value={String(p.rep_min)}
                        onMinus={() =>
                          p.rep_min > 1 &&
                          setEntry(i, { ...pe, prescription: { ...p, rep_min: p.rep_min - 1 } })
                        }
                        onPlus={() =>
                          p.rep_min < p.rep_max &&
                          setEntry(i, { ...pe, prescription: { ...p, rep_min: p.rep_min + 1 } })
                        }
                      />
                      <Stepper
                        label={myo ? 'Activation max' : 'Max reps'}
                        value={String(p.rep_max)}
                        onMinus={() =>
                          p.rep_max > p.rep_min &&
                          setEntry(i, { ...pe, prescription: { ...p, rep_max: p.rep_max - 1 } })
                        }
                        onPlus={() =>
                          p.rep_max < 30 &&
                          setEntry(i, { ...pe, prescription: { ...p, rep_max: p.rep_max + 1 } })
                        }
                      />
                    </div>

                    <Stepper
                      label="Starting kg"
                      value={fmtKg(p.weight_kg)}
                      onMinus={() =>
                        setEntry(i, {
                          ...pe,
                          prescription: { ...p, weight_kg: clamp(p.weight_kg - inc) },
                        })
                      }
                      onPlus={() =>
                        setEntry(i, {
                          ...pe,
                          prescription: { ...p, weight_kg: clamp(p.weight_kg + inc) },
                        })
                      }
                    />
                    {ex && (
                      <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
                        {limitsLabel(ex)}
                      </p>
                    )}
                  </div>
                </div>
              );
            }}
          />

          <button
            type="button"
            onClick={() => setPicking(true)}
            style={{
              backgroundColor: palette.white,
              color: contentOn(skin, palette.white),
              border: `2.5px solid ${palette.ink}`,
              borderRadius: `${skinRadius(skin, 14)}px`,
              boxShadow: `0 3px 0 ${palette.shadow}`,
            }}
            className="w-full min-h-[48px] font-bold text-[14px] flex items-center justify-center cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-transform"
          >
            + Add exercise
          </button>
        </div>
      </div>

      <div
        style={{ backgroundColor: palette.white, borderTop: `2.5px solid ${palette.ink}` }}
        className="px-4 md:px-6 py-3 shrink-0"
      >
        <div className="max-w-3xl mx-auto">
          <ChunkyButton
            enabled={Boolean(plan.letter.trim() && plan.name.trim())}
            onClick={() => {
              if (savePlan({ ...plan, name: plan.name.trim() })) onDone();
            }}
            className="w-full"
          >
            Save plan
          </ChunkyButton>
        </div>
      </div>

      {picking && (
        <ExercisePickerModal
          all={exercises}
          onDismiss={() => setPicking(false)}
          onPick={(ex) => {
            setPicking(false);
            const sets = ex.focus === 'strength' ? 3 : 2;
            const start: Prescription = startingPrescription(ex.id, sets) ?? {
              sets,
              rep_min: 8,
              rep_max: 12,
              weight_kg: 20,
            };
            const p: Prescription = {
              ...start,
              weight_kg: clampExerciseKg(ex, start.weight_kg > 0 ? start.weight_kg : 20),
            };
            setPlan((prev) => ({
              ...prev,
              exercises: [
                ...prev.exercises,
                { exercise_id: ex.id, prescription: p, rest_seconds: 120 },
              ],
            }));
          }}
        />
      )}

      {existing && (
        <ConfirmDialog
          open={confirmDelete}
          title={`Delete plan ${existing.letter}?`}
          body="Your logged history stays. Only the plan goes."
          confirmLabel="Delete"
          dismissLabel="Keep"
          onConfirm={() => {
            setConfirmDelete(false);
            deletePlan(existing.id);
            onDone();
          }}
          onDismiss={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
};

const Stepper: React.FC<{
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
}> = ({ label, value, onMinus, onPlus }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  return (
    <div
      style={{
        backgroundColor: palette.inputFill,
        color: contentOn(skin, palette.inputFill),
        border: `2.5px solid ${palette.ink}`,
        borderRadius: `${skinRadius(skin, 12)}px`,
        boxShadow: isTasca
          ? `inset 0 2px 0 rgba(0, 0, 0, 0.35), 0 2px 0 ${palette.shadow}`
          : `inset 0 2px 0 rgba(20, 24, 36, 0.08), 0 2px 0 ${palette.shadow}`,
      }}
      className="flex items-center p-1"
    >
      <StepDot text="−" description={`${label} down`} onClick={onMinus} />
      <div className="flex-1 text-center min-w-0 px-1">
        <div className="font-numbers text-[15px] font-bold leading-tight">{value}</div>
        <div className="text-[11px] truncate" style={{ color: mutedOn(skin, palette.inputFill) }}>
          {label}
        </div>
      </div>
      <StepDot text="+" description={`${label} up`} onClick={onPlus} />
    </div>
  );
};

const StepDot: React.FC<{
  text: string;
  description: string;
  onClick: () => void;
}> = ({ text, description, onClick }) => {
  const { skin, palette } = useLiftBuddy();
  return (
    <button
      type="button"
      aria-label={description}
      onClick={onClick}
      style={{
        backgroundColor: palette.white,
        color: contentOn(skin, palette.white),
        border: `2px solid ${palette.ink}`,
        boxShadow: `0 2px 0 ${palette.shadow}`,
      }}
      className="w-9 h-9 rounded-full font-bold text-[18px] flex items-center justify-center shrink-0 cursor-pointer active:translate-y-[1.5px] transition-transform"
    >
      {text}
    </button>
  );
};

const ExercisePickerModal: React.FC<{
  all: Exercise[];
  onDismiss: () => void;
  onPick: (ex: Exercise) => void;
}> = ({ all, onDismiss, onPick }) => {
  const { skin, palette, motion } = useLiftBuddy();
  const [q, setQ] = useState('');
  const filtered = all.filter(
    (e) => !q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-black/50 backdrop-blur-[2px]"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 5 })}
        className={`w-full max-w-sm p-5 space-y-3 ${motion ? 'anim-pop' : ''}`}
      >
        <h3 className="font-title font-bold text-[20px]">Add exercise</h3>
        <ChunkyField value={q} onChange={setQ} label="Search" />
        <div className="max-h-72 overflow-y-auto space-y-1.5">
          {filtered.map((e) => {
            const bg = muscleColor(skin, e.muscle);
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => onPick(e)}
                style={outlinedStyle(skin, palette, bg, {
                  radius: 12,
                  border: 2,
                })}
                className="w-full p-2.5 text-left font-semibold text-[14px] cursor-pointer"
              >
                {e.name} · {e.muscle}
              </button>
            );
          })}
        </div>
        <ChunkyButton color={palette.white} fontSize={15} height={46} onClick={onDismiss} className="w-full">
          Close
        </ChunkyButton>
      </div>
    </div>
  );
};
