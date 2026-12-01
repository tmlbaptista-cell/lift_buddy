import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { fmtKg, myoEligible, setsRepsLabel } from '../core/engine';
import type { MyoAdvice, QueueItem, SetAdvice } from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  ConfirmDialog,
  Pill,
  RoundButton,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { Caption, RecBadge, Sticker } from '../components/Mascots';
import { MiniWheelModal, SetWheelsModal, weightChoices } from '../components/WheelModal';
import {
  useLiftBuddy,
  type ActiveWorkout,
  type DoneExercise,
  type Draft,
  type SetRow,
} from '../hooks/useLiftBuddy';
import { contentOn, mutedOn, skinRadius, TASCA_GOLD } from '../theme/skins';
import { ChoiceSheet } from './ChoiceSheet';
import { DecisionChip } from './TodayScreen';

export const WorkoutScreen: React.FC<{
  onExit: () => void;
  onHowTo: (exerciseId: string) => void;
}> = ({ onExit, onHowTo }) => {
  const {
    palette,
    paintsBackground,
    isDrama,
    workout,
    pendingChoice,
    finishExercise,
    choose,
    endWorkout,
    openExercise,
    adjustRest,
    stopRest,
    openCoach,
  } = useLiftBuddy();
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (!workout) onExit();
  }, [onExit, workout]);

  if (!workout) return null;

  const doneRatio = Math.min(100, Math.max(0, (workout.done.length / workout.total) * 100));

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.cream } : undefined}
      className="flex-1 flex flex-col min-h-0 anim-enter lb-textured-canvas"
    >
      {/* Header */}
      <div
        style={{
          borderBottom: `2.5px solid ${palette.ink}`,
          backgroundColor: palette.white,
          boxShadow: `0 3px 0 ${palette.shadow}`,
        }}
        className="relative z-10 flex items-center px-4 md:px-6 py-3 gap-3 shrink-0"
      >
        <RoundButton ariaLabel="End workout" onClick={() => setConfirmEnd(true)} size={42}>
          <ArrowLeft className="w-5 h-5" />
        </RoundButton>
        <div className="flex-1 min-w-0 flex items-center gap-3">
          <span className="hidden sm:inline font-title font-bold text-[17px] truncate">
            {workout.letter} · {workout.planName}
          </span>
          <div
            style={{
              backgroundColor: palette.grey,
              border: `2px solid ${palette.ink}`,
            }}
            className="flex-1 h-3.5 rounded-full overflow-hidden max-w-xs"
          >
            <div
              style={{
                width: `${doneRatio}%`,
                backgroundColor: palette.orange,
              }}
              className="h-full rounded-full transition-[width] duration-200"
            />
          </div>
          <span className="font-numbers font-bold text-[14px] shrink-0">
            {workout.done.length}/{workout.total}
          </span>
        </div>
        {isDrama && (
          <div className="hidden sm:block">
            <RecBadge />
          </div>
        )}
        <Pill color={palette.butter} onClick={() => openCoach('mid_session')}>
          ✦ Coach
        </Pill>
      </div>

      {isDrama && (
        <div className="px-4 pt-2.5 sm:hidden">
          <RecBadge />
        </div>
      )}

      {/* Exercise cards */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-3">
          {workout.order.map((id) => {
            const done = workout.done.find((d) => d.item.exercise.id === id);
            const pending = workout.upNext.find((u) => u.exercise.id === id);
            if (done) return <DoneCard key={id} done={done} />;
            if (id === workout.current.exercise.id) {
              return <OpenCard key={id} workout={workout} onHowTo={onHowTo} />;
            }
            if (pending) {
              return (
                <ClosedCard
                  key={id}
                  item={pending}
                  draft={workout.drafts[id]}
                  onOpen={() => openExercise(id)}
                />
              );
            }
            return null;
          })}
        </div>
      </div>

      {/* Bottom Dock: Rest Timer + Save CTA */}
      <div
        style={{ backgroundColor: palette.white, borderTop: `2.5px solid ${palette.ink}` }}
        className="px-4 md:px-6 py-3 shrink-0"
      >
        <div className="max-w-3xl mx-auto space-y-2.5">
          {workout.restEndsAt && (
            <RestCard endsAt={workout.restEndsAt} onAdjust={adjustRest} onStop={stopRest} />
          )}

          <ChunkyButton
            onClick={finishExercise}
            fontSize={16}
            height={52}
            className="w-full"
          >
            {workout.upNext.length === 0
              ? 'Save & finish workout'
              : `Save ${workout.current.exercise.name} ✓`}
          </ChunkyButton>
        </div>
      </div>

      {pendingChoice && <ChoiceSheet pending={pendingChoice} onChoose={choose} />}

      <ConfirmDialog
        open={confirmEnd}
        title="End workout?"
        body="Exercises with a tick are saved. Sets on exercises you haven't saved are dropped."
        confirmLabel="End it"
        dismissLabel="Keep lifting"
        onConfirm={() => {
          setConfirmEnd(false);
          endWorkout();
        }}
        onDismiss={() => setConfirmEnd(false)}
      />
    </div>
  );
};

