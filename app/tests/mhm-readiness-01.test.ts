/* Fixture tests for MHM_READINESS_01 / mhm-readiness-alg-1.0.0.
   The vectors in tests/fixtures/mhm-readiness-01.json were worked by hand from
   docs/plans/mhm-readiness-01-spec.md. A change to any expected value is a
   change to the algorithm and needs a new version. */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { scoreMhmReadiness, mhmReadinessFingerprint, type MhmAnswers, type MhmComplete } from '../src/engine/mhm-readiness-01.ts';
import {
  MHM_SAFETY, MHM_QUESTIONS, MHM_DOMAINS, MHM_AGE, MHM_RESTING_HR,
  MHM_READINESS_ALGORITHM_VERSION, MHM_RISK_REASON_COPY, MHM_TRACK_REASON_COPY,
} from '../src/engine/mhm-readiness-01-definition.ts';

type Fixture = {
  name: string; why: string;
  input: { age: number; resting_hr: number | null; safety: boolean[]; scored: number[] };
  expected: Omit<MhmComplete, 'status' | 'algorithmVersion'>;
};
const doc = JSON.parse(readFileSync(path.resolve(__dirname, 'fixtures/mhm-readiness-01.json'), 'utf8')) as { algorithmVersion: string; fixtures: Fixture[] };

function toAnswers(i: Fixture['input']): MhmAnswers {
  const a: MhmAnswers = { [MHM_AGE.field]: i.age, [MHM_RESTING_HR.field]: i.resting_hr };
  MHM_SAFETY.forEach((s, k) => { a[s.field] = i.safety[k]; });
  MHM_QUESTIONS.forEach((q, k) => { a[q.field] = i.scored[k]; });
  return a;
}
/* A valid, unremarkable answer set to vary one field at a time. */
const base = (): MhmAnswers => toAnswers({ age: 55, resting_hr: null, safety: [false, false, false, false, false], scored: Array(9).fill(2) });
const field = (id: string) => (MHM_QUESTIONS.find(q => q.id === id) ?? MHM_SAFETY.find(s => s.id === id))!.field;
function complete(a: MhmAnswers): MhmComplete {
  const r = scoreMhmReadiness({ answers: a });
  if (r.status !== 'complete') throw new Error('expected complete, got ' + JSON.stringify(r));
  return r;
}

