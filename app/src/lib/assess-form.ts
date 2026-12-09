/* MM_4P_01 screens: how the published definition is split into screens, and
   how a submitted screen becomes typed answers. Pure (no server or browser
   APIs) so it is fixture-tested in tests/assess-form.test.ts.

   Answers are validated here only so the member sees a clear message on the
   screen they are on. The engine validates again on the server before
   scoring, from the stored answers; nothing here can change a score. */

import { CATEGORIES, PILLARS, type CategoryKey } from '@/engine/framework';

/* Muscle-Meta Matrix™ full assessment (MM_4P_01) in MatrixApp: free for
   every signed-in member (access_key 'free'; RLS checks it again). */
export const FULL = {
  code: 'MM_4P_01',
  base: '/assess/full',
  title: 'Muscle-Meta Matrix™ full assessment',
  summary: 'Forty-two questions across all 4 pillars and 12 categories. Your MM™ Health Score, where to focus first and a suggested starting level. Free.',
  minutes: '12 to 15 minutes'
} as const;

export type DefQuestion = {
  field: string;
  id: string;
  part: 'safety' | 'profile' | 'pillar' | 'preferences';
  category?: CategoryKey;
  prompt: string;
  type: 'scale5' | 'single' | 'multi' | 'text' | 'number';
  role: 'score' | 'context' | 'safety';
  direction?: 'HB' | 'LB';
  anchors?: Record<string, string>;
  options?: { code: string; label: string; exclusive?: boolean; withText?: boolean }[];
  max?: number;
  min?: number;
  max_value?: number;
  visible_if?: { field: string; op: '>=' | '<='; value: number };
};

export type Definition = { version_label: string; algorithm_version: string; title: string; questions: DefQuestion[] };

export type Section = { key: string; title: string; eyebrow: string; intro: string; questions: DefQuestion[] };

const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];
const pillarName = (id: number) => PILLARS.find(p => p.id === id)!.name;

/* Screen order: safety first (it routes, never scores), then profile, the 12
   categories in canonical P#-C# order, then preferences. */
export function sections(def: Definition): Section[] {
  const q = def.questions;
  const out: Section[] = [
    { key: 'safety', title: 'A quick safety check', eyebrow: 'Before you start',
      intro: 'This answer never changes a score. It decides whether we suggest a professional review before any new physical activity.',
      questions: q.filter(x => x.part === 'safety') },
    { key: 'profile', title: 'About you', eyebrow: 'Profile',
      intro: 'These answers are not scored. They help us explain your results and choose what to suggest first.',
      questions: q.filter(x => x.part === 'profile') }
  ];
  for (const k of CATEGORY_KEYS) {
    const c = CATEGORIES[k];
    out.push({
      key: k.toLowerCase(), title: c.name, eyebrow: `${pillarName(c.pillar)} · ${k}`,
      intro: 'Choose the answer that best fits the past few weeks.',
      questions: q.filter(x => x.part === 'pillar' && x.category === k)
    });
  }
  out.push({ key: 'preferences', title: 'How you like to work', eyebrow: 'Preferences',
    intro: 'Not scored. This shapes how your plan is paced and what kinds of activity we suggest.',
    questions: q.filter(x => x.part === 'preferences') });
  return out;
}

export type Answer = number | string | string[];

/* Reads one screen of a submitted form. Unanswered questions are simply
   absent (never filled in). Returns the field codes that were answered in a
   way the definition does not allow, so the screen can say which. */
export function parseSection(questions: DefQuestion[], form: FormData): { answers: Record<string, Answer>; invalid: string[] } {
  const answers: Record<string, Answer> = {};
  const invalid: string[] = [];
  for (const q of questions) {
    if (q.type === 'multi') {
      const codes = [...new Set(form.getAll(q.field).map(String))];
      if (!codes.length) continue;
      const allowed = new Set((q.options ?? []).map(o => o.code));
      const exclusive = (q.options ?? []).filter(o => o.exclusive).map(o => o.code);
      if (!codes.every(c => allowed.has(c))
        || (codes.length > 1 && codes.some(c => exclusive.includes(c)))
        || (q.max !== undefined && codes.length > q.max)) { invalid.push(q.field); continue; }
      answers[q.field] = codes;
      continue;
    }
    const raw = String(form.get(q.field) ?? '').trim();
    if (raw === '') continue;
    if (q.type === 'scale5') {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 1 && n <= 5) answers[q.field] = n; else invalid.push(q.field);
    } else if (q.type === 'number') {
      const n = Number(raw);
      if (Number.isFinite(n) && (q.min === undefined || n >= q.min) && (q.max_value === undefined || n <= q.max_value)) answers[q.field] = n;
      else invalid.push(q.field);
    } else if (q.type === 'single') {
      if ((q.options ?? []).some(o => o.code === raw)) answers[q.field] = raw; else invalid.push(q.field);
    } else {
      answers[q.field] = raw.slice(0, 500);
    }
  }
  return { answers, invalid };
}

/* The screen that holds a field: used to send the member back to the first
   unanswered scored question when scoring says something is missing. */
export function sectionOf(def: Definition, field: string): string | null {
  return sections(def).find(s => s.questions.some(q => q.field === field))?.key ?? null;
}

/* Scored questions (plus safety) on a screen that have no saved answer. */
export function missingOn(section: Section, saved: Record<string, unknown>): string[] {
  return section.questions.filter(q => (q.role === 'score' || q.role === 'safety') && saved[q.field] === undefined).map(q => q.field);
}
