# MHM_READINESS_01: Metabolic Health Matrix Readiness Check, scoring spec v1

| | |
|---|---|
| Assessment code | `MHM_READINESS_01` |
| Version label | `1.0.0` |
| Algorithm version | `mhm-readiness-alg-1.0.0` |
| Engine | `app/src/engine/mhm-readiness-01.ts`, `app/src/engine/mhm-readiness-01-definition.ts` |
| Fixtures | `app/tests/fixtures/mhm-readiness-01.json` (18 hand-worked vectors), `app/tests/mhm-readiness-01.test.ts` |
| Source | Course prototype `mm-course/shared/assessment.ts` (`scoreAssessment`), commit 5276b99 |
| Status | **Draft, not published.** No `assessment_versions` row, not wired into `complete-assessment` |

The Readiness Check is free. It places a member on one of three course tracks (Foundation, Builder, Performer), sets a risk level that decides whether intervals are on hold and whether a Personal Session is recommended, picks two focus domains with their lessons, and gives a Zone 2 heart-rate range.

It is a self-report screen, not a diagnosis or a medical clearance. Its safety screen follows the logic of pre-participation screening (symptoms with activity, known disease plus current activity level), but the questions are Muscle-Meta wording and have not been validated as an instrument.

## 1. Inputs

All field codes are stable. A change to any of them is a new version.

| Field | Type | Required | Valid values |
|---|---|---|---|
| `age` | integer | yes | 18-100 |
| `resting_hr` | integer (bpm) | no | 30-200; blank, `null` or absent means not entered |
| `safety_known_condition` (s1) | boolean | yes | |
| `safety_symptoms_activity` (s2) | boolean | yes | |
| `safety_fainting_dizziness` (s3) | boolean | yes | |
| `safety_delayed_crash` (s4) | boolean | yes | |
| `safety_recovering` (s5) | boolean | yes | |
| `aerobic_weekly_exercise` (a1) | integer | yes | 0-3 |
| `aerobic_brisk_walk` (a2) | integer | yes | 0-3 |
| `metabolic_post_meal_crash` (m1) | integer | yes | 0-3 |
| `metabolic_overnight_fast` (m2) | integer | yes | 0-3 |
| `muscle_strength_training` (u1) | integer | yes | 0-3 |
| `muscle_chair_stand` (u2) | integer | yes | 0-3 |
| `recovery_wake_rested` (r1) | integer | yes | 0-3 |
| `recovery_bounce_back` (r2) | integer | yes | 0-3 |
| `experience_intervals` (e1) | integer | yes | 0-3 (not scored; used only for the track) |

Prompts and choice labels are in the definition file. Higher is always better.

## 2. Validation

The engine never fills in or clamps an answer. If any required field is missing, or any field is present but not valid (wrong type, out of range, not a whole number, a number sent as text), the result is:

```
{ status: 'insufficient_information', algorithmVersion, missing: [...], invalid: [...] }
```

## 3. Scores

`roundDiv(n, d) = floor((2n + d) / 2d)`: n / d rounded half up, in whole-number arithmetic so no floating-point error can move a result.

- Domain score (aerobic a1+a2, metabolic m1+m2, muscle u1+u2, recovery r1+r2) = `roundDiv(sum x 100, 6)`.
- Overall = `roundDiv(total of the eight domain answers plus e1 x 100, 27)`. This matches the prototype, which includes e1 in the overall score. Overall under 40 is exactly a total of 10 or less.

## 4. Safety flags and risk

| Flag | Set by |
|---|---|
| clearance | s2, s3, s1 with a1 at most 1 (known condition, inactive), or resting HR above 100 |
| vigorous | s1 with a1 at least 2 (known condition, active) |
| pacing | s4 |
| modify | s5 |

- High risk is clearance or pacing.
- Moderate risk is vigorous, modify, chair stand 0, or overall under 40.
- Otherwise the risk is low.

Intervals are `hold` if risk is high, `after_clearance` if vigorous, otherwise `ok`. A Personal Session is recommended when risk is not low.

