# Lift Buddy 🏋️

Gym tracker with plans A–E, set logging, automatic weight progression and
deload suggestions, and an optional AI coach (Gemini, Claude, ChatGPT or your own model). Rust everywhere it matters.

```
crates/
  core/     liftbuddy-core   — models, progression & set advice, note flags, rotation,
                               volume optimizer, myo-reps, 80% test, coach prompt/checks (no I/O)
  mobile/   liftbuddy-mobile — what the phone links: UniFFI API, on-device SQLite, AI calls
android/    Kotlin/Compose app — thin UI over liftbuddy-mobile
```

Everything lives on the phone and works offline. The only network call is the
AI coach, and only when you ask it something.

## How decisions work

Every exercise in a plan has a **rep range** (e.g. 8–12) and a **set range**
(e.g. 2–4; or fixed, e.g. 3). Each exercise has a goal:

* **Growth** (default; hip thrusts, raises, curls…): **reps → sets → weight.**
  Do the minimum sets, then keep adding sets while your reps hold up. Once
  *every* set up to the maximum reaches the top of the range, go one weight
  step heavier. Reps drop at the new weight, so the set count drops back by
  itself and builds up again.
* **Strength** (squat, bench, RDL in the starter library): **reps → weight.**
  Heavier as soon as the minimum sets all reach the top of the range.

**Live set advice.** After each set you tick, Plato says *keep going* (below the
minimum), *one more?* (reps holding up), *fine to stop here* (reps dropped off),
or *all sets done*. "Dropped off" means below the bottom of the rep range for
strength, or below ~5 reps for growth: hard, low-rep sets near failure still
build muscle (Robinson et al. 2024), so growth work keeps going longer. It's a
fatigue and recovery call, not "junk volume": more volume has diminishing
returns (Pelland et al. 2024) and trained lifters didn't grow more from big
volume jumps (Barsuhn et al. 2024). You can always do one more anyway.

**Reps in reserve (RIR).** The app no longer asks for it while you log. The
engine still understands it for older logs that have it (top of the range with
~3+ reps left → double weight step; short of the range with reps left → no
strike), but without it progression runs on reps and weight alone.

| Last session (minimum sets) | Next session |
|---|---|
| Ready to go heavier (see goal above) | **+1 step**, within the machine's limits |
| In range, or a little short | **Hold** the weight; more reps / more sets |
| Clearly short (≥ 25% under minimum reps) | **Retry** the same weight |
| Clearly short **2× in a row** at the same weight | **Deload** −12.5%, rounded to a real pin/plate |

Only sets at the prescribed weight count, and misses are judged on the
**minimum sets** only, so stopping extra sets early never counts against you.
Each exercise also has a **weight step** and optional **lightest/heaviest
weight** (e.g. a pin stack: 5 kg steps from 5 to 120 kg); Plato only suggests
weights the machine can actually be set to.

**Notes** ("knee hurt", "slept badly") are flagged by a small keyword matcher on
the phone: pain never allows a weight increase; an off day turns a deload into
"same weight again". The rule thresholds are fixed defaults (no nightly tuning).

## AI coach

Optional. Settings → **AI coach**: pick a provider, paste its key, **Use**.

| Provider | Key from | Default model |
|---|---|---|
| Gemini (Google) | aistudio.google.com → Get API key (free tier) | `gemini-4-hydrogen` |
| Claude (Anthropic) | console.anthropic.com → API keys | `claude-sonnet-5-5` |
| ChatGPT (OpenAI) | platform.openai.com → API keys | `gpt-6.2-sol` |
| Other (OpenAI-compatible) | whatever the server needs (often none) | you type it |

*Other* covers OpenRouter (`https://openrouter.ai/api/v1`), Mistral, Groq and
models on your own computer with Ollama (`http://<pc-ip>:11434/v1`) or LM
Studio: enter the server address and model name. Each provider keeps its own
key and model, so you can switch back and forth. The model field can be
changed any time a provider renames its models.

**Test connection** (Settings, before or after saving) checks everything in
one go and tells you *where* it fails: settings, key, model, quota/billing,
request format or network, with the provider's own error text and how long it
took. It also **lists the models your key can use** (Gemini's useful ones
first, no embedding or image models); tap one, then Save. Testing never saves
anything. When the coach hits an error, **Test & fix in Settings** takes you
straight there.

Then tap **✦ Coach** (on Today, or in the workout header) and pick:

* **Today's workout** (during a workout): tweaks to what's left, e.g. fewer
  sets or a lighter weight after a bad first set, or "only 20 minutes left".