describe('definition', () => {
  it('has 9 scored questions and 5 safety items with unique ids and fields', () => {
    expect(MHM_QUESTIONS).toHaveLength(9);
    expect(MHM_SAFETY).toHaveLength(5);
    const fields = [MHM_AGE.field, MHM_RESTING_HR.field, ...MHM_SAFETY.map(s => s.field), ...MHM_QUESTIONS.map(q => q.field)];
    expect(new Set(fields).size).toBe(fields.length);
    const ids = [...MHM_SAFETY.map(s => s.id), ...MHM_QUESTIONS.map(q => q.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('has two questions per domain plus one experience question, each with choices 0-3', () => {
    for (const d of MHM_DOMAINS) expect(MHM_QUESTIONS.filter(q => q.domain === d.key)).toHaveLength(2);
    expect(MHM_QUESTIONS.filter(q => q.domain === 'experience').map(q => q.id)).toEqual(['e1']);
    for (const q of MHM_QUESTIONS) expect(q.choices.map(c => c.value)).toEqual([0, 1, 2, 3]);
  });
  it('fixture file is for this algorithm version', () => {
    expect(doc.algorithmVersion).toBe(MHM_READINESS_ALGORITHM_VERSION);
  });
  it('every reason code has member-facing copy', () => {
    for (const f of doc.fixtures) {
      for (const r of f.expected.risk.reasons) expect(MHM_RISK_REASON_COPY[r]).toBeTruthy();
      for (const r of f.expected.track.reasons) expect(MHM_TRACK_REASON_COPY[r]).toBeTruthy();
    }
  });
});

describe('hand-worked fixtures', () => {
  for (const f of doc.fixtures) {
    it(`${f.name}: ${f.why}`, () => {
      expect(scoreMhmReadiness({ answers: toAnswers(f.input) })).toEqual({
        status: 'complete', algorithmVersion: MHM_READINESS_ALGORITHM_VERSION, ...f.expected,
      });
    });
  }
  it('covers every risk reason and every track reason at least once', () => {
    const risk = new Set(doc.fixtures.flatMap(f => f.expected.risk.reasons));
    const track = new Set(doc.fixtures.flatMap(f => f.expected.track.reasons));
    expect([...risk].sort()).toEqual(Object.keys(MHM_RISK_REASON_COPY).sort());
    expect([...track].sort()).toEqual(Object.keys(MHM_TRACK_REASON_COPY).sort());
  });
});

describe('completeness gate', () => {
  const insufficient = (a: MhmAnswers) => {
    const r = scoreMhmReadiness({ answers: a });
    if (r.status !== 'insufficient_information') throw new Error('expected insufficient, got ' + r.status);
    expect(r.algorithmVersion).toBe(MHM_READINESS_ALGORITHM_VERSION);
    return r;
  };
  it('lists every required field when nothing is answered; resting HR is not required', () => {
    const r = insufficient({});
    expect(r.missing.sort()).toEqual([MHM_AGE.field, ...MHM_SAFETY.map(s => s.field), ...MHM_QUESTIONS.map(q => q.field)].sort());
    expect(r.invalid).toEqual([]);
  });
  it('does not default a missing age (the prototype used 55)', () => {
    const a = base(); delete a.age;
    expect(insufficient(a).missing).toEqual(['age']);
  });
  it.each([17, 101, 55.5, '55', true, NaN])('rejects age %s', v => {
    expect(insufficient({ ...base(), age: v }).invalid).toEqual(['age']);
  });
  it.each([18, 100])('accepts age %s', v => { expect(complete({ ...base(), age: v }).zone2.maxHr).toBe(220 - v); });
  it.each([29, 201, 72.5, '72'])('rejects resting HR %s', v => {
    expect(insufficient({ ...base(), resting_hr: v }).invalid).toEqual(['resting_hr']);
  });
  it.each([null, undefined, ''])('accepts resting HR left blank (%s)', v => {
    expect(complete({ ...base(), resting_hr: v }).zone2).toMatchObject({ method: 'age_predicted', restingHr: null });
  });
  it.each([30, 200])('accepts resting HR %s at the edge of the entry range', v => {
    expect(complete({ ...base(), resting_hr: v }).zone2.restingHr).toBe(v);
  });
  it.each(['yes', 1, 0, 'false'])('rejects a safety answer that is not a boolean (%s)', v => {
    expect(insufficient({ ...base(), [field('s3')]: v }).invalid).toEqual([field('s3')]);
  });
  it('a missing safety answer is missing, not "no"', () => {
    const a = base(); delete a[field('s2')];
    expect(insufficient(a).missing).toEqual([field('s2')]);
  });
  it.each([-1, 4, 1.5, '2'])('rejects a choice value %s (no clamping)', v => {
    expect(insufficient({ ...base(), [field('u2')]: v }).invalid).toEqual([field('u2')]);
  });
  it('reports missing and invalid together', () => {
    const a = { ...base(), age: 12, [field('m1')]: 9 }; delete a[field('r1')];
    const r = insufficient(a);
    expect(r.missing).toEqual([field('r1')]);
    expect(r.invalid.sort()).toEqual(['age', field('m1')].sort());
  });
});

describe('rules not pinned by a single fixture', () => {
  it('overall under 40 is exactly total <= 10', () => {
    for (let total = 0; total <= 27; total++) {
      const scored = Array(9).fill(0);
      for (let k = 0, left = total; left > 0; k = (k + 1) % 9) { if (scored[k] < 3) { scored[k]++; left--; } }
      const r = complete(toAnswers({ age: 55, resting_hr: null, safety: [false, false, false, false, false], scored }));
      expect(r.risk.reasons.includes('OVERALL_BELOW_40')).toBe(total <= 10);
      expect(r.overall).toBe(Math.floor((2 * total * 100 + 27) / 54));
    }
  });
  it('the volume answer alone sets the starting track', () => {
    const t = (a1: number) => complete({ ...base(), [field('a1')]: a1, [field('a2')]: 3, [field('e1')]: 3 }).track.track;
    expect([0, 1, 2, 3].map(t)).toEqual(['foundation', 'foundation', 'builder', 'performer']);
  });
  it('a limited brisk walk does not move Foundation lower and steps Builder down', () => {
    for (const a2 of [0, 1]) {
      expect(complete({ ...base(), [field('a1')]: 1, [field('a2')]: a2 }).track.reasons).toEqual(['VOLUME_UNDER_2H']);
      expect(complete({ ...base(), [field('a1')]: 2, [field('a2')]: a2 }).track.track).toBe('foundation');
    }
  });
  it('interval experience 0 or 1 caps Performer at Builder; 2 or 3 does not', () => {
    const t = (e1: number) => complete({ ...base(), [field('a1')]: 3, [field('a2')]: 3, [field('e1')]: e1 }).track.track;
    expect([0, 1, 2, 3].map(t)).toEqual(['builder', 'builder', 'performer', 'performer']);
  });
  it('recovering (modify) never changes the track', () => {
    for (let a1 = 0; a1 <= 3; a1++) {
      const without = complete({ ...base(), [field('a1')]: a1 }).track;
      const withIt = complete({ ...base(), [field('a1')]: a1, [field('s5')]: true }).track;
      expect(withIt).toEqual(without);
    }
  });
  it('high risk wins over the vigorous cap (only one reason is added)', () => {
    const r = complete({ ...base(), [field('a1')]: 3, [field('a2')]: 3, [field('e1')]: 3, [field('s1')]: true, [field('s4')]: true });
    expect(r.flags.vigorous).toBe(true);
    expect(r.track).toEqual({ calculated: 'performer', track: 'foundation', reasons: ['VOLUME_OVER_4H', 'HIGH_RISK_FOUNDATION'] });
    expect(r.risk.intervals).toBe('hold');
  });
  it('focus ties break in domain order: aerobic, metabolic, muscle, recovery', () => {
    const r = complete({ ...base(), [field('u1')]: 1, [field('r1')]: 1 }); // muscle and recovery tie lowest
    expect(r.focusDomains).toEqual(['muscle', 'recovery']);
    expect(r.focusLessons).toEqual(['1.3', '4.1', '4.2', '3.3']);
  });
  it('personal session is recommended exactly when risk is not low', () => {
    for (const f of doc.fixtures) expect(f.expected.personalSessionRecommended).toBe(f.expected.risk.level !== 'low');
  });
  it('Zone 2 is always a whole-number range with low below high', () => {
    for (let age = 18; age <= 100; age++) for (const rhr of [null, 30, 35, 60, 100, 110, 111, 200]) {
      const z = complete({ ...base(), age, resting_hr: rhr }).zone2;
      expect(Number.isInteger(z.low) && Number.isInteger(z.high)).toBe(true);
      expect(z.low).toBeLessThan(z.high);
      expect(z.method).toBe(rhr !== null && rhr >= 35 && rhr <= 110 ? 'karvonen' : 'age_predicted');
    }
  });
  it('Karvonen range edges: 35 and 110 use it, 34 and 111 do not', () => {
    const m = (rhr: number) => complete({ ...base(), resting_hr: rhr }).zone2.method;
    expect([34, 35, 110, 111].map(m)).toEqual(['age_predicted', 'karvonen', 'karvonen', 'age_predicted']);
  });
});

describe('determinism and fingerprint', () => {
  it('same answers give the same result', () => {
    const f = doc.fixtures[doc.fixtures.length - 1];
    expect(scoreMhmReadiness({ answers: toAnswers(f.input) })).toEqual(scoreMhmReadiness({ answers: toAnswers(f.input) }));
  });
  it('does not mutate the answers', () => {
    const a = base(); const copy = JSON.parse(JSON.stringify(a));
    scoreMhmReadiness({ answers: a });
    expect(a).toEqual(copy);
  });
  it('fingerprint ignores key order and unrelated keys, and includes the algorithm version', () => {
    const a = base();
    const reversed = Object.fromEntries(Object.entries(a).reverse());
    expect(mhmReadinessFingerprint({ answers: reversed })).toBe(mhmReadinessFingerprint({ answers: a }));
    expect(mhmReadinessFingerprint({ answers: { ...a, note: 'x' } })).toBe(mhmReadinessFingerprint({ answers: a }));
    expect(mhmReadinessFingerprint({ answers: a })).toMatch(/\|alg=mhm-readiness-alg-1\.0\.0$/);
  });
  it('fingerprint changes when any scored answer changes', () => {
    const fp = mhmReadinessFingerprint({ answers: base() });
    for (const q of MHM_QUESTIONS) expect(mhmReadinessFingerprint({ answers: { ...base(), [q.field]: 3 } })).not.toBe(fp);
    expect(mhmReadinessFingerprint({ answers: { ...base(), resting_hr: 60 } })).not.toBe(fp);
  });
  it('fingerprint is stable (pinned)', () => {
    expect(mhmReadinessFingerprint({ answers: base() })).toMatchInlineSnapshot(`"aerobic_brisk_walk=2|aerobic_weekly_exercise=2|age=55|experience_intervals=2|metabolic_overnight_fast=2|metabolic_post_meal_crash=2|muscle_chair_stand=2|muscle_strength_training=2|recovery_bounce_back=2|recovery_wake_rested=2|resting_hr=|safety_delayed_crash=false|safety_fainting_dizziness=false|safety_known_condition=false|safety_recovering=false|safety_symptoms_activity=false|alg=mhm-readiness-alg-1.0.0"`);
  });
});
