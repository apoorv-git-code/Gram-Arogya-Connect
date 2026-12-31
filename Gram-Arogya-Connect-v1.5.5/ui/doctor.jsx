import React from 'react';
import { createRoot } from 'react-dom/client';

export function RecordField({ label, value }) {
  return (
    <div className="field">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

export function DoctorDashboard({ heading, title, message, fields, notice }) {
  if (!fields) {
    return <div className="error" role="alert"><h1>{title}</h1><p>{message}</p></div>;
  }

  return (
    <>
      <div className="head">
        <p>{heading}</p>
        <h1>{title}</h1>
        <div className="meta">{message}</div>
      </div>
      <div className="grid">
        {fields.map(([label, value]) => (
          <RecordField key={label} label={label} value={value} />
        ))}
      </div>
      <p className="notice">{notice}</p>
    </>
  );
}

window.renderDoctorDashboard = (host, summary) => {
  createRoot(host).render(<DoctorDashboard {...summary} />);
};