* **Next session**: one-off targets for the next time you do an exercise.
* **My plan**: a review of the whole rotation (weekly sets per muscle vs. the
  10–20 target, exercise choice, session length) with updates, additions,
  removals and swaps.

* **Workout review** (opens by itself when you finish a workout; switch it
  off under Settings → About you): honest feedback on what you just did and
  next-session targets where it would change the app's own plan.

**What the coach knows.** Every request carries:
* **About you** (Settings): goal (build muscle, get stronger, stay fit, lose
  fat), training age, age, days a week, minutes per workout, injuries or
  limits. It won't suggest exercises that clash with a listed limit.
* **The app's own plan for next time**, per exercise (target, call such as
  up / hold / deload, and why), so the coach only overrides it with a reason.
* **Its recent advice** (the last 10 of 20 kept) and whether you applied each
  one, so it doesn't repeat skipped advice and can follow up on what you
  tried. You can see the same list under *Recent advice* in the coach sheet.

Type a question or tap a quick one ("Something hurts", "Is my volume right?").
The answer is a short summary and at most three suggestions, each with a
reason and an **Apply** button. **Nothing changes until you tap Apply.**

* Every provider answers in the same fixed JSON format: Gemini with
  `responseJsonSchema`, Claude through a forced tool call whose input is the
  schema, OpenAI with `response_format: json_schema`, *Other* with JSON mode
  and the schema in the prompt. Every suggestion is then checked: unknown
  exercises or plans are dropped, sets / reps are clamped (1–10 sets, 1–50
  reps) and weights snapped to what the equipment can be set to.
* *Today* changes go straight onto the running workout (ticked sets are kept).
  *Next session* targets are used once, the next time that exercise comes up
  (Today shows "Coach: …"), then normal progression takes over. *Plan* changes
  are saved to the plan.
* What's sent when you ask, to the provider you picked: your plans, the
  exercise library, the last three sessions of each planned exercise (with
  notes), this week's sets and the planned weekly sets, the running or just
  finished workout, *About you*, the app's plan for next time and the coach's
  recent advice. Keys are stored on the phone only.

Code: `crates/core/src/coach.rs` (prompt, schema, validation; tested) and
`crates/mobile/src/ai.rs` (the HTTPS call for each provider), exposed as
`ask_coach`, `apply_suggestion`, `ai_settings`, `ai_settings_for`, `set_ai`,
`coach_profile`, `set_coach_profile`, `coach_log` and `test_ai`.

## Myo-reps

Offered only on **isolation** exercises (lateral raises, curls, leg curls,
pushdowns, calf raises, flyes…). Every exercise has a *Movement* (compound or
isolation); leave it on *Auto* and the app guesses from equipment and muscles.
Squats, bench, deadlifts, rows and presses never get the option: on big lifts
the mini-sets end because of whole-body fatigue and technique, not because the
target muscle is done.

How a cluster works:
1. **Activation set**, 12–20 reps, stop with ~1 rep left.
2. Rest **3–5 breaths (~15 s)**, then a **mini-set** of 3–5 reps (target is
   about a quarter of the activation set's low end).
3. Repeat up to 4 mini-sets; stop as soon as one falls short of the target.

Switch it on from the exercise's own screen (Library → exercise → **Myo-reps**
switch, which changes every plan that uses it), in the plan editor
(*Technique → Myo-reps*) or during a workout (*Try myo*). In the workout, type the activation reps in the normal row and add
each mini-set with **+**; a 15 s breathing timer starts and the coach says what's
next. For weekly volume, each mini-set counts as **½ set** (a full cluster of
1 + 4 ≈ 3 sets). It goes heavier once the activation set reaches the top of the
range **and** every mini-set hits its target.

Background: myo-reps (Borge Fagerli) are a form of rest-pause training. In
studies, rest-pause and straight sets give similar muscle growth when total
effort is matched, and rest-pause takes less time (Prestes et al. 2019).
Myo-reps work best as a time-saver on small muscles.

## 80% 1RM rep-range test

Some people get 5 reps at 80% of their 1RM, others get 15 (Menno Henselmans'
%1RM approach). The textbook formulas assume everybody gets about 7–8. The test
finds **your** number per exercise:

1. **1RM**: enter a tested 1RM, or a heavy top set of 1–3 reps with 0–2 reps
   left (estimated with Epley).
2. The app shows **80% of it rounded to your equipment's steps**, plus
   warm-ups (40%×10, 60%×5, 70%×2). The ⓘ tooltip reads: *"Warm up thoroughly,
   perform 1 max-effort set at 80% of your 1RM to technical failure, and log
   your reps to tailor your optimal rep range."*
