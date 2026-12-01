import React, { useEffect, useState } from 'react';
import { CalendarDays, List, Search, Star } from 'lucide-react';
import { IslandBackground, TascaBackground } from './components/Mascots';
import { LiftBuddyProvider, useLiftBuddy } from './hooks/useLiftBuddy';
import { CalibrationScreen } from './screens/CalibrationScreen';
import { CoachSheet } from './screens/CoachSheet';
import { ExerciseEditScreen } from './screens/ExerciseEditScreen';
import { ExerciseScreen } from './screens/ExerciseScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { PlanEditorScreen, PlansScreen } from './screens/PlansScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TodayScreen } from './screens/TodayScreen';
import { VolumeScreen } from './screens/VolumeScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { contentOn, skinRadius } from './theme/skins';

type Route =
  | { name: 'today' }
  | { name: 'workout' }
  | { name: 'library' }
  | { name: 'exercise'; id: string }
  | { name: 'exercise-edit'; id: string }
  | { name: 'calibrate'; id: string }
  | { name: 'plans' }
  | { name: 'plan'; id: string }
  | { name: 'stats' }
  | { name: 'volume' }
  | { name: 'settings' };

type TabName = 'today' | 'library' | 'plans' | 'stats';

const TABS: { route: TabName; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { route: 'today', label: 'Today', Icon: CalendarDays },
  { route: 'library', label: 'Library', Icon: Search },
  { route: 'plans', label: 'Plans', Icon: List },
  { route: 'stats', label: 'Stats', Icon: Star },
];

const DESKTOP_NAV: { route: TabName | 'settings'; label: string }[] = [
  { route: 'today', label: 'Today' },
  { route: 'library', label: 'Library' },
  { route: 'plans', label: 'Plans' },
  { route: 'stats', label: 'Stats' },
  { route: 'settings', label: 'Settings' },
];

