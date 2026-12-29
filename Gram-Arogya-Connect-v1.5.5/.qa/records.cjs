'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {spawn} = require('node:child_process');
const {MongoMemoryServer} = require('mongodb-memory-server-core');
const {chromium} = require('playwright-core');
const cwd = path.resolve(__dirname,'..');
const url = 'http://127.0.0.1:4393';

async function run(browser) {
  const desktop = {width:1440,height:960};
  const mobile = {width:390,height:844};
  const page = await browser.newPage({viewport:desktop,reducedMotion:'reduce',colorScheme:'dark'});
  page.setDefaultTimeout(7000);
  const issues = [];
  page.on('pageerror',error=>issues.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  const capture = async (name,size) => {
    await page.setViewportSize(size);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.waitForSelector('#toast.is-visible',{state:'hidden'});
    await page.screenshot({path:path.join(__dirname,'records-'+name+'.png'),animations:'disabled',fullPage:true});
    console.log('Captured',name);
  };
  async function checkWidths(stage){
    for (const language of ['hi','mr','en']) {
      await page.selectOption('#language-select',language);
      for (const width of [320,360,390,560,561,760,761,900,901,1024,1280,1440]) {
        await page.setViewportSize({width,height:960});
        const overflow = await page.evaluate(()=>{
          const area=document.querySelector('[data-view=records]');
          const out = [];
          if(document.documentElement.scrollWidth > innerWidth+1) out.push('document');
          const rect = area.getBoundingClientRect();
          for (const el of area.querySelectorAll('button, a, strong, img, svg, input, article')) {
            const r=el.getBoundingClientRect();
            if(r.width && (r.left < rect.left - 2 || r.right > rect.right+2)) out.push(el.id || el.getAttribute('class') || el.tagName);
          }
          return out;
        });
        if(overflow.length) issues.push({stage,width,language,overflow});
      }
    }
    await page.setViewportSize(desktop);
  }
  await page.goto(url);
  const loginId = 'records-' + randomBytes(6).toString('hex') + '@example.test';
  const password = randomBytes(16).toString('hex');
  const registration = await page.request.post(url+'/api/v1/auth/register',{data:{name:'Asha Rao',loginId,password}});
  assert.equal(registration.status(),201);
  await page.fill('#auth-login',loginId);
  await page.fill('#auth-password',password);
  await page.click('#auth-submit');
  await page.locator('[data-page="records"]:visible').first().click();
  const photo = page.locator('.sidebar__support img');
  for (const layout of ['expanded','collapsed']) {
    if (layout==='collapsed') await page.click('#sidebar-toggle');
    await photo.waitFor();
    assert.ok(await photo.evaluate(el=>el.complete && el.naturalWidth > 0));
    await page.click('.sidebar__support');
    await page.waitForSelector('#assistant-drawer');
    await page.click('[data-close=assistant]');
    await page.waitForSelector('#assistant-drawer',{state:'hidden'});
    console.log('Portrait opens Sunita Tai',layout);
  }
  await capture('empty-dark',desktop);
  await page.click('#sidebar-toggle');
  await page.click('#record-edit');
  await page.fill('#profile-age','35');
  await page.fill('#profile-village','Chandapur');
  await page.fill('#profile-conditions','Asthma');
  await page.fill('#profile-allergies','Peanuts');
  await page.selectOption('#profile-blood','B+');
  const [saved] = await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/v1/profile') && r.request().method()==='POST'),
    page.click('#profile-form button[type=submit]')
  ]);
  assert.equal(saved.status(),200);
  await page.reload();
  await page.locator('[data-view=records]').getByText('Peanuts',{exact:true}).first().waitFor();
  console.log('Profile saved and retained after reload');
  await capture('desktop-dark',desktop);
  await capture('mobile-dark',mobile);
  await page.click('.mobile-sos');
  await page.waitForSelector('#sos-modal');
  await page.click('#sos-modal button[data-close=sos]');
  await page.waitForSelector('#sos-modal',{state:'hidden'});
  await page.getByText('No active links',{exact:true}).waitFor();
  await checkWidths('profile');
  await page.emulateMedia({colorScheme:'light'});
  await capture('desktop-light',desktop);
  await capture('mobile-light',mobile);
  const [shared] = await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/v1/profile/share') && r.request().method()==='POST'),
    page.click('#share-record')
  ]);
  assert.equal(shared.status(),201);
  await page.waitForSelector('#abha-share-qr svg');
  await page.getByText('Active links · 1',{exact:true}).waitFor();
  const doc = await browser.newPage({viewport:mobile});
  doc.setDefaultTimeout(6000);
  await doc.goto((await shared.json()).data.shareUrl);
  await doc.getByText('Chandapur',{exact:true}).waitFor();
  console.log('Doctor link read');
  await capture('qr-mobile',mobile);
  await capture('qr-desktop',desktop);
  await checkWidths('qr');
  const [revoked] = await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/v1/profile/share') && r.request().method()==='DELETE'),
    page.click('#revoke-record')
  ]);
  assert.equal(revoked.status(),200);
  await page.waitForSelector('#abha-share-qr svg',{state:'hidden'});
  await page.getByText('No active links',{exact:true}).waitFor();
  await doc.reload();
  await doc.getByText('Record unavailable').waitFor();
  console.log('Revoked doctor link');
  const primaryId = await page.innerText('#card-id');
  assert.match(primaryId,/GAC/i);
  await page.setInputFiles('#scan',path.join(cwd,'public/images/gram-arogya-connect-logo.png'));
  await page.click('#scans button');
  await page.waitForSelector('#care-dialog img');
  await page.click('#care-dialog .text-btn');
  await page.waitForSelector('#scans button',{state:'detached'});
  console.log('Added, opened and removed a synthetic test scan');
  await page.click('#who');
  await page.fill('#care-dialog [name=person]','Family Member');
  await page.check('#care-dialog [type=checkbox]');
  await page.click('#care-dialog form button');
  await page.waitForSelector('#care-dialog',{state:'hidden'});
  await page.locator('[data-page="records"]:visible').first().click();
  await page.locator('.health-card').getByText('Family Member',{exact:true}).first().waitFor();
  assert.ok(!(await page.innerText('.health-card')).includes(primaryId));
  assert.equal(await page.isVisible('#share-record'),false);
  assert.equal(await page.isVisible('#revoke-record'),false);
  console.log('Family member privacy checks passed');
  assert.deepEqual(issues,[]);
  console.log('Records layout checks passed');
}
async function main() {
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  const db = await MongoMemoryServer.create({binary:{systemBinary},instance:{ip:'127.0.0.1'}});
  let browser,server;
  try {
    server=spawn(process.execPath,['src/server.js'],{
      cwd,windowsHide:true,stdio:['ignore','pipe','inherit'],
      env:{...process.env,NODE_ENV:'test',PORT:'4393',MONGODB_URI:db.getUri('records'),SSL_KEY_PATH:'',SSL_CERT_PATH:'',
        GAC_LOCAL_DEMO:'1',GAC_DEMO_QUEUE:path.join(db.instanceInfo.dbPath,'offline.json'),
        ENCRYPTION_KEY:randomBytes(32).toString('hex'),CLIENT_ORIGIN:url,PUBLIC_BASE_URL:url}
    });
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Server startup timed out')),16000);
      let logs='';
      server.once('error',reject);
      server.once('exit',code=>{clearTimeout(timer);reject(Error('Server stopped with '+code));});
      server.stdout.on('data',chunk=>{
        logs+=chunk;
        if(logs.includes('ready at') && logs.includes('MongoDB connected')) {clearTimeout(timer); resolve();}
      });
    });
    browser = await chromium.launch({channel:'msedge',headless:true});
    await run(browser);
  } finally {
    await browser?.close();
    server?.kill();
    await db.stop();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
