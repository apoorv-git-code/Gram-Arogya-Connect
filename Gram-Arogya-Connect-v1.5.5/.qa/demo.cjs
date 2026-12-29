'use strict';
const {MongoMemoryServer} = require('mongodb-memory-server-core');
const {randomBytes,createHash} = require('node:crypto');
const {existsSync} = require('node:fs');
const {spawn} = require('node:child_process');
const path = require('node:path');

async function demo() {
  const local = 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (existsSync(local) ? local : '');
  if (!systemBinary) throw Error('Set MONGOMS_SYSTEM_BINARY to the full path to mongod.');
  const db = await MongoMemoryServer.create({binary:{systemBinary},instance:{ip:'127.0.0.1'}});
  const key = randomBytes(32).toString('hex');
  const keyHash = createHash('sha256').update(key).digest('hex');
  const port = process.env.GAC_DEMO_PORT || '4198';
  const url = 'http://127.0.0.1:' + port;
  const uri = db.getUri('dit_synthetic');
  const child = spawn(process.execPath,['src/server.js'],{
    cwd:path.join(__dirname,'..'),windowsHide:true,stdio:['inherit','pipe','inherit'],
    env:{...process.env,PORT:port,NODE_ENV:'development',MONGODB_URI:uri,
      GAC_LOCAL_DEMO:'1',GAC_DEMO_QUEUE:path.join(db.instanceInfo.dbPath,'offline.json'),
      ENCRYPTION_KEY:randomBytes(32).toString('hex'),RESET_DEMO_CONSOLE:'true',
      GOOGLE_MAPS_EMBED_KEY:'',GOOGLE_MAPS_SERVER_KEY:'',SSL_KEY_PATH:'',SSL_CERT_PATH:'',
      CLIENT_ORIGIN:url,PUBLIC_BASE_URL:url,
      FACILITY_PARTNERS:JSON.stringify([{id:'partner-dit',name:'DIT Demo PHC',keyHash}])}
  });
  const check = process.argv.includes('--check');
  child.stdout.pipe(process.stdout);
  if (check) {
    let connected = false, ready = false;
    const timeout = setTimeout(()=>{process.exitCode=1;child.kill();},15000);
    child.stdout.on('data',async chunk=>{
      connected ||= chunk.toString().includes('MongoDB connected');
      ready ||= chunk.toString().includes('ready at');
      if (!connected || !ready) return;
      connected = ready = false;
      try {
        const response = await fetch(url+'/api/v1/health');
        if (!(await response.json()).ok) throw Error('Health check failed');
        console.log('Demo startup verified.');
      } catch (error) {console.error(error.message);process.exitCode=1;}
      finally {clearTimeout(timeout);child.kill();}
    });
  } else {
  console.log('Synthetic data only. Temporary database. Close the demo with Ctrl+C.');
  console.log('Patient:',url,'Desk:',url+'/desk.html');
  console.log('Private demo desk key:',key);
  console.log('For ASHA review, paste into a separate PowerShell window:');
  console.log("$env:MONGODB_URI='"+uri+"'");
  }
  const stop = () => child.kill();
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  try {
    await new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('exit',resolve);
    });
  } finally {
    await db.stop();
  }
}
demo().catch(error=>{console.error(error.message);process.exitCode=1;});
