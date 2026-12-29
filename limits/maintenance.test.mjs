import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

// Only the Worker base classes need a stand-in. Run the real scheduling handlers.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name !== 'cloudflare:workers') return next(name, context);
    const source = 'export class WorkerEntrypoint {} export class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}';
    return { shortCircuit:true, url:'data:text/javascript,' + encodeURIComponent(source) };
  }
});
const {RoomGate} = await import('../site-worker/src/worker.ts');
const {default:guest} = await import('../guestbook-worker/src/entry.ts');
hooks.deregister();

test('first accepted visit runs the retention query once', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE hourly(hour INTEGER); INSERT INTO hourly VALUES(0)');
  const pending = [];
  const ctx = {storage:{sql:{exec:(q,...args)=>db.prepare(q).all(...args)}},waitUntil:p=>pending.push(p)};
  const env = {KEEP_DAYS:'30', DB:{prepare:q=>({bind:x=>({run:async()=>db.prepare(q).run(x)})})}};
  const gate = new RoomGate(ctx,env);
  gate.reserve('character');
  assert.equal(pending.length,0);
  gate.reserve('hit');
  gate.reserve('hit');
  assert.equal(pending.length,1);
  await Promise.all(pending);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hourly').get().n,0);
  db.close();
});

test('paused guestbook skips scheduled maintenance and active guestbook checks stale slots', async () => {
  let batch=0, checked=0;
  const DB = {batch:async()=>batch++,prepare:q=>({all:async()=>{
    assert.match(q,/FROM upload_slots/);
    checked++;
    return {results:[]};
  }})};
  await guest.scheduled({}, {DB, PAUSE:'1'});
  assert.deepEqual([batch,checked],[0,0]);
  await guest.scheduled({}, {DB, PAUSE:'0'});
  assert.deepEqual([batch,checked],[1,1]);
});
