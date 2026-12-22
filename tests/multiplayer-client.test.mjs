import { checkRoom } from '../src/lib/checkRoom.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { attachRooms } from '../server/rooms.mjs';
import { RoomClient } from '../src/lib/multiplayer.ts';

const state={lng:35.5,lat:38.72,heading:.5,speed:0,wheelAngle:0,braking:false};
function wait(client,predicate){
  if(predicate(client.getSnapshot()))return Promise.resolve(client.getSnapshot());
  return new Promise((resolve,reject)=>{
    const stop=client.subscribe(()=>{if(predicate(client.getSnapshot())){clearTimeout(timer);stop();resolve(client.getSnapshot());}});
    const timer=setTimeout(()=>{stop();reject(new Error('Client state timeout: '+JSON.stringify(client.getSnapshot())));},5000);
  });
}
async function fixture(t,vehicles,access){
  const server=createServer(),rooms=attachRooms(server,{vehicles});server.listen(0,'127.0.0.1');await once(server,'listening');
  const previousWindow=globalThis.window,previousWebSocket=globalThis.WebSocket;
  globalThis.window={location:{href:`http://127.0.0.1:${server.address().port}/`}};
  globalThis.WebSocket=WebSocket;
  const a=new RoomClient(access),b=new RoomClient(access);a.updateLocal(state);b.updateLocal({...state,lng:20});
  t.after(async()=>{a.leave();b.leave();rooms.close();await new Promise(r=>server.close(r));globalThis.window=previousWindow;globalThis.WebSocket=previousWebSocket;});
  return {a,b,rooms};
}

test('browser client joins at the host, receives movement and clears departed peers',async t=>{
  const {a,b}=await fixture(t);a.create('A');const host=await wait(a,s=>s.status==='online');
  b.join('B',host.room);const guest=await wait(b,s=>s.status==='online');
  assert.ok(Math.abs(guest.spawn.lng-state.lng)<.001,'guest travels to host instead of publishing its old location');
  assert.equal(b.getLocal().lng,guest.spawn.lng);
  await wait(a,s=>s.peers.length===1);
  a.updateLocal({...state,speed:22,lng:35.501});
  await wait(b,s=>s.peers[0]?.state.speed===22);
  assert.equal(b.getSnapshot().peers[0].state.lng,35.501);
  a.leave();await wait(b,s=>s.peers.length===0);
  assert.equal(a.getSnapshot().status,'offline');
});

test('interrupted client reconnects to the same room and no stale avatar remains',async t=>{
  const {a,b,rooms}=await fixture(t);a.create('A');const host=await wait(a,s=>s.status==='online');
  b.join('B',host.room);await wait(b,s=>s.status==='online');await wait(a,s=>s.peers.length===1);
  const oldId=b.getSnapshot().id;
  rooms.rooms.get(host.room).players.get(oldId).ws.close(1012,'Test reconnect');
  await wait(b,s=>s.status==='reconnecting');
  await wait(a,s=>s.peers.length===0);
  const rejoined=await wait(b,s=>s.status==='online');assert.equal(rejoined.room,host.room);assert.notEqual(rejoined.id,oldId);
  await wait(a,s=>s.peers.length===1);assert.equal(a.getSnapshot().peers[0].id,rejoined.id);
});

test('missing-room response stays an error until the player chooses a new action',async t=>{
  const {a}=await fixture(t);a.join('A','DEADBEEF');await wait(a,s=>s.status==='error');
  await new Promise(r=>setTimeout(r,50));assert.equal(a.getSnapshot().status,'error');
  a.create('A');await wait(a,s=>s.status==='online');
});
test('signals reach peers, clear on release and are never inherited at spawn', async t => {
  const {a,b,rooms} = await fixture(t);
  a.create('A');
  const host = await wait(a, s => s.status === 'online');
  a.updateLocal({...state, horn: true, flash: true, highBeam: true});
  const player = rooms.rooms.get(host.room).players.get(host.id);
  const received = once(player.ws, 'message');
  await received;
  b.join('B', host.room);
  const guest = await wait(b, s => s.status === 'online');
  assert.equal(guest.peers[0].state.horn, true);
  assert.ok(guest.peers[0].state.flash && guest.peers[0].state.highBeam);
  assert.ok(!guest.spawn.horn && !guest.spawn.flash && !guest.spawn.highBeam);
  a.updateLocal({...state, horn: true, flash: true, highBeam: false});
  await wait(b, s => s.peers[0].state.flash && !s.peers[0].state.highBeam);
  a.updateLocal({...state, horn: false});
  await wait(b, s => !s.peers[0].state.horn && !s.peers[0].state.flash);
});

