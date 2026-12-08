/* MM_4P_01 screens: section order and form parsing, against the definition
   exactly as it is published (scripts/export-mm4p-definition.mjs). */
import { describe, it, expect } from 'vitest';
import { definition } from '../scripts/export-mm4p-definition.mjs';
import { sections, parseSection, sectionOf, missingOn, type Definition } from '../src/lib/assess-form';

const def = definition as unknown as Definition;
const all = sections(def);
const byKey = (k: string) => all.find(s => s.key === k)!;
function form(entries: [string, string][]): FormData {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

describe('sections', () => {
  it('runs safety, profile, the 12 categories in P#-C# order, then preferences', () => {
    expect(all.map(s => s.key)).toEqual([
      'safety', 'profile', 'p1-c1', 'p1-c2', 'p1-c3', 'p1-c4', 'p1-c5', 'p2-c6', 'p2-c7',
      'p3-c8', 'p3-c9', 'p3-c10', 'p4-c11', 'p4-c12', 'preferences'
    ]);
  });
  it('puts every published question on exactly one screen', () => {
    const fields = all.flatMap(s => s.questions.map(q => q.field));
    expect(fields).toHaveLength(def.questions.length);
    expect(new Set(fields).size).toBe(def.questions.length);
  });
  it('names Strength P1-C4 and Endurance P1-C5', () => {
    expect(byKey('p1-c4').title).toBe('Strength');
    expect(byKey('p1-c5').title).toBe('Endurance');
    expect(byKey('p4-c11').eyebrow).toBe('Balance & Brain Health · P4-C11');
  });
  it('finds the screen for a field', () => {
    expect(sectionOf(def, 'ba_falls_past_year')).toBe('p4-c11');
    expect(sectionOf(def, 'safety_review_status')).toBe('safety');
  });
  it('lists the scored questions still unanswered on a screen', () => {
    expect(missingOn(byKey('p1-c1'), { jh_pain_frequency: 2 })).toEqual(['jh_stiffness', 'jh_confidence']);
    expect(missingOn(byKey('profile'), {})).toEqual([]);   // profile is not scored
  });
});

describe('parseSection', () => {
  it('types each answer and leaves unanswered questions absent', () => {
    const r = parseSection(byKey('p1-c3').questions, form([
      ['mo_flexibility', '4'], ['mo_movement_difficulties', 'squatting'], ['mo_movement_difficulties', 'reaching_overhead']
    ]));
    expect(r).toEqual({ answers: { mo_flexibility: 4, mo_movement_difficulties: ['squatting', 'reaching_overhead'] }, invalid: [] });
  });
  it('reads option codes, numbers and text', () => {
    const r = parseSection(byKey('profile').questions, form([
      ['pr_age', '67'], ['pr_sex', 'female'], ['pr_primary_goals', 'balance_falls']
    ]));
    expect(r.answers).toEqual({ pr_age: 67, pr_sex: 'female', pr_primary_goals: ['balance_falls'] });
    const t = parseSection(byKey('p1-c1').questions, form([['jh_pain_joints', '  left knee  ']]));
    expect(t.answers).toEqual({ jh_pain_joints: 'left knee' });
  });
  it.each([
    ['a scale outside 1-5', 'p1-c3', [['mo_flexibility', '6']], 'mo_flexibility'],
    ['an unknown option', 'p1-c2', [['fi_aid_use', 'often']], 'fi_aid_use'],
    ['"none" with another choice', 'p1-c3', [['mo_movement_difficulties', 'none'], ['mo_movement_difficulties', 'squatting']], 'mo_movement_difficulties'],
    ['more than 3 goals', 'profile', [['pr_primary_goals', 'increase_energy'], ['pr_primary_goals', 'mobility_pain'], ['pr_primary_goals', 'metabolic_health'], ['pr_primary_goals', 'strength_muscle']], 'pr_primary_goals'],
    ['an age outside 18-110', 'profile', [['pr_age', '12']], 'pr_age'],
    ['an unknown safety answer', 'safety', [['safety_review_status', 'maybe']], 'safety_review_status']
  ])('reports %s as invalid', (_n, key, entries, field) => {
    expect(parseSection(byKey(key).questions, form(entries as [string, string][])).invalid).toEqual([field]);
  });
});
