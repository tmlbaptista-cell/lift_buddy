import React from 'react';
import { Settings } from 'lucide-react';
import { formatTodayPill } from '../core/dates';
import { fmtKg, setsRepsLabel } from '../core/engine';
import type { DecisionKind, Plan, QueueItem } from '../core/types';
import {
  Bubble,
  ChunkyButton,
  Pill,
  ReorderableList,
  RoundButton,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { Mascot } from '../components/Mascots';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, mutedOn, skinRadius } from '../theme/skins';

export const DecisionChip: React.FC<{ kind?: DecisionKind }> = ({ kind }) => {
  const { skin, palette } = useLiftBuddy();
  let label = 'New';
  let color = palette.grey;
  if (kind === 'increase') {
    label = '↑ Up';
    color = palette.lime;
  } else if (kind === 'hold') {
    label = '= Hold';
    color = palette.grey;
  } else if (kind === 'retry') {
    label = '↻ Retry';
    color = palette.butter;
  } else if (kind === 'deload') {
    label = '↓ Deload';
    color = palette.peach;
  }
  return (
    <span
      style={{
        backgroundColor: color,
        color: contentOn(skin, color),
        border: `2px solid ${palette.ink}`,
        borderRadius: `${skinRadius(skin, 999)}px`,
        boxShadow: `0 1.5px 0 ${palette.shadow}`,
      }}
      className="px-2.5 py-0.5 text-[12px] font-bold whitespace-nowrap shrink-0"
    >
      {label}
    </span>
  );
};

