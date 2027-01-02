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
    db = await MongoMemoryServer.create({instance:{ip:'127.0.0.1'}});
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
    page = await browser.newPage({viewport:desktop,reducedMotion:'reduce',serviceWorkers:'allow'});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>{console.error(e);issues.push(e.stack || e.message);});
    page.on('console',m=>{if(m.type()==='error') console.error(m.text());});
    page.on('response',r=>{if (r.status() >= 400) console.warn(r.status(),new URL(r.url()).pathname);});


    page.on('dialog',async dialog=>{console.log(dialog.message());await dialog.accept()});
    const timeout=setTimeout(()=>browser.close(),50000);timeout.unref();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#auth-screen').waitFor();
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
    await page.locator('[data-page="appointments"]:visible').first().click();
    await page.click('#choose-facility');
    await action('auth/location','#partner-list button');
    const today = require('../src/validators/appointmentValidator');
    const sameDay = today.availableSlots(today.indiaClock().slice(0,10)).length > 0;
    await page.locator('#date-options button').nth(sameDay ? 0 : 1).click();
    await page.locator('#slot-options button').first().click();
    const pass=await action('appointments','#book-button');
    assert.ok(pass.partner);
    const desk=await browser.newPage({viewport:mobile});
    desk.setDefaultTimeout(6000);
    await desk.goto(url+'/desk.html');
    await desk.fill('#key',key);
    await desk.fill('#token',pass.tokenNumber);
    await desk.click('#lookup button');
    await desk.fill('#reference','OPD-1042');
    await desk.check('[type=checkbox]');
    await desk.click('#link button');
    await desk.getByText('Linked to hospital record OPD-1042').waitFor();
    await page.getByText('Hospital record linked').first().waitFor();
    console.log('Desk linked and patient saw update');
    await page.locator('#date-options button').nth(2).click();
    await page.locator('#slot-options button').first().click();
    const extra = await action('appointments','#book-button');
    const extraCard = page.locator('.visit-pass').filter({hasText:extra.tokenNumber});
    await extraCard.locator('button').click();
    await extraCard.waitFor({state:'detached'});
    await page.waitForSelector('.visit-pass');
    await page.getByRole('button',{name:'Save passes offline'}).click();
    await page.fill('#care-dialog input',password);
    await page.click('#care-dialog form button');
    await page.waitForSelector('#care-dialog',{state:'hidden'});
    await page.context().setOffline(true);
    await page.locator('.offline-actions').getByText('Open saved passes').click();
    await page.fill('#care-dialog input',password);
    await page.click('#care-dialog form button');
    await page.waitForSelector('.offline-copy img');
    const copy = await page.innerText('.offline-copy');
    assert.ok(copy.includes(pass.tokenNumber) && !copy.includes(extra.tokenNumber));
    await page.keyboard.press('Escape');
    await page.context().setOffline(false);
    await page.click('#queue-refresh');
    console.log('Cancellation and encrypted offline visit QR passed');
    if (sameDay) {
      await desk.click('#arrive');
      await desk.waitForSelector('#arrive:disabled:has-text("Checked in")');
      await page.waitForSelector('.visit-pass:has-text("Checked in")');
      assert.equal(await page.isVisible('.visit-pass button'),false);
      console.log('Check-in reached the patient and locked cancellation');
    }
    await page.reload();
    await page.locator('[data-action="profile"]:visible').first().click();
    await page.fill('#profile-age','35');
    await page.fill('#profile-village','Chandapur');
    await page.selectOption('#profile-blood','B+');
    await action('profile','#profile-form button[type=submit]');
    await page.setViewportSize(desktop);
    await page.locator('[data-page="records"]:visible').first().click();
    await action('profile/share','#share-record');
    const href=await page.getAttribute('.qr-test-link','href');
    await desk.goto(href);
    await desk.getByText('Chandapur',{exact:true}).waitFor();
    await page.click('#revoke-record');
    await page.waitForSelector('.qr-test-link',{state:'detached'});
    await desk.reload();
    await desk.getByText('Record unavailable').waitFor();
    console.log('Doctor QR read and revoked');
    await page.locator('[data-action="profile"]:visible').first().click();
    const patientId=(await (await page.request.get(url+'/api/v1/auth/me')).json()).data.patientId;
    await page.click('#profile-logout');
    await page.waitForSelector('#auth-screen');
    await page.reload();
    await page.waitForSelector('#auth-forgot');
    assert.equal((await page.request.get(url+'/api/v1/auth/me')).status(),401);
    await page.click('#auth-switch');
    await page.locator('input[value=asha]').check({force:true});
    await page.fill('#auth-name','Test Worker');
    await page.fill('#auth-login','worker-'+account);
    await page.fill('#auth-password',password);
    await action('auth/register','#auth-submit');
    await page.locator('#auth-name').waitFor({state:'hidden'});
    async function loginWorker(){
      await page.fill('#auth-login','worker-'+account);
      await page.fill('#auth-password',password);
      await action('auth/login','#auth-submit');
    }
    await loginWorker();
    await page.fill('[name=facilityCode]','PHC-07');
    await page.fill('[name=staffCode]','AS-42');
    await action('asha/application','.worker-application button');
    await page.getByText('Application reference',{exact:false}).first().waitFor();
    const me=async()=> (await (await page.request.get(url+'/api/v1/auth/me')).json()).data;
    const worker=await me();
    assert.equal((await page.request.get(url+'/api/v1/asha/patients')).status(),403);
    function review(...args){
      require('node:child_process').execFileSync(process.execPath,['scripts/asha.js',...args],{cwd,windowsHide:true,env:{...process.env,MONGODB_URI:db.getUri('qa')}});
    }
    review('verify',worker.patientId,'DIT01',worker.ashaApplication.reference);
    review('assign',worker.patientId,patientId);
    await page.reload();
    await page.waitForSelector('#auth-screen');
    await loginWorker();
    await page.locator('#asha-patient-list').getByText('Asha Rao',{exact:false}).first().waitFor();
    console.log('Verified ASHA, assigned roster visible');
    await page.click('#asha-patient-list button');
    await action('sync/asha','#asha-patient-record .btn--primary');
    await page.waitForSelector('#asha-patient-record button:disabled:has-text("Visited today")');
    console.log('ASHA visit synced');
    assert.deepEqual(issues,[]);
    console.log('Refresh, logout OK');
  } finally {
    if(browser) await browser.close();
    server?.kill();
    if(db) await db.stop();
  }
}
const key=randomBytes(32).toString('hex');
main().catch(e=>{console.error(e);process.exitCode=1});
