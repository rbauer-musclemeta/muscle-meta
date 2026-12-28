/* MHM_READINESS_01 scoring — algorithm mhm-readiness-alg-1.0.0.

   Pure and deterministic: same answers in, same result out, in Node, the
   browser and Deno. Implements docs/plans/mhm-readiness-01-spec.md, in order:
     1. completeness gate: age, all five safety answers and all nine scored
        answers, each valid, or no result (no imputation, no defaults);
     2. domain scores 0-100 and an overall score 0-100;
     3. safety flags and risk level (high / moderate / low), interval status;
     4. track: volume, then brisk-walk step-down, interval-experience cap,
        then the safety overrides;
     5. two focus domains and their lessons;
     6. Zone 2 heart-rate range (Karvonen when a usable resting rate is given).
   Every rule that moves a track or sets a risk records a stable reason code.

   Precision. Every score is a whole-number ratio, so rounding is done in
   integers (half up). This differs from the prototype only where its float
   arithmetic rounded a true .5 down: for example age 55 gives a Zone 2 top of
   115.5, which the prototype showed as 115 (165 * 0.7 = 115.49999...) and
   this engine shows as 116.

   Pilot routing rules, not validated clinical cut points. Educational
   self-check, not a diagnosis. */

import {
  MHM_READINESS_ALGORITHM_VERSION, MHM_AGE, MHM_RESTING_HR, MHM_KARVONEN_RHR, MHM_RESTING_HR_FLAG_ABOVE,
  MHM_SAFETY, MHM_QUESTIONS, MHM_DOMAINS, MHM_TRACK_ORDER, MHM_LOW_OVERALL_BELOW,
  type MhmDomain, type MhmTrack, type MhmRiskLevel, type MhmRiskReason, type MhmTrackReason
} from './mhm-readiness-01-definition.ts';

export { MHM_READINESS_ALGORITHM_VERSION };

export type MhmAnswers = Record<string, unknown>;
export type MhmInput = { answers: MhmAnswers };

export type MhmComplete = {
  status: 'complete';
  algorithmVersion: string;
  overall: number;                                   // 0-100, whole number
  domains: Record<MhmDomain, number>;                // 0-100, whole numbers
  focusDomains: MhmDomain[];                         // the two lowest
  focusLessons: string[];                            // course lesson codes
  flags: { clearance: boolean; pacing: boolean; modify: boolean; vigorous: boolean };
  risk: { level: MhmRiskLevel; reasons: MhmRiskReason[]; intervals: 'hold' | 'after_clearance' | 'ok' };
  track: { calculated: MhmTrack; track: MhmTrack; reasons: MhmTrackReason[] };
  personalSessionRecommended: boolean;
  zone2: { maxHr: number; low: number; high: number; method: 'karvonen' | 'age_predicted'; restingHr: number | null };
};

export type MhmInsufficient = {
  status: 'insufficient_information';
  algorithmVersion: string;
  missing: string[];   // field codes that are absent
  invalid: string[];   // field codes present but not a valid answer
};

export type MhmResult = MhmComplete | MhmInsufficient;

const absent = (v: unknown) => v === null || v === undefined || v === '';
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/* n / d rounded half up to a whole number, exactly (n, d >= 0). */
const roundDiv = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d));

