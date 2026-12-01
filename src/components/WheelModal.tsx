import React, { useEffect, useRef } from 'react';
import { fmtKg } from '../core/engine';
import type { Exercise } from '../core/types';
import { exerciseIncrement, clampExerciseKg } from '../core/engine';
import { useLiftBuddy, type SetRow } from '../hooks/useLiftBuddy';
import { contentOn, mutedOn, skinRadius } from '../theme/skins';
import { ChunkyButton, chunkyStyle } from './Chunky';

const ITEM_HEIGHT = 46;
const VISIBLE = 5;

export function weightChoices(ex: Exercise, targetKg: number, current: string): number[] {
  const step = exerciseIncrement(ex);
  const lo = clampExerciseKg(ex, 0);
  const top = ex.max_kg ?? Math.max(targetKg * 2, targetKg + 40, lo + 40);
  const list: number[] = [];
  for (let v = lo; v <= top + 0.001 && list.length < 600; v += step) {
    list.push(Math.round(v * 100) / 100);
  }
  const curVal = parseFloat(current.replace(',', '.'));
  if (Number.isFinite(curVal) && !list.some((x) => Math.abs(x - curVal) < 0.01)) {
    list.push(curVal);
  }
  return list.sort((a, b) => a - b);
}

export const Wheel: React.FC<{
  values: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  label: string;
  width?: number;
}> = ({ values, selectedIndex, onSelect, label, width = 104 }) => {
  const { skin, palette } = useLiftBuddy();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const ignoreScroll = useRef(false);

  const clamped = Math.max(0, Math.min(values.length - 1, selectedIndex));

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    ignoreScroll.current = true;
    el.scrollTop = clamped * ITEM_HEIGHT;
    const t = setTimeout(() => {
      ignoreScroll.current = false;
    }, 80);
    return () => clearTimeout(t);
  }, [clamped]);

  const handleScroll = () => {
    if (ignoreScroll.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const idx = Math.round(el.scrollTop / ITEM_HEIGHT);
    const bounded = Math.max(0, Math.min(values.length - 1, idx));
    if (bounded !== clamped) {
      onSelect(bounded);
    }
  };

  if (values.length === 0) return null;

  const activeText = contentOn(skin, palette.inputFill);
  const inactiveText = mutedOn(skin, palette.white);

  return (
    <div className="flex flex-col items-center" style={{ width: `${width}px` }}>
      <span
        className="text-[12px] font-bold tracking-tight mb-1.5"
        style={{ color: mutedOn(skin, palette.white) }}
      >
        {label}
      </span>
      <div
        className="relative w-full overflow-hidden"
        style={{ height: `${ITEM_HEIGHT * VISIBLE}px` }}
      >
        {/* Center selection highlight */}
        <div
          className="pointer-events-none absolute left-0 right-0 z-0"
          style={{
            top: `${ITEM_HEIGHT * 2}px`,
            height: `${ITEM_HEIGHT}px`,
            backgroundColor: palette.inputFill,
            border: `2px solid ${palette.ink}`,
            borderRadius: `${skinRadius(skin, 12)}px`,
          }}
        />
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative z-10 h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
          style={{
            paddingTop: `${ITEM_HEIGHT * 2}px`,
            paddingBottom: `${ITEM_HEIGHT * 2}px`,
          }}
        >
          {values.map((v, i) => {
            const dist = Math.abs(i - clamped);
            return (
              <button
                key={`${v}-${i}`}
                type="button"
                onClick={() => {
                  onSelect(i);
                  if (scrollRef.current) {
                    scrollRef.current.scrollTo({ top: i * ITEM_HEIGHT, behavior: 'smooth' });
                  }
                }}
                style={{
                  height: `${ITEM_HEIGHT}px`,
                  color: dist === 0 ? activeText : inactiveText,
                  opacity: dist === 0 ? 1 : dist === 1 ? 0.85 : 0.45,
                }}
                className={`w-full snap-center flex items-center justify-center font-numbers cursor-pointer transition-opacity ${
                  dist === 0 ? 'text-[24px] font-bold' : 'text-[18px] font-medium'
                }`}
              >
                {v}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const SetWheelsModal: React.FC<{
  title: string;
  row: SetRow;
  weights: number[];
  repsLabel: string;
  onChange: (row: SetRow) => void;
  onTick: () => void;
  onDismiss: () => void;
}> = ({ title, row, weights, repsLabel, onChange, onTick, onDismiss }) => {
  const { skin, palette, motion } = useLiftBuddy();
  const kgVal = parseFloat(row.weight.replace(',', '.'));
  const wIdx = Math.max(
    0,
    weights.findIndex((w) => Number.isFinite(kgVal) && Math.abs(w - kgVal) < 0.01)
  );
  const repsList = Array.from({ length: 61 }, (_, i) => i);
  const parsedReps = parseInt(row.reps, 10);
  const rIdx = Math.max(0, Math.min(60, Number.isFinite(parsedReps) ? parsedReps : 8));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 5 })}
        className={`w-full max-w-sm p-5 flex flex-col items-center gap-3.5 ${motion ? 'anim-pop' : ''}`}
      >
        <h3 className="font-title font-bold text-[21px]">{title}</h3>
        <div className="flex gap-4 items-center justify-center">
          <Wheel
            values={weights.map(fmtKg)}
            selectedIndex={wIdx}
            onSelect={(idx) => onChange({ ...row, weight: fmtKg(weights[idx]) })}
            label="Kg"
            width={112}
          />
          <Wheel
            values={repsList.map(String)}
            selectedIndex={rIdx}
            onSelect={(idx) => onChange({ ...row, reps: String(repsList[idx]) })}
            label={repsLabel}
            width={98}
          />
        </div>
        <div className="flex w-full gap-2.5">
          <ChunkyButton color={palette.white} fontSize={15} height={46} onClick={onDismiss} className="flex-1">
            Done
          </ChunkyButton>
          <ChunkyButton fontSize={15} height={46} onClick={onTick} className="flex-[1.4]">
            Tick set ✓
          </ChunkyButton>
        </div>
      </div>
    </div>
  );
};

export const MiniWheelModal: React.FC<{
  title: string;
  value: string;
  onChange: (val: string) => void;
  onRemove?: () => void;
  onDismiss: () => void;
}> = ({ title, value, onChange, onRemove, onDismiss }) => {
  const { skin, palette, motion } = useLiftBuddy();
  const repsList = Array.from({ length: 31 }, (_, i) => i);
  const parsed = parseInt(value, 10);
  const idx = Math.max(0, Math.min(30, Number.isFinite(parsed) ? parsed : 4));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 5 })}
        className={`w-full max-w-sm p-5 flex flex-col items-center gap-3.5 ${motion ? 'anim-pop' : ''}`}
      >
        <h3 className="font-title font-bold text-[21px]">{title}</h3>
        <Wheel
          values={repsList.map(String)}
          selectedIndex={idx}
          onSelect={(i) => onChange(String(repsList[i]))}
          label="Reps"
        />
        <div className="flex w-full gap-2.5">
          {onRemove && (
            <ChunkyButton color={palette.white} fontSize={15} height={46} onClick={onRemove} className="flex-1">
              Remove
            </ChunkyButton>
          )}
          <ChunkyButton fontSize={15} height={46} onClick={onDismiss} className="flex-1">
            Done
          </ChunkyButton>
        </div>
      </div>
    </div>
  );
};
