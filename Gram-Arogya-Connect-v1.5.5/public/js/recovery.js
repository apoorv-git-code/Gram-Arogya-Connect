'use strict';

$('#auth-forgot').onclick = () => {
  $('#auth-password').value = '';
  $('#auth-error').textContent = '';
  const d = panel(tr('Reset password','पासवर्ड बदलें','पासवर्ड बदला'), `
    <form class="care-form">
      <label>${tr('Email address','ईमेल पता','ईमेल पत्ता')}<input name="loginId" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" required maxlength="254"></label>
      <button type="button" class="btn btn--quiet" id="send-reset">${tr('Send code','कोड भेजें','कोड पाठवा')}</button>
      <p role="status"></p>
      <label>${tr('8-digit code','8 अंकों का कोड','८ अंकी कोड')}<input name="code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" autocomplete="one-time-code" required></label>
      <label>${tr('New password (8–256 characters)','नया पासवर्ड (8–256 अक्षर)','नवीन पासवर्ड (८–२५६ अक्षरे)')}<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="256" required></label>
      <label>${tr('Confirm new password','पासवर्ड फिर से लिखें','पासवर्ड पुन्हा लिहा')}<input name="confirmPassword" type="password" autocomplete="new-password" required></label>
      <small>${tr('After a reset, you may lose access to family profiles, reminders and scans saved only on this device.','पासवर्ड बदलने पर इस डिवाइस पर सहेजे परिवार के प्रोफ़ाइल, रिमाइंडर और स्कैन बंद रह सकते हैं।','पासवर्ड बदलल्यावर या उपकरणावरील कुटुंबाचे प्रोफाइल, आठवणी आणि स्कॅन उपलब्ध नसू शकतात.')}</small>
      <p role="alert"></p>
      <button class="btn btn--primary" type="submit">${tr('Save new password','नया पासवर्ड सेव करें','नवीन पासवर्ड जतन करा')}</button>
    </form>`);
  const form = $('form',d);
  const send = $('#send-reset',d);
  const submit = $('button[type=submit]',form);
  const status = $('[role=status]',form);
  const error = $('[role=alert]',form);
  form.loginId.value = $('#auth-login').value;
  form.loginId.focus();

  async function post(route, fields) {
    error.textContent = '';
    send.disabled = submit.disabled = form.loginId.readOnly = true;
    try {
      const response = await fetch('/api/v1/auth/'+route, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({loginId:form.loginId.value.trim(), ...fields})
      });
      if (response.status === 429) {
        error.textContent = tr('Try again in ten minutes.','दस मिनट बाद फिर कोशिश करें।','दहा मिनिटांनी पुन्हा प्रयत्न करा.');
      } else if (response.status === 400) {
        error.textContent = tr('Check your login ID and code. Codes expire after ten minutes.','लॉगिन और कोड जाँचें। कोड दस मिनट तक मान्य है।','लॉगिन आणि कोड तपासा. कोड दहा मिनिटे वैध आहे.');
      } else if (response.ok) {
        return await response.json();
      } else throw new Error();
    } catch {
      error.textContent = tr('Password recovery unavailable. Check your connection or contact support.','पासवर्ड बदलना उपलब्ध नहीं है। कनेक्शन जाँचें या सहायता लें।','पासवर्ड बदलणे उपलब्ध नाही. कनेक्शन तपासा किंवा मदत घ्या.');
    } finally {
      send.disabled = submit.disabled = form.loginId.readOnly = false;
    }
  }

  const validEmail = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.loginId.value.trim());
  send.onclick = async () => {
    if (!form.loginId.reportValidity() || !validEmail()) { error.textContent = tr('Enter a valid email address, for example name@example.com.','सही ईमेल पता दर्ज करें, जैसे name@example.com।','योग्य ईमेल पत्ता टाका, उदा. name@example.com.'); return; }
    status.textContent = '';
    const result = await post('forgot-password',{});
    if (!result?.success || !form.isConnected) return;
    status.textContent = result.demo
      ? tr('Local demo — check the server terminal for the code.','डेमो के लिए सर्वर टर्मिनल में कोड देखें।','डेमोसाठी सर्व्हर टर्मिनलमध्ये कोड पहा.')
      : tr('If registered, check your email. The code lasts ten minutes. Wait a minute before resending.','यदि पंजीकृत हैं तो फ़ोन या ईमेल देखें। कोड दस मिनट तक मान्य है। दोबारा भेजने से पहले एक मिनट रुकें।','नोंदणी असल्यास फोन किंवा ईमेल तपासा. कोड दहा मिनिटे वैध आहे. पुन्हा पाठवण्यापूर्वी एक मिनिट थांबा.');
    form.code.focus();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!validEmail()) { error.textContent = tr('Enter a valid email address, for example name@example.com.','सही ईमेल पता दर्ज करें, जैसे name@example.com।','योग्य ईमेल पत्ता टाका, उदा. name@example.com.'); form.loginId.focus(); return; }
    if (form.confirmPassword.value !== form.password.value) {
      error.textContent = tr('Passwords do not match.','पासवर्ड मेल नहीं खाते।','पासवर्ड जुळत नाहीत.');
      form.confirmPassword.focus();
      return;
    }
    const result = await post('reset-password',{code:form.code.value,password:form.password.value});
    if (!result?.success) return;
    try {
      localStorage.removeItem('gac-wrapped-key');
      localStorage.setItem('gac-session-change',crypto.randomUUID());
    } catch { /* The server has already revoked the session. */ }
    if (!form.isConnected) return;
    $('#auth-login').value = form.loginId.value.trim();
    d.close();
    $('#auth-error').textContent = tr('Password updated. Log in with your new password.','पासवर्ड बदल गया। नए पासवर्ड से लॉग इन करें।','पासवर्ड बदलला. नवीन पासवर्डने लॉग इन करा.');
    $('#auth-password').focus();
  };
};
