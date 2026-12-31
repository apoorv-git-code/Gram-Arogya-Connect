import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

export function PatientRow({ item }) {
  return (
    <button type="button" aria-controls="asha-patient-record"
      aria-expanded={item.expanded} onClick={item.open}>
      <span><strong>{item.name}</strong><small>{item.location}</small></span>
      <span>{item.label}</span>
    </button>
  );
}

export function PatientRoster({ matches, empty }) {
  if (!matches.length) return empty ? <p>{empty}</p> : null;
  return matches.map(item => <PatientRow key={item.id} item={item} />);
}

export function VisitRecord({ name, fields, backLabel, close, saveLabel, visited, complete }) {
  return <>
    <button type="button" className="text-btn" onClick={close}>{backLabel}</button>
    <h2>{name}</h2>
    <dl>
      {fields.map(([label, value]) => (
        <React.Fragment key={label}><dt>{label}</dt><dd>{value}</dd></React.Fragment>
      ))}
    </dl>
    <button type="button" className="btn btn--primary" disabled={visited} onClick={complete}>
      {saveLabel}
    </button>
  </>;
}

// Verification reuses the roster container. Release both roots at session boundaries.
const roots = new Map();
function render(host, content) {
  if (!roots.has(host)) roots.set(host, createRoot(host));
  // WorkerRounds moves keyboard focus immediately after opening a record.
  flushSync(() => roots.get(host).render(content));
}

if (typeof WorkerRounds !== 'undefined') {
  WorkerRounds.setDashboard?.({
    roster: (host, props) => render(host, <PatientRoster {...props} />),
    record: (host, props) => render(host, props && <VisitRecord {...props} />),
    reset() {
      roots.forEach(root => root.unmount());
      roots.clear();
    }
  });
}
