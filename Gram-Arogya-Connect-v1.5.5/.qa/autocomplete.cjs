'use strict';

// node .qa/autocomplete.cjs [public-directory] — no live data or network needed.
const {resolve} = require('node:path');
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const root = resolve(process.argv[2] || resolve(__dirname,'../public'));
const origin = 'http://127.0.0.1:4389';
const patient = {patientId:'QA-01',name:'Demo Patient',role:'patient'};
const partner = {id:'partner-demo',name:'Willow PHC'};
const clinic = {id:'osm-node-123',name:'Sundar Clinic'};
const secondary = {id:'osm-way-314',name:'Sundar Hospital'};
const local = {id:'osm-node-321',name:'आरोग्य केंद्र'};
const national = 'CHC Doiwala, Dehradun, Uttarakhand';
const privateClinic = 'Willow Care, Pune';
const privateHospital = 'Green Valley, Nagpur';

async function check(browser,lang,mode='directory') {
  const unavailable = mode === 'unavailable';
  const cold = mode === 'cold';
  const page = await browser.newPage({serviceWorkers:'block',hasTouch:true,
    viewport:{width:360,height:740},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [], saves = [];
  let requests = 0, nationalRequests = 0, extraRequests = 0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) {
      errors.push('Unexpected external request '+url.origin);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io/')) return route.fulfill({body:'',contentType:'text/javascript'});
    if (url.pathname === '/') return route.fulfill({path:resolve(root,'index.html')});
    if (url.pathname === '/facilities-extra.json') {
      extraRequests++;
      if (req.method() !== 'GET' || url.search || req.postData()) errors.push('Unexpected directory query '+req.url());
      if (unavailable || cold) return route.abort();
      return route.fulfill({json:{source:'OpenStreetMap',year:2026,rows:[
        {name:privateClinic,type:'Clinic',ownership:'Private'},
        {name:privateHospital,type:'Hospital',ownership:'Private'},
        {name:'Archit Clinic, Pune',type:'Hospital',ownership:'Private'},
        {name:'Private Clinic, Pune',type:'Clinic',ownership:''},
        {name:national,type:'Hospital',ownership:''}
      ]}});
    }
    if (url.pathname === '/facilities-india.json') {
      nationalRequests++;
      if (req.method() !== 'GET' || url.search || req.postData()) errors.push('Unexpected directory query '+req.url());
      if (unavailable) return route.abort();
      if (cold) {
        const file = resolve(root,'../src/data/facilities-india.json.gz');
        const body = require('node:zlib').gunzipSync(require('node:fs').readFileSync(file));
        return route.fulfill({body,contentType:'application/json'});
      }
      return route.fulfill({json:[national]});
    }
    if (/^\/(js|images|css)\//.test(url.pathname)) return route.fulfill({path:resolve(root,'.'+url.pathname)});
    if (!url.pathname.startsWith('/api/v1/')) return route.fulfill({status:204});
    const send = (data,extra={})=>route.fulfill({json:{success:true,data,...extra}});
    const path = url.pathname.slice(8);
    if (path.startsWith('facilities/') && (req.method() !== 'GET' || url.search || req.postData())) {
      errors.push('Unexpected directory query '+req.url());
    }
    switch (path) {
      case 'auth/me': return route.fulfill({status:401,json:{success:false}});
      case 'auth/login': return send(patient,{wrappingKey:Buffer.alloc(32).toString('base64')});
      case 'profile': return send(patient);
      case 'auth/location': {
        const {selectedPhc} = req.postDataJSON();
        saves.push(selectedPhc);
        return send({...patient,selectedPhc});
      }
      case 'facilities/partners': return unavailable ? route.abort() : send(cold ? [] : [partner]);
      case 'facilities/suggestions':
        requests++;
        return unavailable ? route.abort() : route.fulfill({json:{data:cold ? [] : [partner,clinic,secondary,local]}});
      case 'queue': return send({available:[],totalInQueue:0});
      case 'appointments': return send([]);
      default:
        errors.push('Unexpected API call '+path);
        return send([]);
    }
  });

  const modal = page.locator('#location-modal');
  const input = page.locator('#manual-facility [role=combobox]');
  const list = page.locator('#facility-suggestions[role=listbox]');
  const options = list.locator('[role=option]');
  const open = async () => {
    await page.click('#location-button');
    await modal.waitFor();
    if (!await input.isVisible()) await modal.locator('summary').click();
    await input.focus();
    assert.equal(await input.getAttribute('aria-controls'),'facility-suggestions');
  };
  const save = async (expected,keyboard=false) => {
    const before = saves.length;
    if (keyboard) await input.press('Enter');
    else await page.click('#manual-facility button');
    await modal.waitFor({state:'hidden'});
    assert.equal(saves.length,before+1);
    assert.deepEqual(saves.at(-1),expected);
  };
  try {
    await page.goto(origin);
    await page.selectOption('#auth-language',lang);
    await page.fill('#auth-login','qa@example.test');
    await page.fill('#auth-password','SyntheticOnly42');
    await page.click('#auth-submit');
    await open();
    if (unavailable) {
      await input.fill('Manual PHC');
      await save({name:'Manual PHC'});
    } else if (cold) {
      assert.equal(nationalRequests,0);
      await input.pressSequentially('doiWa');
      await options.filter({hasText:national}).tap();
      assert.equal(await input.inputValue(),national);
      assert.equal(nationalRequests,1);
      assert.equal(saves.length,0);
      await save({name:national});
    } else {
      await input.pressSequentially('sUnD');
      await options.nth(1).waitFor();
      assert.equal(await options.count(),2);
      assert.equal(await input.getAttribute('aria-expanded'),'true');
      assert.ok(await modal.locator('.modal__panel').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
      await input.press('ArrowDown');
      const first = await input.getAttribute('aria-activedescendant');
      assert.ok(first);
      await input.press('ArrowDown');
      assert.notEqual(await input.getAttribute('aria-activedescendant'),first);
      await input.press('ArrowUp');
      assert.equal(await input.getAttribute('aria-activedescendant'),first);
      await input.press('Escape');
      assert.ok(await modal.isVisible());
      assert.equal(await input.getAttribute('aria-expanded'),'false');
      assert.equal(await input.inputValue(),'sUnD');
      await input.fill('willow PHC');
      await options.first().waitFor();
      assert.equal(await options.count(),1,'duplicate partner result');
      await input.press('ArrowDown');
      await input.press('Enter');
      assert.equal(await input.inputValue(),partner.name);
      assert.equal(await input.getAttribute('aria-expanded'),'false');
      assert.equal(saves.length,0,'picking an option must not submit');
      assert.equal(requests,1,'typing must not fetch the directory repeatedly');
      await save(partner,true);

      await open();
      await input.fill('आरोग्य');
      await options.filter({hasText:local.name}).tap();
      assert.equal(await input.inputValue(),local.name);
      await save(local);

      await open();
      await input.fill('Sundar');
      await options.filter({hasText:clinic.name}).tap();
      await input.fill('Sundar Clinic East');
      await list.waitFor({state:'hidden'});
      const hint = page.locator('#facility-hint[role=status]');
      await hint.waitFor();
      assert.match(await hint.innerText(),lang === 'en' ? /No matches/ : /[\u0900-\u097f]/);
      await save({name:'Sundar Clinic East'});

      // Typing a known name without picking its option never implies partner selection.
      await open();
      await input.fill(partner.name);
      await options.first().waitFor();
      await save({name:partner.name});

      await open();
      await input.fill('private hospital nagpur');
      const hospital = options.filter({hasText:privateHospital});
      await hospital.waitFor();
      assert.match(await hospital.innerText(),/OpenStreetMap · 2026/);
      if (lang === 'en') assert.match(await hospital.innerText(),/Private Hospital/);
      assert.ok(await modal.locator('.map-attribution a[download]').isVisible());
      await hospital.tap();
      await save({name:privateHospital});

      await open();
      await input.fill('doiwala');
      await options.first().waitFor();
      assert.equal(await options.count(),1,'duplicate from both directories');
      assert.match(await options.first().innerText(),/OpenStreetMap/);
      await input.fill({en:'private clinic',hi:'निजी क्लिनिक',mr:'खाजगी दवाखाना'}[lang]+' pune');
      assert.equal(await options.count(),1,'category and ownership use explicit tags');
      await options.filter({hasText:privateClinic}).tap();
      await save({name:privateClinic});
      assert.equal(extraRequests,1);
      assert.equal(nationalRequests,1,'reuse the static directory across picker openings');
    }
    assert.deepEqual(errors,[]);
    console.log(lang,unavailable?'manual fallback passed':cold?'cold-start directory passed':'keyboard, touch, filtering and identity checks passed');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    for (const lang of ['en','hi','mr']) await check(browser,lang);
    await check(browser,'en','cold');
    await check(browser,'en','unavailable');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
