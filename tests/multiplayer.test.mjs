import test from 'node:test';
import { readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { attachRooms, cleanState } from '../server/rooms.mjs';
import { createGameServer } from '../server/index.mjs';

const state={lng:35.504808,lat:38.726451,heading:0,speed:0,wheelAngle:0,braking:false};
async function fixture(t,options){
  const server=createServer();const relay=attachRooms(server,options);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const sockets=[];
  t.after(async()=>{for(const ws of sockets)ws.terminate();relay.close();await new Promise(r=>server.close(r));});
  async function connect(){
    const ws=new WebSocket(`ws://127.0.0.1:${server.address().port}/multiplayer`);sockets.push(ws);
    const queue=[],waiters=[];
    ws.on('message',raw=>{const data=JSON.parse(raw.toString());const i=waiters.findIndex(w=>w.predicate(data));if(i>=0){const [w]=waiters.splice(i,1);clearTimeout(w.timer);w.resolve(data);}else queue.push(data);});
    await once(ws,'open');
    return {ws,send:message=>ws.send(JSON.stringify(message)),next(predicate){
      const i=queue.findIndex(predicate);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);
      return new Promise((resolve,reject)=>{const waiter={predicate,resolve,timer:setTimeout(()=>reject(new Error('Timed out waiting for room message')),2000)};waiters.push(waiter);});
    }};
  }
  return {connect,relay};
}
const type=name=>message=>message.type===name;

test('players share poses, an eleventh is rejected, leaving frees the slot',async t=>{
  const {connect}=await fixture(t);
  const a=await connect();a.send({type:'join',create:true,name:'Fatmanur',state});
  const host=await a.next(type('welcome'));assert.match(host.room,/^[A-F0-9]{8}$/);
  const b=await connect();b.send({type:'join',room:host.room,name:'Hayrullah'});
  const guest=await b.next(type('welcome'));assert.equal(guest.players.length,2);assert.equal(guest.spawn.lng,state.lng);
  assert.equal((await a.next(type('joined'))).player.name,'Hayrullah');
  const moved={...state,lng:state.lng+.0001,heading:1.2,speed:35,wheelAngle:.2,braking:true};
  a.send({type:'state',state:moved});const received=await b.next(type('state'));
  assert.equal(received.id,host.id);assert.deepEqual(received.state,moved);
  for(let i=3;i<=10;i++){const p=await connect();p.send({type:'join',room:host.room,name:'P'+i});assert.equal((await p.next(type('welcome'))).players.length,i);}
  const c=await connect();c.send({type:'join',room:host.room,name:'Eleventh'});
  assert.match((await c.next(type('error'))).message,/dolu/);
  b.ws.close();assert.equal((await a.next(type('left'))).id,guest.id);
  const d=await connect();d.send({type:'join',room:host.room,name:'Rejoined'});
  const rejoined=await d.next(type('welcome'));assert.equal(rejoined.players.length,10);
  assert.ok(Math.abs(rejoined.spawn.lng-moved.lng)<.001);assert.equal(rejoined.spawn.speed,0);
});

test('room isolation and invalid updates cannot corrupt a pose',async t=>{
  const {connect,relay}=await fixture(t);
  const a=await connect();a.send({type:'join',create:true,name:'A',state});const one=await a.next(type('welcome'));
  const b=await connect();b.send({type:'join',create:true,name:'B',state});const two=await b.next(type('welcome'));
  assert.notEqual(one.room,two.room);
  a.send({type:'state',state:{...state,lng:1000}});
  // An ordered valid update proves the preceding invalid one was processed.
  a.send({type:'state',state:{...state,speed:12}});
  await new Promise(r=>setTimeout(r,30));
  assert.equal(relay.rooms.get(one.room).players.get(one.id).state.lng,state.lng);
  assert.equal(relay.rooms.get(one.room).players.get(one.id).state.speed,12);
  assert.equal(relay.rooms.get(two.room).players.size,1);
  assert.equal(relay.rooms.get(two.room).players.get(two.id).state.speed,0);
});

