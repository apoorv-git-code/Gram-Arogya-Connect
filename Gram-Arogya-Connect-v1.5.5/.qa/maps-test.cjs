'use strict';
const {resolve} = require('node:path');
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const root = resolve(process.argv[2] || resolve(__dirname,'../public'));
const origin = 'http://127.0.0.1:4001';
const account = {id:'qa-local',patientId:'PID-QA',name:'Example Patient',role:'patient'};
const facility = {id:'osm-node-123',name:'Example PHC',lat:18,lng:73,distanceKm:2};

async function scenario(browser, allowLocation, language) {
  const context = await browser.newContext({serviceWorkers:'block',permissions:allowLocation?['geolocation']:[],geolocation:{latitude:18.000123,longitude:73.001222},viewport:{width:390,height:844}});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  let selected, query;
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) {
      errors.push('Unexpected request ' + url.origin);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io/')) return route.fulfill({body:'',contentType:'text/javascript'});
    if (url.pathname === '/') return route.fulfill({path:resolve(root,'index.html')});
    if (/^\/(js|css|images)\//.test(url.pathname)) return route.fulfill({path:resolve(root,'.'+url.pathname)});
    if (url.pathname === '/facilities-india.json') return route.fulfill({json:[]});
    if (!url.pathname.startsWith('/api/v1/')) return route.abort();
    const send = payload => route.fulfill({json:{success:true,...payload}});
    switch (url.pathname.slice(8)) {
      case 'facilities/nearby':
        query = url.search;
        return send({data:[facility]});
      case 'auth/me':
        return route.fulfill({status:401,json:{success:false}});
      case 'auth/login':
      case 'profile':
        return send({data:account,wrappingKey:Buffer.alloc(32).toString('base64')});
      case 'auth/location':
        selected = req.postDataJSON().selectedPhc;
        return send({data:{...account,selectedPhc:selected}});
      case 'queue':
        return send({data:{slots:[],count:0}});
      default: return send({data:[]});
    }
  });
  try {
    await page.goto(origin);
    await page.selectOption('#auth-language',language);
    await page.fill('#auth-login','qa@example.test');
    await page.fill('#auth-password','fake-password');
    await page.click('#auth-submit');
    await page.locator('#auth-screen').waitFor({state:'hidden'});
    await page.click('#location-button');
    await page.locator('#location-modal').waitFor();
    await page.click('#detect-location');
    if (allowLocation) {
      await page.click('#phc-options button');
      assert.equal(query,'?lat=18.000&lng=73.001');
    } else {
      await page.fill('#manual-facility input','Manual PHC');
      await page.click('#manual-facility button');
      assert.equal(query,undefined);
    }
    await page.locator('#location-modal').waitFor({state:'hidden'});
    assert.equal(await page.locator('#location-label').textContent(),allowLocation?facility.name:'Manual PHC');
    assert.deepEqual(selected,allowLocation ? {name:facility.name,id:facility.id} : {name:'Manual PHC'});
    console.log(language,allowLocation?'OSM selection passed':'Manual fallback passed');
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    for (const lang of ['en','hi','mr']) for (const allowed of [true,false]) await scenario(browser,allowed,lang);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
