import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AiProvider, AiTestResult, CoachProfile, Experience, Goal } from '../core/types';
import {
  ChunkyButton,
  ChunkyField,
  Pill,
  RoundButton,
  Switch,
  ToggleChip,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { SkinPreviewBox } from '../components/Mascots';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, HOT_PINK, mutedOn, SKINS, TASCA_GOLD } from '../theme/skins';

const PROVIDERS: AiProvider[] = ['gemini', 'claude', 'openai', 'compatible'];
const GOALS: Goal[] = ['muscle', 'strength', 'general', 'fat_loss'];
const EXPERIENCES: Experience[] = ['beginner', 'intermediate', 'advanced'];

function providerLabel(p: AiProvider): string {
  switch (p) {
    case 'gemini':
      return 'Gemini';
    case 'claude':
      return 'Claude';
    case 'openai':
      return 'ChatGPT';
    case 'compatible':
      return 'Other';
  }
}

function providerHowTo(p: AiProvider): string {
  switch (p) {
    case 'gemini':
      return 'Free key: aistudio.google.com → Get API key.';
    case 'claude':
      return 'Key: console.anthropic.com → API keys (pay as you go).';
    case 'openai':
      return 'Key: platform.openai.com → API keys (pay as you go).';
    case 'compatible':
      return 'Any OpenAI-compatible server: OpenRouter (https://openrouter.ai/api/v1), Mistral, Groq, or a local server with Ollama or LM Studio.';
  }
}

function providerCompany(p: AiProvider): string {
  switch (p) {
    case 'gemini':
      return 'Google';
    case 'claude':
      return 'Anthropic';
    case 'openai':
      return 'OpenAI';
    case 'compatible':
      return 'the server you enter';
  }
}

function goalLabel(g: Goal): string {
  switch (g) {
    case 'muscle':
      return 'Build muscle';
    case 'strength':
      return 'Get stronger';
    case 'general':
      return 'Stay fit';
    case 'fat_loss':
      return 'Lose fat, keep muscle';
  }
}

function expLabel(e: Experience): string {
  switch (e) {
    case 'beginner':
      return 'Under 1 year';
    case 'intermediate':
      return '1–4 years';
    case 'advanced':
      return '4+ years';
  }
}