test('missing rooms, malformed JSON, empty names and invalid creation poses are rejected',async t=>{
  const {connect}=await fixture(t);
  for(const message of [
    {type:'join',room:'DEADBEEF',name:'A'},
    {type:'join',create:true,name:' ',state},
    {type:'join',create:true,name:'A',state:{...state,lat:90}},
  ]){
    const client=await connect();client.send(message);assert.ok((await client.next(type('error'))).message);
  }
  const malformed=await connect();malformed.ws.send('{');assert.equal((await malformed.next(type('error'))).message,'Geçersiz mesaj.');
});

test('state validation strips arbitrary fields and normalizes angles',()=>{
  assert.equal(cleanState({...state,speed:Infinity}),null);
  assert.equal(cleanState({...state,wheelAngle:3}),null);
  assert.equal(cleanState(null),null);
  assert.equal(cleanState({...state,t:1234.5}).t,1234.5);
  for(const t of ['1',NaN,1e20])assert.equal('t' in cleanState({...state,t}),false);
  assert.deepEqual(cleanState({...state,heading:Math.PI*4,admin:true}),{...state,heading:Math.atan2(Math.sin(Math.PI*4),Math.cos(Math.PI*4))});
});

test('empty rooms expire; an occupied room stays available',async t=>{
  const {connect,relay}=await fixture(t,{heartbeatMs:20,roomTtlMs:20});
  const a=await connect();a.send({type:'join',create:true,name:'A',state});const one=await a.next(type('welcome'));
  const b=await connect();b.send({type:'join',create:true,name:'B',state});const two=await b.next(type('welcome'));
  a.ws.close();await once(a.ws,'close');await new Promise(r=>setTimeout(r,80));
  assert.equal(relay.rooms.has(one.room),false);assert.equal(relay.rooms.has(two.room),true);
});

test('production server serves the game and health endpoint without exposing source',async t=>{
  const {server,multiplayer}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{multiplayer.close();await new Promise(r=>server.close(r));});
  const base=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base+'/health')).status,200);
  const index=await fetch(base+'/');assert.equal(index.status,200);assert.match(await index.text(),/<title>MONARUSH/);
  assert.equal((await fetch(base+'/server/rooms.mjs')).status,404);
  assert.equal((await fetch(base+'/%2e%2e%2fpackage.json')).status,403);
});


test('production serves the licensed Corolla GLB and keeps the local Linea source private', async t => {
  const {server,multiplayer}=createGameServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{multiplayer.close();await new Promise(r=>server.close(r));});
  const base=`http://127.0.0.1:${server.address().port}/assets/`;
  const files=await readdir(new URL('../dist/assets/',import.meta.url));
  const model=files.find(name=>/^corolla-.*\.glb$/.test(name));
  assert.ok(model);
  const response=await fetch(base+model);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'model/gltf-binary');
  const glb=Buffer.from(await response.arrayBuffer());
  assert.equal(glb.toString('ascii',0,4),'glTF');
  const {asset,nodes}=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  assert.match(asset.extras.license,/CC-BY-SA-4.0/);
  assert.match(asset.extras.author,/Blender Boy/);
  for(const key of ['paint','window','tyre','rim','light','brake'])
    assert.ok(nodes.some(n=>n.name===key), key);
  assert.equal((await fetch(base+'fiat_linea.glb')).status,404);
});

test('a bump reaches only the struck player and implausible ones are dropped',async t=>{
  const {connect}=await fixture(t);
  const a=await connect();a.send({type:'join',create:true,name:'A',state});const one=await a.next(type('welcome'));
  const b=await connect();b.send({type:'join',room:one.room,name:'B'});const two=await b.next(type('welcome'));
  const hit={dx:1,dy:9,v:12,spin:.5};
  a.send({type:'bump',to:two.id,...hit,dx:5000});
  a.send({type:'bump',to:two.id,...hit,v:null});
  a.send({type:'bump',to:'nobody',...hit});
  a.send({type:'bump',to:one.id,...hit});
  a.send({type:'bump',to:two.id,...hit,admin:true});
  assert.deepEqual(await b.next(type('bump')),{type:'bump',...hit});
  // Far apart, a report cannot be true.
  a.send({type:'state',state:{...state,lat:state.lat+.01}});
  await b.next(type('state'));
  await new Promise(r=>setTimeout(r,100));
  a.send({type:'bump',to:two.id,...hit});
  a.send({type:'ping',t:42});
  assert.deepEqual(await a.next(type('pong')),{type:'pong',t:42});
  await assert.rejects(b.next(type('bump')),/Timed out/);
});
