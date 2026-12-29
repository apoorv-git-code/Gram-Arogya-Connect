'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {spawn} = require('node:child_process');
const {MongoMemoryServer} = require('mongodb-memory-server-core');
const {chromium} = require('playwright-core');

const cwd = path.resolve(__dirname,'..');
const url = 'http://127.0.0.1:4379';
const loginSun = '.auth-welcome .theme-sun';
const homeSun = '[data-view="home"] .theme-sun';
async function run(browser,viewport) {
  const mobile = viewport.width < 760;
  const page = await browser.newPage({viewport,hasTouch:mobile,reducedMotion:'reduce',colorScheme:'dark'});
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  const click = locator => mobile ? locator.tap() : locator.click();
  const checkTheme = async expected => {
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.dataset.theme,localStorage.getItem('gac-theme')]),[expected,expected]);
  };
  const checkButton = async selector => {
    const button = page.locator(selector);
    await button.waitFor();
    assert.ok(await button.getAttribute('aria-label'),selector+' must have an accessible label');
    const box = await button.boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40,JSON.stringify(box));
    assert.ok(box.x >= 0 && box.x + box.width <= viewport.width + 1,JSON.stringify(box));
    assert.ok(await button.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }), selector+' must be clickable at its center');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1));
    return button;
  };
  await page.goto(url);
  const login = await checkButton(loginSun);
  await click(login);
  await checkTheme('light');
  await page.reload();
  await login.waitFor();
  await checkTheme('light');
  await login.press('Enter');
  await checkTheme('dark');
  console.log(viewport.width,'Login toggle, keyboard, reload passed');

  const account = 'theme-' + randomBytes(6).toString('hex')+'@example.test';
  const password = randomBytes(16).toString('hex');
  const registration = await page.request.post(url+'/api/v1/auth/register',{data:{name:'Theme QA',loginId:account,password}});
  assert.equal(registration.status(),201);
  await page.fill('#auth-login',account);
  await page.fill('#auth-password',password);
  await page.click('#auth-submit');
  const home = await checkButton(homeSun);
  const hint = page.locator('#theme-hint');
  await hint.waitFor();
  if (viewport.width===1440) {
    for(const width of [390,1440,610,930,320]) {
      await page.setViewportSize({width,height:960});
      await page.locator('.care-landscape').screenshot({path:path.join(__dirname,'theme-home-'+width+'.png'),animations:'disabled'});
    }
    await page.setViewportSize(viewport);
  }
  if (viewport.width===1440) {
    for (const lang of ['hi','mr','en']) {
      await page.selectOption('#language-select',lang);
      if(lang!=='en') assert.match(await hint.innerText(),/[\u0900-\u097f]/);
      for (const width of [320,360,390,450,560,561,610,760,900,901,930,1024,1440,1920]) {
        await page.setViewportSize({width,height:960});
        const overlap = await page.evaluate(()=>{
          const h=document.querySelector('#theme-hint').getBoundingClientRect();
          const c=document.querySelector('.care-landscape').getBoundingClientRect();
          if(h.left<c.left || h.right>c.right || h.top<c.top || h.bottom>c.bottom) return 'hint exceeds banner';
          for (const el of document.querySelectorAll('#next-care h2,#next-care p,#next-care button')){
            const range = document.createRange();
            range.selectNodeContents(el);
            const rects=el.matches('button')?[el.getBoundingClientRect()]:range.getClientRects();
            for(const r of rects) {
              if(h.left<r.right && h.right>r.left && h.top<r.bottom && h.bottom>r.top) return 'overlap with '+el.tagName;
            }
          }
        });
        if (overlap) console.warn(lang,width,overlap);
      }
    }
    await page.setViewportSize(viewport);
  }
  const bounds = await hint.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1,JSON.stringify(bounds));
  assert.match(await hint.innerText(),/mode|theme|light|dark/i);
  if (mobile) {
    await click(home);
  } else {
    await click(hint.locator('button'));
    await checkTheme('dark');
    await home.press('Space');
  }
  await hint.waitFor({state:'hidden'});
  await checkTheme('light');
  await page.reload();
  await home.waitFor();
  await checkTheme('light');
  assert.equal(await hint.isVisible(),false);
  await click(page.locator('[data-action=more]:visible').first());
  await click(page.locator('#care-menu button').filter({hasText:/mode|theme/i}));
  await checkTheme('dark');
  await click(home);
  await checkTheme('light');
  assert.deepEqual(errors,[]);
  console.log(viewport.width,'Home toggle, hint, persistence, More sync passed');
  await page.close();
}

async function main() {
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  const db = await MongoMemoryServer.create({binary:{systemBinary},instance:{ip:'127.0.0.1'}});
  let browser,server;
  try {
    server=spawn(process.execPath,['src/server.js'],{
      cwd,windowsHide:true,stdio:['ignore','pipe','inherit'],
      env:{...process.env,NODE_ENV:'test',PORT:'4379',MONGODB_URI:db.getUri('theme'),SSL_KEY_PATH:'',SSL_CERT_PATH:'',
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
    await run(browser,{width:1440,height:960});
    await run(browser,{width:390,height:844});
    await run(browser,{width:320,height:720});
  } finally {
    await browser?.close();
    server?.kill();
    await db.stop();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
