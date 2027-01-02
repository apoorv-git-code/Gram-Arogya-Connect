'use strict';

const tr = (en, hi, mr) => ({hi,mr}[state.language] || translate(en));
const lowData = () => localStorage.getItem('gac-low') === 'true';
let household, primaryProfile, nextVisit, queueInfo, vaultKey, vaultSalt;
const member = () => household?.people[household.active];
function activeDependentName() { return household?.active ? member().profile.name : ''; }
const daily = () => member()?.reminders || [];
const dateKey = () => new Date(Date.now()+19800000).toISOString().slice(0,10);
const vaultId = () => 'gac-family-v2:' + currentUser.patientId;
const randomBytes = size => crypto.getRandomValues(new Uint8Array(size));
const encode = bytes => btoa(Array.from(new Uint8Array(bytes), b => String.fromCharCode(b)).join(''));
const decode = data => Uint8Array.from(atob(data), c => c.charCodeAt(0));

async function derive(password,salt,extractable=false) {
  const raw = await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,
    {name:'AES-GCM',length:256},extractable,['encrypt','decrypt']);
}
async function seal(key,salt,value) {
  const iv = randomBytes(12);
  const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({salt:encode(salt),iv:encode(iv),data:encode(bytes)});
}
async function unseal(key,entry) {
  const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(entry.iv)},key,decode(entry.data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
// The server returns the same wrapping key only while the HttpOnly session is valid.
// Neither the password nor the unwrapped family key goes into browser storage.
async function familyKey(password, wrappingKey, saved) {
  const wrapper = await crypto.subtle.importKey('raw',decode(wrappingKey),'AES-GCM',false,['wrapKey','unwrapKey']);
  const id = vaultId();
  const additionalData = new TextEncoder().encode(id);
  if (password) {
    vaultSalt = saved ? decode(saved.salt) : randomBytes(16);
    const key = await derive(password,vaultSalt,true);
    const iv = randomBytes(12);
    const data = await crypto.subtle.wrapKey('raw',key,wrapper,{name:'AES-GCM',iv,additionalData});
    saveJSON('gac-wrapped-key',{id,iv:encode(iv),salt:encode(vaultSalt),data:encode(data)});
    return key;
  }
  const wrapped = loadJSON('gac-wrapped-key', {});
  if (wrapped.id !== id || (saved && saved.salt !== wrapped.salt)) throw Error();
  vaultSalt = decode(wrapped.salt);
  return crypto.subtle.unwrapKey('raw',decode(wrapped.data),wrapper,
    {name:'AES-GCM',iv:decode(wrapped.iv),additionalData},'AES-GCM',false,['encrypt','decrypt']);
}
async function unlockHousehold(password, wrappingKey) {
  primaryProfile = state.profile;
  household = {active:0, people:[{reminders:[],scans:[]}]};
  try {
    const saved = JSON.parse(localStorage.getItem(vaultId()));
    vaultKey = await familyKey(password,wrappingKey,saved);
    if (saved) household.people = await unseal(vaultKey,saved);
    const draft = household.people[0].draft;
    if (draft) Object.assign(state.profile, draft, {syncPending:'draft'});
  } catch {
    vaultKey = null;
    showToast('Device records locked','Family, scans and reminders cannot be saved. A reset password cannot open earlier device records.','!');
  }
  refreshMember();
}
let revision = 0;
async function saveHousehold() {
  const id = ++revision;
  try {
    const owner = vaultId();
    const sealed = await seal(vaultKey,vaultSalt,household.people);
    if (!currentUser || owner !== vaultId()) return false;
    if (id === revision) localStorage.setItem(owner,sealed);
  } catch {
    showToast('Not saved on device','Storage unavailable or full. Changes only last for this session.','!');
    return false;
  }
  return true;
}
function renderRecordCard() {
  const p = state.profile;
  const local = Boolean(activeDependentName());
  $('#card-demographics').textContent = [p.age && translate('Age')+' '+p.age,p.village].filter(Boolean).join(' · ');
  $('#card-clinic').textContent = local ? '' : currentUser?.selectedPhc?.name || p.primaryHealthCenter || '';
  $('#card-id-label').textContent = translate(local ? 'Family profile' : 'Gram Arogya ID');
  $('#card-id').textContent = local ? translate('On this device') : currentUser?.patientId || '';
  $('#card-abha').hidden = local;
  $('#abha-display').textContent = local ? '' : p.abhaIdMasked || translate('Not linked');
  for (const [id,value] of [['blood',p.bloodGroup],['conditions',p.conditions],['allergies',p.allergies]]) {
    const field = $('#record-'+id);
    field.textContent = value || translate('Not recorded');
    field.classList.toggle('missing',!value);
  }
  $('#record-updated').textContent = p.syncPending === 'saving' ? translate('Saving…')
    : p.syncPending === 'draft' ? tr('Draft on this device','इस डिवाइस पर ड्राफ़्ट','या डिव्हाइसवर मसुदा')
    : p.syncPending ? translate('Changes not saved. Try again.')
    : p.lastUpdatedAt ? translate('Updated')+' · '+new Date(p.lastUpdatedAt).toLocaleDateString(languageConfig[state.language].locale,{dateStyle:'medium'})
    : translate('Edit your profile to add health details.');
  const qr = $('#abha-share-qr');
  const link = $('.qr-test-link',qr);
  if (link) {
    link.textContent = translate('Open shared record');
    $('small',qr).textContent = translate('Expires')+' · '+new Date(qr.dataset.expires).toLocaleString(languageConfig[state.language].locale);
  }
}

let sharingRevision = 0;
async function refreshShareStatus() {
  const revision = ++sharingRevision;
  if (!currentUser || currentUser.role !== 'patient' || activeDependentName()) return;
  const status = $('#share-status');
  try {
    const {data} = await visitAPI('profile/share');
    if (revision !== sharingRevision || !currentUser || activeDependentName()) return;
    $('#revoke-record').hidden = !data.count;
    status.textContent = data.count ? translate('Active links')+' · '+data.count : translate('No active links');
  } catch {
    if (revision !== sharingRevision) return;
    status.textContent = translate('Link status unavailable');
    $('#revoke-record').hidden = false;
  }
}

function refreshMember() {
  const dependent = activeDependentName();
  $('#who').hidden = currentUser?.role !== 'patient';
  $('#who').textContent = tr('Care for','देखभाल','काळजी') + ' · ' + state.profile.name + ' ⌄';
  $('#doctor-sharing').hidden = Boolean(dependent) || currentUser?.role !== 'patient';
  $('#revoke-record').hidden = true;
  $('#share-status').textContent = '';
  $('#abha-share-qr').replaceChildren();
  $('#abha-share-qr').hidden = true;
  $('#abha-share-qr').dataset.loaded = 'false';
  if (location.hash === '#records') refreshShareStatus();
  $('#symptom-details').value = '';
  state.selectedSymptoms.clear();
  $('#triage-result').hidden = true;
  window.SunitaVoice?.stop();
  $('#chat-input').value='';
  $('#chat-log').replaceChildren();
  greetAssistant();
  renderSymptoms();
  updateProfileUI();
  renderMedicines();
  renderScans();
}
function switchMember(index) {
  if (!household.active) primaryProfile = state.profile;
  household.active = index;
  state.profile = member().profile || primaryProfile;
  nextVisit = queueInfo = null;
  showPasses([]);
  $('#reminder').reset();
  $('#visit-status').textContent='';
  refreshMember();
  $('#care-dialog').close();
  navigate('home');
  fetchQueue();
}
// Keep the same localized model for the React dashboard and the offline fallback.
let renderPatientCare = renderBasicCare;
function installPatientDashboard(renderer) {
  renderPatientCare = renderer;
  renderToday();
}

function renderToday() {
  const locale = languageConfig[state.language].locale;
  $('#today-date').textContent = new Date().toLocaleDateString(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
  const visit = nextVisit;
  const reminders = daily(), today = dateKey();
  const pending = reminders.filter(r=>r.taken !== today);
  const phc = currentUser?.selectedPhc?.name;
  let title, detail, action, go;
  if (visit) {
    title = visitDate(visit.date) + ' · ' + visit.slot;
    detail = visit.facility + ' · ' + visit.tokenNumber;
    if (queueInfo?.facility === visit.facility && queueInfo.date === visit.date && navigator.onLine)
      detail += ' · ' + tr('App visits','ऐप की मुलाकातें','ॲपमधील भेटी') + ' ' + queueInfo.totalInQueue;
    action = tr('View visit pass','टोकन देखें','पास पाहा');
    go = () => navigate('appointments');
  } else if (pending.length) {
    title = pending[0].time + ' · ' + pending[0].name;
    detail = tr('Your daily reminder','आपका दैनिक रिमाइंडर','तुमची रोजची आठवण');
    action = translate('Medicines');
    go = () => navigate('medicines');
  } else {
    title = phc || tr('Choose your health centre','अपना स्वास्थ्य केंद्र चुनें','तुमचे आरोग्य केंद्र निवडा');
    detail = phc ? tr('Plan your next visit.','अपनी अगली मुलाकात तय करें।','पुढील भेट ठरवा.') :
      tr('Search by village or use your location.','गाँव खोजें या अपने स्थान का उपयोग करें।','गाव शोधा किंवा तुमचे स्थान वापरा.');
    action = phc ? translate('Book a visit') : translate('Find care');
    go = () => phc ? navigate('appointments') : openModal('location');
  }
  const rows = [];
  if (visit) rows.push({text: title+' · '+visit.facility, view:'appointments'});
  for (const r of reminders) {
    rows.push({text:(r.taken === today ? '✓ ' : '') + r.time+' · '+r.name, view:'medicines'});
  }
  if (!rows.length) {
    rows.push({text:tr('Add a medicine reminder','दवा का रिमाइंडर जोड़ें','औषधाची आठवण जोडा')+' →', view:'medicines'});
    rows.push({text:translate('Health records')+' →', view:'records'});
  }
  renderPatientCare({
    next: {title, detail, action, go}, rows, onNavigate: navigate,
    doses: {total: reminders.length, taken: reminders.length - pending.length,
      label: tr('Doses taken today', 'आज ली गई खुराकें', 'आज घेतलेले डोस')}
  });
}

function renderBasicCare({next: {title, detail, action, go}, rows, onNavigate}) {
  const card = $('#next-care');
  card.innerHTML = '<h2></h2><p></p><button class="btn btn--primary"></button>';
  $('h2',card).textContent = title;
  $('p',card).textContent = detail;
  $('button',card).textContent = action + ' →';
  $('button',card).onclick = go;
  const timeline = $('#care-timeline');
  timeline.replaceChildren();
  for (const {text,view} of rows) {
    const b = document.createElement('button');
    b.className='care-row';
    b.textContent = text;
    b.onclick=()=>onNavigate(view);
    timeline.append(b);
  }
}
function renderMedicines() {
  const list = daily(), done = list.filter(r=>r.taken === dateKey()).length;
  const percent = list.length ? Math.round(100*done/list.length) : 0;
  $('#dose-summary').textContent = translate('Today') + (list.length ? ' · ' + done + '/' + list.length : '');
  $('.adherence-ring').hidden = !list.length;
  $('#adherence-value').textContent = percent+'%';
  $('.adherence-ring').style.background = 'conic-gradient(var(--green) '+percent+'%,var(--line) 0)';
  const container = $('#medicine-list');
  container.replaceChildren();
  if (!list.length) {
    const note = document.createElement('p');
    note.textContent = tr('No reminders yet. Add a medicine and time to start tracking doses here.','अभी कोई रिमाइंडर नहीं है। खुराक का हिसाब रखने के लिए दवा और समय जोड़ें।','अजून आठवणी नाहीत. डोसची नोंद ठेवण्यासाठी औषध आणि वेळ जोडा.');
    container.append(note);
  }
  list.forEach((r,i)=>{
    const row = document.createElement('div');
    row.className='care-controls';
    const taken = r.taken === dateKey();
    row.innerHTML='<strong><time></time></strong><button class="btn btn--quiet"></button><button class="text-btn">×</button>';
    $('time',row).textContent=r.time;
    $('strong',row).append(r.name);
    const [mark,remove] = $$('button',row);
    mark.textContent=translate(taken?'✓ Taken':'Mark taken');
    mark.setAttribute('aria-pressed',String(taken));
    mark.setAttribute('aria-label',mark.textContent+' · '+r.name+' · '+r.time);
    mark.onclick=()=>{
      r.taken=r.taken===dateKey()?'':dateKey();
      renderMedicines();
      $('button',container.children[i]).focus({preventScroll:true});
      saveHousehold();
    };
    remove.setAttribute('aria-label',translate('Remove')+' '+r.name);
    remove.onclick=()=>{if(confirm(translate('Remove')+' '+r.name+'?')){list.splice(i,1);renderMedicines();saveHousehold();}};
    container.append(row);
  });
  renderToday();
}

function panel(title,html) {
  const dialog = $('#care-dialog');
  dialog.innerHTML='<header><h2 id="care-title"></h2><button class="close-button">×</button></header>'+html;
  dialog.setAttribute('aria-labelledby','care-title');
  $('.close-button',dialog).setAttribute('aria-label',translate('Close'));
  $('h2',dialog).textContent = title;
  $('.close-button',dialog).onclick=()=>dialog.close();
  if (!dialog.open) dialog.showModal();
  else $('.close-button',dialog).focus();
  dialog.scrollTop=0;
  return dialog;
}
function family() {
  const d = panel(tr('Family','परिवार','कुटुंब'), `
    <div id="family-list"></div><form class="care-form">
    <label>${translate('Full name')}<input required maxlength="60" name="person"></label>
    <label class="family-consent"><input type="checkbox" required> ${tr('I have permission to manage this profile.','मुझे अनुमति मिली है।','मला परवानगी आहे.')}</label>
    <p>${tr('Profiles, reminders and scans stay on this device. Booking sends the name to the clinic system.','प्रोफ़ाइल, रिमाइंडर और स्कैन इस डिवाइस पर रहते हैं। बुकिंग में नाम भेजा जाएगा।','प्रोफाइल, आठवणी व स्कॅन या उपकरणावर राहतात. भेट नोंदवताना नाव पाठवले जाईल.')}</p>
    <button class="btn btn--primary">${tr('Add member','सदस्य जोड़ें','सदस्य जोडा')}</button></form>`);
  household.people.forEach((p,i)=>{
    const b=document.createElement('button');
    b.className='care-row';
    b.textContent=(p.profile || primaryProfile).name;
    if (i===household.active) b.setAttribute('aria-current','true');
    b.onclick=()=>i===household.active ? d.close() : switchMember(i);
    $('#family-list').append(b);
  });
  const person=$('[name=person]',d);
  person.oninput=()=>person.setCustomValidity('');
  $('form',d).onsubmit=async e=>{
    e.preventDefault();
    const name=person.value.trim().replace(/\s+/g,' ');
    if (!name || household.people.some(p=>(p.profile || primaryProfile).name.trim().replace(/\s+/g,' ').toLowerCase()===name.toLowerCase())) {
      person.setCustomValidity(tr('Choose a unique name','अलग नाम चुनें','वेगळे नाव निवडा'));
      return person.reportValidity();
    }
    const family=household;
    $('button',e.target).disabled=true;
    household.people.push({profile:{...defaultProfile,name},reminders:[],scans:[]});
    await saveHousehold();
    if (family===household && d.open && person.isConnected) switchMember(household.people.length-1);
  };
}
let pendingTheme = '', themeTimer, sunburst;
function darkTheme() {
  const theme = pendingTheme || document.documentElement.dataset.theme;
  return theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

function renderThemeControls() {
  document.documentElement.dataset.sky = darkTheme() ? 'dark' : 'light';
  const label = darkTheme()
    ? tr('Switch to light mode','लाइट मोड चुनें','लाइट मोड निवडा')
    : tr('Switch to dark mode','डार्क मोड चुनें','डार्क मोड निवडा');
  for (const sun of $$('.theme-sun')) {
    sun.title = label;
    sun.setAttribute('aria-label', label);
  }
  $('#theme-hint span').textContent = darkTheme()
    ? tr('Tap the moon for light mode','लाइट मोड के लिए चाँद पर टैप करें','लाइट मोडसाठी चंद्रावर टॅप करा')
    : tr('Tap the sun for dark mode','डार्क मोड के लिए सूरज पर टैप करें','डार्क मोडसाठी सूर्यावर टॅप करा');
  $('#theme-hint button').setAttribute('aria-label',tr('Dismiss tip','सुझाव बंद करें','सूचना बंद करा'));
}

function dismissThemeHint() {
  $('#theme-hint').hidden = true;
  localStorage.setItem('gac-theme-hint-dismissed','1');
}

function toggleTheme() {
  const theme = darkTheme() ? 'light' : 'dark';
  const root = document.documentElement;
  const still = lowData() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  clearTimeout(themeTimer);
  sunburst?.remove();
  localStorage.setItem('gac-theme', theme);
  if (currentUser && $('[data-view="home"]').classList.contains('is-active')) dismissThemeHint();
  const swap = () => { root.dataset.theme = theme; pendingTheme = ''; };
  // Cross-fade the page colours where the browser supports it.
  const apply = () => !still && theme === 'dark' && document.startViewTransition
    ? document.startViewTransition(swap) : swap();
  pendingTheme = theme;
  root.classList.toggle('sky-animate', !still);
  renderThemeControls();
  if (still) apply();
  // Sunset: darken once the sun is down. Sunrise: moon sets, sun rises, then one burst of light.
  else if (theme === 'dark') themeTimer = setTimeout(apply, 700);
  else themeTimer = setTimeout(() => sunrise(apply), 1000);
}

function sunrise(apply) {
  const sun = $$('.theme-sun').find(el => el.getClientRects().length);
  const box = sun?.getBoundingClientRect();
  const at = box && box.bottom > 0 && box.top < innerHeight
    ? `${box.left + box.width / 2}px ${box.top + box.height / 2}px` : '80% 20%';
  const burst = sunburst = document.createElement('div');
  burst.className = 'sunburst';
  burst.setAttribute('aria-hidden', 'true');
  burst.style.background = `radial-gradient(circle at ${at}, #fffdf2, #ffe9a8 45%, #ffd978)`;
  document.body.append(burst);
  if (!burst.animate) { burst.remove(); apply(); return; }
  burst.animate([{clipPath: `circle(0% at ${at})`}, {clipPath: `circle(150% at ${at})`}],
    {duration: 700, easing: 'cubic-bezier(.55,0,.45,1)', fill: 'forwards'}).onfinish = () => {
    apply();
    burst.animate([{opacity: 1}, {opacity: 0}], {duration: 900, easing: 'ease-in-out', fill: 'forwards'})
      .onfinish = () => burst.remove();
  };
}

function more() {
  const d=panel(translate('More'),'<div id="care-menu"></div><small></small>');
  $('small',d).textContent=currentUser.patientId;
  function option(label,action){
    const b=document.createElement('button');
    b.className='care-row';
    b.textContent=label;
    b.onclick=()=>{d.close();action();};
    $('#care-menu').append(b);
  }
  option(translate('Your profile'),()=>openModal('profile'));
  if(currentUser.role==='patient') option(tr('Family','परिवार','कुटुंब'),family);
  for (const view of ['records','triage','teleconsult']) option(translate(viewMeta[view][1]),()=>navigate(view));
  option(translate('Ask Sunita Tai'),openAssistant);
  option(tr('Dark mode','डार्क मोड','गडद मोड')+(darkTheme()?' ✓':' ○'),toggleTheme);
  option(tr('Low data','कम डेटा','कमी डेटा')+(lowData()?' ✓':' ○'),()=>{
    localStorage.setItem('gac-low',String(!lowData()));
    document.documentElement.classList.toggle('low-data',lowData());
    if (lowData()) state.socket?.disconnect();
    else if(state.socket) state.socket.connect();
    else initRealtimeQueue();
    more();
  });
  option(tr('Log out','लॉग आउट','बाहेर पडा'),logout);
}

function summary() {
  const p=state.profile;
  return [p.name, ...[['Age',p.age],['Blood group',p.bloodGroup],['Conditions',p.conditions],
    ['Allergies',p.allergies],['Village',p.village]].filter(([,v])=>v).map(([k,v])=>translate(k)+' · '+v),
    ...daily().map(r=>translate('Medicines')+' · '+r.time+' '+r.name),
    nextVisit && [nextVisit.facility,nextVisit.date,nextVisit.slot,nextVisit.tokenNumber].join(' · '),
    new Date().toLocaleString(languageConfig[state.language].locale)].filter(Boolean).join('\n');
}
function passport(save, passes = false) {
  const title = passes ? tr('Offline passes','ऑफ़लाइन पास','ऑफलाइन पास') : translate('Health records');
  const id = passes ? offlinePassKey : 'gac-passport-v1';
  const original = localStorage.getItem(id);
  if (!save && !original) {
    if (passes) {
      renderOffline();
      return;
    }
    panel(title, '<p>' + tr('No passport saved in this browser. Sign in and save one from Health records.','इस ब्राउज़र में पासपोर्ट नहीं है। लॉग इन करके स्वास्थ्य रिकॉर्ड से सहेजें।','या ब्राउझरमध्ये पासपोर्ट नाही. लॉग इन करून आरोग्य नोंदींमधून जतन करा.') + '</p>');
    return;
  }
  const d=panel(title,`<form class="care-form">
    ${save ? '<p id="offline-readiness" role="status">'+offlineReadiness()+'</p>' : ''}
    <p>${save ? tr('Use a unique passphrase. Saving replaces the previous copy in this browser.','अलग पासफ़्रेज़ चुनें। नई प्रति इस ब्राउज़र की पुरानी प्रति बदल देगी।','वेगळा पासफ्रेज वापरा. नवीन प्रत या ब्राउझरमधील जुनी प्रत बदलेल.') : tr('Enter the passphrase you chose when saving this copy.','इस प्रति को सहेजते समय चुना गया पासफ़्रेज़ डालें।','ही प्रत जतन करताना निवडलेला पासफ्रेज टाका.')}</p>
    <label>${tr('Passphrase · 12+ characters','पासफ़्रेज़ · 12+ अक्षर','पासफ्रेज · 12+ अक्षरे')}<input type="password" name="secret" required minlength="12" autocomplete="off"></label>
    <button class="btn btn--primary">${passes ? passLabel(save) : translate(save?'Save offline passport':'Open offline passport')}</button>
    <p role="alert"></p></form>`);
  const form=$('form',d);
  if (!passes) form.dataset.offlinePassport = 'true';
  form.onsubmit=async e=>{
    e.preventDefault();
    const password=e.target.secret.value;
    $('button',form).disabled=true;
    try {
      if(save){
        const salt=randomBytes(16);
        const snapshot = passes ? passSnapshot() : summary();
        const encrypted = await seal(await derive(password,salt),salt,snapshot);
        if (!d.open || !form.isConnected) return;
        if (localStorage.getItem(id) !== original) {
          $('[role=alert]',form).textContent=tr('Copy changed in another tab. Close and try again.','दूसरे टैब में प्रति बदल गई। बंद करके फिर प्रयास करें।','दुसऱ्या टॅबमध्ये प्रत बदलली. बंद करून पुन्हा प्रयत्न करा.');
          return;
        }
        localStorage.setItem(id,encrypted);
        renderOffline();
        d.close();
        showToast(translate('Saved on this device'),offlineReadiness());
      }else{
        const entry=JSON.parse(original);
        const value=await unseal(await derive(password,decode(entry.salt)),entry);
        if (!d.open || !form.isConnected || localStorage.getItem(id) !== original) return;
        panel(title,'<div class="offline-copy"></div><button class="text-btn">'+translate('Remove')+'</button>');
        const copy=$('.offline-copy',d);
        if (passes) renderPassSnapshot(copy,value);
        else {
          copy.dataset.offlinePassport = 'true';
          copy.appendChild(document.createElement('pre')).textContent=value;
        }
        $('.text-btn',d).onclick=()=>{
          if (!confirm(tr('Remove this saved copy from this browser?','इस ब्राउज़र से सहेजी गई प्रति हटाएँ?','या ब्राउझरमधून जतन केलेली प्रत काढायची?'))) return;
          if (localStorage.getItem(id) === original) localStorage.removeItem(id);
          renderOffline();
          d.close();
        };
      }
    }catch{
      $('[role=alert]',form).textContent=tr('Check your passphrase and device storage.','पासफ़्रेज़ और स्टोरेज जाँचें।','पासफ्रेज आणि स्टोरेज तपासा.');
    } finally {
      $('button',form).disabled=false;
    }
  };
}
function renderScans(){
  const list=$('#scans');
  list.replaceChildren();
  member().scans.forEach((scan,i)=>{
    const b=document.createElement('button');
    b.className='care-row';
    b.textContent=translate('Prescription scans')+' · '+scan.date+' · '+(i+1);
    b.onclick=()=>{
      const d=panel(scan.date,'<img alt=""><button class="text-btn">'+translate('Remove')+'</button>');
      $('img',d).alt=b.textContent;
      $('img',d).src=scan.src;
      $('.text-btn',d).onclick=async e=>{
        if (!confirm(tr('Remove this scan from this device?','इस डिवाइस से यह स्कैन हटाएँ?','या डिव्हाइसवरून हा स्कॅन काढायचा?'))) return;
        const owner=member(), button=e.currentTarget;
        button.disabled=true;
        owner.scans.splice(i,1);
        if (!await saveHousehold()) owner.scans.splice(i,0,scan);
        if (owner===member()) renderScans();
        if (button.isConnected) d.close();
      };
    };
    list.append(b);
  });
}
async function addScan(e){
  const file=e.target.files[0], owner=member();
  if(!file)return;
  e.target.value='';
  try{
    if(!/^image\/(jpeg|webp|png)$/.test(file.type) || file.size>12000000) throw Error();
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width*scale;
    canvas.height=bitmap.height*scale;
    const context=canvas.getContext('2d');
    context.fillStyle='white';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    if (owner!==member()) return;
    const scan={date:dateKey(),src:canvas.toDataURL('image/jpeg',0.84)};
    owner.scans.push(scan);
    if(!await saveHousehold()) owner.scans.splice(owner.scans.indexOf(scan),1);
    if (owner===member()) renderScans();
  }catch{showToast(tr('Cannot read scan','स्कैन नहीं पढ़ सके','स्कॅन वाचता आला नाही'),tr('Choose a JPEG, PNG or WebP under 12 MB.','12 MB से छोटी JPEG, PNG या WebP चुनें।','12 MB पेक्षा लहान JPEG, PNG किंवा WebP निवडा.'),'!');}
}
function refreshLabels(){
  const reg=authMode==='register';
  $('#auth-forgot').hidden=reg;
  $('#auth-forgot').textContent=tr('Forgot password?','पासवर्ड भूल गए?','पासवर्ड विसरलात?');
  $('#auth-name-field').hidden=$('#auth-role-field').hidden=!reg;
  $('#auth-name').required=reg;
  $('#auth-password').autocomplete=reg?'new-password':'current-password';
  $('#auth-title').textContent=translate(reg?'Create your account':'Welcome');
  $('#auth-subtitle').textContent=translate(reg?'Your health information will be linked to this account.':'Log in to continue to Gram Arogya Connect.');
  $('#auth-submit').textContent=translate(reg?'Create account':'Log in');
  $('#auth-switch').textContent=translate(reg?'Already have an account? Log in':'New user? Create account');
  $$('[aria-label]').forEach(el=>{
    el.dataset.initialLabel ||= el.getAttribute('aria-label');
    el.setAttribute('aria-label',translate(el.dataset.initialLabel));
  });
  const log = $('#chat-log');
  if (currentUser && log.firstElementChild?.lang !== languageConfig[state.language].locale) {
    log.replaceChildren();
    greetAssistant();
  }
  window.SunitaVoice?.init();
}
// Inline the cached scenery so its parts can move. The CSS background remains the fallback.
async function animateScenery() {
  if (lowData()) return;
  try {
    const response = await fetch('/css/village-land.svg');
    if (!response.ok) return;
    const source = (await response.text()).replace(/<style>[^<]*<\/style>/, '');
    $$('.theme-land').forEach((land, i) => {
      land.innerHTML = source.replace(/(id="|href="#)(tree|home|hint)/g, `$1$2-${i}`);
      land.classList.add('is-live');
    });
  } catch {}
}
function initCare(){
  animateScenery();
  document.documentElement.dataset.theme=localStorage.getItem('gac-theme') || '';
  $$('.theme-sun').forEach(sun => sun.onclick = toggleTheme);
  $('#theme-hint').hidden = Boolean(localStorage.getItem('gac-theme-hint-dismissed'));
  $('#theme-hint button').onclick = () => {
    dismissThemeHint();
    $('.care-landscape .theme-sun').focus({preventScroll:true});
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',renderThemeControls);
  renderThemeControls();
  document.documentElement.classList.toggle('low-data',lowData());
  $('#care-dialog').onclose=e=>{if(!e.target.open)e.target.replaceChildren();};
  $('#who').onclick=family;
  $$('[data-action=more]').forEach(b=>b.onclick=more);
  $('#dose-summary').setAttribute('aria-live','polite');
  const reminder=$('#reminder');
  reminder.oninput=()=>reminder.medicine.setCustomValidity('');
  reminder.onreset=()=>reminder.medicine.setCustomValidity('');
  reminder.onsubmit=e=>{
    e.preventDefault();
    const form=e.target;
    const name=form.medicine.value.trim().replace(/\s+/g,' ');
    if (!name || daily().some(r=>r.time===form.time.value && r.name.toLowerCase()===name.toLowerCase())) {
      form.medicine.setCustomValidity(!name
        ? tr('Enter a medicine name.','दवा का नाम लिखें।','औषधाचे नाव लिहा.')
        : tr('This reminder already exists at that time.','इस समय के लिए यह रिमाइंडर पहले से है।','या वेळेसाठी ही आठवण आधीच आहे.'));
      return form.medicine.reportValidity();
    }
    daily().push({name,time:form.time.value});
    daily().sort((a,b)=>a.time.localeCompare(b.time));
    saveHousehold(); form.reset();renderMedicines();
  };
  $('#revoke-record').onclick=async()=>{
    const box = $('#abha-share-qr');
    if (box.dataset.loading === 'true' || !confirm(tr('Disable all doctor QR links? Already opened or saved copies may remain visible.',
      'सभी डॉक्टर लिंक बंद करें? पहले से खुली या सहेजी गई प्रतियाँ दिख सकती हैं।',
      'डॉक्टरांच्या सर्व लिंक बंद करायच्या? आधी उघडलेल्या किंवा जतन केलेल्या प्रती दिसू शकतात.'))) return;
    $('#share-record').disabled = $('#revoke-record').disabled = true;
    try {
      await visitAPI('profile/share',{method:'DELETE'});
      box.dataset.loaded = 'false';
      box.replaceChildren();
      box.hidden = true;
      refreshShareStatus();
      showToast(tr('Doctor links revoked','डॉक्टर लिंक बंद कर दिए गए','डॉक्टरांच्या लिंक बंद केल्या'),'','✓');
    } catch {
      showToast(tr('Could not revoke links. Reconnect and try again.','लिंक बंद नहीं हुए। ऑनलाइन फिर प्रयास करें।','लिंक बंद झाल्या नाहीत. ऑनलाइन पुन्हा प्रयत्न करा.'),'','!');
    } finally {
      $('#share-record').disabled = $('#revoke-record').disabled = false;
    }
  };
  $('#share-record').onclick=()=>{
    if (state.profile.syncPending || !state.profile.lastUpdatedAt) {
      openModal('profile');
      showToast(translate('Save your profile before sharing.'),'','!');
      return;
    }
    if(confirm(tr('Anyone with this link can read your latest saved profile until expiry. Continue?','लिंक वाला व्यक्ति आपकी सहेजी प्रोफ़ाइल देख सकेगा। जारी रखें?','लिंक असलेली व्यक्ती तुमचे साठवलेले प्रोफाइल पाहू शकते. पुढे जायचे?')))ensureDoctorShareQr(true);
  };
  $('#scan').onchange=addScan;
  $('#print-record').onclick=()=>{$('#print-sheet').textContent='Gram Arogya Connect\n'+summary();window.print();$('#print-sheet').textContent='';};
  $('#open-pass').onclick=()=>passport(false);
  $('#save-pass').onclick=()=>passport(true);
  document.addEventListener('visits:updated',e=>{nextVisit=e.detail.next;renderToday();});
  document.addEventListener('visits:queue',e=>{queueInfo=e.detail;renderToday();});
  let lastDay=dateKey();
  setInterval(()=>{if(lastDay!==dateKey()){lastDay=dateKey();renderMedicines();}},30000);
}
