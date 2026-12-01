import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CALIBRATION_PROTOCOL } from '../core/calibration';
import { fmtKg } from '../core/engine';
import type {
  Calibration,
  CalibrationResult,
  OneRmSource,
  PctRow,
  TestPlan,
} from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  Pill,
  RoundButton,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, enduranceColor, enduranceLabel, mutedOn } from '../theme/skins';

function parseKg(s: string): number | undefined {
  const n = Number(s.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

export const CalibrationScreen: React.FC<{
  id: string;
  onBack: () => void;
}> = ({ id, onBack }) => {
  const {
    skin,
    palette,
    paintsBackground,
    exercises,
    loadCalibration,
    forgetCalibration,
    planCalibrationTest,
    calibrate,
  } = useLiftBuddy();

  const ex = exercises.find((e) => e.id === id);
  const current = useMemo(() => (ex ? loadCalibration(ex.id) : null), [ex, loadCalibration]);

  const [tested, setTested] = useState(true);
  const [oneRm, setOneRm] = useState('');
  const [topKg, setTopKg] = useState('');
  const [topReps, setTopReps] = useState(1);
  const [topRir, setTopRir] = useState(0);
  const [plan, setPlan] = useState<TestPlan | null>(null);
  const [reps, setReps] = useState('');
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [updatePlans, setUpdatePlans] = useState(true);
  const [saved, setSaved] = useState(false);
  const [showTip, setShowTip] = useState(false);

  const reset = () => {
    setPlan(null);
    setResult(null);
    setSaved(false);
  };

  const getSource = (): { src: OneRmSource; kg: number } | null => {
    if (tested) {
      const kg = parseKg(oneRm);
      return kg && kg > 0 ? { src: { kind: 'tested' }, kg } : null;
    }
    const kg = parseKg(topKg);
    return kg && kg > 0
      ? { src: { kind: 'top_set', weight_kg: kg, reps: topReps, rir: topRir }, kg: 0 }
      : null;
  };

  const srcData = getSource();
  const parsedReps = parseInt(reps, 10);
  const validReps = Number.isFinite(parsedReps) && parsedReps >= 1 && parsedReps <= 60;

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.sky } : undefined}
      className="flex-1 flex flex-col min-h-0 anim-enter lb-textured-canvas"
    >
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <RoundButton ariaLabel="Back" onClick={onBack} size={42}>
              <ArrowLeft className="w-5 h-5" />
            </RoundButton>
            <div className="flex-1 min-w-0">
              <h1 className="font-title font-bold text-[28px] leading-tight">80% 1RM test</h1>
              <p className="font-semibold text-[14px] truncate" style={{ color: palette.muted }}>
                {ex?.name ?? id}
              </p>
            </div>
            <RoundButton
              ariaLabel="How the test works"
              onClick={() => setShowTip((s) => !s)}
              size={40}
            >
              <span className="font-bold text-[16px]">i</span>
            </RoundButton>
          </div>

          {showTip && (
            <div
              style={chunkyStyle(skin, palette, palette.white, { radius: 16, shadow: 3 })}
              className="p-4 text-[13px] leading-relaxed"
            >
              {CALIBRATION_PROTOCOL}
            </div>
          )}

          {!ex ? (
            <p className="font-title font-bold text-[20px]">Exercise not found.</p>
          ) : (
            <>
              {current && (() => {
                const bg = enduranceColor(skin, current.calibration.muscle_endurance_profile);
                return (
                  <div
                    style={chunkyStyle(skin, palette, bg, { radius: 18, shadow: 3 })}
                    className="p-4 space-y-2.5"
                  >
                    <div className="font-bold text-[15px]">
                      {current.own
                        ? `Current result · ${current.calibration.date}`
                        : `Borrowed from ${current.from_exercise} (same muscle)`}
                    </div>
                    <ResultBody cal={current.calibration} table={current.table} cardFill={bg} />
                    {current.own ? (
                      <Pill
                        color={palette.white}
                        bold={false}
                        onClick={() => forgetCalibration(ex.id)}
                      >
                        Forget this result
                      </Pill>
                    ) : (
                      <p className="text-[12px]" style={{ color: mutedOn(skin, bg) }}>
                        Test this exercise to get its own range.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Step 1 */}
              <StepCard n={1} title="Your 1RM">
                <div className="flex flex-wrap gap-1.5">
                  <ToggleChip
                    selected={tested}
                    onClick={() => {
                      setTested(true);
                      reset();
                    }}
                  >
                    I tested it
                  </ToggleChip>
                  <ToggleChip
                    selected={!tested}
                    onClick={() => {
                      setTested(false);
                      reset();
                    }}
                  >
                    From a heavy set (1–3 reps)
                  </ToggleChip>
                </div>
                {tested ? (
                  <ChunkyField
                    value={oneRm}
                    onChange={(v) => {
                      setOneRm(v.slice(0, 6));
                      reset();
                    }}
                    label="1RM (kg)"
                    placeholder="100"
                    inputMode="decimal"
                  />
                ) : (
                  <>
                    <ChunkyField
                      value={topKg}
                      onChange={(v) => {
                        setTopKg(v.slice(0, 6));
                        reset();
                      }}
                      label="Top set weight (kg)"
                      placeholder="95"
                      inputMode="decimal"
                    />
                    <span className="block text-[13px] font-bold">Reps</span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3].map((r) => (
                        <ToggleChip
                          key={r}
                          selected={topReps === r}
                          onClick={() => {
                            setTopReps(r);
                            reset();
                          }}
                        >
                          {r}
                        </ToggleChip>
                      ))}
                    </div>
                    <span className="block text-[13px] font-bold">Reps left in the tank</span>
                    <div className="flex gap-1.5 flex-wrap">
                      {[0, 1, 2].map((r) => (
                        <ToggleChip
                          key={r}
                          selected={topRir === r}
                          onClick={() => {
                            setTopRir(r);
                            reset();
                          }}
                        >
                          {r === 0 ? '0 · failure' : String(r)}
                        </ToggleChip>
                      ))}
                    </div>
                  </>
                )}
                <ChunkyButton
                  color={palette.white}
                  enabled={Boolean(srcData)}
                  fontSize={15}
                  height={48}
                  onClick={() => {
                    if (!srcData) return;
                    const tp = planCalibrationTest(ex.id, srcData.src, srcData.kg);
                    if (tp) setPlan(tp);
                  }}
                  className="w-full"
                >
                  Work out my test load
                </ChunkyButton>
              </StepCard>

              {/* Step 2 */}
              {plan && (
                <StepCard n={2} title="Do the test">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="font-numbers text-[38px] leading-none font-bold">
                      {fmtKg(plan.test_load_kg)} kg
                    </span>
                    <span className="text-[13px]" style={{ color: mutedOn(skin, palette.white) }}>
                      80% of {fmtKg(plan.one_rm_kg)} kg
                      {Math.abs(plan.test_pct - 0.8) > 0.001
                        ? ` (≈${Math.round(plan.test_pct * 100)}% after rounding)`
                        : ''}
                    </span>
                  </div>
                  <span className="block text-[13px] font-bold">Warm-up</span>
                  <div className="text-[13px] font-numbers" style={{ color: mutedOn(skin, palette.white) }}>
                    {plan.warmup.map((w) => `${fmtKg(w.weight_kg)} kg × ${w.reps}`).join('  →  ')}
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
                    {CALIBRATION_PROTOCOL}
                  </p>
                  <ChunkyField
                    value={reps}
                    onChange={(v) => {
                      setReps(v.replace(/\D/g, '').slice(0, 2));
                      setResult(null);
                      setSaved(false);
                    }}
                    label={`Reps to failure at ${fmtKg(plan.test_load_kg)} kg (AMRAP)`}
                    placeholder="8"
                    inputMode="numeric"
                  />
                  <ChunkyButton
                    enabled={validReps}
                    fontSize={15}
                    height={48}
                    onClick={() => {
                      if (!srcData || !validReps) return;
                      const res = calibrate(ex.id, srcData.src, srcData.kg, parsedReps, false, false);
                      if (res) setResult(res);
                    }}
                    className="w-full"
                  >
                    Show my rep range
                  </ChunkyButton>
                </StepCard>
              )}

              {/* Step 3 */}
              {result && (
                <StepCard n={3} title="Your rep range">
                  <ResultBody
                    cal={result.calibration}
                    table={result.table}
                    workingKg={result.working_weight_kg}
                    cardFill={palette.white}
                  />
                  {result.notes.map((n, idx) => (
                    <p key={idx} className="text-[13px] leading-relaxed">
                      • {n}
                    </p>
                  ))}
                  {!saved && (
                    <>
                      <div>
                        <ToggleChip
                          selected={updatePlans}
                          onClick={() => setUpdatePlans((u) => !u)}
                        >
                          {updatePlans ? '✓ Also update my plans' : 'Also update my plans'}
                        </ToggleChip>
                      </div>
                      <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
                        Saved ranges are used for new plan entries and progression targets. Myo-rep clusters keep their 12–20 activation set.
                      </p>
                    </>
                  )}
                </StepCard>
              )}
            </>
          )}
        </div>
      </div>

      {ex && result && !saved && (
        <div
          style={{ backgroundColor: palette.white, borderTop: `2.5px solid ${palette.ink}` }}
          className="px-4 md:px-6 py-3 shrink-0"
        >
          <div className="max-w-3xl mx-auto">
            <ChunkyButton
              onClick={() => {
                if (!srcData || !validReps) return;
                const res = calibrate(
                  ex.id,
                  srcData.src,
                  srcData.kg,
                  parsedReps,
                  true,
                  updatePlans
                );
                if (res) {
                  setResult(res);
                  setSaved(true);
                }
              }}
              className="w-full"
            >
              Save calibration
            </ChunkyButton>
          </div>
        </div>
      )}
    </div>
  );
};

const StepCard: React.FC<{
  n: number;
  title: string;
  children: React.ReactNode;
}> = ({ n, title, children }) => {
  const { skin, palette } = useLiftBuddy();
  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 18, shadow: 3 })}
      className="p-4 space-y-3"
    >
      <div className="flex items-center gap-2.5">
        <span
          style={{
            backgroundColor: palette.ink,
            color: contentOn(skin, palette.ink),
            boxShadow: `0 2px 0 ${palette.shadow}`,
          }}
          className="w-7 h-7 rounded-full font-bold text-[13px] flex items-center justify-center shrink-0"
        >
          {n}
        </span>
        <h3 className="font-title font-bold text-[19px]">{title}</h3>
      </div>
      {children}
    </div>
  );
};

