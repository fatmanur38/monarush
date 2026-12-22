import { createVehicleOwnership } from './vehicleOwnership.mjs';
import { freeModel } from '../src/market/vehicles/catalog.ts';
import { testnet } from './chain.mjs';
import { Race } from './race.mjs';
import { seats } from './limits.mjs';
import { cleanName, cleanPath } from './route.mjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
// Paid vehicles are checked against the socket session after parsing.
const sendVehicle = key => key === 'linea' || (key !== 'rio' && freeModel(key));

const metres=(a,b)=>Math.hypot((a.lng-b.lng)*Math.cos(a.lat*Math.PI/180),a.lat-b.lat)*111320;
/** A player's report that its car struck another one. Only plausible hits pass. */
export function cleanBump(m) {
  if (![m.dx,m.dy,m.v,m.spin].every(Number.isFinite)) return null;
  if (Math.hypot(m.dx,m.dy)>120 || Math.abs(m.v)>170 || Math.abs(m.spin)>4) return null;
  return {type:'bump',dx:m.dx,dy:m.dy,v:m.v,spin:m.spin};
}

export function cleanState(s, maxSpeed = 150) {
  if (!s || !['lng','lat','heading','speed','wheelAngle'].every(k => Number.isFinite(s[k]))) return null;
  if (Math.abs(s.lng)>180 || Math.abs(s.lat)>85.051129 || Math.abs(s.speed)>maxSpeed || Math.abs(s.wheelAngle)>1.6) return null;
  return {lng:s.lng,lat:s.lat,heading:Math.atan2(Math.sin(s.heading),Math.cos(s.heading)),speed:s.speed,wheelAngle:s.wheelAngle,braking:!!s.braking,
    ...(sendVehicle(s.vehicle)?{vehicle:s.vehicle}:{}),
    // The sender's own clock, so the others can tell a late packet from a slow car.
    ...(Number.isFinite(s.t)&&Math.abs(s.t)<1e13?{t:s.t}:{}),
    ...(s.held===true?{held:true}:{}),...(s.horn===true?{horn:true}:{}),...(s.flash===true?{flash:true,highBeam:s.highBeam===true}:{})};
}

function originList(value = '') {
  const allowed = new Set();
  for (const entry of value.split(',')) {
    const text = entry.trim();
    if (!text || text.includes('*')) continue;
    try {
      const url = new URL(text);
      if (['http:', 'https:'].includes(url.protocol) &&
          (text === url.origin || text === url.origin + '/')) allowed.add(url.origin);
    } catch { /* Ignore malformed configuration without broadening access. */ }
  }
  return allowed;
}

function trusted(req, allowed) {
  const { origin, host } = req.headers;
  // Non-browser clients may omit Origin. Browsers always send a serialized origin.
  if (origin === undefined) return true;
  if (allowed.has(origin)) return true;
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' ||
    process.env.RENDER === 'true';
  return !!host && origin === (secure ? 'https://' : 'http://') + host;
}

