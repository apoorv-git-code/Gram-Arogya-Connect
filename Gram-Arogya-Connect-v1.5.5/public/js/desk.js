'use strict';
const get = selector => document.querySelector(selector);
const lookup = get('#lookup');
const link = get('#link');
let revision = 0;
let timer;
function clearVisit() {
  revision++;
  link.reset();
  get('section').hidden = true;
  get('#name').textContent = get('#details').textContent = get('#status').textContent = '';
  clearTimeout(timer);
}
lookup.oninput = lookup.onreset = clearVisit;
window.addEventListener('pagehide', () => lookup.reset());
async function request(event) {
  event.preventDefault();
  const linking = event.target === link;
  if (!linking) clearVisit();
  const version = ++revision;
  const body = {tokenNumber:get('#token').value.trim().toUpperCase()};
  if (linking) {
    body.recordId = get('#reference').value.trim();
    body.consent = get('[type=checkbox]').checked;
  }
  get('#status').textContent = 'Checking…';
  try {
    const response = await fetch('/api/v1/desk/visit',{
      method:linking ? 'PUT' : 'POST',credentials:'omit',cache:'no-store',
      headers:{Authorization:'Bearer ' + get('#key').value.trim(),'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    const {data,message} = await response.json();
    if (version !== revision) return;
    if (!response.ok) throw Error(message || 'Pass unavailable.');
    get('section').hidden = false;
    get('#name').textContent = data.name;
    get('#details').textContent = [data.facility,data.date,data.slot + ' IST'].join(' · ');
    link.hidden = Boolean(data.linkedAt);
    get('#status').textContent = data.linkedAt ? 'Linked to hospital record ' + data.recordId : '';
    clearTimeout(timer);
    timer = setTimeout(() => lookup.reset(),120000);
  } catch (error) {
    if (version === revision) get('#status').textContent = error.message;
  }
}
lookup.onsubmit = link.onsubmit = request;
