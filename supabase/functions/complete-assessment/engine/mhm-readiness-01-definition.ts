/* MHM_READINESS_01 — Muscle-Metabolic Health Matrix Readiness Check,
   instrument version 1.0.0, scored by algorithm mhm-readiness-alg-1.0.0.

   Free check that places a member on a course track (Foundation, Builder or
   Performer), sets a safety level (high, moderate, low) and picks two focus
   domains. Source of truth: docs/plans/mhm-readiness-01-spec.md, ported from
   the course prototype's shared/assessment.ts (2026-11-16). The course's
   Start here lesson describes the same rules to members.

   Pure data, no imports: runs in Node, the browser and Deno. A change to any
   question, option value, threshold or rule is a change to the algorithm and
   needs a new version; a published version is never edited in place.

   These are pilot routing rules, not validated clinical cut points. The
   safety screen follows ACSM preparticipation screening logic (Riebe et al.
   2015, PMID 26473759). Nothing here diagnoses. */

export const MHM_READINESS_CODE = 'MHM_READINESS_01';
export const MHM_READINESS_VERSION_LABEL = '1.0.0';
export const MHM_READINESS_ALGORITHM_VERSION = 'mhm-readiness-alg-1.0.0';

export type MhmDomain = 'aerobic' | 'metabolic' | 'muscle' | 'recovery';
export type MhmTrack = 'foundation' | 'builder' | 'performer';
export type MhmRiskLevel = 'high' | 'moderate' | 'low';

/* ── profile inputs ───────────────────────────────────────────────────── */

/* Age is required (whole years). Resting heart rate is optional; when given
   it must be a whole number in range, or the check asks again. Karvonen is
   used only inside KARVONEN_RHR; above 100 bpm is a high-risk flag. */
export const MHM_AGE = { field: 'age', min: 18, max: 100 } as const;
export const MHM_RESTING_HR = { field: 'resting_hr', min: 30, max: 200 } as const;
export const MHM_KARVONEN_RHR = { min: 35, max: 110 } as const;
export const MHM_RESTING_HR_FLAG_ABOVE = 100;

/* ── five-item safety screen: yes / no, every item required ─────────── */

export type MhmSafetyFlag = 'condition' | 'clearance' | 'pacing' | 'modify';
export type MhmSafetyItem = { id: string; field: string; flag: MhmSafetyFlag; prompt: string };

export const MHM_SAFETY: MhmSafetyItem[] = [
  { id: 's1', field: 'safety_known_condition', flag: 'condition',
    prompt: 'Have you been diagnosed with heart disease, diabetes, or kidney disease, or told by a clinician to limit physical activity?' },
  { id: 's2', field: 'safety_symptoms_activity', flag: 'clearance',
    prompt: 'Do you feel chest pain, pressure, tightness, or unusual breathlessness during physical activity?' },
  { id: 's3', field: 'safety_fainting_dizziness', flag: 'clearance',
    prompt: 'In the past 12 months, have you fainted, blacked out, or lost your balance because of dizziness?' },
  { id: 's4', field: 'safety_delayed_crash', flag: 'pacing',
    prompt: 'Does light activity sometimes leave you with a delayed crash (flu-like fatigue, brain fog, or body aches a day or two later)?' },
  { id: 's5', field: 'safety_recovering', flag: 'modify',
    prompt: 'Are you recovering from surgery, an injury, or a new diagnosis that changes how you move?' }
];

/* ── nine scored questions, 0-3 each, higher is better ───────────────── */

export type MhmChoice = { value: 0 | 1 | 2 | 3; label: string };
export type MhmQuestion = { id: string; field: string; domain: MhmDomain | 'experience'; prompt: string; help?: string; choices: MhmChoice[] };

