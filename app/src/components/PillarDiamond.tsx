import { PILLARS } from '@/engine/framework';

/* The Muscle-Meta Matrix™ pillar diamond: four spokes labelled E / N / R / B
   at the canonical angles (E top -90°, N right 0°, R bottom 90°, B left 180°;
   CLAUDE.md "Framework integrity"). Each vertex sits at that pillar's score on
   a 0-100 radius; the MM™ Health Score is in the centre. Server-rendered SVG,
   coloured only through brand tokens (app.css .mm-diamond), no animation, and
   described in words for screen readers.

   Geometry adapted from the 4-Pillar radar samples (radar-core.jsx), with the
   framework's own names and the MM™ Health Score label. */

const ANGLE: Record<string, number> = { E: -90, N: 0, R: 90, B: 180 };
const SHORT: Record<string, string> = { E: 'EXERCISE', N: 'NUTRITION', R: 'RECOVERY', B: 'BALANCE' };

const C = 280;          // centre (viewBox 560 x 560)
const R = 170;          // radius of a score of 100
const BUBBLE = 62;      // distance of the letter bubbles beyond the outer ring

const polar = (angle: number, r: number) => {
  const rad = (angle * Math.PI) / 180;
  return { x: C + r * Math.cos(rad), y: C + r * Math.sin(rad) };
};
const pts = (r: (code: string) => number) =>
  PILLARS.map(p => { const q = polar(ANGLE[p.code], r(p.code)); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');

export default function PillarDiamond({ pillars, total }: {
  pillars: Record<string, number>;   // pillar code (E/N/R/B) -> 0..100
  total: number;
}) {
  const score = (code: string) => Math.max(0, Math.min(100, pillars[code] ?? 0));
  const label = `MM™ Health Score ${total.toFixed(1)} out of 100. ` +
    PILLARS.map(p => `${p.name} ${score(p.code).toFixed(1)}`).join(', ') + '.';

  return (
    <svg className="mm-diamond" viewBox="0 0 560 560" role="img" aria-label={label}>
      <title>{label}</title>
      {/* rings at 25 / 50 / 75 / 100 */}
      {[0.25, 0.5, 0.75, 1].map(s => (
        <polygon key={s} points={pts(() => R * s)} className={s === 1 ? 'ring outer' : 'ring'} />
      ))}
      {PILLARS.map(p => {
        const end = polar(ANGLE[p.code], R);
        return <line key={p.code} x1={C} y1={C} x2={end.x} y2={end.y} className="spoke" />;
      })}

      {/* the member's shape */}
      <polygon points={pts(code => (R * score(code)) / 100)} className="shape" />

      {PILLARS.map(p => {
        const a = ANGLE[p.code];
        const v = score(p.code);
        const dot = polar(a, (R * v) / 100);
        const lab = polar(a, (R * v) / 100 + 28);
        const bub = polar(a, R + BUBBLE);
        return (
          <g key={p.code} className={`p${p.id}`}>
            <circle cx={dot.x} cy={dot.y} r={9} className="dot-ring" />
            <circle cx={dot.x} cy={dot.y} r={3.6} className="dot" />
            <text x={lab.x} y={lab.y + 5} textAnchor="middle" className="val">{Math.round(v)}</text>
            <circle cx={bub.x} cy={bub.y} r={34} className="bubble" />
            <text x={bub.x} y={bub.y - 2} textAnchor="middle" dominantBaseline="middle" className="letter">{p.code}</text>
            <text x={bub.x} y={bub.y + 19} textAnchor="middle" dominantBaseline="middle" className="short">{SHORT[p.code]}</text>
          </g>
        );
      })}

      {/* centre: the MM™ Health Score */}
      <circle cx={C} cy={C} r={56} className="centre" />
      <circle cx={C} cy={C} r={50} className="centre-ring" />
      <text x={C} y={C - 6} textAnchor="middle" dominantBaseline="middle" className="total">{total.toFixed(1)}</text>
      <text x={C} y={C + 22} textAnchor="middle" dominantBaseline="middle" className="total-label">HEALTH SCORE</text>
    </svg>
  );
}
