import type { DefQuestion } from '@/lib/assess-form';

/* One MM_4P_01 question, drawn by its type. Saved answers are pre-selected.
   Nothing is required by the browser: a member can save part-way and come
   back; scoring refuses to run until every scored question is answered. */
export default function AssessQuestion({ q, saved }: { q: DefQuestion; saved: unknown }) {
  const optional = q.role === 'context';
  const legend = <legend>{q.prompt}{optional && <span className="app-muted"> (optional)</span>}</legend>;

  if (q.type === 'scale5') {
    return (
      <fieldset className="app-q">
        {legend}
        <div className="app-scale five">
          {[1, 2, 3, 4, 5].map(v => (
            <label key={v} className="app-opt">
              <input type="radio" name={q.field} value={v} defaultChecked={saved === v} />
              <b>{v}</b>
              <span>{q.anchors?.[String(v)] ?? ' '}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (q.type === 'single' || q.type === 'multi') {
    const multi = q.type === 'multi';
    const picked = Array.isArray(saved) ? saved : [saved];
    return (
      <fieldset className="app-q">
        {legend}
        {multi && (
          <p className="hint">
            {q.max ? `Choose up to ${q.max}.` : 'Choose all that apply.'}
            {q.options?.some(o => o.exclusive) && ' Choose "None" on its own.'}
          </p>
        )}
        <div className={`app-options${(q.options?.length ?? 0) > 4 ? ' cols-2' : ''}`}>
          {q.options?.map(o => (
            <label key={o.code} className="app-opt">
              <input type={multi ? 'checkbox' : 'radio'} name={q.field} value={o.code} defaultChecked={picked.includes(o.code)} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div className="app-q app-field">
      <label htmlFor={q.field}>{q.prompt}{optional && <span className="app-muted"> (optional)</span>}</label>
      {q.type === 'number'
        ? <input id={q.field} name={q.field} className="app-input" type="number" inputMode="numeric"
            min={q.min} max={q.max_value} defaultValue={typeof saved === 'number' ? saved : undefined} />
        : <input id={q.field} name={q.field} className="app-input" type="text" maxLength={500}
            defaultValue={typeof saved === 'string' ? saved : undefined} />}
      {q.visible_if && <p className="hint">Answer if it applies to you.</p>}
    </div>
  );
}

