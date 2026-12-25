'use strict';

const WorkerRounds = (() => {
  let active;
  const el = id => document.getElementById(id);
  const t = (en, hi, mr) => ({ hi, mr }[active?.language] || en);
  const detail = () => el('asha-patient-record');
  const search = () => el('rounds-search');
  function node(tag, text) {
    const child = document.createElement(tag);
    child.textContent = text;
    return child;
  }

  function reset() {
    active = null;
    document.body.classList.remove('rounds-open');
    detail().replaceChildren();
    detail().hidden = true;
    search().value = '';
    search().hidden = true;
    el('asha-patient-list').replaceChildren();
    el('rounds-count').textContent = '';
    el('rounds-status').textContent = '';
  }

  // Save only opaque assignment and event IDs plus visit time on the device.
  // The patient directory and clinical details stay in this signed-in tab.
  function pending() {
    const records = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(active.prefix)) {
        const item = JSON.parse(localStorage.getItem(key));
        if (item && key === active.prefix + item.clientRecordId) records.push(item);
      }
    }
    return records;
  }

  function status(message = '') {
    const button = el('sync-button');
    button.disabled = active.busy;
    button.textContent = active.busy
      ? t('Syncing…', 'सिंक हो रहा है…', 'सिंक होत आहे…')
      : t('Sync visits', 'मुलाकातें सिंक करें', 'भेटी सिंक करा');
    const count = active.queue.length;
    el('rounds-status').textContent = [message, count && t(count+' waiting to sync', count+' बाकी', count+' बाकी')].filter(Boolean).join(' · ');
  }

  function visitDate(row) {
    return active.queue.reduce((last, item) => item.assignmentId === row.assignmentId && item.visitDate > last
      ? item.visitDate : last, row.lastVisit || '');
  }

  function today(row) {
    return new Date(visitDate(row)).toDateString() === new Date().toDateString();
  }

  function renderList() {
    const { rows, selected } = active;
    const count = rows.filter(today).length + ' / ' + rows.length;
    el('rounds-count').textContent = t('Visited today', 'आज की मुलाकातें', 'आजच्या भेटी') + '  ' + count;
    const label = t('Find by name or village', 'नाम या गाँव खोजें', 'नाव किंवा गाव शोधा');
    search().hidden = !rows.length;
    search().placeholder = label;
    search().setAttribute('aria-label', label);
    const query = search().value.trim().toLowerCase();
    const list = el('asha-patient-list');
    list.replaceChildren();
    for (const row of rows.filter(r => (r.name+' '+r.village).toLowerCase().includes(query)).sort((a,b) => today(a) - today(b))) {
      const button = node('button', '');
      button.type = 'button';
      button.setAttribute('aria-expanded', String(row === selected));
      button.setAttribute('aria-controls', 'asha-patient-record');
      const name = node('span', '');
      name.append(node('strong', row.name), node('small', row.village || row.patientId));
      button.append(name, node('span', today(row) ? t('Visited', 'मिले', 'भेट झाली') : t('Open →', 'खोलें →', 'उघडा →')));
      button.onclick = () => {
        active.selected = row;
        renderList();
        renderDetail();
        detail().focus();
      };
      list.append(button);
    }
    if (!active.loaded) { el('rounds-count').textContent = ''; return; }
    if (!list.childElementCount) list.append(node('p', rows.length
      ? t('No matches', 'कोई परिणाम नहीं', 'परिणाम नाहीत')
      : t('No assigned patients. Contact your coordinator.', 'कोई मरीज नहीं सौंपा गया। समन्वयक से संपर्क करें।', 'रुग्ण नेमलेले नाहीत. समन्वयकाशी संपर्क साधा.')));
  }

  function renderDetail() {
    const row = active.selected;
    const box = detail();
    box.hidden = !row;
    document.body.classList.toggle('rounds-open', !!row);
    box.replaceChildren();
    if (!row) return;
    const back = node('button', t('← All patients', '← सभी मरीज', '← सर्व रुग्ण'));
    back.className = 'text-btn';
    back.onclick = () => {
      active.selected = null;
      renderDetail();
      renderList();
      search().focus();
    };
    const details = node('dl', '');
    const last = visitDate(row);
    const fields = [
      [t('Patient ID', 'मरीज आईडी', 'रुग्ण आयडी'), row.patientId],
      [t('Village', 'गाँव', 'गाव'), row.village],
      [t('Age', 'आयु', 'वय'), row.age],
      [t('Blood group', 'रक्त समूह', 'रक्तगट'), row.bloodGroup],
      [t('Conditions', 'बीमारियाँ', 'आजार'), row.conditions],
      [t('Allergies', 'एलर्जी', 'अ‍ॅलर्जी'), row.allergies],
      ['PHC', row.primaryHealthCenter],
      [t('Last visit', 'पिछली मुलाकात', 'मागील भेट'), last && new Date(last).toLocaleString(active.language + '-IN')]
    ];
    for (let [label, value] of fields) {
      if (Array.isArray(value)) value = value.join(', ');
      details.append(node('dt', label), node('dd', value === '' || value == null ? '—' : value));
    }
    const save = node('button', today(row)
      ? t('Visited today', 'आज मिले', 'आज भेट झाली')
      : t('Mark visit complete', 'मुलाकात पूरी दर्ज करें', 'भेट पूर्ण नोंदवा'));
    save.className = 'btn btn--primary';
    save.disabled = today(row);
    save.onclick = () => {
      try {
        const record = { assignmentId: row.assignmentId, clientRecordId: crypto.randomUUID(), visitDate: new Date().toISOString() };
        localStorage.setItem(active.prefix + record.clientRecordId, JSON.stringify(record));
        active.queue.push(record);
        renderList();
        renderDetail();
        status();
        sync();
      } catch {
        status(t('Visit not saved. Check device storage and HTTPS.', 'मुलाकात सहेजी नहीं गई। स्टोरेज और HTTPS जाँचें।', 'भेट जतन झाली नाही. स्टोरेज आणि HTTPS तपासा.'));
      }
    };
    box.append(back, node('h2', row.name), details, save);
  }

  async function sync() {
    const session = active;
    if (!session?.verified || session.busy) return;
    if (!session.queue.length) return load(session.user, session.language);
    session.busy = true;
    let message;
    status();
    try {
      const blocked = new Set();
      while (session.queue.some(item => !blocked.has(item.clientRecordId))) {
        const response = await fetch('/api/v1/sync/asha', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ records: session.queue.filter(item => !blocked.has(item.clientRecordId)).slice(0, 100) })
        });
        if (session !== active) return;
        if ([401, 403].includes(response.status)) return expired();
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (session !== active) return;
        const done = new Set(data.accepted);
        for (const item of session.queue) {
          if (!done.has(item.clientRecordId)) continue;
          localStorage.removeItem(session.prefix + item.clientRecordId);
          const row = session.rows.find(r => r.assignmentId === item.assignmentId);
          if (row && item.visitDate > (row.lastVisit || '')) row.lastVisit = item.visitDate;
        }
        session.queue = session.queue.filter(item => !done.has(item.clientRecordId));
        if (!data.rejected.length && !done.size) throw new Error();
        if (data.rejected.length) {
          for (const id of data.rejected) blocked.add(id);
          const removed = new Set(session.queue.filter(item => blocked.has(item.clientRecordId)).map(item => item.assignmentId));
          message = t('Assignment changed. Contact your coordinator.', 'जिम्मेदारी बदली। समन्वयक से संपर्क करें।', 'नेमणूक बदलली. समन्वयकाशी संपर्क साधा.');
          session.rows = session.rows.filter(row => !removed.has(row.assignmentId));
          if (removed.has(session.selected?.assignmentId)) session.selected = null;
          renderList();
          renderDetail();
        }
        if (!blocked.size) message = t('Visits synced', 'मुलाकातें सिंक हुईं', 'भेटी सिंक झाल्या');
      }
    } catch {
      message = t('Saved on device. Retry when connected.', 'डिवाइस पर सहेजा। नेटवर्क आने पर पुनः प्रयास करें।', 'डिव्हाइसवर जतन केले. नेटवर्क आल्यावर पुन्हा प्रयत्न करा.');
    } finally {
      session.busy = false;
      if (session === active) status(message);
    }
  }

  function expired() {
    const message = t('Sign in again to check access.', 'प्रवेश जाँचने के लिए फिर लॉग इन करें।', 'प्रवेश तपासण्यासाठी पुन्हा लॉग इन करा.');
    reset();
    el('rounds-status').textContent = message;
    el('sync-button').hidden = true;
  }

  async function load(user, language) {
    if (active?.user !== user) {
      reset();
      active = { user, verified: user.ashaVerified === true, prefix: 'gac-visit:' + user.id + ':', rows: [], queue: [] };
    }
    const session = active;
    session.language = language;
    el('worker-title').textContent = t('Village rounds', 'गाँव में मुलाकातें', 'गावातील भेटी');
    el('sync-button').hidden = !session.verified;
    if (!session.verified) {
      el('rounds-count').textContent = t('Verification pending', 'सत्यापन बाकी है', 'पडताळणी बाकी आहे');
      el('rounds-status').textContent = t('Give your coordinator this worker ID', 'समन्वयक को यह कर्मचारी आईडी दें', 'समन्वयकाला हा कर्मचारी आयडी द्या') + ' · ' + user.patientId;
      return;
    }
    if (session.loading || session.busy) return;
    session.loading = true;
    search().oninput = renderList;
    try {
      session.queue = pending();
      status(t('Refreshing assignments…', 'सूची अपडेट हो रही है…', 'यादी अद्ययावत होत आहे…'));
      const response = await fetch('/api/v1/asha/patients');
      if (session !== active) return;
      if ([401,403].includes(response.status)) return expired();
      if (!response.ok) throw new Error();
      const payload = await response.json();
      if (session !== active) return;
      session.loaded = true;
      session.rows = payload.data;
      session.selected = session.rows.find(r => r.assignmentId === session.selected?.assignmentId);
      status();
      if (session.queue.length) sync();
    } catch {
      if (session === active) status(t('Could not refresh. Retry sync.', 'सूची नहीं मिली। फिर सिंक करें।', 'यादी मिळाली नाही. पुन्हा सिंक करा.'));
    } finally {
      session.loading = false;
      if (session === active) {
        renderList();
        renderDetail();
      }
    }
  }

  window.addEventListener('online', () => { if (active?.verified) load(active.user, active.language); });
  return { load, reset, sync };
})();
