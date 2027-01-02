'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {spawn} = require('node:child_process');
const {MongoMemoryServer} = require('mongodb-memory-server-core');
const {chromium} = require('playwright-core');

const cwd = path.resolve(__dirname,'..');
const url = 'http://127.0.0.1:4298';
const mobile = {width:390,height:844};
const desktop = {width:1440,height:960};
const account = 'qa-' + randomBytes(6).toString('hex') + '@example.test';
const password = randomBytes(16).toString('hex');
const facility = 'QA PHC Chandapur';

async function main() {
  let db,server,browser,page;
  const issues = [];
  const action = async (endpoint,button) => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/v1/'+endpoint) && r.request().method()==='POST'),
      page.locator(button).click()
    ]);
    console.log('CLICK DONE',endpoint); const body = endpoint==='appointments' ? await response.json() : {success:response.ok()};
    assert.ok(response.ok() && body.success,endpoint+' '+response.status()+' '+body.message);
    console.log('OK',endpoint,response.status());
    return body.data;
  };
  try {
    db = await MongoMemoryServer.create({binary:{systemBinary:process.env.MONGOMS_SYSTEM_BINARY},instance:{ip:'127.0.0.1'}});
    server = spawn(process.execPath,['src/server.js'],{
      cwd,windowsHide:true,stdio:['ignore','pipe','inherit'],
      env:{...process.env,FACILITY_PARTNERS:JSON.stringify([{id:'partner-dit',name:facility,keyHash:require('crypto').createHash('sha256').update(key).digest('hex')}]),NODE_ENV:'test',PORT:'4298',MONGODB_URI:db.getUri('qa'),SSL_KEY_PATH:'',SSL_CERT_PATH:'',
        ENCRYPTION_KEY:randomBytes(32).toString('hex'),CLIENT_ORIGIN:url,PUBLIC_BASE_URL:url}
    });
    await new Promise((resolve,reject) => {
      const timer = setTimeout(()=>reject(new Error('Test server did not start with MongoDB')),16000);
      let output='';
      server.on('error',reject);
      server.on('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code));});
      server.stdout.on('data',chunk=>{
        output += chunk;
        process.stdout.write(chunk);
        if (output.includes('ready at') && output.includes('MongoDB connected')) {clearTimeout(timer); resolve();}
      });
    });
    browser = await chromium.launch({channel:'msedge',headless:true});
    const context = await browser.newContext({viewport:desktop,reducedMotion:'reduce',serviceWorkers:'allow'});
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>{console.error(e);issues.push(e.stack || e.message);});
    page.on('console',m=>{if(m.type()==='error') console.error(m.text());});
    page.on('response',r=>{if (r.status() >= 400) console.warn(r.status(),new URL(r.url()).pathname);});


    page.on('dialog',async dialog=>{console.log(dialog.message());await dialog.accept()});
    const timeout=setTimeout(()=>browser.close(),50000);timeout.unref();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#auth-screen').waitFor();
    assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(r => /\/(react-ui|react-runtime|asha-ui|doctor-ui|socket\.io\.min)\.js$/.test(r.name))
      .map(r => r.name)), []);
    await page.setViewportSize(mobile);
    await page.click('#auth-switch');
    await page.fill('#auth-name','Asha Rao');
    await page.fill('#auth-login',account);
    await page.fill('#auth-password',password);
    await action('auth/register','#auth-submit');
    await page.locator('#auth-name').waitFor({state:'hidden'});
    await page.fill('#auth-login',account);
    await page.fill('#auth-password',password);
    await action('auth/login','#auth-submit');
    await page.locator('#auth-screen').waitFor({state:'hidden'});
    const nav=async name=>{
      await page.click('nav:visible button[data-page="'+name+'"]');
      await page.waitForSelector('nav:visible [data-page="'+name+'"][aria-current="page"] .nav-current-mark');
    };
    await nav('medicines');
    await page.fill('[name=medicine]:visible','Sample');
    await page.fill('[name=time]:visible','08:00');
    await page.click('form:has([name=medicine]) button');
    await nav('home');
    assert.match(await page.innerText('.dose-progress'),/0\/1/);
    await page.click('.dose-progress');
    await page.click('#medicine-list [aria-pressed=false]');
    await page.setViewportSize(desktop);
    await nav('home');
    await page.waitForSelector('.dose-progress:has-text("1/1")');
    console.log('Dashboard and navigation OK');
    await page.click('.sos-button');
    await page.waitForSelector('#sos-modal .close-button:focus');
    assert.equal(await page.getAttribute('#dispatch-sos','href'),'tel:112');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sos-button:focus');
    await nav('triage');
    await page.click('.symptom-card');
    await page.fill('#symptom-details','Example note');
    await page.click('#assess-button');
    assert.match(await page.innerText('#triage-result'),/Example note/);
    await page.fill('#symptom-details','Edited');
    assert.equal(await page.isVisible('#triage-result'),false);
    await page.click('#assess-button');
    await page.selectOption('#language-select','hi');
    assert.match(await page.innerText('#triage-result'),/मेरे नोट्स/);
    await page.selectOption('#language-select','en');
    await nav('teleconsult');
    // Never request real microphone or camera access.
    await page.evaluate(()=>{
      navigator.mediaDevices.getUserMedia = () => new Promise(resolve=>{
        window.releasePreview=()=>resolve({getTracks:()=>[{stop(){window.stopped=true;}}]});
      });
    });
    await page.click('#start-consultation');
    await nav('home');
    await page.evaluate(()=>window.releasePreview());
    await page.waitForFunction(()=>window.stopped);
    await nav('teleconsult');
    await page.evaluate(()=>{
      navigator.mediaDevices.getUserMedia=async()=>{throw new Error('denied');};
    });
    await page.click('#start-consultation');
    await page.waitForSelector('#consult-room-status:has-text("permissions")');
    await page.evaluate(()=>{
      navigator.mediaDevices.getUserMedia=async({video})=>{
        const stream = new MediaStream();
        const audio = new AudioContext();
        stream.addTrack(audio.createMediaStreamDestination().stream.getAudioTracks()[0]);
        if(video) stream.addTrack(document.createElement('canvas').captureStream().getVideoTracks()[0]);
        return stream;
      };
    });
    await page.click('#start-consultation');
    await page.click('#toggle-mic');
    await page.click('#toggle-camera');
    assert.equal(await page.innerText('#camera-check'),'Off');
    assert.equal(await page.innerText('#microphone-check'),'Off');
    await page.click('#end-consultation');
    await page.click('[data-consult-mode=audio]');
    await page.click('#start-consultation');
    await page.waitForSelector('#toggle-mic');
    assert.equal(await page.isVisible('#toggle-camera'),false);
    await page.click('#end-consultation');
    console.log('SOS focus, notes, preview permission and media controls OK');
    await page.evaluate(async()=>{await navigator.serviceWorker.ready});
    await nav('records');
    await page.click('#save-pass');
    await page.waitForSelector('#offline-readiness:has-text("ready to reopen offline")');
    await page.fill('#care-dialog input',password);
    await page.click('#care-dialog form button');
    await page.waitForFunction(()=>!!localStorage.getItem('gac-passport-v1'));
    const other = await page.context().newPage();
    await other.goto(url);
    page.on('requestfailed',r=>console.log('Offline request',new URL(r.url()).pathname));
    await page.context().setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.click('#open-pass');
    await page.fill('#care-dialog input',password);
    await page.click('#care-dialog form button');
    await page.waitForSelector('#care-dialog pre');
    assert.match(await page.innerText('#care-dialog pre'), /Sample/);
    await other.evaluate(()=>localStorage.removeItem('gac-passport-v1'));
    await page.waitForSelector('#care-dialog',{state:'hidden'});
    await other.close();
    console.log('Offline passport and cross-tab removal OK');
    // No authenticated session offline. Exercise the cached module graph directly.
    await page.evaluate(() => import('/js/react-ui.js'));
    await page.waitForSelector('.nav-current-mark',{state:'attached'});
    assert.deepEqual(issues,[]);
    console.log('Offline reload OK');
    const fallback=await browser.newPage({viewport:mobile, serviceWorkers:'block'});
    await fallback.route('**/js/react-ui.js',route=>route.abort());
    await fallback.goto(url);
    await fallback.fill('#auth-login',account);
    await fallback.fill('#auth-password',password);
    await fallback.click('#auth-submit');
    await fallback.click('nav:visible [data-page="medicines"]');
    await fallback.waitForSelector('#medicines-title');
    console.log('Fallback OK');
  } finally {
    if(browser) await browser.close();
    server?.kill();
    if(db) await db.stop();
  }
}
const key=randomBytes(32).toString('hex');
main().catch(e=>{console.error(e);process.exitCode=1});
