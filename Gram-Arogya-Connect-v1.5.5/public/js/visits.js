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
  const info = $('#facility-info');
  if (googlePlaceId(phc)) renderPhcMap(info, phc);
  else info.replaceChildren(); // Manual entries stay local to the booking flow.
  $('#queue-facility').textContent = name || translate('No PHC selected');
  renderSlots();
}

const googlePlaceId = phc => /^google-([\w-]+)$/.exec(phc?.id)?.[1];
let embedConfig;
let externalSearch = true;

function openGoogleSearch(town) {
  const query = town ? 'Primary health centres near ' + town + ', India' : 'Primary health centres near me';
  const params = new URLSearchParams({api:'1',query});
  window.open('https://www.google.com/maps/search/?' + params, '_blank', 'noopener,noreferrer');
  $('#location-modal details').open = true;
  $('#manual-facility input').focus();
}

async function renderPhcMap(container, phc, town = '') {
  const place = googlePlaceId(phc);
  const label = place ? phc.name : tr('Health centres in India','भारत में स्वास्थ्य केंद्र','भारतातील आरोग्य केंद्रे');
  const query = town ? 'Primary health centres near ' + town + ', India' : 'Primary health centres in India';
  const link = document.createElement('a');
  const params = new URLSearchParams({api:'1', query:place ? phc.name : query});
  if (place) params.set('query_place_id', place);
  link.href = 'https://www.google.com/maps/search/?' + params;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = tr('Open Google Maps ↗','Google Maps खोलें ↗','Google Maps उघडा ↗');

  const heading = document.createElement('div');
  heading.className = 'map-caption';
  const name = document.createElement('strong');
  name.textContent = label;
  heading.append(name,link);
  const map = document.createElement('div');
  map.className = 'map-frame';
  container.replaceChildren(heading,map);
  embedConfig ??= visitAPI('maps/config').catch(() => null);
  const config = await embedConfig;
  externalSearch = !(config?.searchEnabled ?? config?.embedKey);
  if (!config?.embedKey) embedConfig = null;
  if (map.parentNode !== container) return;
  if (container.id === 'phc-map' && externalSearch) {
    $('#map-notice').textContent = tr(
      'Search in Google Maps, then return here and enter the centre’s name and village to select it.',
      'Google Maps में खोजें। फिर यहाँ लौटकर केंद्र का नाम और गाँव दर्ज करें।',
      'Google Maps मध्ये शोधा. नंतर येथे परत येऊन केंद्राचे नाव व गाव भरा.');
    $('#place-search button').textContent = tr('Search ↗','खोजें ↗','शोधा ↗');
    $('#detect-location').textContent = tr('Find PHCs near me on Google Maps ↗','Google Maps पर नज़दीकी केंद्र खोजें ↗','Google Maps वर जवळची केंद्रे शोधा ↗');
    if (!config?.embedKey) {
      container.replaceChildren();
      return;
    }
  }
  if (!config?.embedKey || !navigator.onLine) {
    map.className = 'map-fallback';
    map.textContent = container.id === 'facility-info'
      ? tr('Map unavailable. You can still book a visit.','नक्शा उपलब्ध नहीं है। आप फिर भी मुलाकात बुक कर सकते हैं।','नकाशा उपलब्ध नाही. तरीही तुम्ही भेट ठरवू शकता.')
      : tr('Map unavailable. Search above or enter the facility manually.','नक्शा उपलब्ध नहीं है। ऊपर खोजें या केंद्र का नाम खुद दर्ज करें।','नकाशा उपलब्ध नाही. वर शोधा किंवा केंद्राचे नाव स्वतः भरा.');
    return;
  }
  const url = new URL('https://www.google.com/maps/embed/v1/' + (place ? 'place' : 'search'));
  url.search = new URLSearchParams({key:config.embedKey, language:state.language, region:'IN',
    q:place ? 'place_id:' + place : query});
  const frame = document.createElement('iframe');
  frame.title = 'Google Maps · ' + label;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allowFullscreen = true;
  frame.loading = 'lazy';
  frame.src = url.href;
  map.append(frame);
}

