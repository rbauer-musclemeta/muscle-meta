import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireMember } from '@/lib/program';
import { FULL, getFullAssessment } from '@/lib/assess';
import { sections, type DefQuestion } from '@/lib/assess-form';
import AssessQuestion from '@/components/AssessQuestion';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveSection } from '../actions';

const ERRORS: Record<string, string> = {
  start: 'We could not start the assessment. Please try again.',
  save: 'Your answers did not save. Please try again.',
  score: 'We could not calculate your results just now. Your answers are saved; please try again.',
  session_not_open: 'This assessment was already completed. Start a new one from the assessment page.',
  algorithm_mismatch: 'This assessment was updated since you started. Please contact us so we can move your answers across.'
};

function errorText(error: string | undefined, questions: DefQuestion[]): string | null {
  if (!error) return null;
  const [kind, field] = error.split(':');
  const prompt = questions.find(q => q.field === field)?.prompt;
  if (kind === 'missing') return prompt ? `Please answer: ${prompt}` : 'Please answer every question to see your results.';
  if (kind === 'invalid') return prompt ? `Please check your answer to: ${prompt}` : 'Please check your answers.';
  return ERRORS[kind] ?? 'Something went wrong. Your answers are saved; please try again.';
}

export default async function SectionPage({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const member = await requireMember();
  const state = await getFullAssessment(member.id);
  if (!state) redirect(`${FULL.base}?error=unavailable`);
  const { section: key } = await params;
  const all = sections(state.definition);
  const idx = all.findIndex(s => s.key === key);
  if (idx < 0) notFound();
  // Safety comes first: no other screen opens until it is answered.
  if (key !== 'safety' && state.saved.safety_review_status === undefined) redirect(`${FULL.base}/safety`);
  const section = all[idx];
  const last = idx === all.length - 1;
  const { error } = await searchParams;
  const message = errorText(error, section.questions);

  return (
    <div className="app-wrap">
      <div className="app-steps" aria-hidden="true">
        {all.map((s, i) => <span key={s.key} className={i < idx ? 'done' : i === idx ? 'now' : ''} />)}
      </div>
      <p className="app-muted">Step {idx + 1} of {all.length}</p>
      <span className="eyebrow">{section.eyebrow}</span>
      <h1 className="app-h1">{section.title}</h1>
      <p className="lede">{section.intro}</p>
      {message && <p className="app-note error" role="alert">{message}</p>}
      <ActionForm action={saveSection.bind(null, key)} className="app-card">
        {section.questions.map(q => <AssessQuestion key={q.field} q={q} saved={state.saved[q.field]} />)}
        {key === 'safety' && (
          <p className="app-note warn">
            If you choose <strong>Yes</strong> or <strong>Not sure</strong>, you can still take the assessment and see all of
            your results. We will hold back any new physical-activity suggestions until you have checked with your doctor or
            physical therapist. Seek urgent care for severe or rapidly worsening symptoms.
          </p>
        )}
        <div className="app-actions">
          {last
            ? <SubmitButton name="intent" value="finish" pendingLabel="Calculating…">See my results</SubmitButton>
            : <SubmitButton name="intent" value="next">Continue</SubmitButton>}
          {idx > 0 && <SubmitButton className="mmm-btn mmm-btn-ghost" name="intent" value="back">Back</SubmitButton>}
          <SubmitButton className="mmm-btn mmm-btn-ghost" name="intent" value="save">Save and finish later</SubmitButton>
        </div>
      </ActionForm>
      <p className="app-muted"><Link href={FULL.base}>Assessment overview</Link> · Version {state.definition.version_label}. Educational self-assessment, not a diagnosis.</p>
    </div>
  );
}
