// Two launches of a private Firefox profile against the production Dexie and queue modules.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const profile = await mkdtemp(join(tmpdir(), 'agnnu-restart-'));
let phase, done;
const html = () => `<!doctype html><script type="module">
import {LocalDatabase, MessagingEngine, NetworkMonitor, CONNECTION_STATE, SyncQueue} from '/src/services/offline/index.js';
try {
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  const db = await LocalDatabase.getAdapter();
  if(db.adapterName !== 'dexie') throw Error('Expected IndexedDB');
  if (${phase} === 1) {
    await MessagingEngine.sendMessage({senderId:'anuj', text:'restart-fixture'});
    const [op] = await SyncQueue.getAll();
    await SyncQueue.markInFlight(op.opId);
  } else {
    if(await SyncQueue.recoverInterrupted() !== 1) throw Error('Missing interrupted operation');
    const [op] = await SyncQueue.peekReadyBatch();
    const msg = await LocalDatabase.get('messages', op.entityId);
    if(msg.text !== 'restart-fixture') throw Error('Missing persisted message');
    try {
      await LocalDatabase.putTogether([{ table:'messages',record:{ messageId:'rolled-back' } },{ table:'syncQueue',record:{} }]);
    } catch {}
    if(await LocalDatabase.get('messages','rolled-back')) throw Error('Partial commit');
  }
  await fetch('/result',{method:'POST',body:'pass'});
} catch(e) { await fetch('/result',{method:'POST',body:e.message}); }
</script>`;
const server = await createServer({ configFile:false, server:{host:'127.0.0.1',port:0, hmr:false},
  plugins:[{name:'restart-test',configureServer(vite){vite.middlewares.use((req,res,next)=>{
    if(req.url==='/restart'){res.setHeader('Content-Type','text/html');res.end(html());}
    else if(req.url==='/result'){let result='';req.on('data',d=>result+=d);req.on('end',()=>{res.end();done(result);});}
    else next();
  });}}] });
try {
  await server.listen();
  for(phase=1;phase<=2;phase++){
    const result=new Promise(resolve=>{done=resolve;});
    const child=spawn(process.env.FIREFOX_BIN || '/Applications/Firefox.app/Contents/MacOS/firefox',
      ['-headless','-no-remote','-profile',profile,server.resolvedUrls.local[0]+'restart'],{stdio:['ignore','ignore','inherit'],env:{...process.env,MOZ_CRASHREPORTER_DISABLE:'1',MOZ_HEADLESS:'1'}});
    const exit=once(child,'exit');
    let timer;
    try {
      const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve('Firefox did not report within 25 seconds'),25000);});
      assert.equal(await Promise.race([result,timeout,exit.then(()=> 'Firefox exited before completing the test')]),'pass');
    } finally { clearTimeout(timer);child.kill('SIGKILL');await exit; }
  }
  console.log('PASS: Firefox process restart recovered the IndexedDB queued message; failed multi-table transaction rolled back.');
} finally { await server.close();await rm(profile,{recursive:true,force:true}); }
