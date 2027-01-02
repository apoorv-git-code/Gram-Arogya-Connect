'use strict';

function listText(value) {
  const text = Array.isArray(value) ? value.filter(Boolean).join(', ') : String(value || '').trim();
  return text || 'None recorded';
}

function sharedSummary(p) {
  const updated = p.lastUpdatedAt ? new Date(p.lastUpdatedAt).toLocaleString('en-IN', {
    dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'
  }) + ' IST' : 'Not available';
  return {
    heading: 'DOCTOR VIEW · READ ONLY',
    title: p.name || 'Patient',
    message: 'Last updated · ' + updated,
    fields: [
      ['Age', p.age || 'Not recorded'],
      ['Gender', p.gender || 'Not recorded'],
      ['Blood group', p.bloodGroup || 'Not recorded'],
      ['ABHA number', p.abhaIdMasked || 'Not linked'],
      ['Conditions', listText(p.conditions)],
      ['Allergies', listText(p.allergies)],
      ['Village', p.village || 'Not recorded'],
      ['Primary health centre', p.primaryHealthCenter || 'Not selected']
    ],
    notice: 'This is a read-only patient-shared summary. Confirm identity and clinical details with the patient before making care decisions.'
  };
}

// Use the same summary if the optional React bundle is unavailable.
function renderPlainRecord(root, {heading, title, message, fields, notice}) {
  function add(parent, tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    parent.append(node);
    return node;
  }
  root.replaceChildren();
  const header = add(root, 'div', '', fields ? 'head' : 'error');
  if (heading) add(header, 'p', heading);
  add(header, 'h1', title);
  if (!fields) return add(header, 'p', message);
  add(header, 'div', message, 'meta');
  const grid = add(root, 'div', '', 'grid');
  for (const [label, value] of fields) {
    const field = add(grid, 'div', '', 'field');
    add(field, 'small', label);
    add(field, 'strong', value);
  }
  add(root, 'p', notice, 'notice');
}

async function loadSharedRecord() {
  const token = new URLSearchParams(location.search).get('t');
  if (!token) return {title: 'Invalid QR link', message: 'This shared record link is incomplete.'};
  try {
    const response = await fetch(`/api/v1/shared-record/${encodeURIComponent(token)}`, {cache:'no-store',signal:AbortSignal.timeout(15000)});
    const payload = await response.json();
    if (!response.ok) return {title:'Record unavailable',message:payload.message || 'Ask the patient to share a new QR code.'};
    return sharedSummary(payload.data);
  } catch {
    return {title: 'Record unavailable', message: 'Check your connection and reload this page to verify the link again.'};
  }
}

// Never hold the record behind a slow or unavailable UI download.
const doctorUI = new URLSearchParams(location.search).get('t')
  ? import('./doctor-ui.js').catch(() => null) : null;
loadSharedRecord().then(summary => {
  const host = document.querySelector('#record');
  if (window.renderDoctorDashboard) return window.renderDoctorDashboard(host, summary);
  renderPlainRecord(host, summary);
  doctorUI?.then(() => window.renderDoctorDashboard?.(host, summary));
});
