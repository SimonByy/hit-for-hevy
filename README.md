# HIT for Hevy

**Hit your next target.**

HIT for Hevy reads your [Hevy](https://www.hevyapp.com) workout history, works out the next target for every set with fixed, transparent rules, and writes those targets into the notes of your own Hevy routine when you tap **Add to Hevy**. If you slept badly, it offers to match last time instead of pushing harder.

Live: **https://hit-for-hevy.vercel.app** (open it on your iPhone and add it to your Home Screen).

> HIT for Hevy is an independent companion app. It is not made by, affiliated with or endorsed by Hevy.

| Today | After your workout | A later day |
|---|---|---|
| ![Today with last night's rings and the next target for every set](docs/screenshots/1-today-light.png) | ![How many targets were hit, and every set with the target mark next to it](docs/screenshots/6-done-light.png) | ![Preview of the next workout with Rough night and Good night plans](docs/screenshots/7-plan-preview-dark.png) |

| Progress | One exercise | Goals |
|---|---|---|
| ![Overall strength over three months](docs/screenshots/8-progress-light.png) | ![Est. 1RM of one exercise with PRs marked and one day picked](docs/screenshots/9-exercise-light.png) | ![Two strength goals and a bodyweight goal with progress bars](docs/screenshots/10-goals-dark.png) |

| Why this target | Change a set yourself | Your week |
|---|---|---|
| ![Explanation of a target](docs/screenshots/4-why-dark.png) | ![Changing the weight and reps of one set](docs/screenshots/5-edit-set-light.png) | ![Weekly plan](docs/screenshots/2-plan-light.png) |

## What it does

1. **Sign in with Hevy.** Your HIT account is your Hevy account. No new password.
2. **Pick your routine folder and your rotation.** A rotation is an order that repeats, like Upper, Lower. It is not tied to weekdays: after each workout you log in Hevy, the next one follows. Miss a day or train an extra one and everything moves along. Rest days are optional. Prefer a set week? Switch to **Fixed days** in Plan and pick a workout or rest for each weekday.
3. **Open Today.** Every set of today's routine shows what you did last time and your target for today. Tap the info button to see why. Tap a set to change its weight or reps yourself, for an injury or a day that calls for something else.
4. **Tap Add to Hevy.** The targets go into the exercise notes of your routine, like this:

   ```
   Set 1: 🎯 86 x 7
   Set 2: 🎯 86 x 7
   ```

   Only HIT's own lines are replaced. Your own notes, such as "seat 4", stay. **Undo** puts the routine back the same day. In **Settings → Hevy notes** you pick another look, or write your own with `{set}` and `{goal}`.
5. **Your sleep (optional).** On iPhone, a Shortcut sends last night's sleep, heart rate variability and resting heart rate from Apple Health. On Android, the open source app [Life Dashboard](https://github.com/owen282000/life-dashboard-companion-app) sends them from Health Connect. The app walks you through both. Today shows them as three rings under **Last night**: sleep against 8 hours, HRV and resting heart rate against *your own* normal. After a rough night, HIT offers **Match last time**, **Move workout** or **Skip**. You can also just tell it how you feel.
6. **Look ahead or back.** Swipe, or use the arrows around **Today**, to move a week back or ahead. Past days show what you logged and which targets you hit. Later days show that workout's targets as two plans, **Rough night** (match last time) and **Good night** (one step further). They go into Hevy only on the day itself.
7. **Plan.** A week strip shows what you logged and what comes next. Tap a day for its exercises, with the targets you hit on past days. Below it you change the folder, and the rotation or the fixed days. Want to train on a rest day? **Train anyway**, on Today or Plan, gives you any workout of your plan for that day.
8. **PRs and targets hit.** Once today's routine is logged in Hevy, Today starts with your PRs, then how many targets you hit and how many sets matched last time. Every set is listed, with the HIT mark next to each target you reached. A PR is a new best est. 1RM or heaviest set for that exercise. More weight than the target always counts, also with fewer reps.
9. **Progress.** Search for an exercise or muscle group, or filter by view, muscle group, exercise, period (from one week to everything) and metric (strength, heaviest set, volume, reps, est. 1RM). Strength is growth in %. Tap a lift to see its chart in a sheet. Four tabs: Overall, Muscles, Exercise and Body. Charts show strength for everything or per muscle group, weekly volume with its trend, each exercise with its PRs, and bodyweight with a 7-day average. Tap a week to see your main lifts of that week: best set and change against the week before. Tap a day of one exercise to see its sets.
10. **Muscles.** A body, front and back, shows which muscles are fresh, almost ready or not ready, from your work sets of the last 7 days. Tap a muscle for when it is fresh again and which exercises worked it.
11. **Goals.** Set a target est. 1RM for a lift, or a target bodyweight. Each goal shows how far you are from start to target, roughly when you get there at your current pace, and opens its chart.
12. **Notifications (optional).** In the morning, at your own time, HIT tells you which workout is ready, never on a rest day. After a workout it tells you your PRs and targets, within a few minutes of saving it in Hevy. On iPhone this needs HIT on your Home Screen (iOS 16.4 or later).

HIT never writes to Hevy, moves or skips anything on its own.

## The rules

No AI and no paid APIs: the same history always gives the same target.

- **Basis:** what you did last session. If that was 2 or more reps below the average of your last 3 sessions at that weight, the average is used instead, so one off day doesn't set you back.
- **One lighter session:** if you went lighter once and your usual weight is higher, the target goes back to that weight, with your average reps there. Lighter twice in a row is your new level. More weight counts at once.
- **Back after a break:** after 14 days or more without strength training, **Ease back in** takes about 10% off (20% from six weeks on). Reach that, and the next target is your old level again; after six weeks or more you build up from there. Or pick **Continue as planned**.
- **In range:** one more rep than the basis.
- **Top of the range:** add one weight step and go back to the bottom of the range. The range is your own for that exercise (**Settings → Training → Custom rep ranges**), else the one of your routine in Hevy, else your default.
- **Warm-ups:** yours to pick. Turn on **Advise warm-ups** in Settings to get them too (`Warm-up: 🔥 42.5 x 5`): 50% × 5 (one set), 50% × 5 and 70% × 3 (two sets), or 40% × 6, 60% × 4 and 80% × 2 (three sets) of the first work set. **Drop sets:** 75% of the set before, one more rep.
- **Recovery:** a bad night is under 6 hours of sleep, or HRV low and resting heart rate high compared with *your own* last 28 days (at least 14 values from the same source). Two bad nights in a row means match last time. Values are never compared between people or devices, and nothing here is medical advice.

- **Progress:** strength is the growth of your best set per week, so more weight and more reps both count. Under the hood it compares est. 1RM, from the Epley formula on sets of up to 12 reps. For one week it compares with the week before. Warm-ups never count. Overall strength is the average change in est. 1RM of your 6 most trained lifts. The running week is shown but left out of trends.

- **Goal pace:** a straight line through your last 12 weeks, without the running week. Too little data, or a line that moves away from the goal, means no estimate.

- **Muscles:** a work set is 1 point for its main muscle and 0.5 for each assisting muscle. Points halve every 16 hours. Over 1 is not ready, 0.5 to 1 is almost, less is fresh. The half-life and limits are our own estimate, not a research result or medical advice.

All rules are pure functions in `lib/progression.ts`, `lib/recovery.ts`, `lib/freshness.ts`, `lib/rotation.ts` and `lib/stats.ts`, covered by unit tests.

## Privacy and security

- Hevy access uses OAuth with a server-side `state`. Hevy tokens are encrypted with AES-256-GCM and only ever used on the server.
- Scopes: `read-workout`, `modify-routine`, `read-exercise`. Only routine notes are changed.
- The health endpoint takes a per-user secret key in the `Authorization` header (never in the URL). Only its SHA-256 hash is stored. Input is validated, rate limited and kept for at most 60 days.
- For the charts, HIT keeps the date, exercises, set types, weights and reps of your workouts. Not your notes, photos or effort ratings. They are read once and then only updated.
- Notifications are off until you turn them on. Then HIT keeps the time, the id of the last workout it told you about, and the push address and keys of your phone, and only posts to the push services of Apple, Google, Mozilla and Microsoft. Turning both off removes that phone.
- Row Level Security is on for every table; the browser never talks to the database.
- **Settings → Disconnect and delete my data** removes everything.

## Tech

Next.js (App Router) and TypeScript on Vercel, Supabase (Postgres), Tailwind CSS, Vitest and Playwright. Installable as a web app; follows Apple's Human Interface Guidelines, with light and dark mode, in a soft glass style or a classic one.

## Run it yourself

1. Create an OAuth app in Hevy (developer settings) with the scopes above and the redirect URL `http://localhost:3000/api/auth/callback`.
2. Create a Supabase project and run the SQL files in `supabase/migrations` in order.
3. Copy `.env.example` to `.env.local` and fill it in. For the notifications, also create the extensions in `0009_hits_and_reminder.sql` and schedule the job at the end of `0011_choices_of_21_december.sql`.
4. Install and start:

   ```sh
   npm install
   npm run dev
   ```

Checks:

```sh
npm run typecheck
npm run lint
npm test          # unit tests
npm run e2e       # Playwright, iPhone size, light and dark
```

The iPhone Shortcut is explained in `docs/shortcut.md`. Design decisions and verified Hevy API details are in `docs/decisions.md`.
