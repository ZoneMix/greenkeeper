---
name: lawn-season
description: Use when planning seasonal lawn tasks for this app. The schedule is SEASON_TEMPLATE, and checkSchedule flags conflicts without moving dates.
---

# Lawn season

The zone 4b calendar is `SEASON_TEMPLATE` in `src/server/catalog/season-template.ts`. Dates are month and day. `planSeason` applies them to a year. `checkSchedule` flags a pre-emergent within 42 days before overseeding in the same zone, and any pending task outside the yard season. It does not change dates (`tests/unit/schedule.test.ts`, `tests/unit/seed.test.ts`).

Corn gluten is the only pre-emergent in the template. Do not add a second one. Mid-August corn gluten falls inside six weeks of the early September overseed. That is the conflict `checkSchedule` exists to catch.

Do not rewrite `scheduled_date` from the forecast. Weather text can mention soil temperature and rain. The failure is a plan that moves a task because the week looks wet.
