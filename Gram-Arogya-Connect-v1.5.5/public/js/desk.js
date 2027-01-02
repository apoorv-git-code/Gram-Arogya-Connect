'use strict';

const get = selector => document.querySelector(selector);
const lookup = get('#lookup');
const link = get('#link');
const token = get('#token');
const key = get('#key');
const statusLine = get('#status');
const greeting = get('#facility').textContent;
let revision = 0, scheduleVersion = 0, timer, schedule, date;

function theme(value) {
  const dark = value ? value === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  get('#theme').textContent = dark ? 'Light mode' : 'Dark mode';
}
theme(localStorage.getItem('gac-theme'));
get('#theme').onclick = get('.theme-sun').onclick = () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  theme(value);
  localStorage.setItem('gac-theme',value);
};

function keepOpen() {
  clearTimeout(timer);
  if (key.value) timer = setTimeout(() => lookup.reset(),120000);
}
for (const event of ['pointerdown','keydown','input']) document.addEventListener(event,keepOpen);

function clearVisit() {
  revision++;
  get('#lookup button').disabled = get('#link button').disabled = false;
  get('#reference').readOnly = get('[type=checkbox]').disabled = false;
  link.reset();
  get('#visit').hidden = true;
  for (const id of ['#name','#details','#record','#status']) get(id).textContent = '';
}

function showSchedule(open) {
  get('#schedule').hidden = !open;
  get('#intro').hidden = get('#credential').hidden = get('#optional').hidden = open;
  get('#access').textContent = open ? 'Visit pass' : 'Open your desk';
  get('#lookup button').textContent = token.value.trim() || open ? 'Check pass' : 'Open dashboard';
  token.required = open;
}

lookup.onreset = () => {
  clearVisit();
  clearTimeout(timer);
  scheduleVersion++;
  schedule = date = null;
  showSchedule(false);
  get('#lookup button').textContent = 'Open dashboard';
  get('#facility').textContent = greeting;
  get('#filter').value = 'all';
  for (const id of ['#sync','#rows','#days','#day','#booked','#linked','#arrivals']) get(id).replaceChildren();
};
lookup.oninput = () => {
  clearVisit();
  if (!schedule) scheduleVersion++;
  showSchedule(Boolean(schedule));
};
get('#next').onclick = () => {
  clearVisit();
  token.value = '';
  token.focus();
};
window.addEventListener('pagehide', () => lookup.reset());
window.addEventListener('offline', () => {
  lookup.reset();
  statusLine.textContent = 'Offline. Reconnect to verify visits.';
});

