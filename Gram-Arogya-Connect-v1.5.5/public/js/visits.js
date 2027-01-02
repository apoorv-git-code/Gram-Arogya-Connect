'use strict';

let queueRevision = 0;
let visitRevision = 0;
let visitSlots = [];
let visitDay;
let visitContext;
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
  $('#location-label').textContent = name.slice(0,22) || translate('Find care');
  $('#location-button').title = name || translate('Find care');
  $('#queue-facility').textContent = name || translate('No facility selected');
  renderSlots();
}

// Keep typing local. An explicit option choice, never a name match, carries an ID.
function bindFacilitySuggestions() {
  const form = $('#manual-facility');
  const input = $('input',form);
  const list = $('#facility-suggestions');
  const hint = $('#facility-hint');
  let catalog, selected, matches = [], active = -1, visible = false;
  const directories = [
    {path:'/facilities-extra.json',osm:true},
    {path:'/facilities-india.json',source:'NIC',year:2023}
  ];
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();

  // Independent snapshots keep a failed download from hiding other results.
  async function loadDirectory(directory) {
    directory.loading = true;
    try {
      const response = await fetch(directory.path,{credentials:'omit'});
      if (!response.ok) throw Error();
      const snapshot = await response.json();
      const entries = Array.isArray(snapshot) ? snapshot : snapshot.rows;
      if (!Array.isArray(entries)) throw Error();
      directory.label = [snapshot.source || directory.source,snapshot.year || directory.year].join(' · ');
      const rows = [];
      for (const entry of entries) {
        const name = typeof entry === 'string' ? entry : entry?.name;
        if (typeof name !== 'string' || !name.trim() || name.length > 200) continue;
        const key = normalize(name);
        const {ownership,type} = entry;
        rows.push({name,key,ownership,type});
      }
      directory.rows = rows;
    } catch {
      directory.failed = true;
    }
    directory.loading = false;
    render();
  }

  function hide() {
    visible = false;
    active = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded','false');
    list.hidden = true;
    list.replaceChildren();
    hint.textContent = '';
  }

  function choose(row) {
    selected = row;
    input.value = row.name;
    input.focus({preventScroll:true});
    hide();
    hint.textContent = row.source + ' · ' + tr('Press Select to confirm.','पुष्टि के लिए चुनें दबाएँ।','पुष्टीसाठी निवडा दाबा.');
  }

  function render() {
    if (!visible) return;
    const query = normalize(input.value);
    const terms = query.split(' ');
    const filter = search => terms.every(term => search.includes(term));
    const previous = matches[active];
    const rows = new Map();
    function add(phc,source) {
      if (!phc?.name || !filter(normalize(phc.name))) return;
      const key = phc.id || phc.name;
      if (!rows.has(key)) rows.set(key,{id:phc.id,name:phc.name,source});
    }
    const saved = currentUser?.selectedPhc;
    const partner = tr('Participating facility','भाग लेने वाला केंद्र','सहभागी केंद्र');
    // Saved manual names and retired directory IDs must not become partner bookings.
    if (saved && !saved.id?.startsWith('partner-')) {
      add({name:saved.name,id:saved.id?.startsWith('osm-') ? saved.id : undefined},
        tr('Your saved facility','आपका सहेजा केंद्र','तुमचे जतन केलेले केंद्र'));
    }
    for (const phc of catalog.nearby) add(phc,phc.distanceKm.toFixed(1) + tr(' km',' किमी',' किमी'));
    for (const phc of catalog.partners) add(phc,partner);
    for (const phc of catalog.directory || []) add(phc,phc.id.startsWith('partner-') ? partner : 'OpenStreetMap');
    matches = [...rows.values()].slice(0,6);
    if (query.length >= 2 && matches.length < 6) {
      const seen = new Set(matches.map(row => normalize(row.name)));
      // Only explicit ownership tags can identify a public or private facility.
      const requested = word => terms.includes(word.toLowerCase()) || terms.includes(translate(word));
      const ownership = ['Private','Public'].find(requested);
      const type = ['Hospital','Clinic'].find(requested);
      const typeTerms = type ? [type.toLowerCase(),translate(type)] : [];
      const categoryTerms = ownership ? [...typeTerms,ownership.toLowerCase(),translate(ownership)] : typeTerms;
      const nameTerms = terms.filter(term => !categoryTerms.includes(term));
      const candidates = directories.map(directory => {
        if (!directory.rows && !directory.loading && !directory.failed) loadDirectory(directory);
        const results = [];
        for (const row of directory.rows || []) {
          if (ownership && row.ownership !== ownership) continue;
          if (type && row.type !== type && (ownership || !typeTerms.some(term => row.key.includes(term)))) continue;
          if (!nameTerms.every(term => row.key.includes(term)) || seen.has(row.key)) continue;
          const category = [row.ownership,row.type].filter(Boolean).map(word => translate(word)).join(' ');
          const source = [category,directory.label].filter(Boolean).join(' · ');
          results.push({name:row.name,source,national:true,osm:!!directory.osm});
          seen.add(row.key);
          if (results.length === 6) break;
        }
        return results;
      });
      // Keep both directory sources visible for broad searches.
      for (let i = 0; i < 6 && matches.length < 6; i++) {
        for (const results of candidates) {
          if (results[i] && matches.length < 6) matches.push(results[i]);
        }
      }
    }
    active = previous ? matches.findIndex(row => row.id === previous.id && row.name === previous.name) : -1;
    input.removeAttribute('aria-activedescendant');
    list.replaceChildren(...matches.map((row,i) => {
      const option = document.createElement('div');
      option.id = 'facility-option-' + i;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected',String(i === active));
      if (i === active) input.setAttribute('aria-activedescendant',option.id);
      const source = document.createElement('small');
      source.textContent = row.source;
      option.append(row.name,source);
      option.onclick = () => choose(row);
      return option;
    }));
    list.hidden = matches.length === 0;
    input.setAttribute('aria-expanded',String(!list.hidden));
    if (matches.some(row => row.osm || row.id?.startsWith('osm-'))) $('.map-attribution').hidden = false;
    if (matches.some(row => row.national)) {
      hint.textContent = tr('Check with the facility before visiting.','जाने से पहले केंद्र से पुष्टि करें।','जाण्यापूर्वी केंद्राशी संपर्क साधून खात्री करा.');
    } else if (matches.length) {
      hint.textContent = tr('Choose a suggestion or enter your own facility.','सुझाव चुनें या अपने केंद्र का नाम लिखें।','सूचना निवडा किंवा तुमच्या केंद्राचे नाव लिहा.');
    } else if (query.length < 2) {
      hint.textContent = tr('Type at least two letters to search.','खोजने के लिए कम से कम दो अक्षर लिखें।','शोधण्यासाठी किमान दोन अक्षरे लिहा.');
    } else if (!catalog.directory || directories.some(directory => directory.loading)) {
      hint.textContent = tr('Looking for suggestions…','सुझाव खोज रहे हैं…','सूचना शोधत आहोत…');
    } else if (directories.some(directory => directory.failed)) {
      hint.textContent = tr('Some listings are unavailable. You can enter a name manually.','कुछ केंद्र उपलब्ध नहीं हैं। आप खुद नाम लिख सकते हैं।','काही केंद्रे उपलब्ध नाहीत. तुम्ही स्वतः नाव लिहू शकता.');
    } else {
      hint.textContent = tr('No matches. You can still enter a name and village.','कोई मिलान नहीं मिला। आप नाम और गाँव लिख सकते हैं।','जुळणारे केंद्र सापडले नाही. नाव आणि गाव लिहू शकता.');
    }
  }

  function show() {
    if (visible) return;
    visible = true;
    const session = catalog;
    if (!session.requested) {
      session.requested = true;
      visitAPI('facilities/suggestions').then(({data}) => { session.directory = data; })
        .catch(() => { session.directory = []; })
        .finally(() => { if (catalog === session) render(); });
    }
    render();
  }
  input.onfocus = input.onclick = show;
  input.oninput = () => {
    selected = null;
    active = -1;
    visible = true;
    render();
  };
  input.onblur = hide;
  // Keep focus until click so closing the list cannot move the target under the pointer.
  list.onpointerdown = $('button',form).onpointerdown = event => event.preventDefault();
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && visible) {
      event.preventDefault();
      event.stopPropagation();
      hide();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      show();
      if (!matches.length) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      active = active < 0 && delta < 0 ? matches.length - 1 : (active + delta + matches.length) % matches.length;
      Array.from(list.children).forEach((el,i) => el.setAttribute('aria-selected',String(i === active)));
      const option = list.children[active];
      input.setAttribute('aria-activedescendant',option.id);
      option.scrollIntoView({block:'nearest'});
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(matches[active]);
    }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    hide();
    selectPhc({name,id:selected?.name === name ? selected.id : undefined});
  };
  return {
    reset() {
      hide();
      matches = [];
      form.reset();
      input.placeholder = translate('Name, city or village');
      input.setAttribute('aria-label',input.placeholder);
      list.setAttribute('aria-label',input.placeholder);
      for (const directory of directories) directory.failed = false;
      selected = null;
      catalog = {partners:[],nearby:[]};
    },
    update(key,data) { catalog[key] = data; render(); }
  };
}