const CardTitle: React.FC<{
  name: string;
  sub: string;
  open: boolean;
  onClick: () => void;
  trailing?: React.ReactNode;
}> = ({ name, sub, open, onClick, trailing }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className="w-full px-4 py-3 flex items-center gap-2.5 text-left cursor-pointer"
    >
      <div className="flex-1 min-w-0">
        <div
          style={{
            textShadow: isTasca ? '0 2px 0 #04071A' : '1px 1.5px 0 rgba(20, 24, 36, 0.12)',
          }}
          className="font-title font-bold text-[19px] leading-snug truncate"
        >
          {name}
        </div>
        <div
          className="font-numbers text-[13px] mt-0.5"
          style={{ color: mutedOn(skin, palette.white) }}
        >
          {sub}
        </div>
      </div>
      {trailing}
      <span className="text-[18px] font-bold pl-1 opacity-75">{open ? '▾' : '▸'}</span>
    </div>
  );
};

const ClosedCard: React.FC<{
  item: QueueItem;
  draft?: Draft;
  onOpen: () => void;
}> = ({ item, draft, onOpen }) => {
  const { skin, palette } = useLiftBuddy();
  const ticked = draft?.rows.filter((r) => r.done).length ?? 0;
  const rx = (draft?.item ?? item).target;
  const kg = draft?.targetKg ?? item.target.weight_kg;
  return (
    <div style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}>
      <CardTitle
        name={item.exercise.name}
        sub={`${setsRepsLabel(rx)} · ${fmtKg(kg)} kg`}
        open={false}
        onClick={onOpen}
        trailing={
          ticked > 0 ? (
            <Pill color={palette.butter} bold={false}>
              {ticked} ✓ unsaved
            </Pill>
          ) : undefined
        }
      />
    </div>
  );
};

const DoneCard: React.FC<{ done: DoneExercise }> = ({ done }) => {
  const { skin, palette, isDark } = useLiftBuddy();
  const bg = palette.mint;
  return (
    <div
      style={chunkyStyle(skin, palette, bg, { radius: 16, shadow: 3 })}
      className="px-4 py-3 space-y-1.5"
    >
      <div className="flex items-center gap-2">
        <span
          className="text-[16px] font-bold"
          style={{ color: isDark ? TASCA_GOLD : palette.green }}
        >
          ✓
        </span>
        <span className="font-bold text-[15px] flex-1 truncate">
          {done.item.exercise.name}
        </span>
        <DecisionChip kind={done.kind} />
      </div>
      <div className="font-numbers text-[13px] flex flex-wrap gap-x-3" style={{ color: mutedOn(skin, bg) }}>
        {done.sets.map((s, idx) => (
          <span key={idx}>
            {fmtKg(s.weight_kg)}×{s.reps}
            {s.mini_reps.length > 0 ? `+${s.mini_reps.join('/')}` : ''}
          </span>
        ))}
      </div>
    </div>
  );
};

