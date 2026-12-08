'use server';
import { supabaseServer } from '@/lib/supabase/server';
import { requireMember } from '@/lib/program';
import { FULL, getFullAssessment } from '@/lib/assess';
import { sections, parseSection, sectionOf } from '@/lib/assess-form';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/env';
import type { StepResult } from '@/components/ActionForm';

const go = (next: string): StepResult => ({ next });
const at = (key: string, error?: string) => `${FULL.base}/${key}${error ? `?error=${encodeURIComponent(error)}` : ''}`;

/* Saves one screen of answers to the open session (starting one if needed),
   then moves on. "finish" on the last screen asks complete-assessment to
   score from the STORED answers; it never scores what the browser sent. */
export async function saveSection(key: string, form: FormData): Promise<StepResult> {
  const member = await requireMember();
  const state = await getFullAssessment(member.id);
  if (!state) return go(`${FULL.base}?error=unavailable`);
  const all = sections(state.definition);
  const idx = all.findIndex(s => s.key === key);
  if (idx < 0) return go(FULL.base);
  const section = all[idx];

  const { answers, invalid } = parseSection(section.questions, form);
  if (invalid.length) return go(at(key, `invalid:${invalid[0]}`));

  const supabase = await supabaseServer();
  let sessionId = state.openSessionId;
  if (!sessionId) {
    const { data: created, error } = await supabase.from('assessment_sessions')
      .insert({ user_id: member.id, assessment_version_id: state.versionId }).select('id').single();
    if (error || !created) return go(at(key, 'start'));
    sessionId = created.id;
  }

  const rows = Object.entries(answers).map(([field, value]) =>
    ({ session_id: sessionId, user_id: member.id, question_code: field, value }));
  if (rows.length) {
    const { error } = await supabase.from('assessment_responses').upsert(rows, { onConflict: 'session_id,question_code' });
    if (error) return go(at(key, 'save'));
  }

  const intent = String(form.get('intent') || 'next');
  if (intent === 'save') return go(`${FULL.base}?saved=1`);
  if (intent === 'back' && idx > 0) return go(at(all[idx - 1].key));
  if (intent !== 'finish') return go(idx + 1 < all.length ? at(all[idx + 1].key) : at(key));

  const { data: sess } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/complete-assessment`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sess.session?.access_token ?? ''}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ session_id: sessionId }),
    cache: 'no-store'
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string; missing?: string[]; invalid?: string[] };
    const first = body.missing?.[0] ?? body.invalid?.[0];
    const where = first ? sectionOf(state.definition, first) : null;
    if (body.error === 'insufficient_information' && where) return go(at(where, `missing:${first}`));
    return go(at(key, body.error || 'score'));
  }
  return go(`${FULL.base}/results`);
}