Risk reasons are codes, in this fixed order: `SYMPTOMS_WITH_ACTIVITY`, `FAINTING_OR_DIZZINESS`, `KNOWN_CONDITION_INACTIVE`, `KNOWN_CONDITION_ACTIVE`, `RESTING_HR_ABOVE_100`, `DELAYED_CRASHES`, `RECOVERING`, `CHAIR_STAND_NEEDS_HANDS`, `OVERALL_BELOW_40`. The member-facing words are in `MHM_RISK_REASON_COPY`.

## 5. Track

1. Start from weekly volume (a1): 0-1 gives Foundation (`VOLUME_UNDER_2H`), 2 gives Builder (`VOLUME_2_TO_4H`) and 3 gives Performer (`VOLUME_OVER_4H`).
2. If a brisk 30-minute walk is limited (a2 at most 1) and the track is above Foundation, step down one (`BRISK_WALK_LIMITED_STEP_DOWN`).
3. If the track is Performer and interval experience is at most 1, set Builder (`NO_INTERVAL_EXPERIENCE_CAP_BUILDER`).
4. Record this as `calculated`.
5. If risk is high and the track is above Foundation, set Foundation (`HIGH_RISK_FOUNDATION`).
6. Otherwise, if vigorous and the track is Performer, set Builder (`VIGOROUS_CLEARANCE_CAP_BUILDER`).

A reason is added only when its rule applies, so the reasons explain every move. Modify (s5) does not change the track (open question 1).

## 6. Focus

The two lowest domain scores are the focus. Ties break in the order aerobic, metabolic, muscle, recovery. `focusLessons` lists each focus domain's lessons in order, with duplicates removed (metabolic and recovery both recommend 4.2).

## 7. Zone 2

- maxHr = 220 - age.
- If a resting HR of 35-110 is entered (Karvonen): low = rhr + `roundDiv((maxHr - rhr) x 6, 10)` and high = rhr + `roundDiv((maxHr - rhr) x 7, 10)`.
- Otherwise (age-predicted): low = `roundDiv(maxHr x 6, 10)` and high = `roundDiv(maxHr x 7, 10)`.
- The result includes `method` and the entered `restingHr`, even when it falls outside the Karvonen range.

Both formulas are population estimates. The course teaches the talk test alongside them.

## 8. Intended differences from the prototype

A local parity run over 200,000 random valid answer sets matched the prototype on overall, domains, focus, flags, risk level, intervals, risk reasons (as copy), Personal Session and track. The only differences are these, all intended:

1. Zone 2 rounding. The prototype used `Math.round(x * 0.7)`, and floating-point error rounds some exact .5 values down. The engine rounds half up exactly. Across all 14,276 age and resting HR combinations (blank or 30-200), 192 Zone 2 bounds differ, each by +1 bpm. For example, at age 55, 165 x 0.7 = 115.5 gives 116 (the prototype gave 115).
2. Strict validation. The prototype clamped values, treated missing answers as 0 or "no", and defaulted a missing age to 55. The engine returns `insufficient_information` instead.
3. Reasons are codes with separate copy, and track reasons are recorded. The prototype returned risk sentences only.
4. Wording: the s4 and m2 prompts had their em-dashes rewritten. The meaning is unchanged.

## 9. Open questions for Randy

1. Should "recovering from surgery, injury, or a new diagnosis" (s5) cap the track? It currently sets moderate risk only. MM4P caps at Building in the equivalent case.
2. The Start here lesson says difficulty with a brisk walk means Foundation. The rule steps down one level, so more than 4 hours with a limited walk gives Builder. Should the lesson text or the rule change?
3. The valid resting HR entry range of 30-200 bpm is an engineering choice. Is it acceptable?
4. Should e1 stay in the overall score? It measures experience, not readiness, but removing it changes the score scale.

## 10. Not yet built

- A publishing migration (`assessment_versions` row and items), following `scripts/write-mm4p-publish-migration.mjs`.
- A `mhm-readiness-alg-1.0.0` branch in `supabase/functions/complete-assessment`.
- Storage for track, risk and Zone 2 (`detail` jsonb plus flags).
- The check UI.
- The course reading the member's track from the result.