export const TodayScreen: React.FC<{
  onStart: () => void;
  onSettings: () => void;
}> = ({ onStart, onSettings }) => {
  const {
    skin,
    palette,
    voice,
    isDrama,
    isTasca,
    paintsBackground,
    plans,
    selectedPlanId,
    queue,
    outlook,
    schedule,
    justFinished,
    dismissFinished,
    selectPlan,
    moveQueue,
    skipNext,
    undoSkip,
    openCoach,
    startWorkout,
  } = useLiftBuddy();

  const plan = plans.find((p) => p.id === selectedPlanId);

  const platoLine = (): string => {
    const name = plan?.name.toLowerCase() ?? '';
    if (isDrama || isTasca) {
      if (!plan) return voice.noPlan();
      if (outlook && outlook.done_today > 0 && plan.id === outlook.next_plan_id) {
        return voice.doneToday(plan.letter);
      }
      if (plan.alternative_for) return voice.alternative(plan.name);
      return voice.tonight(plan.letter, plan.name);
    }
    if (!plan) return voice.noPlan();
    if (outlook && outlook.done_today > 0 && plan.id === outlook.next_plan_id) {
      return `Done for today! Up next: ${plan.letter}. Or go again, I won't stop you.`;
    }
    if (plan.alternative_for) return `${plan.name} version today. Making do, like a champ.`;
    if (name.includes('push')) return 'Today we push heavy things away from us.';
    if (name.includes('pull')) return 'Today we pull heavy things toward us.';
    if (name.includes('leg')) return "Leg day. Stairs are tomorrow's problem.";
    if (name.includes('arm')) return 'Arm day. Sleeves will be tested.';
    if (name.includes('upper')) return 'Upper body. Arms, shoulders, the works.';
    return `Plan ${plan.letter}: ${plan.name}. Let's lift.`;
  };

  const mains = plans.filter((p) => !p.alternative_for);
  const rot = schedule.rotation;
  const tabs = [...mains].sort((a, b) => {
    const ia = rot.indexOf(a.id);
    const ib = rot.indexOf(b.id);
    return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
  });
  const shownMain = plan?.alternative_for ?? plan?.id;
  const versions = shownMain ? plans.filter((p) => p.alternative_for === shownMain) : [];

  const handleStart = () => {
    if (startWorkout()) onStart();
  };

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.sky } : undefined}
      className="flex-1 flex flex-col px-4 md:px-6 pt-4 pb-3 gap-4 min-h-0 overflow-y-auto md:overflow-hidden anim-enter lb-textured-canvas"
    >
      {/* Mobile Top Bar (desktop uses AppShell header) */}
      <div className="flex md:hidden items-center w-full gap-2 shrink-0">
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-bold truncate" style={{ color: palette.ink }}>
            {formatTodayPill()}
          </div>
          {outlook && (
            <div className="text-[12px] font-medium" style={{ color: palette.muted }}>
              {outlook.week_done}/{outlook.per_week} sessions this week
              {outlook.week_done >= outlook.per_week ? ' · goal hit' : ''}
            </div>
          )}
        </div>
        <Pill color={palette.butter} onClick={() => openCoach('next_session')}>
          ✦ Coach
        </Pill>
        <RoundButton ariaLabel="Settings" onClick={onSettings} size={42}>
          <Settings className="w-5 h-5" />
        </RoundButton>
      </div>

      {/* Finished workout banner */}
      {justFinished !== null && (
        <button
          type="button"
          onClick={dismissFinished}
          style={chunkyStyle(skin, palette, palette.lime, { radius: 16, shadow: 3 })}
          className="w-full px-4 py-3 text-left font-bold text-[14px] cursor-pointer shrink-0 anim-pop"
        >
          {voice.workoutDone(justFinished)}
        </button>
      )}

      {/* Main Responsive Workspace */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[360px_1fr] md:gap-6 gap-3.5">
        {/* Left column: Mascot, Weekly Progress, Plan Selector, Start CTA */}
        <div className="flex flex-col gap-3.5 shrink-0 md:justify-between">
          <div className="space-y-3.5">
            {/* Desktop date + week strip */}
            <div className="hidden md:flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold" style={{ color: palette.muted }}>
                {formatTodayPill()}
              </span>
              {outlook && (
                <span className="text-[13px] font-bold font-numbers" style={{ color: palette.ink }}>
                  {outlook.week_done}/{outlook.per_week} this week
                </span>
              )}
            </div>

            {/* Mascot + Speech Bubble */}
            <div className="flex items-center gap-3.5">
              <Mascot mood="happy" size={88} />
              <div className="flex-1 min-w-0">
                <Bubble text={platoLine()} />
              </div>
            </div>

            {/* Week progress dots */}
            {outlook && (
              <div
                style={outlinedStyle(skin, palette, palette.white, { radius: 14 })}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="text-[13px] font-bold whitespace-nowrap" style={{ color: contentOn(skin, palette.white) }}>
                  This week
                </span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {Array.from({ length: Math.max(outlook.per_week, outlook.week_done) }).map((_, i) => (
                    <span
                      key={i}
                      style={{
                        backgroundColor: i < outlook.week_done ? palette.orange : palette.grey,
                        border: `1.5px solid ${palette.ink}`,
                        boxShadow: i < outlook.week_done ? `0 1.5px 0 ${palette.shadow}` : undefined,
                      }}
                      className="w-3 h-3 rounded-full inline-block transition-colors"
                    />
                  ))}
                  <span className="text-[12px] font-numbers font-bold ml-1" style={{ color: mutedOn(skin, palette.white) }}>
                    {outlook.week_done}/{outlook.per_week}
                  </span>
                </div>
              </div>
            )}

            {plans.length === 0 ? (
              <div
                style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
                className="p-4 text-[15px] font-semibold"
              >
                No plans yet. Make one in the Plans tab to get started.
              </div>
            ) : (
              <>
                {/* Plan Tabs */}
                <div className="space-y-2">
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {tabs.map((p) => (
                      <PlanTab
                        key={p.id}
                        plan={p}
                        selected={p.id === shownMain}
                        isNext={p.id === outlook?.next_plan_id}
                        onClick={() => selectPlan(p.id)}
                      />
                    ))}
                  </div>

                  {/* Alternatives */}
                  {shownMain && versions.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                      <span className="text-[12px] font-bold shrink-0 mr-0.5" style={{ color: palette.muted }}>
                        Version:
                      </span>
                      <ToggleChip
                        selected={selectedPlanId === shownMain}
                        onClick={() => selectPlan(shownMain)}
                      >
                        Regular
                      </ToggleChip>
                      {versions.map((v) => (
                        <ToggleChip
                          key={v.id}
                          selected={selectedPlanId === v.id}
                          onClick={() => selectPlan(v.id)}
                        >
                          {v.name}
                        </ToggleChip>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Desktop Start CTA pinned cleanly below controls */}
          {plans.length > 0 && (
            <div className="hidden md:block pt-2">
              <ChunkyButton
                onClick={handleStart}
                enabled={queue.length > 0}
                fontSize={19}
                height={54}
                className="w-full"
              >
                Start workout
              </ChunkyButton>
            </div>
          )}
        </div>

        {/* Right column: Queue + Rotation Strip */}
        {plans.length > 0 && (
          <div className="flex-1 flex flex-col min-h-0 gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title font-bold text-[18px]">
                {plan ? `${plan.letter} · ${plan.name}` : 'Up next'}
              </h2>
              <span className="text-[12px] font-medium font-numbers" style={{ color: palette.muted }}>
                {queue.length} {queue.length === 1 ? 'exercise' : 'exercises'}
              </span>
            </div>

            <div className="flex-1 md:overflow-y-auto min-h-0 pr-0.5">
              {queue.length === 0 ? (
                <div
                  style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
                  className="p-4 text-[14px]"
                >
                  This plan has no exercises yet. Add exercises in Plans.
                </div>
              ) : (
                <ReorderableList
                  items={queue}
                  keyOf={(item) => item.exercise.id}
                  onMove={moveQueue}
                  spacing={8}
                  renderItem={(item, _idx, dragging, handle) => (
                    <QueueCard item={item} dragging={dragging} handle={handle} />
                  )}
                />
              )}
            </div>

            {/* Rotation strip */}
            {outlook && (
              <div className="flex items-center gap-2 min-h-[38px] shrink-0 pt-1">
                <span className="text-[12px] font-medium flex-1 truncate" style={{ color: palette.muted }}>
                  {outlook.after.length > 0
                    ? `Up next: ${outlook.after
                        .map((id) => plans.find((p) => p.id === id)?.letter ?? '?')
                        .join(' → ')}`
                    : ''}
                </span>
                {outlook.skipped_today ? (
                  <Pill onClick={() => undoSkip(outlook.skipped_today!.id)}>
                    Skipped{' '}
                    {plans.find((p) => p.id === outlook.skipped_today?.plan_id)?.letter ?? '?'} · undo
                  </Pill>
                ) : (
                  outlook.next_plan_id &&
                  outlook.after.length > 0 && (
                    <Pill onClick={skipNext}>
                      Skip {plans.find((p) => p.id === outlook.next_plan_id)?.letter ?? '?'}
                    </Pill>
                  )
                )}
              </div>
            )}

            {/* Mobile Start CTA */}
            <div className="md:hidden shrink-0 pt-0.5">
              <ChunkyButton
                onClick={handleStart}
                enabled={queue.length > 0}
                fontSize={19}
                height={54}
                className="w-full"
              >
                LET&apos;S GOOO
              </ChunkyButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const PlanTab: React.FC<{
  plan: Plan;
  selected: boolean;
  isNext: boolean;
  onClick: () => void;
}> = ({ plan, selected, isNext, onClick }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const bg = selected ? (isTasca ? palette.orange : palette.ink) : palette.white;
  const fg = contentOn(skin, bg);
  const sub = mutedOn(skin, bg);
  const style = chunkyStyle(skin, palette, bg, {
    radius: 14,
    border: 2.5,
    shadow: selected ? 5 : 3,
    shadowColor: selected ? (isTasca ? palette.shadow : palette.blue) : palette.shadow,
  });
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      style={style}
      className="min-w-[82px] max-w-[140px] h-[62px] shrink-0 flex flex-col items-center justify-center px-3 cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-transform"
    >
      <div className="flex items-center gap-1.5">
        <span
          style={{
            color: fg,
            textShadow: selected ? '0 1.5px 0 rgba(0,0,0,0.35)' : '1px 1.5px 0 rgba(20,24,36,0.14)',
          }}
          className="text-[19px] font-title font-bold leading-none"
        >
          {plan.letter}
        </span>
        {isNext && (
          <span
            style={{
              backgroundColor: selected ? palette.lime : palette.orange,
              color: contentOn(skin, selected ? palette.lime : palette.orange),
              borderRadius: `${skinRadius(skin, 999)}px`,
            }}
            className="px-1.5 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap"
          >
            Next
          </span>
        )}
      </div>
      <span
        style={{ color: sub }}
        className="text-[12px] font-medium truncate max-w-full mt-1"
      >
        {plan.name}
      </span>
    </button>
  );
};

export const QueueCard: React.FC<{
  item: QueueItem;
  dragging?: boolean;
  handle?: React.ReactNode;
}> = ({ item, dragging = false, handle }) => {
  const { skin, palette } = useLiftBuddy();
  const t = item.target;
  const boxStyle = dragging
    ? chunkyStyle(skin, palette, palette.white, {
        radius: 16,
        shadow: 4,
        shadowColor: palette.orange,
      })
    : outlinedStyle(skin, palette, palette.white, { radius: 16 });
  return (
    <div
      style={boxStyle}
      className={`w-full flex items-center gap-2.5 py-2.5 pr-3.5 transition-shadow ${handle ? 'pl-0' : 'pl-3.5'}`}
    >
      {handle}
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[15px] leading-snug truncate">
          {item.exercise.name}
        </div>
        <div
          className="font-numbers text-[12px] truncate mt-0.5"
          style={{ color: mutedOn(skin, palette.white) }}
        >
          {item.exercise.tags[0] || item.exercise.muscle} · {setsRepsLabel(t)} ·{' '}
          {fmtKg(t.weight_kg)} kg
        </div>
      </div>
      <DecisionChip kind={item.chip} />
    </div>
  );
};