async function request(path,method='GET',body) {
  const response = await fetch('/api/v1/desk/' + path,{
    method,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer ' + key.value.trim(),'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  const {data,message} = await response.json();
  if (!response.ok) throw Object.assign(Error(message || 'Pass unavailable.'),{code:response.status});
  return data;
}

function element(tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function format(day,options) {
  return new Date(day+'T00:00:00Z').toLocaleDateString('en-IN',{...options,timeZone:'UTC'});
}
function render() {
  const visits = schedule.visits.filter(v => v.date === date);
  for (const button of get('#days').children) button.setAttribute('aria-pressed',button.value === date);
  get('#day').textContent = format(date,{day:'numeric',month:'long'});
  get('#booked').textContent = visits.length;
  get('#arrivals').textContent = visits.filter(v => v.checkedIn).length;
  get('#linked').textContent = visits.filter(v => v.linked).length;
  const rows = get('#rows');
  rows.replaceChildren();
  const filter = get('#filter').value;
  for (const slot of schedule.slots) {
    const visit = visits.find(v => v.slot === slot);
    if (filter !== 'all' && (!visit || (filter === 'waiting' && visit.checkedIn) ||
        (filter === 'arrived' && !visit.checkedIn) || (filter === 'unlinked' && visit.linked))) continue;
    const row = document.createElement('div');
    const free = date+'T'+slot <= schedule.now ? 'Closed' : 'Open';
    row.className = visit ? 'slot booked' : 'slot';
    row.append(element('strong',slot),element('span',visit ? (visit.checkedIn ? 'Checked in' : 'Booked') : free));
    if (visit) row.append(element('small',visit.linked ? 'Linked' : 'Unlinked'));
    rows.append(row);
  }
  if (!rows.childElementCount) rows.append(element('p','No visits match this filter.'));
}
get('#filter').onchange = render;

async function refresh(preferred) {
  const version = ++scheduleVersion;
  const message = schedule ? get('#sync') : statusLine;
  message.textContent = 'Loading schedule…';
  try {
    const data = await request('schedule');
    if (version !== scheduleVersion) return;
    schedule = data;
    date = data.dates.includes(preferred) ? preferred : data.dates.includes(date) ? date : data.dates[0];
    get('#facility').textContent = data.facility;
    showSchedule(true);
    message.textContent = '';
    get('#sync').textContent = 'Updated ' + data.now.slice(11) + ' IST';
    get('#days').replaceChildren(...data.dates.map((day,index) => {
      const button = element('button',index ? format(day,{weekday:'short'}) : 'Today');
      button.value = day;
      button.setAttribute('aria-label',format(day,{weekday:'long',day:'numeric',month:'long'}));
      button.append(element('strong',day.slice(-2)));
      button.onclick = () => {date = day;render();};
      return button;
    }));
    render();
  } catch (error) {
    if (version !== scheduleVersion) return;
    if (error.code === 401) lookup.reset();
    (schedule ? get('#sync') : statusLine).textContent = error.code ? error.message :
      'Could not update schedule. Check your connection and retry.';
  }
}
get('#refresh').onclick = () => refresh();

async function processVisit(event) {
  event.preventDefault();
  if (get('#lookup button').disabled) return;
  const linking = event.target === link;
  const arriving = event.target === get('#arrive');
  if (!linking && !arriving) clearVisit();
  const version = ++revision;
  const body = {tokenNumber:token.value.trim().toUpperCase()};
  if (!body.tokenNumber) return refresh();
  if (linking) {
    body.recordId = get('#reference').value.trim();
    body.consent = get('[type=checkbox]').checked;
  }
  statusLine.textContent = linking ? 'Linking visit…' : arriving ? 'Checking in…' : 'Checking pass…';
  // A second mutation before the first response could leave the pass out of date.
  const canArrive = !get('#arrive').disabled;
  get('#lookup button').disabled = get('#link button').disabled = get('#arrive').disabled = true;
  get('#reference').readOnly = get('[type=checkbox]').disabled = true;
  try {
    const data = await request(arriving ? 'check-in' : 'visit',linking || arriving ? 'PUT' : 'POST',body);
    if (version !== revision) return;
    statusLine.textContent = '';
    get('#visit').hidden = false;
    get('#arrive').disabled = Boolean(data.checkedInAt);
    get('#arrive').textContent = data.checkedInAt ? 'Checked in' : 'Check in patient';
    if (!arriving) {
      get('#arrive').hidden = !data.today;
      get('#name').textContent = data.name;
      get('#details').textContent = [data.facility,data.date,data.slot + ' IST'].join(' · ');
      link.hidden = Boolean(data.linkedAt);
      get('#record').textContent = data.linkedAt ? 'Linked to hospital record ' + data.recordId : '';
      if (data.linkedAt) link.reset();
      get('#name').focus();
    }
    if (arriving) statusLine.textContent = 'Patient checked in.';
    refresh(data.date);
  } catch (error) {
    if (version !== revision) return;
    get('#arrive').disabled = !canArrive;
    if (error.code === 401) lookup.reset();
    if (error.code === 409) clearVisit();
    statusLine.textContent = error.code ? error.message : 'Connection lost. Check the pass again to confirm its status.';
    statusLine.scrollIntoView({block:'nearest'});
  } finally {
    if (version === revision) {
      get('#lookup button').disabled = get('#link button').disabled = false;
      get('#reference').readOnly = get('[type=checkbox]').disabled = false;
    }
  }
}
lookup.onsubmit = link.onsubmit = get('#arrive').onclick = processVisit;