window.openPhcMap = () => {
  const section = $('#partner-list');
  section.hidden = true;
  visitAPI('facilities/partners').then(({data}) => {
    $('div',section).replaceChildren(...data.map(phc => {
      const button = document.createElement('button');
      button.className = 'phc-option';
      button.textContent = phc.name + ' · Visit pass lookup';
      button.onclick = () => selectPhc(phc);
      return button;
    }));
    section.hidden = !data.length;
  }).catch(() => { section.hidden = true; });
  $('#map-notice').textContent = tr(
    'Google Maps receives your search or location. Only the selected facility is saved to your account.',
    'Google Maps को आपकी खोज या स्थान मिलता है। खाते में सिर्फ चुना हुआ केंद्र सहेजा जाता है।',
    'Google Maps ला तुमचा शोध किंवा स्थान मिळते. खात्यात फक्त निवडलेले केंद्र जतन केले जाते.');
  renderPhcMap($('#phc-map'),currentUser?.selectedPhc);
};

async function searchFacilities(q) {
  if (externalSearch) return openGoogleSearch(q);
  const status = $('#location-status');
  const buttons = $$('#detect-location,#place-search button');
  buttons.forEach(b => b.disabled = true);
  $('#phc-options').replaceChildren();
  $('.map-attribution').hidden = true;
  status.textContent = translate('Finding facilities…');
  const userId = currentUser?.patientId;
  try {
    const params = new URLSearchParams();
    if (q) params.set('q',q);
    else {
      if (!navigator.geolocation) throw new Error('Location unavailable');
      const pos = await new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve,reject,{timeout:9000}));
      params.set('lat',pos.coords.latitude.toFixed(4));
      params.set('lng',pos.coords.longitude.toFixed(4));
    }
    const {data,place} = await visitAPI('facilities/nearby?' + params);
    if (currentUser?.patientId !== userId) return;
    status.textContent = data.length ? tr('Choose a facility','केंद्र चुनें','केंद्र निवडा') + (place ? ' · ' + place : '') : translate('No results. Try a nearby town or enter the facility manually.');
    $('.map-attribution').hidden = !data.length;
    renderPhcMap($('#phc-map'),data[0],q);
    for (const phc of data) {
      const row = document.createElement('div');
      row.innerHTML = '<button class="phc-option" type="button"><strong></strong><small></small></button>';
      $('strong',row).textContent = phc.name;
      $('small',row).textContent = [phc.address, Number.isFinite(phc.distanceKm) ? phc.distanceKm.toFixed(1) + tr(' km',' किमी',' किमी') : ''].filter(Boolean).join(' · ');
      $('button',row).onclick = () => selectPhc(phc);
      if (googlePlaceId(phc)) {
        const preview = document.createElement('button');
        preview.className = 'text-btn';
        preview.type = 'button';
        preview.textContent = tr('View map','नक्शा देखें','नकाशा पाहा');
        preview.onclick = () => {
          renderPhcMap($('#phc-map'),phc);
          $('#phc-map').scrollIntoView({block:'nearest'});
        };
        row.append(preview);
      }
      $('#phc-options').append(row);
    }
    if (data.length) $('#location-status').scrollIntoView({block:'nearest'});
  } catch (error) {
    if (currentUser?.patientId !== userId) return;
    if (q) renderPhcMap($('#phc-map'),null,q);
    status.textContent = error.code || (!q && !navigator.geolocation)
      ? tr('Location unavailable. Search by town or enter a facility manually.','स्थान नहीं मिला। शहर खोजें या केंद्र का नाम खुद दर्ज करें।','स्थान मिळाले नाही. शहर शोधा किंवा केंद्राचे नाव स्वतः भरा.')
      : tr('Search unavailable. Enter your facility above to continue.','खोज उपलब्ध नहीं है। जारी रखने के लिए ऊपर केंद्र का नाम दर्ज करें।','शोध उपलब्ध नाही. पुढे जाण्यासाठी वर केंद्राचे नाव भरा.');
    $('#location-modal details').open = true;
  } finally {
    buttons.forEach(b => b.disabled = false);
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
  $('#phc-map').replaceChildren();
  $('#place-search').reset();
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
