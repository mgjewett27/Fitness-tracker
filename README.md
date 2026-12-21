# Fitness-tracker

A small phone-friendly web app that follows a gradual 2027 fitness and nutrition plan
([docs/PLAN.md](docs/PLAN.md)): one new habit at a time, a daily checklist, and a weekly
average weight instead of a goal weight.

## What it does

- **Today:** the current phase and today's checklist (treadmill walks, gym days, water, snacks), with a
  never-miss-twice gym streak.
- **Weight:** a quick daily weigh-in, the 7-day average and its change from last week, and a weekly chart.
- **Gym:** logs sets, reps and weight per machine, with last session's numbers filled in.
- **Food:** a lunch plan for the workweek built from quick Meijer and Costco meals (only 5-minute lunches
  on Tue and Thu gym days), a shopping list split by store, better salty snacks to keep on hand, and a
  library of lunch ideas you can favorite or add your own to. Today shows the day's planned lunch.
- **Progress:** proof it's working besides the scale: a countdown to a date you pick with goals and
  rewards you choose, walking minutes per week, a chart for each lift, monthly tape measurements and
  photo reminders, and past weekly check-ins.
- **Weekly check-in:** every Sunday (or by Tuesday), three quick questions about energy, how busy the
  week was and what slipped. The app suggests easing off (walks become optional for a week), holding
  (the next phase waits a week if this one isn't solid yet), or adding one thing (an extra habit, or
  starting the next phase a week early when its goal is met).
- **Nudges:** after 3 days with nothing logged, Today opens with a friendly welcome-back note. With
  nudges turned on in Plan, Chrome on Android can also send a notification (installed app only; Chrome
  decides how often it checks, usually about twice a day).
- **Plan:** every phase with its dates and when to move on, nudges, plus backup and restore.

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