const OpenCard: React.FC<{
  workout: ActiveWorkout;
  onHowTo: (exerciseId: string) => void;
}> = ({ workout, onHowTo }) => {
  const {
    skin,
    palette,
    openExercise,
    bumpTarget,
    toggleMyo,
    setNote,
    addSet,
  } = useLiftBuddy();
  const ex = workout.current.exercise;
  const [noteOpen, setNoteOpen] = useState(workout.note.length > 0);
  const ticked = workout.rows.filter((r) => r.done).length;
  const eligible = myoEligible(ex);

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, {
        radius: 18,
        shadow: 4,
        shadowColor: palette.orange,
      })}
    >
      <CardTitle
        name={ex.name}
        sub={`${setsRepsLabel(workout.current.target)} · ${fmtKg(workout.targetKg)} kg`}
        open={workout.expanded}
        onClick={() => openExercise(ex.id)}
        trailing={
          !workout.expanded && ticked > 0 ? (
            <Pill color={palette.butter} bold={false}>
              {ticked} ✓ unsaved
            </Pill>
          ) : workout.expanded ? (
            <Pill
              bold={false}
              onClick={() => onHowTo(ex.id)}
            >
              Guide
            </Pill>
          ) : undefined
        }
      />

      {workout.expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* Target line */}
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[13px] leading-snug" style={{ color: mutedOn(skin, palette.white) }}>
                {workout.current.reason ??
                  `First time: pick a weight you could do ${workout.current.target.rep_max} times with good form.`}
              </p>
              {eligible && (
                <div className="mt-2">
                  <ToggleChip
                    selected={Boolean(workout.current.target.myo)}
                    onClick={toggleMyo}
                  >
                    {workout.current.target.myo ? 'Myo-reps ✓' : 'Myo-reps'}
                  </ToggleChip>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <StepButton text="−" description="Lighter" onClick={() => bumpTarget(-1)} />
              <StepButton text="+" description="Heavier" onClick={() => bumpTarget(1)} />
            </div>
          </div>

          {/* Myo-reps guide */}
          {workout.myoAdvice && <MyoLine advice={workout.myoAdvice} />}

          {/* Sets Table */}
          <SetsTable workout={workout} />

          {/* Set advice banner */}
          {workout.advice && <AdviceBanner advice={workout.advice} onMore={addSet} />}

          {/* Note */}
          {noteOpen ? (
            <ChunkyField
              value={workout.note}
              onChange={setNote}
              label="Session note"
              placeholder="grip slipped, slept badly…"
            />
          ) : (
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              style={{ color: mutedOn(skin, palette.white) }}
              className="text-[13px] font-semibold py-1.5 cursor-pointer hover:underline"
            >
              + Add a note
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const StepButton: React.FC<{
  text: string;
  description: string;
  onClick: () => void;
}> = ({ text, description, onClick }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  return (
    <button
      type="button"
      aria-label={description}
      onClick={onClick}
      style={{
        backgroundColor: palette.white,
        color: contentOn(skin, palette.white),
        border: `2.5px solid ${palette.ink}`,
        boxShadow: `0 3px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, ${isTasca ? 0.16 : 0.45})`,
      }}
      className="w-11 h-11 rounded-full text-[20px] font-bold flex items-center justify-center shrink-0 cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-transform"
    >
      {text}
    </button>
  );
};

const MyoLine: React.FC<{ advice: MyoAdvice }> = ({ advice }) => {
  const prefix =
    advice.step === 'activation'
      ? '① Activation set · '
      : advice.step === 'mini_set'
        ? `Mini-set ${advice.mini_done + 1} · ${advice.rest_seconds}s rest · `
        : '✓ Cluster done · ';
  return (
    <p className="text-[13px] font-medium">
      {prefix}
      {advice.message}
    </p>
  );
};

const SetsTable: React.FC<{ workout: ActiveWorkout }> = ({ workout }) => {
  const { skin, palette, updateRow, toggleDone, addSet } = useLiftBuddy();
  const last = workout.current.last?.sets ?? [];
  const t = workout.current.target;
  const myo = Boolean(t.myo);
  const [wheelFor, setWheelFor] = useState<number | null>(null);

  const openWheel = (i: number) => {
    const row = workout.rows[i];
    if (!row || row.done) return;
    if (!row.reps.trim()) {
      const suggestion = String(last[i]?.reps ?? t.rep_min);
      updateRow(i, { ...row, reps: suggestion });
    }
    setWheelFor(i);
  };

  const editingRow = wheelFor !== null ? workout.rows[wheelFor] : undefined;

  return (
    <div className="space-y-2">
      {/* Column headers */}
      <div
        className="grid grid-cols-[28px_1fr_76px_64px_44px] items-center gap-2 px-2 text-[11px] font-bold tracking-wide"
        style={{ color: mutedOn(skin, palette.white) }}
      >
        <span className="text-center">{myo ? 'Clu' : 'Set'}</span>
        <span>Last</span>
        <span className="text-center">Kg</span>
        <span className="text-center">{myo ? 'Act' : 'Reps'}</span>
        <span />
      </div>

      {workout.rows.map((row, i) => {
        const active = !row.done && workout.rows.slice(0, i).every((r) => r.done);
        const prev = last[i]
          ? `${fmtKg(last[i].weight_kg)}×${last[i].reps}${
              last[i].mini_reps.length > 0 ? '+' + last[i].mini_reps.join('/') : ''
            }`
          : '–';
        const rowStyle = active
          ? chunkyStyle(skin, palette, palette.white, {
              radius: 14,
              shadow: 3,
              shadowColor: palette.orange,
            })
          : outlinedStyle(skin, palette, palette.white, { radius: 14 });

        const checkBg = row.done ? palette.green : palette.white;

        return (
          <div key={i} style={rowStyle}>
            <div className="grid grid-cols-[28px_1fr_76px_64px_44px] items-center gap-2 p-1.5">
              <span
                className="text-center font-numbers font-bold text-[14px]"
                style={{ color: active ? palette.orangeDeep : contentOn(skin, palette.white) }}
              >
                {i + 1}
              </span>
              <span
                className="font-numbers text-[12px] truncate"
                style={{ color: mutedOn(skin, palette.white) }}
              >
                {prev}
              </span>
              <WheelCell
                value={row.weight}
                width={76}
                locked={row.done}
                onOpen={() => openWheel(i)}
              />
              <WheelCell
                value={row.reps}
                width={64}
                locked={row.done}
                placeholder={`${t.rep_min}–${t.rep_max}`}
                onOpen={() => openWheel(i)}
              />
              <button
                type="button"
                aria-label={row.done ? `Set ${i + 1} done, tap to undo` : `Mark set ${i + 1} done`}
                onClick={() => toggleDone(i)}
                style={{
                  backgroundColor: checkBg,
                  border: `2.5px solid ${palette.ink}`,
                  borderRadius: `${skinRadius(skin, 12)}px`,
                  boxShadow: `0 2.5px 0 ${palette.shadow}`,
                }}
                className="w-[44px] h-[44px] flex items-center justify-center shrink-0 cursor-pointer active:translate-y-[1.5px] transition-[transform,background-color]"
              >
                <Check
                  className="w-5 h-5"
                  style={{ color: row.done ? '#FFFFFF' : mutedOn(skin, palette.white) }}
                />
              </button>
            </div>

            {t.myo && (
              <MiniSets
                row={row}
                index={i}
                target={t.myo.mini_reps}
                max={t.myo.mini_max}
              />
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={addSet}
        style={{
          backgroundColor: palette.white,
          border: `2.5px solid ${palette.ink}`,
          borderRadius: `${skinRadius(skin, 12)}px`,
          color: contentOn(skin, palette.white),
          boxShadow: `0 3px 0 ${palette.shadow}`,
        }}
        className="w-full h-11 font-bold text-[14px] flex items-center justify-center cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-transform"
      >
        + Add set
      </button>

      {wheelFor !== null && editingRow && !editingRow.done && (
        <SetWheelsModal
          title={`${myo ? 'Cluster' : 'Set'} ${wheelFor + 1}`}
          row={editingRow}
          weights={weightChoices(
            workout.current.exercise,
            workout.targetKg,
            editingRow.weight
          )}
          repsLabel={myo ? 'Activation reps' : 'Reps'}
          onChange={(next) => updateRow(wheelFor, next)}
          onTick={() => {
            const idx = wheelFor;
            setWheelFor(null);
            toggleDone(idx);
          }}
          onDismiss={() => setWheelFor(null)}
        />
      )}
    </div>
  );
};

const WheelCell: React.FC<{
  value: string;
  width: number;
  locked: boolean;
  placeholder?: string;
  onOpen: () => void;
}> = ({ value, width, locked, placeholder = '', onOpen }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const bg = locked ? palette.grey : palette.inputFill;
  return (
    <button
      type="button"
      disabled={locked}
      onClick={locked ? undefined : onOpen}
      style={{
        width: `${width}px`,
        backgroundColor: bg,
        color: contentOn(skin, bg),
        border: locked ? `1.5px solid transparent` : `2.5px solid ${palette.ink}`,
        borderRadius: `${skinRadius(skin, 10)}px`,
        boxShadow: locked
          ? undefined
          : isTasca
            ? `inset 0 2px 0 rgba(0, 0, 0, 0.35), 0 2px 0 ${palette.shadow}`
            : `inset 0 2px 0 rgba(20, 24, 36, 0.08), 0 2px 0 ${palette.shadow}`,
      }}
      className={`h-[44px] flex items-center justify-center font-numbers text-[15px] font-semibold shrink-0 transition-[colors,transform] ${
        locked ? 'cursor-default' : 'cursor-pointer active:translate-y-[1px]'
      }`}
    >
      {value ? (
        <span>{value}</span>
      ) : (
        <span className="text-[12px]" style={{ color: mutedOn(skin, bg) }}>
          {placeholder}
        </span>
      )}
    </button>
  );
};

const MiniSets: React.FC<{
  row: SetRow;
  index: number;
  target: number;
  max: number;
}> = ({ row, index, target, max }) => {
  const { skin, palette, addMini, updateMini, removeMini } = useLiftBuddy();
  const [wheel, setWheel] = useState<number | null>(null);
  const activeVal = wheel !== null ? row.minis[wheel] : undefined;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pl-10 pr-2 pb-2.5">
      <span
        className="text-[11px] font-bold tracking-wide mr-1"
        style={{ color: mutedOn(skin, palette.white) }}
      >
        Mini
      </span>
      {row.minis.map((reps, j) => (
        <WheelCell
          key={j}
          value={reps}
          width={44}
          locked={row.done}
          placeholder={String(target)}
          onOpen={() => setWheel(j)}
        />
      ))}
      {!row.done && row.minis.length < max + 2 && (
        <Pill
          color={palette.butter}
          onClick={() => {
            const nextIdx = row.minis.length;
            addMini(index, String(target));
            setWheel(nextIdx);
          }}
        >
          {row.minis.length === 0 ? '+ mini-set' : '+'}
        </Pill>
      )}
      {row.minis.length === 0 && row.done && (
        <span className="font-numbers text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
          none
        </span>
      )}
      {wheel !== null && activeVal !== undefined && !row.done && (
        <MiniWheelModal
          title={`Mini-set ${wheel + 1}`}
          value={activeVal}
          onChange={(v) => updateMini(index, wheel, v)}
          onRemove={
            wheel === row.minis.length - 1
              ? () => {
                  setWheel(null);
                  removeMini(index);
                }
              : undefined
          }
          onDismiss={() => setWheel(null)}
        />
      )}
    </div>
  );
};

const RestCard: React.FC<{
  endsAt: number;
  onAdjust: (sec: number) => void;
  onStop: () => void;
}> = ({ endsAt, onAdjust, onStop }) => {
  const { skin, palette } = useLiftBuddy();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);

  const left = Math.max(0, Math.floor((endsAt - now) / 1000));
  const mins = Math.floor(left / 60);
  const secs = String(left % 60).padStart(2, '0');
  const bg = left === 0 ? palette.lime : palette.sky;

  return (
    <div
      style={chunkyStyle(skin, palette, bg, {
        radius: 16,
        shadow: 3,
      })}
      className="px-3.5 py-2 flex items-center gap-2"
    >
      <div className="flex-1 min-w-0 flex items-baseline gap-3">
        <span className="font-numbers text-[26px] leading-none font-bold">
          {mins}:{secs}
        </span>
        <span className="text-[12px] font-medium truncate" style={{ color: mutedOn(skin, bg) }}>
          {left === 0 ? 'Rest over. Go get it.' : "Rest & breathe."}
        </span>
      </div>
      <Pill color={palette.butter} onClick={() => onAdjust(-15)}>
        −15s
      </Pill>
      <Pill color={palette.butter} onClick={() => onAdjust(15)}>
        +15s
      </Pill>
      <Pill onClick={onStop}>✕</Pill>
    </div>
  );
};

const AdviceBanner: React.FC<{ advice: SetAdvice; onMore: () => void }> = ({
  advice,
  onMore,
}) => {
  const { skin, palette, voice, isDrama, isTasca, motion } = useLiftBuddy();
  if (advice.kind === 'required') return null;

  const color =
    advice.kind === 'stop' ? palette.pink : palette.lime;
  const title =
    advice.kind === 'optional'
      ? voice.adviceOneMore
      : advice.kind === 'stop'
        ? voice.adviceStop
        : voice.adviceComplete;
  const sfx =
    advice.kind === 'optional'
      ? voice.sfxOneMore
      : advice.kind === 'stop'
        ? voice.sfxStop
        : voice.sfxComplete;

  if (isDrama) {
    return (
      <div
        key={`${advice.kind}-${advice.message}`}
        className={`flex flex-col items-center gap-2 py-1.5 ${motion ? 'anim-pop' : ''}`}
      >
        <div className="self-start">
          <Sticker text={sfx} />
        </div>
        <Caption text={title} fontSize={24} align="center" />
        <div
          style={chunkyStyle(skin, palette, color, { radius: 999, border: 2, shadow: 2 })}
          className="px-4 py-1.5 text-center font-semibold text-[13px]"
        >
          {advice.message}
        </div>
        {advice.kind === 'optional' && (
          <Pill color={palette.white} onClick={onMore}>
            + One more set ♥
          </Pill>
        )}
        {advice.kind === 'stop' && (
          <Pill color={palette.white} bold={false} onClick={onMore}>
            One more anyway
          </Pill>
        )}
      </div>
    );
  }

  return (
    <div
      style={chunkyStyle(skin, palette, color, { radius: 16, shadow: 3 })}
      className="px-4 py-3 flex items-center gap-3 anim-pop"
    >
      <div className="flex-1 min-w-0">
        {isTasca && (
          <div
            className="font-pixel font-bold text-[18px] leading-tight"
            style={{ color: TASCA_GOLD }}
          >
            {sfx}
          </div>
        )}
        <div className="font-bold text-[15px]">{title}</div>
        <div className="text-[13px]" style={{ color: mutedOn(skin, color) }}>
          {advice.message}
        </div>
      </div>
      {advice.kind === 'optional' && (
        <Pill color={palette.white} onClick={onMore}>
          + Set
        </Pill>
      )}
      {advice.kind === 'stop' && (
        <Pill color={palette.white} bold={false} onClick={onMore}>
          One more
        </Pill>
      )}
    </div>
  );
};