test('the selected car follows its driver through joining and live garage changes', async t=>{
  const verified=new WeakSet();
  const {a,b}=await fixture(t,{
    challenge:()=>({type:'vehicle:challenge',message:'challenge'}),
    prove:async(ws,signature)=>{if(signature!=='signed')return false;verified.add(ws);return true;},
    canUse:ws=>verified.has(ws),clear:ws=>verified.delete(ws),
  },{account:()=> 'owner',sign:async message=>message==='challenge'?'signed':''});
  a.selectVehicle('linea');
  a.create('Linea');
  const host=await wait(a,s=>s.status==='online');
  b.join('Rio',host.room);
  const guest=await wait(b,s=>s.status==='online');
  await wait(b,s=>s.peers[0].state.vehicle==='linea');
  assert.notEqual(guest.spawn.vehicle,'linea');
  assert.equal(b.getLocal().vehicle,'rio');
  b.selectVehicle('linea');
  await wait(a,s=>s.peers[0]?.state.vehicle==='linea');
  a.selectVehicle('rio');
  await wait(b,s=>!s.peers[0].state.vehicle);
  b.leave();
  assert.equal(b.getVehicle(),'linea');
});

test('a paid car without wallet proof falls back to starter on join',async t=>{
  const {a,b}=await fixture(t);
  a.selectVehicle('linea');
  a.create('Guest');
  const host=await wait(a,s=>s.status==='online');
  b.join('Peer',host.room);
  const guest=await wait(b,s=>s.status==='online');
  assert.equal(a.getVehicle(),'rio');
  assert.notEqual(guest.peers[0].state.vehicle,'linea');
});

test('startup check exchanges poses in a temporary multiplayer room',async t=>{
  await fixture(t);
  await checkRoom();
});

test('Corolla survives room creation, joining and switching back to Rio', async t => {
  const {a,b}=await fixture(t);
  a.selectVehicle('corolla');
  a.create('Corolla');
  const host=await wait(a,s=>s.status==='online');
  b.selectVehicle('corolla');
  b.join('Second',host.room);
  const guest=await wait(b,s=>s.status==='online');
  assert.equal(guest.spawn.vehicle,'corolla');
  assert.equal(guest.peers[0].state.vehicle,'corolla');
  await wait(a,s=>s.peers[0]?.state.vehicle==='corolla');
  b.selectVehicle('rio');
  await wait(a,s=>s.peers.length===1&&!s.peers[0].state.vehicle);
  b.selectVehicle('corolla');
  await wait(a,s=>s.peers[0]?.state.vehicle==='corolla');
});

test('bumps travel between browsers and the round trip is measured',async t=>{
  const {a,b}=await fixture(t);
  a.create('A');const {room}=await wait(a,s=>s.status==='online');
  b.join('B',room);const guest=await wait(b,s=>s.status==='online');
  await wait(a,s=>s.peers.length===1);
  const got=new Promise(resolve=>b.listenBump(resolve));
  const hit={dx:2,dy:-3,v:4,spin:.1};
  a.sendBump(guest.id,hit);
  assert.deepEqual(await got,{type:'bump',...hit});
  await new Promise(r=>setTimeout(r,250));
  assert.ok(a.latency<80);
});

test('a short stall of the page is not reported as a stopped car', async t => {
  const {a,b} = await fixture(t);
  a.create('A');
  const host = await wait(a, s => s.status === 'online');
  b.join('B', host.room);
  await wait(b, s => s.status === 'online');
  const start = performance.now();
  a.updateLocal({...state, speed:30}, start);
  const moving = await wait(b, s => s.peers[0]?.state.speed === 30);
  assert.ok(Math.abs(moving.peers[0].state.t - start) < 0.1);
  const stopped = await wait(b, s => s.peers[0]?.state.speed === 0);
  assert.ok(stopped.peers[0].state.t - start >= 300);
});
