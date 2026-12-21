# Josh Gym

A personal macro, workout and weight tracker. Plain HTML, CSS and JavaScript with no build step.

- **Today:** calories and macros against your targets, one-tap usual meals, weigh-in
- **Meals:** your usual meals and your own foods, plus common starter foods
- **Workouts:** routines, sets, reps and cardio, with last time's numbers filled in
- **Progress:** weight trend, BMI, calories, workouts a week, strength and custom goals
- **Profile:** stats, goal and daily targets (calculated or your own)

## Run it

```sh
npm start   # then open http://localhost:8000
npm test
```

It is a static site, so any static host works (Vercel, Netlify, GitHub Pages).

## Your data

Everything is stored in the browser you use (`localStorage`); nothing is sent to a server and none of
it belongs in this repo. It does not sync between devices. Use **Profile > Download backup** to move or keep it.

## How targets are worked out

Resting burn uses the Mifflin-St Jeor formula, multiplied by an activity factor, then adjusted for the goal
(7,700 kcal per kg). Loss is capped at 1% of body weight a week with a calorie floor, and no deficit is set for
under-18s or anyone with a BMI under 18.5. These are estimates, not medical advice.