export const MHM_QUESTIONS: MhmQuestion[] = [
  { id: 'a1', field: 'aerobic_weekly_exercise', domain: 'aerobic',
    prompt: 'In a typical week, how much structured exercise do you do?',
    help: 'Walking for fitness, cycling, swimming, classes, or strength work all count.',
    choices: [{ value: 0, label: 'Less than 1 hour' }, { value: 1, label: '1–2 hours' }, { value: 2, label: '2–4 hours' }, { value: 3, label: 'More than 4 hours' }] },
  { id: 'a2', field: 'aerobic_brisk_walk', domain: 'aerobic',
    prompt: 'Can you walk briskly for 30 minutes while still talking in full sentences?',
    choices: [{ value: 0, label: 'Not yet' }, { value: 1, label: 'Only with breaks' }, { value: 2, label: 'Yes, but it tires me' }, { value: 3, label: 'Yes, comfortably' }] },
  { id: 'm1', field: 'metabolic_post_meal_crash', domain: 'metabolic',
    prompt: 'How often do you hit an energy crash or strong cravings 2–3 hours after a meal?',
    choices: [{ value: 0, label: 'Most days' }, { value: 1, label: 'Several times a week' }, { value: 2, label: 'Occasionally' }, { value: 3, label: 'Rarely' }] },
  { id: 'm2', field: 'metabolic_overnight_fast', domain: 'metabolic',
    prompt: 'Can you go about 12 hours overnight without eating and feel steady in the morning?',
    choices: [{ value: 0, label: 'No, I feel shaky or irritable' }, { value: 1, label: 'With some difficulty' }, { value: 2, label: 'Usually' }, { value: 3, label: 'Easily' }] },
  { id: 'u1', field: 'muscle_strength_training', domain: 'muscle',
    prompt: 'How often do you do strength or resistance training?',
    choices: [{ value: 0, label: 'Never' }, { value: 1, label: 'Less than once a week' }, { value: 2, label: 'Once a week' }, { value: 3, label: 'Twice a week or more' }] },
  { id: 'u2', field: 'muscle_chair_stand', domain: 'muscle',
    prompt: 'Can you stand up from a chair 5 times in a row without using your hands?',
    choices: [{ value: 0, label: 'Not without my hands' }, { value: 1, label: 'Yes, slowly and with effort' }, { value: 2, label: 'Yes' }, { value: 3, label: 'Yes, easily (about 12 seconds or less)' }] },
  { id: 'r1', field: 'recovery_wake_rested', domain: 'recovery',
    prompt: 'How often do you wake up feeling rested?',
    choices: [{ value: 0, label: 'Rarely' }, { value: 1, label: 'Some days' }, { value: 2, label: 'Most days' }, { value: 3, label: 'Almost always' }] },
  { id: 'r2', field: 'recovery_bounce_back', domain: 'recovery',
    prompt: 'After a harder-than-usual day of activity, how long until you feel like yourself again?',
    choices: [{ value: 0, label: '3 days or more' }, { value: 1, label: 'About 2 days' }, { value: 2, label: 'By the next day' }, { value: 3, label: 'Same day' }] },
  { id: 'e1', field: 'experience_intervals', domain: 'experience',
    prompt: 'How familiar are you with heart-rate zones or interval training?',
    choices: [{ value: 0, label: 'Brand new to it' }, { value: 1, label: 'I’ve tried it' }, { value: 2, label: 'I use it sometimes' }, { value: 3, label: 'I train this way regularly' }] }
];

/* Domains in tie-break order: when two domains score the same, the earlier
   one is the focus. Lessons are course lesson codes, in recommendation order. */
export const MHM_DOMAINS: { key: MhmDomain; label: string; lessons: string[] }[] = [
  { key: 'aerobic', label: 'Aerobic base', lessons: ['2.1', '2.3'] },
  { key: 'metabolic', label: 'Metabolic flexibility', lessons: ['1.2', '4.2'] },
  { key: 'muscle', label: 'Muscle and strength', lessons: ['1.3', '4.1'] },
  { key: 'recovery', label: 'Recovery capacity', lessons: ['4.2', '3.3'] }
];

export const MHM_TRACK_ORDER: MhmTrack[] = ['foundation', 'builder', 'performer'];

/* Overall score below this (after rounding) sets moderate risk. */
export const MHM_LOW_OVERALL_BELOW = 40;

/* ── reason codes and the words a member sees for each ───────────────── */

export const MHM_RISK_REASON_COPY = {
  SYMPTOMS_WITH_ACTIVITY: 'Chest discomfort or unusual breathlessness with activity',
  FAINTING_OR_DIZZINESS: 'Fainting or dizziness in the past 12 months',
  KNOWN_CONDITION_INACTIVE: 'Known heart, metabolic, or kidney condition while currently inactive',
  KNOWN_CONDITION_ACTIVE: 'Known heart, metabolic, or kidney condition (clearance needed before vigorous work)',
  RESTING_HR_ABOVE_100: 'Resting heart rate above 100 bpm',
  DELAYED_CRASHES: 'Delayed crashes after light activity (possible post-exertional symptoms)',
  RECOVERING: 'Recovering from surgery, injury, or a new diagnosis',
  CHAIR_STAND_NEEDS_HANDS: 'Unable to stand from a chair without using hands',
  OVERALL_BELOW_40: 'Overall readiness score under 40'
} as const;
export type MhmRiskReason = keyof typeof MHM_RISK_REASON_COPY;

export const MHM_TRACK_REASON_COPY = {
  VOLUME_UNDER_2H: 'Under 2 hours of structured exercise a week',
  VOLUME_2_TO_4H: 'About 2–4 hours of structured exercise a week',
  VOLUME_OVER_4H: 'More than 4 hours of structured exercise a week',
  BRISK_WALK_LIMITED_STEP_DOWN: 'A 30-minute brisk walk is not yet comfortable, so the plan starts one step lower',
  NO_INTERVAL_EXPERIENCE_CAP_BUILDER: 'Performer intervals need prior interval experience, so the plan starts at Builder',
  HIGH_RISK_FOUNDATION: 'A high-risk safety answer starts the plan at Foundation',
  VIGOROUS_CLEARANCE_CAP_BUILDER: 'Clearance is needed before vigorous work, so the plan starts at Builder'
} as const;
export type MhmTrackReason = keyof typeof MHM_TRACK_REASON_COPY;