let facilitySuggestions;
window.openPhcMap = () => {
  facilitySuggestions.reset();
  $('#location-status').textContent = '';
  $('#phc-options').replaceChildren();
  $('.map-attribution').hidden = true;
  const section = $('#partner-list');
  section.hidden = true;
  visitAPI('facilities/partners').then(({data}) => {
    facilitySuggestions.update('partners',data);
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
    facilitySuggestions.update('nearby',data);
    if (!data.length) {
      status.textContent = tr('No results. Search public and private hospitals and clinics.','कोई परिणाम नहीं मिला। केंद्र का नाम खुद भरें।','निकाल मिळाले नाहीत. केंद्राचे नाव स्वतः भरा.');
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
      ? tr('Location unavailable. Search public and private hospitals and clinics.','स्थान नहीं मिला। केंद्र का नाम खुद भरें।','स्थान मिळाले नाही. केंद्राचे नाव स्वतः भरा.')
      : tr('Search unavailable. Search public and private hospitals and clinics.','खोज उपलब्ध नहीं है। केंद्र का नाम खुद भरें।','शोध उपलब्ध नाही. केंद्राचे नाव स्वतः भरा.');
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
  const now = istStamp();
  const start = Date.parse(now.slice(0,10) + 'T00:00Z');
  const dates = Array.from({length:7},(_,i) => new Date(start + i * 86400000).toISOString().slice(0,10));
  if (!dates.includes(visitDay)) visitDay = dates[now.slice(11) >= '18:30' ? 1 : 0];
  const area = $('#date-options');
  const weekday = new Intl.DateTimeFormat(state.language + '-IN',{timeZone:'UTC',weekday:'short'});
  area.replaceChildren(...dates.map((date,index) => {
    const b = document.createElement('button');
    b.dataset.day = date;
    b.className = 'option-button' + (date === visitDay ? ' is-selected' : '');
    b.setAttribute('aria-pressed',String(date === visitDay));
    const label = document.createElement('small');
    label.textContent = index ? weekday.format(new Date(date)) : tr('Today','आज','आज');
    b.append(label,visitDate(date));
    b.onclick = () => {
      visitDay = date;
      selectOption(area,b);
      refreshQueue();
    };
    return b;
  }));
}

// Update the pressed state in place so keyboard focus stays on the chosen option.
function selectOption(area,chosen) {
  for (const button of area.children) {
    button.classList.toggle('is-selected',button === chosen);
    button.setAttribute('aria-pressed',String(button === chosen));
  }
}

function renderSlots() {
  const area = $('#slot-options');
  area.replaceChildren(...visitSlots.map(slot => {
    const b = document.createElement('button');
    b.className = 'option-button' + (state.selectedSlot === slot ? ' is-selected' : '');
    b.setAttribute('aria-pressed',String(state.selectedSlot === slot));
    b.textContent = slot;
    b.onclick = () => {
      state.selectedSlot = slot;
      selectOption(area,b);
      $('#book-button').disabled = savingVisit;
    };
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
    $('button',card).onclick = async event => {
      const cancel = event.currentTarget;
      if (!confirm(tr('Cancel this visit?','यह मुलाकात रद्द करें?','ही भेट रद्द करायची?') + '\n' + visit.facility + '\n' + $('p',card).textContent)) return;
      cancel.disabled = true;
      const owner = currentUser.patientId;
      try {
        await visitAPI('appointments/' + encodeURIComponent(visit.tokenNumber),{method:'DELETE'});
        if (currentUser?.patientId !== owner) return;
        if (card.isConnected) showPasses(visits.filter(v => v.tokenNumber !== visit.tokenNumber));
        showToast(tr('Visit cancelled','मुलाकात रद्द हुई','भेट रद्द केली'),
          localStorage.getItem(offlinePassKey)
            ? tr('Saved offline copies stay unchanged.','ऑफ़लाइन सहेजी हुई प्रतियाँ नहीं बदलतीं।','ऑफलाइन जतन केलेल्या प्रती बदलत नाहीत.')
            : visit.facility);
        await fetchQueue();
      } catch (error) {
        if (!card.isConnected) return;
        cancel.disabled = !navigator.onLine;
        showToast(tr('Unable to cancel','रद्द नहीं कर सके','रद्द करता आले नाही'),error.message,'!');
      }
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
    if (currentUser?.patientId !== owner || visitName() !== body.dependentName) return;
    state.selectedSlot = null;
    status.textContent = translate('Pass saved. Check with the facility before travelling.');
    showPasses([data]);
    await loadPasses();
    $('#booking-confirmation').scrollIntoView({block:'nearest'});
  } catch (error) {
    if (currentUser?.patientId === owner && visitName() === body.dependentName) {
      status.textContent = error.message + ' ' + tr('Refresh your passes before retrying.','फिर कोशिश करने से पहले अपने पास रीफ़्रेश करें।','पुन्हा प्रयत्न करण्यापूर्वी तुमचे पास रिफ्रेश करा.');
    }
  } finally {
    savingVisit = false;
    await refreshQueue();
  }
}

async function refreshQueue() {
  const revision = ++queueRevision;
  if ($('#date-options').firstElementChild?.dataset.day !== istStamp().slice(0,10)) renderDates();
  const facility = $('#facility-select').value;
  const context = JSON.stringify([currentUser?.patientId,visitName(),facility,currentUser?.selectedPhc?.id,visitDay]);
  if (context !== visitContext) state.selectedSlot = null;
  visitContext = context;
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
    // Keep family names out of URLs and encode non-ASCII names for HTTP headers.
    const {data} = await visitAPI('queue?' + new URLSearchParams({facility,date:visitDay}),{
      headers:{'X-Visit-Member':encodeURIComponent(visitName())}
    });
    if (revision !== queueRevision) return;
    visitSlots = data.available;
    if (!visitSlots.includes(state.selectedSlot)) state.selectedSlot = null;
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
  visitContext = null;
  state.selectedSlot = null;
  updateVisitFacility(null);
  showPasses([]);
  renderDates();
  $('#visit-status').textContent = $('#location-status').textContent = '';
  $('#phc-options').replaceChildren();
  $('.map-attribution').hidden = true;
  facilitySuggestions.reset();
  state.socket?.disconnect();
  state.socket = null;
  endConsultation();
}

let socketLoading = false;
function initRealtimeQueue() {
  if (socketLoading || !currentUser || lowData()) return;
  if (typeof window.io !== 'function') {
    socketLoading = true;
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.min.js';
    script.onload = script.onerror = () => {
      socketLoading = false;
      script.remove();
      if (typeof window.io === 'function') initRealtimeQueue();
    };
    document.head.append(script);
    return;
  }
  if (state.socket) {
    if (!state.socket.connected) state.socket.connect();
    return;
  }
  state.socket = window.io();
  // A desk update can land after "online" fires but before the socket rejoins.
  let reconnecting = false;
  state.socket.on('disconnect', () => { reconnecting = true; });
  state.socket.on('connect_error', () => { reconnecting = true; });
  state.socket.on('connect', () => {
    if (reconnecting && currentUser && !lowData()) fetchQueue();
    reconnecting = false;
  });
  state.socket.on('queue:update',data => { if (data.refresh && currentUser) data.passes ? fetchQueue() : refreshQueue(); });
}

document.addEventListener('DOMContentLoaded',() => {
  $('#choose-facility').onclick = () => openModal('location');
  facilitySuggestions = bindFacilitySuggestions();
  $('#queue-refresh').onclick = fetchQueue;
  window.addEventListener('online', () => {
    fetchQueue();
    initRealtimeQueue();
  });
  window.addEventListener('offline',refreshQueue);
  runDeviceCheck();
});
