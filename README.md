# Josh Gym

A personal macro, workout and weight tracker that corrects its own targets from your results.

![Today, workout and progress screens](docs/screens.png)

- **Today:** calories and macros loading onto a barbell, a week at a glance, one-tap usual meals, next workout
- **Food:** everyday foods built in, packaged foods and barcode scanning through [Open Food Facts](https://world.openfoodfacts.org), your own foods and meals
- **Workouts:** routines, last session's numbers filled in, rest timer, plate calculator, personal bests
- **Progress:** weight trend and goal date, BMI, calorie and protein averages, strength, custom goals
- **Check-in:** after two weeks of logging, works out how much you really burn and offers updated targets

Plain HTML, CSS and JavaScript. No build step, no account, works offline once opened.

## Run it

```sh
npm start   # then open http://localhost:8000
npm test
```

It is a static site, so any static host works (Vercel, Netlify, GitHub Pages). The camera scanner needs HTTPS or localhost.

## Your data

Everything is stored in the browser you use (`localStorage`); none of it belongs in this repo. It does not sync
between devices. Use **Profile > Download backup** to move or keep it. The only things sent out are the search words or
barcode when you look up a packaged food, and a font request to Google Fonts.

## How targets are worked out

Resting burn uses the Mifflin-St Jeor formula, multiplied by an activity factor, then adjusted for the goal
(7,700 kcal per kg). Loss is capped at 1% of body weight a week with a calorie floor, and no deficit is set for
under-18s or anyone with a BMI under 18.5.

Check-in replaces the estimated burn with a measured one: average intake over the last 28 days, less the energy in the
weight gained or lost. It needs 14 full days of food and regular weigh-ins, and ignores results that look like missed
logging. These are estimates, not medical advice.

## Code

| Path | What it holds |
| --- | --- |
| `js/calc.js` | All the maths, pure and tested |
| `js/store.js` | Saving, loading and checking backups |
| `js/lookup.js` | Open Food Facts search and barcodes |
| `js/picker.js` | Adding food |
| `js/views/` | One file per screen |
| `js/vendor/` | [ZXing](https://github.com/zxing-js/library) barcode reader 0.21.3, Apache 2.0 |