/** One process owns its rooms. No coordinates are written to disk. */
export function attachRooms(server, { vehicles = createVehicleOwnership(), heartbeatMs = 15000, roomTtlMs = 60000 } = {}) {
  const allowed=originList(process.env.ALLOWED_ORIGINS);
  const rooms=new Map();
  const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
  const send=(ws,message)=>write(ws,JSON.stringify(message));
  const peer=p=>({id:p.id,name:p.name,state:p.state});
  const write=(ws,text)=>{if(ws.readyState===WebSocket.OPEN && ws.bufferedAmount<32768)ws.send(text);};
  const broadcast=(room,message,except)=>{const text=JSON.stringify(message);for(const p of room.players.values())if(p!==except)write(p.ws,text);};
  function reject(ws,message){send(ws,{type:'error',message});ws.close(1008,'Room request rejected');}
  const upgrade=(req,socket,head)=>{
    if(req.url?.split('?')[0]!=='/multiplayer')return;
    if(!trusted(req,allowed)){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  };
  server.on('upgrade',upgrade);
  wss.on('connection',ws=>{
    let player,room,windowStart=Date.now(),messages=0,lastBump=0;
    function clearVehicle(){
      vehicles.clear(ws);
      if(player?.state.vehicle){
        delete player.state.vehicle;
        broadcast(room,{type:'state',id:player.id,state:player.state},player);
      }
    }
    ws.alive=true;
    ws.on('pong',()=>{ws.alive=true;});
    const joinTimeout=setTimeout(()=>ws.close(1008,'Join timeout'),5000);joinTimeout.unref();
    ws.on('error',()=>{});
    ws.on('message',raw=>{
      if(Date.now()-windowStart>=1000){windowStart=Date.now();messages=0;}
      if(++messages>45){ws.close(1008,'Too many updates');return;}
      let message;try{message=JSON.parse(raw.toString());}catch{return reject(ws,'Geçersiz mesaj.');}
      if(!message || typeof message!=='object')return;
      if(message.type==='join' && !player){
        const name=typeof message.name==='string'?message.name.trim().slice(0,24):'';
        if(!name)return reject(ws,'Oyuncu adını yaz.');
        let code=typeof message.room==='string'?message.room.toUpperCase().trim():'';
        if(message.mode!==undefined && !['local','testnet'].includes(message.mode))
          return reject(ws,'Geçersiz yarış modu.');
        if(message.create){
          const state=cleanState(message.state);
          if(state)delete state.vehicle;
          if(!state)return reject(ws,'Önce sürüşe başla.');
          if(rooms.size>=500)return reject(ws,'Sunucu dolu, biraz sonra tekrar dene.');
          do{code=randomBytes(4).toString('hex').toUpperCase();}while(rooms.has(code));
          const chain=message.mode==='testnet';
          if(chain && (!process.env.MONAD_CONTRACT || message.race!==true))return reject(ws,'Testnet yapılandırılmadı.');
          const path=message.track && cleanPath(message.track.path);
          if(message.track && (!path || chain || message.race!==true))return reject(ws,'Pist geçersiz. Yeniden çiz.');
          room={code,players:new Map(),spawn:state,emptySince:0};
          if(message.race===true){
            room.race=new Race(room.players,m=>broadcast(room,m),undefined,path?{path,name:cleanName(message.track.name)}:undefined);
            if(chain)room.race.loadChain=testnet;
          }
          rooms.set(code,room);
        }else{
          if(!/^[A-F0-9]{8}$/.test(code) || !rooms.has(code))return reject(ws,'Oda bulunamadı veya süresi doldu. Yeni bir oda oluşturun.');
          room=rooms.get(code);
          if(message.race===true && !room.race)return reject(ws,'Bu bir yarış odası değil.');
          if(message.mode!==undefined && (!room.race || message.mode!==(room.race.loadChain?'testnet':'local')))
            return reject(ws,'Yarış modu eşleşmiyor.');
        }
        const limit=seats[!room.race?'free':room.race.loadChain?'testnet':'local'];
        if(room.players.size>=limit)return reject(ws,'Bu oda dolu ('+limit+'/'+limit+').');
        if(room.race && room.race.phase!=='lobby')return reject(ws,'Yarış kilitlendi.');
        const host=room.players.values().next().value;
        const spawn={...(host?.state??room.spawn),speed:0,wheelAngle:0,braking:false};
        delete spawn.vehicle;
        if(message.state?.vehicle !== "rio" && freeModel(message.state?.vehicle))spawn.vehicle=message.state.vehicle;
        delete spawn.held; delete spawn.horn; delete spawn.flash; delete spawn.highBeam;
        // A short gap along the road keeps the two cars visible on arrival.
        if(host){
          const separated={...spawn,lat:spawn.lat-8*room.players.size*Math.cos(spawn.heading)/111320,lng:spawn.lng-8*room.players.size*Math.sin(spawn.heading)/(111320*Math.cos(spawn.lat*Math.PI/180))};
          if(cleanState(separated))Object.assign(spawn,separated);
        }
        player={id:randomUUID(),name,state:spawn,ws};
        room.emptySince=0;room.players.set(player.id,player);clearTimeout(joinTimeout);
        send(ws,{type:'welcome',room:code,id:player.id,spawn,players:[...room.players.values()].map(peer)});
        broadcast(room,{type:'joined',player:peer(player)},player);
        room.race?.join(player.id);
      }else if(player && message.type==='vehicle:request'){
        clearVehicle();
        try {
          send(ws,vehicles.challenge(ws,{room:room.code, playerId:player.id,
            address:message.address, modelKey:'linea'}));
        } catch {send(ws,{type:'vehicle:result',ok:false});}
      }else if(player && message.type==='vehicle:proof'){
        void vehicles.prove(ws,message.signature).then(ok=>send(ws,{type:'vehicle:result',ok}));
      }else if(player && message.type==='vehicle:clear'){
        clearVehicle();
      }else if(player && typeof message.type==='string' && message.type.startsWith('race:')){
        room.race?.handle(player.id,message);
      }else if(player && message.type==='ping'){
        if(Number.isFinite(message.t))send(ws,{type:'pong',t:message.t});
      }else if(player && message.type==='bump'){
        const target=room.players.get(message.to),bump=cleanBump(message),now=Date.now();
        if(!target || target===player || !bump || now-lastBump<80)return;
        // Poses are up to a few packets old, so allow for fast cars.
        if(metres(player.state,target.state)>60)return;
        if(room.race && !room.race.canTouch(player.id,target.id))return;
        lastBump=now;
        send(target.ws,bump);
      }else if(message.type==='state' && player){
        const state=cleanState(message.state,room.race?.phase==='racing'?162:150);if(!state)return;
        if(state.vehicle && !vehicles.canUse(ws,state.vehicle))delete state.vehicle;
        if(room.race && !room.race.pose(player.id,state))return;
        player.state=state;room.spawn=state;
        broadcast(room,{type:'state',id:player.id,state},player);
      }
    });
    ws.on('close',()=>{
      clearTimeout(joinTimeout);
      vehicles.clear(ws);
      if(!player)return;
      room.players.delete(player.id);broadcast(room,{type:'left',id:player.id});
      room.race?.leave(player.id);
      if(!room.players.size){room.emptySince=Date.now();room.race?.reset();}
    });
  });
  const ticks=setInterval(()=>{for(const room of rooms.values())room.race?.tick();},100);
  ticks.unref();
  const heartbeat=setInterval(()=>{
    for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}
    for(const [code,room] of rooms)if(room.emptySince && Date.now()-room.emptySince>roomTtlMs)rooms.delete(code);
  },heartbeatMs);heartbeat.unref();
  return {rooms,close(){clearInterval(ticks);clearInterval(heartbeat);server.off('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close();}};
}
