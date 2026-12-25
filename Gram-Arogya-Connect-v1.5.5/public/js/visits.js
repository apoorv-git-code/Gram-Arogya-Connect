'use strict';

let queueRevision = 0;
let visitRevision = 0;
let visitSlots = [];
let visitDay;
let savingVisit = false;

const istStamp = (days = 0) => new Date(Date.now() + 330 * 60000 + days * 86400000).toISOString().slice(0,16);
const visitDate = date => new Date(date + 'T00:00Z').toLocaleDateString(state.language + '-IN',{timeZone:'UTC',day:'numeric',month:'short'});
const visitName = () => window.activeDependentName?.() || '';
const visitEvent = (name,detail) => document.dispatchEvent(new CustomEvent('visits:' + name,{detail}));

async function visitAPI(path,options = {}) {
  const response = await fetch('/api/v1/' + path,{credentials:'same-origin',cache:'no-store',...options});
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.message || 'Request failed');
  return payload;
}

function updateVisitFacility(phc) {
  const name = phc?.name || '';
  $('#facility-select').replaceChildren(new Option(name,name));
  $('#facility-name').textContent = name || translate('Choose a facility');
  $('#location-label').textContent = name.slice(0,22) || translate('Find PHC');
  $('#location-button').title = name || translate('Find PHC');
  $('#facility-info').innerHTML = phc ? facilityMap(phc) : '';
  $('#queue-facility').textContent = name || translate('No PHC selected');
  renderSlots();
}

function facilityMap(phc) {
  if (!Number.isFinite(phc.lat) || !Number.isFinite(phc.lng)) return '';
  const distance = Number.isFinite(phc.distanceKm) ? phc.distanceKm.toFixed(1) + ' km from search point · ' : '';
  const link = 'https://www.openstreetmap.org/?mlat=' + phc.lat + '&mlon=' + phc.lng + '#map=16/' + phc.lat + '/' + phc.lng;
  return '<small>' + distance + '<a target="_blank" rel="noopener noreferrer" href="' + link + '">View map ↗</a></small>';
}

async function searchFacilities(q) {
  const status = $('#location-status');
  const buttons = $$('#detect-location,#place-search button');
  buttons.forEach(b => b.disabled = true);
  $('#phc-options').replaceChildren();
  status.textContent = translate('Finding facilities…');
  const userId = currentUser?.patientId;
  try {
    const params = new URLSearchParams();
    if (q) params.set('q',q);
    else {
      if (!navigator.geolocation) throw new Error('Location unavailable. Search by town.');
      const pos = await new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve,reject,{timeout:9000}));
      params.set('lat',pos.coords.latitude.toFixed(4));
      params.set('lng',pos.coords.longitude.toFixed(4));
    }
    const {data,place} = await visitAPI('facilities/nearby?' + params);
    if (currentUser?.patientId !== userId) return;
    status.textContent = data.length ? 'Straight-line distances from ' + (place || 'your location') : translate('No results. Try a nearby town or enter the facility manually.');
    for (const phc of data) {
      const row = document.createElement('div');
      row.innerHTML = '<button class="phc-option" type="button"><strong></strong></button>' + facilityMap(phc);
      $('strong',row).textContent = phc.name;
      $('button',row).onclick = () => selectPhc(phc);
      $('#phc-options').append(row);
    }
  } catch (error) {
    status.textContent = error.code ? 'Location unavailable. Search by town or enter a facility manually.' : error.message;
  } finally {
    buttons.forEach(b => b.disabled = false);
  }
}

async function selectPhc(phc) {
  if (!phc.name) return;
  try {
    const {data} = await visitAPI('auth/location',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({selectedPhc:phc})});
    if (data.patientId !== currentUser?.patientId) return;
    currentUser.selectedPhc = data.selectedPhc;
    state.profile.primaryHealthCenter = phc.name;
    saveUserProfileCache();
    visitSlots = [];
    applyUserLocation();
    closeOverlay('location');
    await refreshQueue();
  } catch (error) {
    $('#location-status').textContent = 'Could not save facility. ' + error.message;
  }
}

function renderDates() {
  const dates = Array.from({length:7},(_,i) => istStamp(i).slice(0,10));
  if (!dates.includes(visitDay)) visitDay = dates[istStamp().slice(11) >= '18:30' ? 1 : 0];
  $('#date-options').replaceChildren(...dates.map(date => {
    const b = document.createElement('button');
    b.className = 'option-button' + (date === visitDay ? ' is-selected' : '');
    b.setAttribute('aria-pressed',String(date === visitDay));
    b.textContent = visitDate(date);
    b.onclick = () => {
      visitDay = date;
      renderDates();
      refreshQueue();
    };
    return b;
  }));
}

function renderSlots() {
  const area = $('#slot-options');
  area.replaceChildren(...visitSlots.map(slot => {
    const b = document.createElement('button');
    b.className = 'option-button' + (state.selectedSlot === slot ? ' is-selected' : '');
    b.setAttribute('aria-pressed',String(state.selectedSlot === slot));
    b.textContent = slot;
    b.onclick = () => {state.selectedSlot = slot; renderSlots();};
    return b;
  }));
  if (!visitSlots.length) area.textContent = $('#facility-select').value ? translate('No times available. Try another date.') : translate('Choose a facility first.');
  $('#visit-for').textContent = tr('For','के लिए','यांच्यासाठी') + ' · ' + (visitName() || currentUser?.name || '—');
  $('#book-button').disabled = savingVisit || !visitSlots.includes(state.selectedSlot);
}

