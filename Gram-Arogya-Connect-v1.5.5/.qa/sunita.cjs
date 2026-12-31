'use strict';

// node .qa/sunita.cjs [public-directory] — use the actual page with synthetic data.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../public'));
const origin = 'http://127.0.0.1:4388';
const patient = {id:'qa', patientId:'QA-0001', name:'Demo Patient', role:'patient'};

async function check(browser) {
  const page = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce',
    viewport:{width:1366, height:850}});
  page.setDefaultTimeout(6000);
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  await page.addInitScript(() => localStorage.setItem('gac-low', 'true'));
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) {
      issues.push('External request: ' + url.origin);
      return route.abort();
    }
    const file = url.pathname;
    if (file === '/socket.io/socket.io.js') return route.fulfill({contentType:'application/javascript', body:''});
    if (!file.startsWith('/api/v1/')) {
      if (file === '/favicon.ico') return route.fulfill({status:204});
      return route.fulfill({path:path.join(root, file === '/' ? 'index.html' : file)});
    }
    if (file === '/api/v1/auth/me') return route.fulfill({status:401,json:{success:false}});
    if (file === '/api/v1/auth/login') return route.fulfill({json:{
      success:true, data:patient, wrappingKey:Buffer.alloc(32).toString('base64')
    }});
    if (req.method() !== 'GET' || /chat|assistant|sunita/.test(file)) issues.push(req.method()+' '+file);
    const data = file.endsWith('/profile') ? patient : file.endsWith('/queue') ? {slots:[],count:0} : [];
    return route.fulfill({json:{success:true,data}});
  });
  await page.goto(origin);
  await page.fill('#auth-login','qa@example.test');
  await page.fill('#auth-password','SyntheticOnly42');
  await page.click('#auth-submit');
  await page.waitForSelector('.sidebar__support');

  const chip = id => page.locator('.suggestion-chips [data-intent="'+id+'"]');
  const action = id => page.locator('#chat-log [data-open="'+id+'"]').last();
  const ask = async message => {
    const replies = page.locator('#chat-log .chat-message--guide');
    const count = await replies.count();
    await page.fill('#chat-input',message);
    await page.press('#chat-input','Enter');
    await replies.nth(count).waitFor();
    return replies.last().innerText();
  };
  for (const [lang,book,medical,urgent] of [
    ['en','Book a PHC visit','Should I double my dose?','Emergency!'],
    ['hi','PHC अपॉइंटमेंट लें','कितनी दवा लूँ?','एम्बुलेंस बुलाओ'],
    ['mr','PHC भेट बुक करा','किती औषध घेऊ?','रुग्णवाहिका हवी आहे']
  ]) {
    await page.selectOption('#language-select',lang);
    await page.click('.sidebar__support');
    await chip('visits').click();
    await chip('book').click();
    await action('book').click();
    await page.waitForSelector('[data-view=appointments].is-active');
    await page.click('.sidebar__support');
    await ask('???');
    await chip('records').click();
    await chip('share').click();
    await action('share').waitFor();
    await page.setViewportSize({width:360,height:740});
    const localized = lang === 'en' ? /[A-Za-z]/ : /[\u0900-\u097f]/;
    assert.match(await ask(book),localized);
    await action('book').waitFor();
    assert.match(await ask(medical),localized);
    await chip('notes').waitFor();
    await chip('emergency').waitFor();
    assert.match(await ask(urgent),localized);
    assert.ok(await page.locator('#assistant-drawer').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
    await action('emergency').click();
    await page.waitForSelector('#sos-modal a[href="tel:112"]');
    await page.click('button[data-close=sos]');
    await page.setViewportSize({width:1366,height:850});
    console.log(lang, 'guided navigation, free text, safety, mobile layout passed');
  }
  assert.deepEqual(issues, []);
}

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try { await check(browser); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
