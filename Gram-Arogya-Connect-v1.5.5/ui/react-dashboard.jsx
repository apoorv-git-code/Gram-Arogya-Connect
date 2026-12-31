import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';

export function NextCare({title, detail, action, go}) {
  return <>
    <h2>{title}</h2>
    <p>{detail}</p>
    <button type="button" className="btn btn--primary" onClick={go}>{action} →</button>
  </>;
}

export function DoseProgress({total, taken, label, onOpen}) {
  if (!total) return null;
  return (
    <button type="button" className="dose-progress" onClick={onOpen}>
      <span>{label}</span>
      <strong>{taken}/{total} <span aria-hidden="true">→</span></strong>
      <span className="dose-track" aria-hidden="true">
        <span style={{width: (100 * taken / total) + '%'}} />
      </span>
    </button>
  );
}

export function CareTimeline({rows, onNavigate}) {
  return rows.map(({text, view}, index) => (
    <button key={view + index} type="button" className="care-row" onClick={() => onNavigate(view)}>
      {text}
    </button>
  ));
}

export function PatientDashboard({card, next, rows, doses, onNavigate}) {
  return <>
    <style>{`
        .dose-progress {
          display: grid; grid-template-columns: 1fr auto; gap: 10px;
          width: 100%; margin-top: 14px; padding: 14px; border-radius: 14px;
          background: var(--mint); color: var(--green); text-align: left;
        }
        .dose-track { grid-column: 1/-1; background: var(--paper); border-radius: 6px; }
        .dose-track > span { display: block; height: 6px; background: currentColor; border-radius: inherit; }
        @media (prefers-reduced-motion: no-preference) {
          .dose-track > span { transition: width 240ms ease-out; }
          .care-shortcuts button svg { transition: transform 160ms ease-out; }
          .care-shortcuts button:is(:hover,:focus-visible) svg { transform: scale(1.08); }
          .care-shortcuts button:active svg { transform: scale(.94); }
        }
      `}</style>
    {createPortal(<NextCare {...next} />, card)}
    <DoseProgress {...doses} onOpen={() => onNavigate('medicines')} />
    <CareTimeline rows={rows} onNavigate={onNavigate} />
  </>;
}

const card = document.getElementById('next-care');
const timeline = document.getElementById('care-timeline');
if (card && timeline && typeof installPatientDashboard === 'function') {
  // The initial non-React render can precede the deferred bundle.
  const root = createRoot(timeline);
  card.replaceChildren();
  installPatientDashboard(model => root.render(<PatientDashboard card={card} {...model} />));
}
