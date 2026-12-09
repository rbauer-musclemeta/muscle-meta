import 'server-only';
import { supabaseServer } from './supabase/server';
import { FULL, type Definition } from './assess-form';

/* Muscle-Meta Matrix™ full assessment (MM_4P_01) in MatrixApp.
   Free for every signed-in member (access_key 'free'; RLS checks it again),
   not a program: no enrollment, no entitlement. Lives at /app/assess/full/. */

export { FULL } from './assess-form';

export type ScoreRow = { scope: 'total' | 'pillar' | 'category'; ref: string; score: number; tier_label: string };
export type FlagRow = { code: string; message: string | null };
export type FullResult = {
  id: string;
  derived_at: string;
  algorithm_version: string;
  safety_review_status: 'no' | 'yes' | 'not_sure';
  ability_score: number;
  ability_level: 'foundation' | 'building' | 'performance';
  reason_codes: { level?: string[] };
  detail: {
    core_focus?: string[]; secondary?: string[]; strengths?: string[];
    physical_activity_withheld?: boolean;
  };
  scores: ScoreRow[];
  flags: FlagRow[];
};

export type FullState = {
  versionId: string;
  definition: Definition;
  openSessionId: string | null;
  saved: Record<string, unknown>;   // field -> stored answer (open session only)
  result: FullResult | null;        // most recent completed result
};

export async function getFullAssessment(userId: string): Promise<FullState | null> {
  const supabase = await supabaseServer();
  // Wording comes from the PUBLISHED version snapshot, the one scoring pins.
  const { data: version } = await supabase.from('assessment_versions')
    .select('id, definition, assessments!inner(code)')
    .eq('status', 'published').eq('assessments.code', FULL.code)
    .order('published_at', { ascending: false }).limit(1).maybeSingle();
  if (!version) return null;

  const [open, latest] = await Promise.all([
    supabase.from('assessment_sessions').select('id').eq('user_id', userId)
      .eq('assessment_version_id', version.id).eq('status', 'in_progress').limit(1).maybeSingle(),
    supabase.from('assessment_results')
      .select('id, derived_at, algorithm_version, safety_review_status, ability_score, ability_level, reason_codes, detail, assessment_versions!inner(assessments!inner(code))')
      .eq('user_id', userId).eq('assessment_versions.assessments.code', FULL.code)
      .order('derived_at', { ascending: false }).limit(1).maybeSingle()
  ]);

  const saved: Record<string, unknown> = {};
  if (open.data) {
    const { data } = await supabase.from('assessment_responses').select('question_code, value').eq('session_id', open.data.id);
    (data ?? []).forEach(r => { if (r.value !== null) saved[r.question_code] = r.value; });
  }

  let result: FullResult | null = null;
  if (latest.data) {
    const [scores, flags] = await Promise.all([
      supabase.from('result_scores').select('scope, ref, score, tier_label').eq('result_id', latest.data.id),
      // RLS returns only flags written for the member (audience 'user').
      supabase.from('result_flags').select('code, message').eq('result_id', latest.data.id)
    ]);
    const { assessment_versions: _joined, ...row } = latest.data as Record<string, unknown>;
    result = { ...(row as Omit<FullResult, 'scores' | 'flags'>), scores: (scores.data ?? []) as ScoreRow[], flags: (flags.data ?? []) as FlagRow[] };
  }

  return {
    versionId: version.id,
    definition: version.definition as Definition,
    openSessionId: open.data?.id ?? null,
    saved,
    result
  };
}
