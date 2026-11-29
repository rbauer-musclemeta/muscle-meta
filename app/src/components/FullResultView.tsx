import Link from 'next/link';
import { FULL } from '@/lib/assess-form';
import type { FullResult, ScoreRow } from '@/lib/assess';
import { CATEGORIES, PILLARS, type CategoryKey } from '@/engine/framework';
import { ABILITY_COPY } from '@/lib/copy';
import PillarDiamond from './PillarDiamond';

/* Member-facing 4P result. Every pillar and every category is scored and
   explained to every member (CLAUDE.md, "Gating is REMOVED"). Higher is
   better on this scale; it is never shown next to a clinician scale. Flags
   come back through RLS, so only flags written for the member appear. */

const TIER_CLASS: Record<string, string> = { Optimized: 't1', Functional: 't2', Declining: 't3', 'At risk': 't4', Critical: 't5' };

const LEVEL_REASON: Record<string, string> = {
  ABILITY_80_PLUS: 'Your Exercise & Mobility answers were in the Performance range (80 or higher).',
  ABILITY_55_TO_79: 'Your Exercise & Mobility answers were in the Building range (55 to 79.9).',
  ABILITY_BELOW_55: 'Your Exercise & Mobility answers were in the Foundation range (below 55).',
  CAPPED_BUILDING_RECOVERY: 'Because you are in a recovery period, we suggest starting no higher than Building.',
  RECOVERY_RECENT_HOSPITALIZATION: 'You told us about a recent hospital stay.',
  RECOVERY_SAFETY_ANSWER: 'You told us activity may not feel safe right now.'
};

function Tier({ label }: { label: string }) {
  return <span className={`app-tier ${TIER_CLASS[label] ?? ''}`}>{label}</span>;
}

const catName = (k: string) => CATEGORIES[k as CategoryKey]?.name ?? k;

export default function FullResultView({ result: r }: { result: FullResult }) {
  const find = (scope: ScoreRow['scope'], ref: string) => r.scores.find(s => s.scope === scope && s.ref === ref);
  const total = find('total', 'total');
  const level = ABILITY_COPY[r.ability_level];
  const safetyFlag = r.flags.find(f => f.code === 'SAFETY_GATE');
  const otherFlags = r.flags.filter(f => f.code !== 'SAFETY_GATE');
  const d = r.detail ?? {};

  return (
    <div className="app-wrap">
      <span className="eyebrow">Your results</span>
      <h1 className="app-h1">{FULL.title}</h1>
      <p className="lede">This is an educational self-assessment, not a diagnosis. It shows where your answers point today, so you can see where to start and track change over time.</p>

      {safetyFlag?.message && <div className="app-note warn" role="note"><p>{safetyFlag.message}</p></div>}

      {total && (
        <div className="app-card">
          <div className="app-matrix">
            <PillarDiamond
              total={Number(total.score)}
              pillars={Object.fromEntries(PILLARS.map(p => [p.code, Number(find('pillar', p.code)?.score ?? 0)]))} />
            <div>
              <div className="app-score">
                <p className="app-muted">MM™ Health Score · 0 to 100, higher is better</p>
                <p className="app-score-n">{Number(total.score).toFixed(1)}</p>
                <Tier label={total.tier_label} />
                <div className="app-tierscale" aria-hidden="true">
                  {['t5', 't4', 't3', 't2', 't1'].map(t => <span key={t} className={`${t}${TIER_CLASS[total.tier_label] === t ? ' on' : ''}`} />)}
                </div>
              </div>
              <div className="app-pcards" style={{ marginTop: 'var(--s-5)' }}>
                {PILLARS.map(p => {
                  const ps = find('pillar', p.code);
                  return (
                    <div key={p.code} className={`app-pcard p${p.id}`}>
                      <span className="badge" aria-hidden="true">{p.code}</span>
                      <span>
                        <span className="name">{p.name}</span>
                        <div className={`app-bar p${p.id}`}><i style={{ width: `${ps?.score ?? 0}%` }} /></div>
                      </span>
                      <span className="n">{ps ? Math.round(Number(ps.score)) : '—'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="app-card">
        <h2>Your four pillars and twelve categories</h2>
        <p>Each pillar counts for a quarter of your Health Score. Inside a pillar, categories carry different weights, so a pillar is not a simple average.</p>
        {PILLARS.map(p => {
          const ps = find('pillar', p.code);
          const cats = (Object.keys(CATEGORIES) as CategoryKey[]).filter(k => CATEGORIES[k].pillar === p.id);
          return (
            <section key={p.code} className={`app-pillar p${p.id}`}>
              <h3>{p.name} {ps && <span className="app-pillar-n">{Number(ps.score).toFixed(1)}</span>} {ps && <Tier label={ps.tier_label} />}</h3>
              <ul className="app-cats">
                {cats.map(k => {
                  const cs = find('category', k);
                  return (
                    <li key={k}>
                      <span>{CATEGORIES[k].name} <span className="k">{k}</span></span>
                      <span>
                        <div className={`app-bar p${p.id}`} role="img" aria-label={`${CATEGORIES[k].name} ${cs?.score ?? 0} out of 100`}>
                          <i style={{ width: `${cs?.score ?? 0}%` }} />
                        </div>
                        <div className="app-bar-label"><span>{cs && <Tier label={cs.tier_label} />}</span><span>{cs ? Number(cs.score).toFixed(1) : '—'}</span></div>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="app-card">
        <h2>Where to focus first</h2>
        {d.physical_activity_withheld && (
          <p className="app-note warn">Physical-activity suggestions are on hold until you have checked with your doctor or physical therapist. Education for every area is still open to you.</p>
        )}
        <dl className="app-kv">
          <div><dt>Core focus</dt><dd>{(d.core_focus ?? []).map(catName).join(', ') || '—'}</dd></div>
          <div><dt>Also worth attention</dt><dd>{(d.secondary ?? []).map(catName).join(', ') || 'Nothing else stands out'}</dd></div>
        </dl>
        {(d.strengths ?? []).length > 0 && <p style={{ marginTop: 'var(--s-4)' }}><strong>Your strengths:</strong> {(d.strengths ?? []).map(catName).join(', ')}.</p>}
      </div>

      <div className="app-card">
        <h2>Suggested starting level: {level.label}</h2>
        <p>{level.body}</p>
        <ul>{(r.reason_codes.level ?? []).map(c => <li key={c}>{LEVEL_REASON[c] ?? c}</li>)}</ul>
        <p className="app-muted">A pilot rule based on your Exercise & Mobility answers, not a validated cut point. A clinician can review and adjust it.</p>
      </div>

      {otherFlags.length > 0 && (
        <div className="app-card">
          <h2>Worth knowing</h2>
          <ul>{otherFlags.map(f => <li key={f.code}>{f.message}</li>)}</ul>
        </div>
      )}

      <div className="app-actions">
        <Link className="mmm-btn mmm-btn-primary" href="/">Back to MatrixApp</Link>
        <Link className="mmm-btn mmm-btn-ghost" href={FULL.base}>Assessment overview</Link>
      </div>
      <p className="app-muted" style={{ marginTop: 'var(--s-4)' }}>
        Calculated {new Date(r.derived_at).toLocaleDateString('en-US', { dateStyle: 'medium' })} · algorithm {r.algorithm_version}.
        Pilot self-report instrument, not validated. Scores are educational, not diagnostic.
      </p>
    </div>
  );
}
