# Swole Mates — Android app

A workout logger with six skins: **Bumper** (a 3D studio: your plan on a muscle figure, your weight on the real bar), **Swole Mates 95** (VAPOR-OS retro desktop), **Kinetic** (frosted glass, 3D muscle model, OLED black mode), **Ironhouse** (bold colour cards, charts, attendance calendar, workout dial), **Goldtab** (late-90s desktop with yellow window tabs) and **Haiku Next** (a modern BeOS with frosted windows and a real Stats desktop).
Everything is saved on the phone. The AI coach is optional and uses your own API key from Gemini, Claude, ChatGPT, Mistral, Groq, DeepSeek, xAI or OpenRouter.

## Get the APK: pick one way

### A. Android Studio (on your computer)
1. Install Android Studio: https://developer.android.com/studio
2. Unzip this folder, then in Android Studio choose **File › Open** and pick the `SwoleMates` folder.
3. Wait for "Gradle sync" to finish (the first time it downloads a lot, give it a few minutes).
4. Menu **Build › Build App Bundle(s) / APK(s) › Build APK(s)**.
5. Click **locate** in the popup. Your file is `app/build/outputs/apk/debug/app-debug.apk`.

To put it straight on your phone instead: turn on USB debugging on the phone, plug it in, and press the green ▶ Run button.

### B. GitHub (nothing to install)
1. Create a new repository on github.com and upload everything in this folder, **including the hidden `.github` folder** (dragging the folder's contents into "Add file › Upload files" works).
2. Open the **Actions** tab. The "Build APK" job starts by itself (or press **Run workflow**).
3. When it's green (about 3–5 minutes), open the run and download **SwoleMates-apk** at the bottom. Unzip it to get `app-debug.apk`.

### Installing on the phone
Copy `app-debug.apk` to the phone and open it. Android will ask you to allow installs from that app (Files, Chrome, Drive…). Allow it, then tap Install.

## What's inside
- `app/src/main/assets/www/` — the app itself (HTML, CSS, JS, fonts, pixel art); `import.js` is *Paste a plan*. Edit these to change screens or wording; `data.js` holds the starting exercises, plans and each skin's wording.
- `app/src/main/java/.../MainActivity.java` — the Android shell that shows the app and handles the Gemini request and vibration.
- `.github/workflows/build-apk.yml` — the GitHub build.

You can also open `app/src/main/assets/www/index.html` in Chrome on a computer to try the app before building.

## Features
- **Today:** next plan in the rotation (A → B → C), this week's progress, "not today" rest days, a one-line summary of your last workout, one tip, three numbers and the monthly calendar (`glance.js`; worked out on the phone, no AI key needed).
- **Workout:** one page; tap kg or reps to open a scroll wheel; per-exercise **Myo-reps** switch (activation set + up to 4 mini-sets of 3–5 reps, 20 s rest, stops below 3 reps); last time's numbers, rest timer with vibration, notes, skip/finish early. Picks up where you left off if you close the app.
- **Progression:** all sets at the top of the rep range → weight goes up next time. Two sessions in a row below the range → the deload prompt offers −12.5%.
- **Stats:** sets per muscle this week vs last week, bodyweight, recent weight changes, workout history.
- **Muscle volume:** planned weekly sets per muscle against 10–20 targets, with one-tap suggestions.
- **Exercise menu (⋮):** on every exercise, also mid-workout: equipment (plates, dumbbells, cable, machine…) and weight step, myo-reps, sets, reps, next weight, rest time, swap or remove. A MYO toggle sits on every exercise row.
- **Plans:** edit plans, sets, reps, weights and myo-reps. *Add exercise* opens a list by muscle group, with search.
- **Exercise database:** Settings › *Edit exercise database* to edit, create or delete exercises.
- **Language:** English or Português (Portugal) in Settings › Language. Covers every screen, the built-in exercise names and cues, and dates; the AI coach answers in the chosen language too (`i18n.js`).
- **Paste a plan:** Plans › *Paste a plan* (or Coach › *Paste a plan*). Paste a whole program in any language or format (a trainer's routine, notes, a spreadsheet) and the AI turns it into plans: each exercise is matched to your library or created with its muscles and equipment, with sets, reps, weight, rest, myo-reps and cues. Check the preview, then **Apply all**. Choose *Replace all my plans* or *Add / update by letter*. Workout history is kept. Pasting JSON in the same shape works without AI (see `import.js`).
- **AI coach:** pick a provider and model on scroll wheels (model lists are fetched live with your key). Today / Next session / My plan, each with its own questions and kind of change. Test connection explains any problem in plain words.
- **Bumper skin:** one 3D object per page, drawn live behind the windows. Today shows the plan's muscles on a figure you can turn and tap; a workout loads the actual plates for your weight (20 kg bar) or shows the dumbbell, stack, kettlebell, rings or band, and the big number counts down while you rest; Progress stacks each week by plan; Plans are plates you swipe. Each plan keeps its own colour. The moon button on Today (or Settings › Look) switches to OLED black: a pure black screen lit only by the plan's colour. Turn the 3D off in Settings › Look (`bumper.js`, `bumper3d.js`, `bumper.css`).
- **Kinetic skin:** 3D muscle model you can spin and tap. Each muscle is colored by your real data: amber = trained in the last 48 h, mint = weekly sets on target, blue = below target, grey = not trained this week.
- **Ironhouse skin:** weekly training-load bars, a 7-week consistency chart, a monthly attendance calendar and a live workout dial, all from your logged sessions (`iron.js`).
- **Windows:** every page is made of windows, in all six skins. Tap a title to roll a window up; drag its grip lines, or press and hold the title, to move it. The layout is shared by all skins, saved, and part of backups. Dragging in a plan changes the plan's order; dragging during a workout changes that day only. Settings › Look › Arrange windows does the same with buttons (`windows.js`).
- **Graphs:** weight, sets and workouts per week or month with all-time totals, and progress per exercise by estimated one-rep max (`trend.js`).
- **Goldtab skin:** a late-90s desktop look: bevelled buttons, folder tabs, sunken fields and yellow tabs that stay yellow when a window is rolled up, set in DejaVu Sans. A load meter shows this week's sets by body part. Four colour sets in Settings › Appearance (`gold.js`).
- **Haiku Next skin:** sliding yellow tabs, a Deskbar and three colour schemes (Slate Glass, Classic Light, Midnight Carbon). Stats is a desktop: nine icons open windows you can move, resize, roll up, stack and tidy. The desktop is saved and part of backups (`haiku.js`, `haiku.css`).
- **Settings:** skin, OLED black (Bumper, Kinetic), animations, workouts per week, rest times, Gemini key, backup/restore.

## Credits

- 3D muscle model: "Male Body Muscular System - Anatomy Study" by Ruslan Gadzhiev ([Sketchfab](https://sketchfab.com/3d-models/male-body-muscular-system-anatomy-study-991eb96938be4d0d8fadee241a1063d3)), licensed CC BY 4.0. Converted and tagged with muscle groups for the app; see `app/src/main/assets/www/vendor/LICENSE-atlas-model.txt`.
- Three.js (MIT). Fonts: Barlow, Barlow Condensed, Inter, JetBrains Mono, Outfit, Space Mono, Archivo (SIL OFL).
