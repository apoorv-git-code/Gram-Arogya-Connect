'use strict';

const WorkerRounds = (() => {
  let active;
  let dashboard;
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
    dashboard?.reset();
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
    if (!active.loaded) el('rounds-count').textContent = '';
    const matches = rows.filter(r => (r.name+' '+r.village).toLowerCase().includes(query))
      .map(row => ({row, visited: today(row)}))
      .sort((a,b) => a.visited - b.visited)
      .map(({row, visited}) => ({
        id: row.assignmentId, name: row.name, location: row.village || row.patientId,
        expanded: row === selected,
        label: visited ? t('Visited', 'मिले', 'भेट झाली') : t('Open →', 'खोलें →', 'उघडा →'),
        open() {
          active.selected = row;
          renderList();
          renderDetail();
          detail().focus();
        }
      }));
    const empty = !active.loaded ? '' : rows.length
      ? t('No matches', 'कोई परिणाम नहीं', 'परिणाम नाहीत')
      : t('No assigned patients. Contact your coordinator.', 'कोई मरीज नहीं सौंपा गया। समन्वयक से संपर्क करें।', 'रुग्ण नेमलेले नाहीत. समन्वयकाशी संपर्क साधा.');
    const list = el('asha-patient-list');
    if (dashboard) return dashboard.roster(list, {matches, empty});
    list.replaceChildren();
    for (const item of matches) {
      const button = node('button', '');
      button.type = 'button';
      button.setAttribute('aria-expanded', String(item.expanded));
      button.setAttribute('aria-controls', 'asha-patient-record');
      const name = node('span', '');
      name.append(node('strong', item.name), node('small', item.location));
      button.append(name, node('span', item.label));
      button.onclick = item.open;
      list.append(button);
    }
    if (!matches.length && empty) list.append(node('p', empty));
  }

  function renderDetail() {
    const row = active.selected;
    const box = detail();
    box.hidden = !row;
    document.body.classList.toggle('rounds-open', !!row);
    if (!row) return dashboard ? dashboard.record(box, null) : box.replaceChildren();
    const backLabel = t('← All patients', '← सभी मरीज', '← सर्व रुग्ण');
    const close = () => {
      active.selected = null;
      renderDetail();
      renderList();
      search().focus();
    };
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
    ].map(([label, value]) => {
      if (Array.isArray(value)) value = value.join(', ');
      return [label, value === '' || value == null ? '—' : value];
    });
    const visited = today(row);
    const saveLabel = visited
      ? t('Visited today', 'आज मिले', 'आज भेट झाली')
      : t('Mark visit complete', 'मुलाकात पूरी दर्ज करें', 'भेट पूर्ण नोंदवा');
    const complete = () => {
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
    if (dashboard) return dashboard.record(box, {
      name: row.name, fields, backLabel, close, saveLabel, visited, complete
    });
    const back = node('button', backLabel);
    back.className = 'text-btn';
    back.onclick = close;
    const details = node('dl', '');
    for (const [label, value] of fields) details.append(node('dt', label), node('dd', value));
    const save = node('button', saveLabel);
    save.className = 'btn btn--primary';
    save.disabled = visited;
    save.onclick = complete;
    box.replaceChildren(back, node('h2', row.name), details, save);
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

  function verification(session) {
    const { user } = session;
    const application = user.ashaApplication;
    const waiting = application?.status === 'pending';
    const list = el('asha-patient-list');
    list.replaceChildren();
    el('rounds-count').textContent = waiting
      ? t('Verification pending', 'सत्यापन बाकी है', 'पडताळणी बाकी आहे')
      : t('Verify your ASHA account', 'अपना आशा खाता सत्यापित करें', 'तुमचे आशा खाते पडताळा');
    el('rounds-status').textContent = t('Worker ID', 'कर्मचारी आईडी', 'कर्मचारी आयडी') + ' · ' + user.patientId;
    if (waiting) {
      list.append(node('strong', t('Application reference', 'आवेदन क्रमांक', 'अर्ज क्रमांक') + ' · ' + application.reference),
        node('p', 'PHC ' + application.facilityCode + ' · ASHA ' + application.staffCode),
        node('p', t('Show this screen and your staff ID in person to your PHC coordinator. Sign in again after review.',
          'अपने पीएचसी समन्वयक को यह स्क्रीन और कर्मचारी पहचान पत्र दिखाएँ। समीक्षा के बाद फिर लॉग इन करें।',
          'पीएचसी समन्वयकाला ही स्क्रीन आणि कर्मचारी ओळखपत्र दाखवा. तपासणीनंतर पुन्हा लॉग इन करा.')));
      return;
    }
    if (application?.status === 'rejected' || application?.status === 'revoked') {
      list.append(node('strong', application.status === 'rejected'
        ? t('Application declined', 'आवेदन अस्वीकृत', 'अर्ज नाकारला')
        : t('Access revoked', 'प्रवेश रद्द', 'प्रवेश रद्द')));
    }
    const form = node('form', '');
    form.className = 'worker-application';
    form.append(node('p', t('Confirm both codes with your PHC coordinator. Use your staff code only. Do not enter Aadhaar or ABHA.',
      'दोनों कोड पीएचसी समन्वयक से जाँचें। केवल कर्मचारी कोड दें। आधार या आभा न डालें।',
      'दोन्ही कोड पीएचसी समन्वयकाकडून तपासा. फक्त कर्मचारी कोड द्या. आधार किंवा आभा देऊ नका.')));
    for (const [name, label] of [
      ['facilityCode', t('PHC code', 'पीएचसी कोड', 'पीएचसी कोड')],
      ['staffCode', t('ASHA staff code', 'आशा कर्मचारी कोड', 'आशा कर्मचारी कोड')]
    ]) {
      const field = node('label', '');
      field.className = 'field';
      const input = document.createElement('input');
      Object.assign(input, { name, required: true, maxLength: 40, pattern: '[A-Za-z0-9][A-Za-z0-9._\\/\\-]{1,39}', autocomplete: 'off' });
      field.append(node('span', label), input);
      form.append(field);
    }
    const send = node('button', t('Request verification', 'सत्यापन का अनुरोध करें', 'पडताळणीची विनंती करा'));
    send.className = 'btn btn--primary';
    form.append(send);
    form.onsubmit = async event => {
      event.preventDefault();
      send.disabled = true;
      try {
        const response = await fetch('/api/v1/asha/application', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });
        const payload = await response.json();
        if (active !== session) return;
        if (response.status === 401) return expired();
        if (!response.ok) throw new Error();
        user.ashaApplication = payload.data;
        verification(session);
      } catch {
        if (active === session) el('rounds-status').textContent = t('Could not submit. Refresh to check your status.',
          'आवेदन नहीं भेजा गया। स्थिति जाँचने के लिए पेज रीफ्रेश करें।', 'अर्ज पाठवता आला नाही. स्थिती पाहण्यासाठी पेज रीफ्रेश करा.');
        send.disabled = false;
      }
    };
    list.append(form);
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
    if (!session.verified) return verification(session);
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
  function setDashboard(renderer) {
    dashboard = renderer;
    if (active?.verified) {
      renderList();
      renderDetail();
    }
  }
  return { load, reset, sync, setDashboard };
})();
