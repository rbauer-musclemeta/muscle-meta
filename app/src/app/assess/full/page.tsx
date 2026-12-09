import Link from 'next/link';
import { requireMember } from '@/lib/program';
import { FULL, getFullAssessment } from '@/lib/assess';
import { sections, missingOn } from '@/lib/assess-form';

const REASSESS_DAYS = 90; // spec D-7

export default async function FullAssessmentHome({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const member = await requireMember();
  const state = await getFullAssessment(member.id);
  const { saved, error } = await searchParams;
  if (!state) {
    return <div className="app-wrap"><p className="app-note error">The assessment is not available right now. Please try again later.</p></div>;
  }

  const all = sections(state.definition);
  const inProgress = !!state.openSessionId;
  const remaining = all.filter(s => missingOn(s, state.saved).length > 0);
  const resumeAt = inProgress ? (remaining[0] ?? all[all.length - 1]) : all[0];
  const done = all.length - remaining.length;
  const nextDue = state.result
    ? new Date(Date.parse(state.result.derived_at) + REASSESS_DAYS * 86_400_000).toLocaleDateString('en-US', { dateStyle: 'medium' })
    : null;

  return (
    <div className="app-wrap">
      <span className="eyebrow">Free assessment</span>
      <h1 className="app-h1">{FULL.title}</h1>
      <p className="lede">{FULL.summary}</p>
      {saved && <p className="app-note">Your answers are saved. Pick up where you left off whenever you are ready.</p>}
      {error === 'unavailable' && <p className="app-note error" role="alert">The assessment is not available right now. Please try again later.</p>}

      {state.result && (
        <div className="app-card">
          <span className="app-pill">Latest result</span>
          <h2 style={{ marginTop: 'var(--s-3)' }}>
            Completed {new Date(state.result.derived_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}
          </h2>
          <p>A repeat is suggested around {nextDue}, so you can see what has changed.</p>
          <div className="app-actions" style={{ marginTop: 'var(--s-5)' }}>
            <Link className="mmm-btn mmm-btn-primary" href={`${FULL.base}/results`}>See my results</Link>
          </div>
        </div>
      )}

      <div className="app-card">
        <h2>{inProgress ? 'Your assessment in progress' : state.result ? 'Take it again' : 'What to expect'}</h2>
        {inProgress
          ? <p>{done} of {all.length} steps done. Your answers are saved as you go.</p>
          : (
            <ul>
              <li>About {FULL.minutes}, one topic per screen. Your answers save as you go.</li>
              <li>It covers all 4 pillars and all 12 categories of the Muscle-Meta Matrix™.</li>
              <li>You get your MM™ Health Score (0 to 100, higher is better), a score for each pillar and category, where to focus first and a suggested starting level.</li>
              <li>It is an educational self-assessment. It does not diagnose anything.</li>
            </ul>
          )}
        <div className="app-actions" style={{ marginTop: 'var(--s-5)' }}>
          <Link className="mmm-btn mmm-btn-primary" href={`${FULL.base}/${resumeAt.key}`}>
            {inProgress ? 'Continue' : state.result ? 'Start again' : 'Start the assessment'}
          </Link>
        </div>
      </div>
    </div>
  );
}
