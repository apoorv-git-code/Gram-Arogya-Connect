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
  $('#queue-facility').textContent = name || translate('No PHC selected');
  renderSlots();
}

window.openPhcMap = () => {
  const section = $('#partner-list');
  section.hidden = true;
  visitAPI('facilities/partners').then(({data}) => {
    $('div',section).replaceChildren(...data.map(phc => {
      const button = document.createElement('button');
      button.className = 'phc-option';
      button.textContent = phc.name + ' · ' + tr('Visit pass lookup','विज़िट पास जाँच','भेट पास तपासणी');
      button.onclick = () => selectPhc(phc);
      return button;
    }));
    section.hidden = !data.length;
  }).catch(() => { section.hidden = true; });
  $('#map-notice').textContent = tr(
    'Use my location shares your approximate location with OpenStreetMap’s Overpass service to find nearby clinics and hospitals. You can also enter a facility manually.',
    'नज़दीकी क्लिनिक और अस्पताल खोजने के लिए “मेरे स्थान का उपयोग करें” आपका अनुमानित स्थान OpenStreetMap की Overpass सेवा से साझा करता है। आप केंद्र का नाम खुद भी भर सकते हैं।',
    'जवळचे दवाखाने व रुग्णालये शोधण्यासाठी “माझे स्थान वापरा” तुमचे अंदाजे स्थान OpenStreetMap च्या Overpass सेवेला पाठवते. तुम्ही केंद्राचे नाव स्वतःही भरू शकता.');
};

async function searchFacilities() {
  const status = $('#location-status');
  const button = $('#detect-location');
  button.disabled = true;
  $('#phc-options').replaceChildren();
  $('.map-attribution').hidden = true;
  status.textContent = translate('Finding facilities…');
  const userId = currentUser?.patientId;
  try {
    const pos = await new Promise((resolve,reject) =>
      navigator.geolocation.getCurrentPosition(resolve,reject,{timeout:9000,maximumAge:120000}));
    if (currentUser?.patientId !== userId) return;
    const params = new URLSearchParams({
      lat:pos.coords.latitude.toFixed(3),lng:pos.coords.longitude.toFixed(3)
    });
    const {data} = await visitAPI('facilities/nearby?' + params);
    if (currentUser?.patientId !== userId) return;
    if (!data.length) {
      status.textContent = tr('No results. Enter a facility manually.','कोई परिणाम नहीं मिला। केंद्र का नाम खुद भरें।','निकाल मिळाले नाहीत. केंद्राचे नाव स्वतः भरा.');
      $('#location-modal details').open = true;
      return;
    }
    status.textContent = translate('Choose a facility');
    $('.map-attribution').hidden = false;
    for (const phc of data) {
      const row = document.createElement('div');
      row.innerHTML = '<button class="phc-option" type="button"><strong></strong><small></small></button>';
      $('strong',row).textContent = phc.name;
      $('small',row).textContent = phc.distanceKm.toFixed(1) + tr(' km',' किमी',' किमी');
      $('button',row).onclick = () => selectPhc(phc);
      $('#phc-options').append(row);
    }
    status.scrollIntoView({block:'nearest'});
  } catch (error) {
    if (currentUser?.patientId !== userId) return;
    status.textContent = error.code || !navigator.geolocation
      ? tr('Location unavailable. Enter a facility manually.','स्थान नहीं मिला। केंद्र का नाम खुद भरें।','स्थान मिळाले नाही. केंद्राचे नाव स्वतः भरा.')
      : tr('Search unavailable. Enter a facility manually.','खोज उपलब्ध नहीं है। केंद्र का नाम खुद भरें।','शोध उपलब्ध नाही. केंद्राचे नाव स्वतः भरा.');
    $('#location-modal details').open = true;
  } finally {
    button.disabled = false;
  }
}

async function selectPhc(phc) {
  if (!phc.name) return;
  try {
    const selectedPhc = {name:phc.name,id:phc.id};
    const {data} = await visitAPI('auth/location',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({selectedPhc})});
    if (data.patientId !== currentUser?.patientId) return;
    currentUser.selectedPhc = data.selectedPhc;
    state.profile.primaryHealthCenter = phc.name;
    saveUserProfileCache();
    visitSlots = [];
    applyUserLocation();
    closeOverlay('location');
    await refreshQueue();
  } catch (error) {
    $('#location-status').textContent = tr('Could not save facility. Try again when connected.','केंद्र नहीं सहेजा गया। इंटरनेट मिलने पर फिर प्रयास करें।','केंद्र जतन झाले नाही. इंटरनेट आल्यावर पुन्हा प्रयत्न करा.');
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
    $('button',card).disabled = !navigator.onLine;
    $('button',card).hidden = Boolean(visit.checkedInAt);
    const labels = [];
    if (visit.checkedInAt) labels.push(tr('Checked in','आगमन दर्ज','आगमन नोंदले'));
    if (visit.linkedAt) labels.push(translate('Hospital record linked'));
    $('small',card).textContent = labels.join(' · ') || translate(visit.partner ? 'Show at facility desk' : 'App visit only');
    $('h3',card).textContent = visit.facility;
    $('p',card).textContent = [visit.dependentName || currentUser.name,visitDate(visit.date),visit.slot + ' IST'].join(' · ');
    $('strong',card).textContent = visit.tokenNumber;
    $('button',card).onclick = async () => {
      if (!confirm('Cancel the visit at ' + visit.facility + ' on ' + visitDate(visit.date) + ' at ' + visit.slot + '?')) return;
      try {
        await visitAPI('appointments/' + encodeURIComponent(visit.tokenNumber),{method:'DELETE'});
        card.remove();
        showPasses(visits.filter(v => v.tokenNumber !== visit.tokenNumber));
        await fetchQueue();
      } catch (error) { showToast('Unable to cancel',error.message,'!'); }
    };
    return card;
  }));
  visitEvent('updated',{next,visits});
}

async function loadPasses() {
  const revision = ++visitRevision;
  if (!navigator.onLine) return;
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
  if (!navigator.onLine) {
    note.textContent = $('#slot-options').textContent = tr('Connect to check times and book.','समय देखने और बुक करने के लिए इंटरनेट जोड़ें।','वेळ पाहण्यासाठी आणि बुक करण्यासाठी इंटरनेट जोडा.');
    return;
  }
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
  $('.map-attribution').hidden = true;
  $('#manual-facility').reset();
  state.socket?.disconnect();
  state.socket = null;
  endConsultation();
}

function initRealtimeQueue() {
  if (typeof window.io !== 'function' || state.socket?.connected) return;
  state.socket = window.io();
  state.socket.on('queue:update',data => { if (data.refresh && currentUser) data.passes ? fetchQueue() : refreshQueue(); });
}

document.addEventListener('DOMContentLoaded',() => {
  $('#choose-facility').onclick = () => openModal('location');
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