export const SettingsScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const {
    skin,
    palette,
    paintsBackground,
    isDrama,
    isTasca,
    motionSetting,
    systemAllowsMotion,
    setSkin,
    setMotionSetting,
    ai,
    profile,
    loadAiFor,
    saveAi,
    testAi,
    saveProfile,
  } = useLiftBuddy();

  const [picked, setPicked] = useState<AiProvider>(ai?.provider ?? 'gemini');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [base, setBase] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

  const shown = loadAiFor(picked);
  useEffect(() => {
    const s = loadAiFor(picked);
    setModel(s.model);
    setBase(s.base_url);
    setKey('');
    setTestResult(null);
  }, [loadAiFor, picked, ai]);

  const inUse = ai?.provider === picked && ai?.ready;
  const hasDraftOrSavedKey = key.trim().length > 0 || shown.has_key;

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testAi({
      provider: picked,
      key: key.trim().length > 0 ? key.trim() : null,
      model,
      baseUrl: picked === 'compatible' ? base : null,
    });
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div
      style={!paintsBackground ? { backgroundColor: palette.sky } : undefined}
      className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-5 anim-enter lb-textured-canvas"
    >
      <div className="flex items-center gap-3 md:hidden">
        <RoundButton ariaLabel="Back" onClick={onBack} size={42}>
          <ArrowLeft className="w-5 h-5" />
        </RoundButton>
        <h1 className="font-title font-bold text-[28px] leading-tight">Settings</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Left Column: Look & Animations */}
        <div className="space-y-4">
          <h2 className="font-title font-bold text-[26px] leading-tight">Look</h2>
          <div className="grid grid-cols-3 gap-2.5" role="radiogroup">
            {SKINS.map((s) => {
              const selected = skin === s.id;
              const shadowCol =
                s.id === 'drama' ? HOT_PINK : s.id === 'tasca' ? TASCA_GOLD : palette.shadow;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSkin(s.id)}
                  style={
                    selected
                      ? chunkyStyle(skin, palette, palette.white, {
                          radius: 18,
                          shadow: 4,
                          shadowColor: shadowCol,
                        })
                      : {
                          ...outlinedStyle(skin, palette, palette.white, { radius: 18 }),
                          opacity: 0.85,
                        }
                  }
                  className="p-2.5 flex flex-col gap-1.5 text-left cursor-pointer transition-opacity hover:opacity-100"
                >
                  <SkinPreviewBox skinId={s.id} />
                  <div className="font-bold text-[14px] leading-tight">{s.label}</div>
                  <div
                    className="text-[11px] leading-snug"
                    style={{ color: mutedOn(skin, palette.white) }}
                  >
                    {s.blurb}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            style={chunkyStyle(skin, palette, palette.white, { radius: 18, shadow: 3 })}
            className="p-4 flex items-center gap-3"
          >
            <div className="flex-1 min-w-0">
              <div className="font-bold text-[15px]">
                {isDrama ? 'Island vibes (animations)' : isTasca ? 'Animações' : 'Animations'}
              </div>
              <p className="text-[12px] mt-0.5 leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
                {!systemAllowsMotion
                  ? 'Off because your device "Reduce motion" setting is on.'
                  : isTasca
                    ? 'Luzes a piscar e o tasqueiro a brindar. Off is calmer and easier on the battery.'
                    : 'Waves, floating hearts, pop-in captions. Off is calmer and easier on the battery.'}
              </p>
            </div>
            <Switch
              checked={motionSetting && systemAllowsMotion}
              disabled={!systemAllowsMotion}
              onChange={setMotionSetting}
              ariaLabel="Animations"
            />
          </div>

          {profile && <ProfileSection start={profile} onSave={saveProfile} />}
        </div>

        {/* Right Column: AI Coach */}
        <div
          style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
          className="p-4 md:p-5 space-y-3.5"
        >
          <div>
            <h2 className="font-title font-bold text-[24px] leading-tight">AI coach</h2>
            <p className="text-[13px] mt-1 leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
              Pick an AI for tune-ups mid-workout, targets for next time, and plan reviews. Everything else works without it.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PROVIDERS.map((p) => {
              const active = ai?.provider === p && ai?.ready;
              return (
                <ToggleChip key={p} selected={picked === p} onClick={() => setPicked(p)}>
                  {providerLabel(p)}
                  {active ? ' ✓' : ''}
                </ToggleChip>
              );
            })}
          </div>

          <p className="text-[12px]" style={{ color: mutedOn(skin, palette.white) }}>
            {providerHowTo(picked)}
          </p>

          <div
            style={outlinedStyle(skin, palette, inUse ? palette.lime : palette.grey, {
              radius: 14,
            })}
            className="px-3.5 py-2.5 font-bold text-[14px]"
          >
            {inUse
              ? `In use${shown.has_key ? ` · key ${shown.key_hint}` : ''}`
              : shown.has_key
                ? `Key saved (${shown.key_hint}) · not in use`
                : 'No key yet'}
          </div>

          {picked === 'compatible' && (
            <ChunkyField
              value={base}
              onChange={(v) => {
                setBase(v.trim());
                setTestResult(null);
              }}
              label="Server address"
              placeholder="https://openrouter.ai/api/v1"
              type="url"
            />
          )}

          <ChunkyField
            value={key}
            onChange={(v) => {
              setKey(v.trim());
              setTestResult(null);
            }}
            label={
              shown.has_key
                ? 'Replace key'
                : picked === 'compatible'
                  ? 'API key (if needed)'
                  : 'API key'
            }
            placeholder={
              picked === 'gemini'
                ? 'AIza…'
                : picked === 'claude'
                  ? 'sk-ant-…'
                  : picked === 'openai'
                    ? 'sk-…'
                    : 'optional'
            }
            type="password"
          />

          <ChunkyField
            value={model}
            onChange={(v) => {
              setModel(v.trim());
              setTestResult(null);
            }}
            label="Model"
            placeholder={shown.default_model || 'e.g. llama3.1:8b'}
          />

          {testResult && (
            <div
              style={chunkyStyle(
                skin,
                palette,
                testResult.ok ? palette.lime : palette.pink,
                { radius: 14, shadow: 3 }
              )}
              className="p-3.5 space-y-2 text-[13px] anim-pop"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[14px]">
                  {testResult.ok
                    ? '✓ Connection works'
                    : testResult.stage === 'auth'
                      ? '✕ API key rejected'
                      : testResult.stage === 'model'
                        ? '✕ Model not found'
                        : testResult.stage === 'quota'
                          ? '✕ Quota or billing limit'
                          : testResult.stage === 'format'
                            ? '✕ Request format rejected'
                            : '✕ Connection failed'}
                </span>
                {testResult.status && (
                  <span
                    style={{
                      backgroundColor: palette.white,
                      color: contentOn(skin, palette.white),
                      border: `1.5px solid ${palette.ink}`,
                    }}
                    className="px-2 py-0.5 rounded-full font-numbers text-[11px] font-bold"
                  >
                    HTTP {testResult.status}
                  </span>
                )}
              </div>
              <p className="font-medium leading-snug">{testResult.message}</p>
              {testResult.detail && (
                <p
                  className="font-numbers text-[11px] leading-relaxed break-words opacity-90"
                  style={{
                    color: mutedOn(
                      skin,
                      testResult.ok ? palette.lime : palette.pink
                    ),
                  }}
                >
                  Detail: {testResult.detail}
                </p>
              )}
              {testResult.availableModels && testResult.availableModels.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold">
                    {testResult.ok
                      ? 'Other models available on this key:'
                      : 'Models this key can use (tap to select):'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {testResult.availableModels.slice(0, 6).map((m) => (
                      <Pill
                        key={m}
                        color={m === model ? palette.butter : palette.white}
                        bold={m === model}
                        onClick={() => {
                          setModel(m);
                          setTestResult(null);
                        }}
                      >
                        {m}
                      </Pill>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-[12px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
            When you ask, your plans, recent sessions, notes, and this week&apos;s sets are sent to {providerCompany(picked)} with your key. Keys stay in this browser.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <ChunkyButton
              color={palette.butter}
              enabled={!testing && (picked === 'compatible' || hasDraftOrSavedKey)}
              height={48}
              fontSize={15}
              onClick={() => void runTest()}
              className="flex-1"
            >
              {testing
                ? 'Testing…'
                : key.trim().length > 0
                  ? 'Test before saving'
                  : 'Test saved key'}
            </ChunkyButton>

            <ChunkyButton
              onClick={() => {
                saveAi(
                  picked,
                  key.length > 0 ? key : null,
                  model,
                  picked === 'compatible' ? base : null
                );
                setKey('');
                setTestResult(null);
              }}
              height={48}
              fontSize={15}
              className="flex-1"
            >
              {inUse ? 'Save' : `Use ${providerLabel(picked)}`}
            </ChunkyButton>
          </div>

          {shown.has_key && (
            <ChunkyButton
              color={palette.white}
              onClick={() => {
                saveAi(picked, '', model, null);
                setTestResult(null);
              }}
              className="w-full"
            >
              Remove key
            </ChunkyButton>
          )}
        </div>
      </div>
    </div>
  );
};

const ProfileSection: React.FC<{
  start: CoachProfile;
  onSave: (p: CoachProfile) => void;
}> = ({ start, onSave }) => {
  const { skin, palette } = useLiftBuddy();
  const [p, setP] = useState<CoachProfile>(start);
  const [age, setAge] = useState(start.age !== undefined ? String(start.age) : '');

  useEffect(() => {
    setP(start);
    setAge(start.age !== undefined ? String(start.age) : '');
  }, [start]);

  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 3 })}
      className="p-4 md:p-5 space-y-3.5"
    >
      <div>
        <h2 className="font-title font-bold text-[24px] leading-tight">About you</h2>
        <p className="text-[13px] mt-0.5" style={{ color: mutedOn(skin, palette.white) }}>
          The coach reads this every time you ask. All optional.
        </p>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-[14px]">Goal</div>
        <div className="flex flex-wrap gap-1.5">
          {GOALS.map((g) => (
            <ToggleChip key={g} selected={p.goal === g} onClick={() => setP({ ...p, goal: g })}>
              {goalLabel(g)}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-[14px]">Training experience</div>
        <div className="flex flex-wrap gap-1.5">
          {EXPERIENCES.map((e) => (
            <ToggleChip
              key={e}
              selected={p.experience === e}
              onClick={() => setP({ ...p, experience: e })}
            >
              {expLabel(e)}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-[14px]">Days a week</div>
        <div className="flex flex-wrap gap-1.5">
          {[2, 3, 4, 5, 6, 7].map((d) => (
            <ToggleChip
              key={d}
              selected={p.days_per_week === d}
              onClick={() =>
                setP({ ...p, days_per_week: p.days_per_week === d ? undefined : d })
              }
            >
              {d}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-[14px]">Minutes per workout</div>
        <div className="flex flex-wrap gap-1.5">
          {[30, 45, 60, 75, 90].map((m) => (
            <ToggleChip
              key={m}
              selected={p.session_minutes === m}
              onClick={() =>
                setP({ ...p, session_minutes: p.session_minutes === m ? undefined : m })
              }
            >
              {m}
            </ToggleChip>
          ))}
        </div>
      </div>

      <ChunkyField
        value={age}
        onChange={(v) => setAge(v.replace(/\D/g, '').slice(0, 3))}
        label="Age"
        placeholder="optional"
        inputMode="numeric"
      />

      <ChunkyField
        value={p.limits}
        onChange={(v) => setP({ ...p, limits: v.slice(0, 300) })}
        label="Injuries or limits"
        placeholder="e.g. left shoulder impingement, no barbell at my gym"
      />

      <div
        style={outlinedStyle(skin, palette, palette.grey, { radius: 14 })}
        className="px-3.5 py-2.5 flex items-center gap-3"
      >
        <div className="flex-1 min-w-0">
          <div className="font-bold text-[14px]">Review after each workout</div>
          <p className="text-[12px]" style={{ color: mutedOn(skin, palette.grey) }}>
            Coach gives feedback after you finish. Nothing changes until you tap Apply.
          </p>
        </div>
        <Switch
          checked={p.review_after_workout}
          onChange={(on) => setP({ ...p, review_after_workout: on })}
          ariaLabel="Review after each workout"
        />
      </div>

      <ChunkyButton
        onClick={() => {
          const parsedAge = parseInt(age, 10);
          onSave({
            ...p,
            age: Number.isFinite(parsedAge) && parsedAge >= 12 && parsedAge <= 100 ? parsedAge : undefined,
          });
        }}
        className="w-full"
      >
        Save profile
      </ChunkyButton>
    </div>
  );
};