3. Log the reps to failure (**R80**):

| R80 | Profile | Rep range |
|-----|---------|-----------|
| ≤ 6 | `low_rep` (fast-twitch) | 4–6 (or R80−1…R80 below 5), with a warning that sets above 12 reps cost a lot of recovery |
| 7–9 | `balanced` | 7–9 |
| ≥ 10 | `high_rep` (endurance) | R80−1…R80, at least 10–12 |

Saved on the exercise as `calibration`: `tested_80pct_reps`,
`muscle_endurance_profile`, `custom_rep_range {min_reps, max_reps}`, the 1RM and
its source, and a **rep modifier** *k*. *k* scales Epley to your own curve:
`reps(%1RM) = k · 30 · (1/% − 1)`. So 70/75/80/85/90% targets show *your* reps
(the result card shows a table next to the textbook numbers), and the starting
weight for your range is the heaviest load you could do for top-of-range + 1.

Where it's used:
* **Save + "also update my plans"** puts the range and weight on every
  straight-set use of that exercise. Myo-rep clusters keep 12–20.
* **New plan entries** start with the calibrated range. Exercises you haven't
  tested borrow the latest result from another exercise for the same main
  muscle (shown as "borrowed").
* Progression then works inside that range as usual.

Saved on the exercise (a JSON field, so no migration).

## Build the Android app

Everything the app decides and stores is Rust (`crates/mobile`); the
Kotlin side is screens and a ViewModel. One-time setup:

1. Install **Android Studio** (Ladybug or newer) and, in SDK Manager → SDK Tools,
   the **NDK**.
2. Rust targets and the NDK helper:
   ```sh
   rustup target add aarch64-linux-android x86_64-linux-android
   cargo install cargo-ndk
   ```