const AppShell: React.FC = () => {
  const {
    skin,
    palette,
    isDrama,
    isTasca,
    paintsBackground,
    workout,
    message,
    clearMessage,
    openCoach,
    cancelOptimize,
  } = useLiftBuddy();

  const [stack, setStack] = useState<Route[]>([{ name: 'today' }]);
  const current = stack[stack.length - 1];

  const push = (r: Route) => setStack((prev) => [...prev, r]);
  const pop = () => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  const switchTab = (tab: TabName | 'settings') => setStack([{ name: tab }]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(clearMessage, 3500);
    return () => clearTimeout(t);
  }, [clearMessage, message]);

  const showBottomBar =
    current.name === 'today' ||
    current.name === 'library' ||
    current.name === 'plans' ||
    current.name === 'stats';

  const activeNav = (() => {
    if (current.name === 'exercise' || current.name === 'exercise-edit' || current.name === 'calibrate') {
      return 'library';
    }
    if (current.name === 'plan') return 'plans';
    if (current.name === 'volume') return 'stats';
    if (current.name === 'workout') return 'today';
    return current.name;
  })();

  const frameRadius = skinRadius(skin, 24);

  return (
    <div
      style={{
        backgroundColor: paintsBackground ? 'transparent' : palette.canvas,
        color: palette.ink,
      }}
      className="relative min-h-dvh w-full flex justify-center md:px-6 md:py-5 overflow-x-hidden"
    >
      {isDrama && <IslandBackground />}
      {isTasca && <TascaBackground />}

      <div
        style={{
          backgroundColor: paintsBackground ? palette.scrim : palette.canvas,
          borderColor: palette.ink,
          backdropFilter: paintsBackground ? 'blur(4px)' : undefined,
          boxShadow: `0 12px 0 ${palette.shadow}`,
        }}
        className={`relative z-10 w-full max-w-5xl h-dvh md:h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden md:border-[2.5px] lb-textured-canvas ${
          isTasca ? 'md:rounded-md' : 'md:rounded-[24px]'
        }`}
      >
        {/* Desktop 3-Zone Top Bar */}
        {current.name !== 'workout' && (
          <header
            style={{
              backgroundColor: palette.white,
              borderBottom: `2.5px solid ${palette.ink}`,
              boxShadow: `0 3px 0 ${palette.shadow}`,
            }}
            className="relative z-10 hidden md:flex items-center justify-between gap-8 px-6 h-16 shrink-0"
          >
            <button
              type="button"
              onClick={() => switchTab('today')}
              style={{
                textShadow: isTasca
                  ? '0 2.5px 0 #04071A'
                  : isDrama
                    ? '1.5px 2.5px 0 rgba(38, 13, 46, 0.22)'
                    : '0 1px 0 rgba(255, 255, 255, 0.9), 1.5px 2.5px 0 rgba(20, 24, 36, 0.2)',
              }}
              className="font-title text-[24px] tracking-tight whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
            >
              <span>Lift Buddy</span>
            </button>

            <nav aria-label="Primary desktop" className="flex items-center gap-6">
              {DESKTOP_NAV.map(({ route, label }) => {
                const selected = activeNav === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => switchTab(route)}
                    style={{
                      color: selected ? palette.ink : palette.muted,
                      borderBottomColor: selected ? palette.orange : 'transparent',
                    }}
                    className={`py-1.5 text-[14px] whitespace-nowrap shrink-0 border-b-[3px] transition-colors cursor-pointer ${
                      selected ? 'font-bold' : 'font-medium hover:opacity-80'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => openCoach(workout ? 'mid_session' : 'next_session')}
                style={{
                  backgroundColor: palette.butter,
                  color: contentOn(skin, palette.butter),
                  border: `2.5px solid ${palette.ink}`,
                  borderRadius: `${skinRadius(skin, 999)}px`,
                  boxShadow: `0 3px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, 0.45)`,
                }}
                className="px-4 py-1.5 min-h-[40px] text-[13px] font-bold whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-transform"
              >
                ✦ Coach
              </button>
            </div>
          </header>
        )}

        {/* Active Screen */}
        <main className="flex-1 flex flex-col min-h-0">
          {current.name === 'today' && (
            <TodayScreen
              onStart={() => push({ name: 'workout' })}
              onSettings={() => push({ name: 'settings' })}
            />
          )}
          {current.name === 'workout' && (
            <WorkoutScreen
              onExit={() => setStack([{ name: 'today' }])}
              onHowTo={(id) => push({ name: 'exercise', id })}
            />
          )}
          {current.name === 'library' && (
            <LibraryScreen
              onOpen={(id) => push({ name: 'exercise', id })}
              onAdd={() => push({ name: 'exercise-edit', id: 'new' })}
            />
          )}
          {current.name === 'exercise' && (
            <ExerciseScreen
              id={current.id}
              onBack={pop}
              onEdit={(id) => push({ name: 'exercise-edit', id })}
              onCalibrate={(id) => push({ name: 'calibrate', id })}
            />
          )}
          {current.name === 'calibrate' && (
            <CalibrationScreen id={current.id} onBack={pop} />
          )}
          {current.name === 'exercise-edit' && (
            <ExerciseEditScreen
              id={current.id}
              onDone={(savedId) => {
                if (current.id === 'new' && savedId) {
                  setStack((prev) => [...prev.slice(0, -1), { name: 'exercise', id: savedId }]);
                } else {
                  pop();
                }
              }}
            />
          )}
          {current.name === 'plans' && (
            <PlansScreen
              onEdit={(id) => push({ name: 'plan', id })}
              onNew={() => push({ name: 'plan', id: 'new' })}
            />
          )}
          {current.name === 'plan' && (
            <PlanEditorScreen id={current.id} onDone={pop} />
          )}
          {current.name === 'stats' && (
            <ProgressScreen onVolume={() => push({ name: 'volume' })} />
          )}
          {current.name === 'volume' && (
            <VolumeScreen
              onBack={() => {
                cancelOptimize();
                pop();
              }}
            />
          )}
          {current.name === 'settings' && <SettingsScreen onBack={pop} />}
        </main>

        {/* Mobile Bottom Tab Bar */}
        {showBottomBar && (
          <nav
            aria-label="Primary"
            style={{
              backgroundColor: palette.white,
              borderTop: `2.5px solid ${palette.ink}`,
            }}
            className="md:hidden shrink-0 h-16 w-full grid grid-cols-4 px-2"
          >
            {TABS.map(({ route, label, Icon }) => {
              const selected = current.name === route;
              const activeBg = isTasca ? palette.orange : palette.lime;
              return (
                <button
                  key={route}
                  type="button"
                  onClick={() => switchTab(route)}
                  className="flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer"
                >
                  <span
                    style={{
                      backgroundColor: selected ? activeBg : 'transparent',
                      color: selected ? contentOn(skin, activeBg) : palette.muted,
                      border: selected ? `2px solid ${palette.ink}` : '2px solid transparent',
                      boxShadow: selected ? `0 2px 0 ${palette.shadow}` : undefined,
                      borderRadius: `${skinRadius(skin, 999)}px`,
                    }}
                    className="px-4 py-0.5 flex items-center justify-center transition-colors duration-150"
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span
                    style={{ color: selected ? palette.ink : palette.muted }}
                    className={`text-[11px] leading-none whitespace-nowrap ${
                      selected ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Snackbar toast */}
        {message && (
          <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm pointer-events-auto">
            <button
              type="button"
              onClick={clearMessage}
              style={{
                backgroundColor: palette.ink,
                color: contentOn(skin, palette.ink),
                border: `2px solid ${palette.white}`,
                borderRadius: `${Math.min(frameRadius, 14)}px`,
              }}
              className="w-full px-4 py-3 text-[14px] font-semibold text-left shadow-lg cursor-pointer anim-pop"
            >
              {message}
            </button>
          </div>
        )}

        {/* Coach modal sheet */}
        <CoachSheet onSettings={() => push({ name: 'settings' })} />
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <LiftBuddyProvider>
    <AppShell />
  </LiftBuddyProvider>
);

export default App;
