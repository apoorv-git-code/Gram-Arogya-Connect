const {MongoMemoryServer}=require('mongodb-memory-server-core');
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const url='http://127.0.0.1:4297';
const loginId='demo@example.test', password='testing-123';
(async()=>{
 let db,server,browser;
 try {
 db=await MongoMemoryServer.create({instance:{ip:'127.0.0.1'}});
 server=spawn(process.execPath,['src/server.js'],{windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'4297',NODE_ENV:'development',RESET_DEMO_CONSOLE:'true',MONGODB_URI:db.getUri('qa')}});
 let out=''; server.stdout.on('data',c=>out+=c);
 async function wait(r){for(let i=0;i<100;i++){if(r.test(out))return;await new Promise(r=>setTimeout(r,100));}throw new Error('timeout '+r);}
 await wait(/MongoDB connected/);
 const post=(route,body)=>fetch(url+'/api/v1/auth/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({loginId,...body})});
 assert.equal((await post('register',{name:'test',password})).status,201);
 const login=await post('login',{password});assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>console.error(e));
 await page.goto(url);
 await page.fill('#auth-login',loginId);
 await page.click('#auth-forgot');
 await page.click('#send-reset');
 await wait(/reset code (\d{8})/);
 const code=out.match(/reset code (\d{8})/)[1];
 const newPassword='new-testing-123';
 assert.equal((await post('reset-password',{password,code:code==='00000000'?'11111111':'00000000'})).status,400);
 await page.fill('[name=code]',code);
 await page.fill('[name=password]',newPassword);
 await page.fill('[name=confirmPassword]',newPassword);
 await page.click('#care-dialog button[type=submit]');
 await page.waitForSelector('#care-dialog',{state:'hidden'});
 assert.equal((await fetch(url+'/api/v1/auth/me',{headers:{cookie}})).status,401);
 assert.equal((await post('reset-password',{password,code})).status,400);
 assert.equal((await post('login',{password})).status,401);
 assert.equal((await post('login',{password:newPassword})).status,200);
 console.log('Mobile reset, replay, wrong code, session revocation and old/new password passed.');
 } finally {await browser?.close(); server?.kill(); await db?.stop();}
})().catch(e=>{console.error(e);process.exitCode=1;});