function showPasses(visits) {
  visits = visits.filter(v=>(v.dependentName || '') === visitName());
  const next = visits.find(v => v.date + 'T' + v.slot > istStamp() && (v.dependentName || '') === visitName()) || null;
  $('#booking-confirmation').replaceChildren(...visits.map(visit => {
    const card = document.createElement('article');
    card.className = 'visit-pass panel';
    card.innerHTML = '<div class="visit-qr">' + visit.qrSvg + '</div><div><small>VISIT PASS</small><h3></h3><p></p><strong></strong></div><button class="text-btn">Cancel visit</button>';
    $('button',card).textContent=tr('Cancel visit','मुलाकात रद्द करें','भेट रद्द करा');
    $('h3',card).textContent = visit.facility;
    $('p',card).textContent = [visit.dependentName || currentUser.name,visitDate(visit.date),visit.slot + ' IST'].join(' · ');
    $('strong',card).textContent = visit.tokenNumber;
    $('button',card).onclick = async () => {
      if (!confirm('Cancel the visit at ' + visit.facility + ' on ' + visitDate(visit.date) + ' at ' + visit.slot + '?')) return;
      try {
        await visitAPI('appointments/' + encodeURIComponent(visit.tokenNumber),{method:'DELETE'});
        card.remove();
        await fetchQueue();
      } catch (error) { showToast('Unable to cancel',error.message,'!'); }
    };
    return card;
  }));
  visitEvent('updated',{next,visits});
}

async function loadPasses() {
  const revision = ++visitRevision;
  try {
    const {data} = await visitAPI('appointments');
    if (revision === visitRevision) showPasses(data);
  } catch {
    if (revision === visitRevision) $('#visit-status').textContent = translate('Could not refresh passes. Try again online.');
  }
}

async function bookAppointment() {
  if (savingVisit || !visitSlots.includes(state.selectedSlot)) return;
  const body = {facility:$('#facility-select').value,slot:state.selectedSlot,date:visitDay,dependentName:visitName()};
  const owner = currentUser.patientId;
  savingVisit = true;
  renderSlots();
  const status = $('#visit-status');
  status.textContent = translate('Saving…');
  try {
    const {data} = await visitAPI('appointments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (currentUser?.patientId !== owner) return;
    status.textContent = translate('Pass saved. Check with the facility before travelling.');
    showPasses([data]);
    await loadPasses();
    $('#booking-confirmation').scrollIntoView({block:'nearest'});
  } catch (error) {
    status.textContent = error.message + ' Refresh your passes before retrying.';
  } finally {
    savingVisit = false;
    await refreshQueue();
  }
}

async function refreshQueue() {
  const revision = ++queueRevision;
  const facility = $('#facility-select').value;
  $('#now-serving').textContent = $('#queue-count').textContent = '—';
  $('#queue-wait').textContent = visitDate(visitDay);
  visitSlots = [];
  renderSlots();
  const note = $('#queue-note');
  if (!currentUser || !facility) {
    note.textContent = translate('Choose a facility to see upcoming visits.');
    return;
  }
  note.textContent = translate('Checking times…');
  $('#slot-options').textContent = note.textContent;
  try {
    const {data} = await visitAPI('queue?' + new URLSearchParams({facility,date:visitDay}));
    if (revision !== queueRevision) return;
    visitSlots = data.available;
    $('#now-serving').textContent = data.queuePosition ?? '—';
    $('#queue-count').textContent = data.totalInQueue;
    note.textContent = translate('App visits only · Updated ') + new Date().toLocaleTimeString();
    renderSlots();
    visitEvent('queue',data);
  } catch {
    if (revision !== queueRevision) return;
    note.textContent = $('#slot-options').textContent = translate('Queue unavailable. Refresh to retry.');
  }
}

async function fetchQueue() {
  if (currentUser) await Promise.all([loadPasses(),refreshQueue()]);
}

function resetVisits() {
  queueRevision++;
  visitRevision++;
  visitSlots = [];
  visitDay = null;
  updateVisitFacility(null);
  showPasses([]);
  renderDates();
  $('#visit-status').textContent = $('#location-status').textContent = '';
  $('#phc-options').replaceChildren();
  $('#place-search').reset();
  $('#manual-facility').reset();
  state.socket?.disconnect();
  state.socket = null;
  endConsultation();
}

function initRealtimeQueue() {
  if (typeof window.io !== 'function' || state.socket?.connected) return;
  state.socket = window.io();
  state.socket.on('queue:update',data => { if (data.refresh && currentUser) refreshQueue(); });
}

document.addEventListener('DOMContentLoaded',() => {
  $('#choose-facility').onclick = () => openModal('location');
  $('#place-search').onsubmit = event => {event.preventDefault(); searchFacilities($('#place-search input').value.trim());};
  $('#manual-facility').onsubmit = event => {event.preventDefault(); selectPhc({name:$('#manual-facility input').value.trim()});};
  $('#queue-refresh').onclick = fetchQueue;
  const preview = $('[data-view="teleconsult"]');
  new MutationObserver(() => {if (!preview.classList.contains('is-active')) endConsultation();})
    .observe(preview,{attributes:true,attributeFilter:['class']});
  $('#symptom-grid').addEventListener('click',() => $('#triage-result').hidden = true);
  $('#symptom-details').addEventListener('input',() => $('#triage-result').hidden = true);
  window.addEventListener('pagehide',endConsultation);
  window.addEventListener('online',fetchQueue);
  window.addEventListener('offline',refreshQueue);
  runDeviceCheck();
});