3. Nothing to configure: the build finds the SDK by itself (`ANDROID_HOME`, or
   Android Studio's default `~/Android/Sdk`) and writes `local.properties` for you.
4. Open the `android/` folder in Android Studio and press Run.

Every Gradle build runs `android/build-rust.sh`, which cross-compiles
`liftbuddy-mobile` for arm64 phones and the x86_64 emulator into `jniLibs/`
and regenerates the Kotlin bindings (`app/liftbuddy/rust/`). From a terminal:
`cd android && ./gradlew assembleRelease` → `app/build/outputs/apk/release/`.
The release build is signed with the debug key so you can sideload it.

**First launch** has the exercise library and three starter plans (A Push,
B Pull, C Legs). Set your starting weights in **Plans**, then hit
**LET'S GOOO**. For the coach, tap ⚙ on Today → AI coach → pick a provider and paste its key.

**Fonts.** The designs use Bricolage Grotesque and DM Mono. Drop the `.ttf`
files into `app/src/main/res/font/` and point `Fonts` in
`ui/theme/Theme.kt` at them; until then the app uses the system fonts.

**No Android Studio? Let GitHub build it.** Push this folder to a GitHub repo;
`.github/workflows/android-apk.yml` builds the APK on every push to `main`
(or press *Run workflow* on the Actions tab). Download **liftbuddy-apk** from
the finished run and open it on your phone.

### Skins

Settings → **Look** switches the whole app between three skins. Same screens,
same logic, same data; only colors, fonts, mascot and wording change.

* **Classic:** chunky pastel, Plato the weight plate.
* **Swole Mates:** a Korean dating-show parody on a sunset island. Your
  exercises are your dates: set advice pops up as variety-show captions with
  sound-effect stickers (두근두근, 헉…, 대박!), the workout screen is a
  confessional cam, and a deload arrives as a late-night text. The host is a
  heart that beats (and cracks a little on deload days).
* **Tasca:** a Portuguese tavern-gym drawn like a 32-bit game menu: navy
  panels with light borders, gold buttons, Pixelify Sans titles, an azulejo
  band with string lights up top, and *O Tasqueiro*, a moustached pixel-art
  regular who raises a mini when things go well. The host's lines are in
  Portuguese ("MAIS UMA, CARALHO!", "Chega, amigo. Já está."); the rest of the
  app stays in English.
* **Animations** switch: waves, drifting hearts and pop-in captions. Turned
  off automatically when the phone's *Remove animations* setting is on.

Code: `ui/theme/Skin.kt` (palettes, saved choice, the `Voice` lines) and
`ui/components/Drama.kt` (island background, captions, host). Fonts Jua and
Black Han Sans are bundled (OFL, see `android/FONTS-OFL.txt`).

### Rotation, weeks and alternatives

* **Plans → Rotation:** the order you cycle through (drag to reorder, plans may
  repeat, e.g. A B A C) and your target **workouts per week**.
* **Today** opens on the next plan in the rotation, marked NEXT, with week dots
  (●●○○ 2/4). The rotation moves when you *train*, not by the calendar: miss
  Friday and A is simply still next on Saturday.
* **Skip** moves past the next plan on purpose (undo is right there). Doing a
  plan out of order moves the rotation past that plan.
* **Alternatives:** make a plan and set "Alternative for: A" (e.g. *A · Hotel*
  with dumbbell moves). On Today, pick it under *Version*; it counts as A's turn.

### Bodyweight and sets per muscle

* Log your weight on **Stats**; one entry per day, with a chart.
* **Sets per muscle** per week: each set counts 1 for the main muscle and ½ for
  helper muscles (the "fractional" counting of Pelland et al., 2024), e.g. a
  set of back squats = 1 quads + ½ glutes + ½ lower back. Change the helpers
  and their share in the exercise editor (tap the number to cycle ¼ ½ ¾ 1).

### Muscle volume and Optimize

Stats → **Plan & optimize ✦** opens **Muscle volume**: the weekly sets per
muscle your *plans* add up to (rotation × workouts per week, main muscle 1,
helpers ½), for 14 muscles: quads, hamstrings, glutes, both calf heads, lats,
chest, biceps, triceps, rear and side delts, upper traps, lower back and abs.
Exercises that hit none of them are listed under "Not measured".

* **Targets:** 10–20 sets a week, aiming at 12 (8 for upper traps and abs, 6
  for lower back, which get lots of indirect work). Weekly volume keeps paying
  off with diminishing returns (Pelland et al., 2024); per workout, about 11
  fractional sets per muscle is where extra sets stop adding much (Remmert,
  Pelland et al., 2025), so no workout is pushed past that.
* **✦ Optimize** shows a preview first. It moves sets between exercises (1–5
  each, workouts kept to ~20 planned sets) and adjusts the weight to match:
  +1 set → about 2.5% lighter (at most 7.5%), −1 set → about 2% heavier, snapped
  to what the equipment allows. Rep ranges stay; your dynamic extra sets keep
  their gap. Muscles still short get a suggestion: an exercise from your
  library in the plan with room for it (or a second day for one you already
  do), or, when every workout is full, a note to train once more a week.
* Untick a suggestion and the preview recalculates; **Apply** saves exactly
  what you see.

Code: `crates/core/src/optimize.rs` (pure Rust, tested), exposed to the app as
`planned_volume`, `optimize_volume` and `apply_volume_optimization`.

### Workout flow

* Today shows each exercise with today's target and a chip (↑ up, = hold,
  ↻ retry, ↓ deload, new).
* A workout is **one page**: every exercise is a card, collapsed to one line
  (name, sets × reps, weight). Tap a card to open it: one line with today's
  target and − / +, a **Myo-reps** chip on isolation exercises, the sets, and
  **+ Add a note**. Tap a set's weight or reps and a **scroll wheel** pops up
  (kg in your equipment's steps next to reps; it ticks as you spin), then
  **TICK SET ✓** right there (starts the rest timer). Myo mini-sets use the
  same wheel, prefilled with the target reps. **?** opens the how-to;
  **✦ Coach** in the header asks the AI about today.
  **SAVE ✓** at the bottom saves the open exercise, ticks its card (with your
  sets and the next-time call) and opens the next one down. Do them in any
  order: open another card and the one you left keeps its sets as an unsaved
  draft. The rest timer sits above the save button so it's always visible.
* Drag ≡ to reorder exercises in a plan (Plans → edit) and today's list before
  you start.
* After a rough exercise the deload sheet asks what to do next time. Your
  choice sets the next target.

## Status

Tested here: core and mobile crates (62 tests), including the hip-thrust
progression walkthrough, live set advice, myo-rep clusters, the 80% test and
the AI coach end to end against a fake server speaking the Gemini, Claude,
OpenAI and OpenAI-compatible formats (auth headers, request shapes, validation,
applying plan and next-session changes). The generated
Kotlin bindings match every call the app makes.

**Not run here:** a real call to any AI provider (no keys in this workspace) and an Android
build of the latest UI (this workspace can't reach Google's Android tooling).
The Kotlin was checked by careful reading, not by a compiler. The GitHub
workflow is the quickest way to check.

## Next steps

- [ ] Plan-wide "chill week" deload
- [ ] Export history as CSV