export function scoreMhmReadiness(input: MhmInput): MhmResult {
  const a = input.answers ?? {};
  const missing: string[] = [];
  const invalid: string[] = [];

  /* ── 1. completeness gate ── */
  const age = a[MHM_AGE.field];
  if (absent(age)) missing.push(MHM_AGE.field);
  else if (!isInt(age) || age < MHM_AGE.min || age > MHM_AGE.max) invalid.push(MHM_AGE.field);

  const rhrRaw = a[MHM_RESTING_HR.field];
  if (!absent(rhrRaw) && (!isInt(rhrRaw) || rhrRaw < MHM_RESTING_HR.min || rhrRaw > MHM_RESTING_HR.max)) invalid.push(MHM_RESTING_HR.field);

  for (const s of MHM_SAFETY) {
    const v = a[s.field];
    if (absent(v)) missing.push(s.field);
    else if (typeof v !== 'boolean') invalid.push(s.field);
  }
  for (const q of MHM_QUESTIONS) {
    const v = a[q.field];
    if (absent(v)) missing.push(q.field);
    else if (!isInt(v) || !q.choices.some(c => c.value === v)) invalid.push(q.field);
  }
  if (missing.length || invalid.length) {
    return { status: 'insufficient_information', algorithmVersion: MHM_READINESS_ALGORITHM_VERSION, missing, invalid };
  }

  const yes = (id: string) => a[MHM_SAFETY.find(s => s.id === id)!.field] === true;
  const raw = (id: string) => a[MHM_QUESTIONS.find(q => q.id === id)!.field] as number;
  const rhr = absent(rhrRaw) ? null : (rhrRaw as number);

  /* ── 2. scores ── */
  const domains = {} as Record<MhmDomain, number>;
  for (const d of MHM_DOMAINS) {
    const items = MHM_QUESTIONS.filter(q => q.domain === d.key);
    const sum = items.reduce((t, q) => t + raw(q.id), 0);
    domains[d.key] = roundDiv(sum * 100, items.length * 3);
  }
  const total = MHM_QUESTIONS.reduce((t, q) => t + raw(q.id), 0);
  const overall = roundDiv(total * 100, MHM_QUESTIONS.length * 3);

  /* ── 3. safety flags and risk ── */
  const flags = { clearance: false, pacing: false, modify: false, vigorous: false };
  const reasons: MhmRiskReason[] = [];
  const inactive = raw('a1') <= 1;   // under 2 hours of structured exercise a week
  if (yes('s2')) { flags.clearance = true; reasons.push('SYMPTOMS_WITH_ACTIVITY'); }
  if (yes('s3')) { flags.clearance = true; reasons.push('FAINTING_OR_DIZZINESS'); }
  if (yes('s1') && inactive) { flags.clearance = true; reasons.push('KNOWN_CONDITION_INACTIVE'); }
  if (yes('s1') && !inactive) { flags.vigorous = true; reasons.push('KNOWN_CONDITION_ACTIVE'); }
  if (rhr !== null && rhr > MHM_RESTING_HR_FLAG_ABOVE) { flags.clearance = true; reasons.push('RESTING_HR_ABOVE_100'); }
  if (yes('s4')) { flags.pacing = true; reasons.push('DELAYED_CRASHES'); }
  if (yes('s5')) { flags.modify = true; reasons.push('RECOVERING'); }
  const chairNeedsHands = raw('u2') === 0;
  if (chairNeedsHands) reasons.push('CHAIR_STAND_NEEDS_HANDS');
  const lowOverall = overall < MHM_LOW_OVERALL_BELOW;
  if (lowOverall) reasons.push('OVERALL_BELOW_40');

  const high = flags.clearance || flags.pacing;
  const level: MhmRiskLevel = high ? 'high'
    : flags.vigorous || flags.modify || chairNeedsHands || lowOverall ? 'moderate' : 'low';
  const intervals = high ? 'hold' : flags.vigorous ? 'after_clearance' : 'ok';

  /* ── 4. track ── */
  const trackReasons: MhmTrackReason[] = [];
  const a1 = raw('a1');
  let idx = a1 <= 1 ? 0 : a1 === 2 ? 1 : 2;
  trackReasons.push(idx === 0 ? 'VOLUME_UNDER_2H' : idx === 1 ? 'VOLUME_2_TO_4H' : 'VOLUME_OVER_4H');
  if (raw('a2') <= 1 && idx > 0) { idx -= 1; trackReasons.push('BRISK_WALK_LIMITED_STEP_DOWN'); }
  if (idx === 2 && raw('e1') <= 1) { idx = 1; trackReasons.push('NO_INTERVAL_EXPERIENCE_CAP_BUILDER'); }
  const calculated = MHM_TRACK_ORDER[idx];
  if (high && idx > 0) { idx = 0; trackReasons.push('HIGH_RISK_FOUNDATION'); }
  if (!high && flags.vigorous && idx === 2) { idx = 1; trackReasons.push('VIGOROUS_CLEARANCE_CAP_BUILDER'); }
  const track = MHM_TRACK_ORDER[idx];

  /* ── 5. focus: two lowest domains, ties in MHM_DOMAINS order ── */
  const order = MHM_DOMAINS.map(d => d.key);
  const focusDomains = [...order].sort((x, y) => domains[x] - domains[y] || order.indexOf(x) - order.indexOf(y)).slice(0, 2);
  const focusLessons = [...new Set(focusDomains.flatMap(d => MHM_DOMAINS.find(x => x.key === d)!.lessons))];

  /* ── 6. Zone 2: 60-70 % of heart-rate reserve, or of age-predicted max ── */
  const maxHr = 220 - (age as number);
  const karvonen = rhr !== null && rhr >= MHM_KARVONEN_RHR.min && rhr <= MHM_KARVONEN_RHR.max;
  const zone2 = karvonen
    ? { maxHr, low: rhr! + roundDiv((maxHr - rhr!) * 6, 10), high: rhr! + roundDiv((maxHr - rhr!) * 7, 10), method: 'karvonen' as const, restingHr: rhr }
    : { maxHr, low: roundDiv(maxHr * 6, 10), high: roundDiv(maxHr * 7, 10), method: 'age_predicted' as const, restingHr: rhr };

  return {
    status: 'complete',
    algorithmVersion: MHM_READINESS_ALGORITHM_VERSION,
    overall, domains, focusDomains, focusLessons, flags,
    risk: { level, reasons, intervals },
    track: { calculated, track, reasons: trackReasons },
    personalSessionRecommended: level !== 'low',
    zone2
  };
}

/* Deterministic fingerprint of everything that can change the result, stored
   with it so a retried completion with identical answers returns the same
   record. Keys are sorted. */
export function mhmReadinessFingerprint(input: MhmInput): string {
  const fields = [MHM_AGE.field, MHM_RESTING_HR.field, ...MHM_SAFETY.map(s => s.field), ...MHM_QUESTIONS.map(q => q.field)].sort();
  const parts = fields.map(f => `${f}=${input.answers?.[f] ?? ''}`);
  parts.push(`alg=${MHM_READINESS_ALGORITHM_VERSION}`);
  return parts.join('|');
}
