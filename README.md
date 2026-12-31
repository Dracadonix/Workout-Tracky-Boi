# Daybook

A private daily wellness tracker for iPhone. It logs sleep, medicines, blood pressure, weight, symptoms, meals, water, steps, movement breaks, exercise, mood and notes.

- **Private.** Entries are stored only on the phone. There is no account and no server.
- **Learns.** It fills in usual bedtimes, workouts and meals, points out patterns, and suggests goals that fit what is really logged.
- **Supports goals.** An optional weekly weight goal, a strength log that says when to add weight, and one-tap logging of regular workouts.
- **Checks in.** A weekly check-in adjusts the exercise goal, and calendar reminders can be added in Settings.
- **Works with the daily plan.** One tap opens the plan, and its dishes appear as check marks that log a meal. Shuffle swaps in other dishes, and leaves out foods to avoid. Recipe shows the amounts and steps.
- **Oura.** Sleep and steps come in through Apple Health with an iPhone Shortcut. The steps to build it are in Settings.
- **For the doctor.** One page of averages and readings to print or save as a PDF.

This repository is public. Never commit anyone's name, birth date, health details or backup files.

The app is at https://workout-tracky-boi-v1ii.vercel.app. Vercel updates it from `main`.

## Put it on GitHub Pages too

1. In this repository, open **Settings > Pages**.
2. Choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
3. After a minute the app is at `https://dracadonix.github.io/Workout-Tracky-Boi/`.

## Put it on an iPhone

Open the Vercel address in Safari, tap **Share**, then **Add to Home Screen**. Always open it from the Home Screen: that copy keeps its own entries.

## Work on it

There is nothing to install or build. It needs Python 3 to serve the files and Node 22 or later for tests.

```
npm start    # http://localhost:8080
npm test
```

| File | What it holds |
| --- | --- |
| `js/model.js` | Dates, cleaning, summaries and learning. No page code, covered by tests |
| `js/config.js` | The link to the daily plan |
| `js/store.js` | Saving to the device |
| `js/app.js` | Pages and entry forms |
| `js/oura.js` | Reading Oura sleep and steps copied by an iPhone Shortcut |
| `js/menu.js` | Reading the food list copied from the daily plan |
| `js/charts.js` | Trend charts |
| `sw.js` | Offline use. Add new files to its list |

The app is not a medical device. The very high blood pressure warning (above 180 or above 120) follows the [American Heart Association](https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/high-bp-top-10), and the minimum exercise advice is from the [CDC](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html). The weight goal stops at 2 lb a week, the top of the CDC's [steady range](https://www.cdc.gov/healthy-weight-growth/losing-weight). Exercise calories are estimates. The font is Atkinson Hyperlegible Next, under the Open Font License.
