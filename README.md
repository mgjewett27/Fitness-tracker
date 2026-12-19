# Fitness-tracker

A small phone-friendly web app that follows a gradual 2027 fitness and nutrition plan
([docs/PLAN.md](docs/PLAN.md)): one new habit at a time, a daily checklist, and a weekly
average weight instead of a goal weight.

## What it does

- **Today:** the current phase and today's checklist (treadmill walks, gym days, water, snacks), with a
  never-miss-twice gym streak.
- **Weight:** a quick daily weigh-in, the 7-day average and its change from last week, and a weekly chart.
- **Gym:** logs sets, reps and weight per machine, with last session's numbers filled in.
- **Plan:** every phase with its dates and when to move on, plus backup and restore.

All data stays in the browser's local storage on the device. Nothing is sent anywhere, so use
**Plan → Download backup** now and then.

## Run it

It's plain HTML, CSS and JavaScript with no build step.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
npm test                      # logic tests (Node 20+)
```

Add `?date=2027-01-05` to the URL to preview any day of the plan.

On a phone, open the hosted page in Chrome and choose **Add to Home screen** to use it like an app,
including offline.
