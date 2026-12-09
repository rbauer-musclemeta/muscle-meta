import Link from 'next/link';
import { requireMember, hasAccess, getJourney, programDay } from '@/lib/program';
import { PROGRAMS, programHome, stepPath } from '@/programs/registry';
import { PUBLIC_SITE_URL } from '@/lib/env';
import { getCourse } from '@/lib/course';
import { FULL, getFullAssessment } from '@/lib/assess';

/* MatrixApp home: every program the member has, with where they are in it,
   followed by the programs they could add. Programs come from the registry;
   access comes from the member's entitlements (and RLS behind them). */
export default async function MyPrograms() {
  const member = await requireMember();
  const mine = PROGRAMS.filter(p => hasAccess(member, p.access));
  const others = PROGRAMS.filter(p => !hasAccess(member, p.access));

  // The full assessment is free for every member: not a program, no entitlement.
  const full = await getFullAssessment(member.id);
  const fullStatus = !full ? null : full.openSessionId ? 'In progress' : full.result ? 'Completed' : 'Free';
  const fullCta = !full ? null : full.openSessionId ? 'Continue' : full.result ? 'See my results' : 'Start';
  const fullHref = full?.result && !full.openSessionId ? `${FULL.base}/results` : FULL.base;

  const cards = await Promise.all(mine.map(async p => {
    if (p.kind === 'course') {
      const c = await getCourse(member.id, p);
      const status = c.done === 0 ? 'Not started' : c.done === c.total ? 'Completed' : `${c.done} of ${c.total} lessons`;
      return { p, status, href: programHome(p), cta: c.done === 0 ? 'Start' : 'Continue' };
    }
    const j = await getJourney(member.id, p);
    const day = programDay(j.enrolledOn);
    const total = p.durationDays;
    const status = !j.enrolledOn ? 'Not started'
      : j.next === 'dashboard' ? (day && total ? `Day ${Math.min(day, total)} of ${total}` : 'In progress')
      : 'In progress';
    const href = j.enrolledOn ? (j.next === 'dashboard' ? stepPath(p, 'dashboard') : programHome(p)) : programHome(p);
    return { p, status, href, cta: j.enrolledOn ? 'Continue' : 'Start' };
  }));

  return (
    <div className="app-wrap">
      <span className="eyebrow">MatrixApp</span>
      <h1 className="app-h1">My programs</h1>
      {full && (
        <div className="app-card">
          <span className={`app-pill${fullStatus === 'Free' ? ' gold' : ''}`}>{fullStatus}</span>
          <h2 style={{ marginTop: 'var(--s-3)' }}>{FULL.title}</h2>
          <p>{FULL.summary}</p>
          <div className="app-actions" style={{ marginTop: 'var(--s-5)' }}>
            <Link className="mmm-btn mmm-btn-primary" href={fullHref}>{fullCta}</Link>
          </div>
        </div>
      )}
      {cards.length === 0 && (
        <p className="lede">You are signed in as {member.email}. You do not have a program yet; the ones below are available.</p>
      )}
      {cards.map(({ p, status, href, cta }) => (
        <div key={p.route} className="app-card">
          <span className="app-pill">{status}</span>
          <h2 style={{ marginTop: 'var(--s-3)' }}>{p.title}</h2>
          <p>{p.summary}</p>
          <div className="app-actions" style={{ marginTop: 'var(--s-5)' }}>
            <Link className="mmm-btn mmm-btn-primary" href={href}>{cta}</Link>
          </div>
        </div>
      ))}
      {others.length > 0 && (
        <>
          <h2 style={{ marginTop: 'var(--s-8)' }}>Available programs</h2>
          {others.map(p => (
            <div key={p.route} className="app-card">
              <h3>{p.title}</h3>
              <p>{p.summary}</p>
              <div className="app-actions" style={{ marginTop: 'var(--s-4)' }}>
                <a className="mmm-btn mmm-btn-ghost" href={`${PUBLIC_SITE_URL}${p.salesPath}`}>See the program</a>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
