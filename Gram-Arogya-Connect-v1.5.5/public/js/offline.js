'use strict';

// This device copy is deliberately separate from the health passport. A
// receptionist shown the pass should not see the patient's medical history.
const offlinePassKey = 'gac-offline-passes-v1';
let visiblePasses = [];

function passLabel(save) {
  return save
    ? tr('Save passes offline','पास ऑफ़लाइन सहेजें','पास ऑफलाइन जतन करा')
    : tr('Open saved passes','सहेजे गए पास खोलें','जतन केलेले पास उघडा');
}

function passSnapshot() {
  // A refresh may remove the last pass while the passphrase form is open.
  if (!visiblePasses.length) throw new Error('No available passes');
  return {
    saved: new Date().toISOString(),
    visits: visiblePasses.map(({facility, date, slot, tokenNumber, qrSvg, dependentName}) =>
      ({facility, date, slot, tokenNumber, qrSvg, name:dependentName || currentUser.name}))
  };
}

function renderPassSnapshot(copy, {saved, visits}) {
  copy.dataset.offlinePasses = '';
  const note = document.createElement('p');
  note.textContent = tr('Offline copy · Check changes with the clinic','ऑफ़लाइन प्रति · बदलाव की पुष्टि क्लिनिक से करें','ऑफलाइन प्रत · बदल क्लिनिककडे तपासा')
    + ' · ' + new Date(saved).toLocaleString(languageConfig[state.language].locale);
  copy.append(note);
  for (const visit of visits) {
    const row = document.createElement('article');
    const image = document.createElement('img');
    image.alt = 'QR · ' + visit.tokenNumber;
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(visit.qrSvg);
    const details = document.createElement('pre');
    details.textContent = [visit.facility, visit.name, visitDate(visit.date) + ' · ' + visit.slot + ' IST', visit.tokenNumber].join('\n');
    row.append(image,details);
    copy.append(row);
  }
}

function offlineButton(label, action) {
  const button = document.createElement('button');
  button.className = 'text-btn';
  button.type = 'button';
  button.textContent = label;
  button.onclick = action;
  return button;
}

const passActions = document.createElement('div');
passActions.className = 'offline-actions';
$('#booking-confirmation').after(passActions);
function openPassDialog(save) {
  passport(save,true);
  const form = $('#care-dialog form');
  if (form) form.dataset.offlinePasses = save ? 'save' : 'open';
}
const unlockPasses = offlineButton('', () => openPassDialog(false));
$('#open-pass').after(unlockPasses);
const loginNotice = document.createElement('p');
loginNotice.setAttribute('role','status');
$('#auth-form').before(loginNotice);

function renderOffline() {
  const offline = !navigator.onLine;
  loginNotice.hidden = !offline;
  loginNotice.textContent = tr('Offline · Open a saved copy below or reconnect to log in.','ऑफ़लाइन · नीचे सहेजी गई प्रति खोलें या लॉग इन के लिए इंटरनेट जोड़ें।','ऑफलाइन · खाली जतन केलेली प्रत उघडा किंवा लॉग इन करण्यासाठी इंटरनेट जोडा.');
  const draft = state.profile.syncPending === 'draft';
  const notice = $('#offline-notice');
  notice.hidden = !offline && !draft;
  notice.replaceChildren();
  if (offline) {
    notice.append(tr('Offline · Bookings and live updates need internet.','ऑफ़लाइन · बुकिंग और लाइव अपडेट के लिए इंटरनेट चाहिए।','ऑफलाइन · बुकिंग आणि थेट अपडेटसाठी इंटरनेट हवे.') + ' ');
  }
  if (draft) {
    notice.append(tr('Profile draft on this device. Review and save when online.','प्रोफ़ाइल ड्राफ़्ट इस डिवाइस पर है। ऑनलाइन जाँचकर सहेजें।','प्रोफाइल मसुदा या डिव्हाइसवर आहे. ऑनलाइन तपासून जतन करा.'));
    notice.append(offlineButton(tr('Review profile','प्रोफ़ाइल जाँचें','प्रोफाइल तपासा'), () => openModal('profile')));
  }
  const save = $('#profile-form [type=submit]');
  save.textContent = offline && !activeDependentName()
    ? tr('Save draft on device','डिवाइस पर ड्राफ़्ट सहेजें','डिव्हाइसवर मसुदा जतन करा')
    : translate('Save profile');
  $$('#booking-confirmation button').forEach(button => button.disabled = offline);
  unlockPasses.hidden = !localStorage.getItem(offlinePassKey);
  unlockPasses.textContent = passLabel(false);
  passActions.replaceChildren();
  if (visiblePasses.length) passActions.append(offlineButton(passLabel(true), () => openPassDialog(true)));
  if (!unlockPasses.hidden) passActions.append(offlineButton(passLabel(false), () => openPassDialog(false)));
}

document.addEventListener('visits:updated', event => {
  visiblePasses = event.detail.visits;
  const dialog = $('#care-dialog');
  if (!visiblePasses.length && dialog.open && $('[data-offline-passes="save"]', dialog)) dialog.close();
  renderOffline();
});
window.addEventListener('storage', event => {
  if (event.key === 'gac-passport-v1' || event.key === null) {
    const dialog = $('#care-dialog');
    if (dialog.open && $('[data-offline-passport]', dialog)) dialog.close();
  }
  if (event.key !== offlinePassKey && event.key !== null) return;
  // Another tab replaced or cleared the copy. A stale Remove button would
  // delete the replacement, and an in-flight unlock could reveal old passes.
  const dialog = $('#care-dialog');
  if (dialog.open && $('[data-offline-passes]', dialog)) dialog.close();
  renderOffline();
});
