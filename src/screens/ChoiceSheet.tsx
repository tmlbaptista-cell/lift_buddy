import React, { useState } from 'react';
import { fmtKg } from '../core/engine';
import type { DecisionKind } from '../core/types';
import {
  ChunkyButton,
  Pill,
  chunkyStyle,
  outlinedStyle,
} from '../components/Chunky';
import { Caption, IslandBackground, Mascot, TascaBackground } from '../components/Mascots';
import { useLiftBuddy, type PendingChoice } from '../hooks/useLiftBuddy';
import { contentOn, mutedOn } from '../theme/skins';

interface ChoiceOption {
  kind: DecisionKind;
  title: string;
  detail: string;
}

export const ChoiceSheet: React.FC<{
  pending: PendingChoice;
  onChoose: (kind: DecisionKind) => void;
}> = ({ pending, onChoose }) => {
  const { skin, palette, voice, isDrama, isTasca, paintsBackground, motion } = useLiftBuddy();
  const rec = pending.outcome.recommendation;
  if (!rec) return null;

  const weight = rec.next.weight_kg;
  const options: ChoiceOption[] =
    rec.decision.kind === 'deload'
      ? [
          {
            kind: 'deload',
            title: `Back off to ${fmtKg(rec.decision.to_kg)} kg`,
            detail: `Then climb back up. ${voice.coach}'s pick.`,
          },
          {
            kind: 'retry',
            title: `Try ${fmtKg(rec.decision.from_kg)} kg again`,
            detail: 'Bad day? One more shot.',
          },
        ]
      : [
          {
            kind: 'retry',
            title: `Try ${fmtKg(weight)} kg again`,
            detail: `One rough session doesn't count. ${voice.coach}'s pick.`,
          },
          {
            kind: 'deload',
            title: 'Back off a bit',
            detail: 'If it felt way too heavy.',
          },
        ];

  const [picked, setPicked] = useState<DecisionKind>(options[0].kind);
  const offDay = pending.outcome.flags.includes('off_day');

  return (
    <div
      style={{ backgroundColor: paintsBackground ? 'transparent' : palette.pink }}
      className="fixed inset-0 z-40 flex flex-col overflow-y-auto lb-textured-canvas"
    >
      {isDrama && <IslandBackground night />}
      {isTasca && <TascaBackground />}

      <div
        style={{
          backgroundColor: paintsBackground ? palette.scrim : 'transparent',
          backdropFilter: paintsBackground ? 'blur(4px)' : undefined,
        }}
        className="relative z-10 flex-1 w-full flex flex-col justify-center"
      >
        <div className="w-full max-w-md mx-auto flex flex-col gap-3.5 p-5 pb-10">
          <div className="text-center text-[12px] font-bold tracking-wide" style={{ color: palette.ink }}>
            {pending.exerciseName}
          </div>

          {isDrama ? (
            <>
              <div className={motion ? 'anim-pop' : ''}>
                <Caption
                  text={voice.roughHeadline(pending.exerciseName, offDay)}
                  fontSize={26}
                  align="center"
                />
              </div>
              <div className="flex justify-center">
                <Mascot mood="tired" size={104} />
              </div>
              <TextMessage from={pending.exerciseName} body={rec.reason} />
              <Caption text={voice.nextTimePrompt} fontSize={19} fill="#FFFFFF" />
            </>
          ) : (
            <>
              <div
                style={chunkyStyle(skin, palette, palette.white, { radius: 20, shadow: 4 })}
                className="p-4 text-center"
              >
                <h2 className="font-title font-bold text-[22px] leading-snug">
                  {voice.roughHeadline(pending.exerciseName, offDay)}
                </h2>
              </div>
              <div className="flex justify-center">
                <Mascot mood="tired" size={120} />
              </div>
              <div
                style={outlinedStyle(skin, palette, palette.white, { radius: 16 })}
                className="p-3.5 text-[14px] leading-relaxed"
              >
                {rec.reason}
              </div>
              <h3 className="font-bold text-[15px]">{voice.nextTimePrompt}</h3>
            </>
          )}

          <div className="flex flex-col gap-2.5" role="radiogroup">
            {options.map((o, i) => {
              const selected = o.kind === picked;
              const style = selected
                ? chunkyStyle(skin, palette, palette.white, { radius: 16, shadow: 4 })
                : {
                    ...outlinedStyle(skin, palette, palette.white, { radius: 16 }),
                    opacity: 0.9,
                  };
              return (
                <button
                  key={o.kind}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPicked(o.kind)}
                  style={style}
                  className="w-full p-3.5 flex items-center gap-3 text-left cursor-pointer transition-opacity"
                >
                  <span
                    style={{
                      borderColor: palette.ink,
                      backgroundColor: selected ? palette.ink : 'transparent',
                    }}
                    className="w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center"
                  >
                    {selected && (
                      <span
                        style={{ backgroundColor: contentOn(skin, palette.ink) }}
                        className="w-2 h-2 rounded-full"
                      />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-[15px]">{o.title}</div>
                    <div className="text-[12px] mt-0.5" style={{ color: mutedOn(skin, palette.white) }}>
                      {o.detail}
                    </div>
                  </div>
                  {i === 0 && <Pill color={palette.lime}>{voice.coachPicks}</Pill>}
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <ChunkyButton
              onClick={() => onChoose(picked)}
              className="w-full"
              height={54}
            >
              {voice.deloadCta(picked === 'deload')}
            </ChunkyButton>
          </div>
        </div>
      </div>
    </div>
  );
};

const TextMessage: React.FC<{ from: string; body: string }> = ({ from, body }) => {
  const { skin, palette } = useLiftBuddy();
  return (
    <div
      style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 3 })}
      className="p-3.5 space-y-2"
    >
      <div className="flex items-center justify-between">
        <span className="font-bold text-[14px]">{from}</span>
        <span className="text-[12px] font-numbers" style={{ color: mutedOn(skin, palette.white) }}>
          23:47
        </span>
      </div>
      <div
        style={{
          backgroundColor: palette.grey,
          color: contentOn(skin, palette.grey),
        }}
        className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm text-[14px] leading-relaxed"
      >
        {body} 🥺
      </div>
    </div>
  );
};