const ResultBody: React.FC<{
  cal: Calibration;
  table: PctRow[];
  workingKg?: number;
  cardFill: string;
}> = ({ cal, table, workingKg, cardFill }) => {
  const { skin, palette } = useLiftBuddy();
  const sub = mutedOn(skin, cardFill);
  return (
    <div className="space-y-2.5">
      <div className="text-[13px] font-bold">
        {enduranceLabel(cal.muscle_endurance_profile)} · {cal.tested_80pct_reps} reps @ 80%
      </div>
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="font-numbers text-[36px] leading-none font-bold">
          {cal.custom_rep_range.min_reps}–{cal.custom_rep_range.max_reps}
        </span>
        <span className="text-[14px]" style={{ color: sub }}>
          reps per set{workingKg !== undefined ? ` · start at ${fmtKg(workingKg)} kg` : ''}
        </span>
      </div>
      <p className="text-[12px]" style={{ color: sub }}>
        You do {cal.rep_modifier.toFixed(2)}× the textbook (Epley) reps at the same %1RM, so targets below use your own curve.
      </p>
      <div
        style={outlinedStyle(skin, palette, palette.white, { radius: 14 })}
        className="p-3 space-y-1.5 text-[13px]"
      >
        <div
          className="grid grid-cols-4 text-[11px] font-bold tracking-wide"
          style={{ color: mutedOn(skin, palette.white) }}
        >
          <span>%1RM</span>
          <span>Kg</span>
          <span>You</span>
          <span>Textbook</span>
        </div>
        {table.map((r, i) => (
          <div key={i} className="grid grid-cols-4 font-numbers">
            <span>{Math.round(r.pct * 100)}%</span>
            <span>{fmtKg(r.weight_kg)}</span>
            <span className="font-bold">{Math.round(r.reps)}</span>
            <span style={{ color: mutedOn(skin, palette.white) }}>{Math.round(r.textbook_reps)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
