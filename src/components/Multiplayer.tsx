import { seats } from '../../server/limits.mjs';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { RoomClient } from '../lib/multiplayer';
import type { Destination } from '../cities';

// Cars are solid, so arrive a couple of lengths back instead of on top.
const behind=({lng,lat,heading}:{lng:number;lat:number;heading:number}):[number,number]=>[
  lng-9*Math.sin(heading)/(111320*Math.cos(lat*Math.PI/180)),lat-9*Math.cos(heading)/111320];

export default function Multiplayer({client,onSelect,onOpenChange}:{client:RoomClient;onSelect:(d:Destination)=>void;onOpenChange:(open:boolean)=>void}){
  const room=useSyncExternalStore(client.subscribe,client.getSnapshot);
  const [open,setOpen]=useState(()=>new URLSearchParams(location.search).has('room'));
  const [name,setName]=useState('');
  const [code,setCode]=useState(()=>new URLSearchParams(location.search).get('room')??'');
  const [copy,setCopy]=useState('');
  useEffect(()=>{onOpenChange(open);return ()=>onOpenChange(false);},[open,onOpenChange]);
  useEffect(()=>{
    if(room.spawn)onSelect({name:'Birlikte sürüş',center:[room.spawn.lng,room.spawn.lat]});
  },[room.spawn,onSelect]);
  useEffect(()=>{
    if(!room.room || room.status!=='online')return;
    const url=new URL(location.href);url.searchParams.set('room',room.room);history.replaceState(null,'',url);
  },[room.room,room.status]);
  const leave=()=>{
    client.leave();const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url);setCopy('');
  };
  async function invite(){
    const url=new URL(location.href);url.searchParams.set('room',room.room);
    try{await navigator.clipboard.writeText(url.href);setCopy('Davet bağlantısı kopyalandı.');}
    catch{setCopy(url.href);}
  }
  const connected=room.status==='online';
  const waiting=room.status==='connecting'||room.status==='reconnecting';
  return <div className="multiplayer">
    <button className="back-btn multiplayer-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>Birlikte sür {connected?`· ${room.peers.length+1}/${seats.free}`:waiting?'· Bağlanıyor…':''}</button>
    {open && <section className="room-panel" aria-label="Birlikte sürüş" onKeyDown={e=>e.stopPropagation()} onKeyUp={e=>e.stopPropagation()}>
      <h3>Birlikte sürüş <span>En fazla {seats.free} oyuncu</span></h3>
      {connected||waiting?<>
        <p role="status">{room.notice || (room.status==='reconnecting'?'Bağlantı kesildi, yeniden bağlanılıyor…':waiting?'Odaya bağlanılıyor…':room.peers.length?'Arkadaşların odada. İyi sürüşler!':'Arkadaşlarını davet et; aynı noktadan sürmeye başlayın.')}</p>
        {room.room && <div className="room-code">Oda kodu <strong>{room.room}</strong></div>}
        {connected && <>
          <button className="room-primary" onClick={invite}>Davet bağlantısını kopyala</button>
          <ul className="room-players"><li><i />{name||'Sen'} <small>Sen</small></li>{room.peers.map(p=><li key={p.id}><i />{p.name}<button onClick={()=>{onSelect({name:`${p.name} yakınında`,center:behind(p.state)});setOpen(false);}}>Yanına git</button></li>)}</ul>
        </>}
        {copy && <p className="room-feedback" role="status">{copy}</p>}
        <button className="room-secondary" onClick={leave}>Odadan ayrıl</button>
      </>:<>
        <p>Bir oda oluşturup bağlantısını paylaş veya arkadaşının oda koduyla katıl.</p>
        <label>Oyuncu adın<input maxLength={24} value={name} placeholder="Örn. Fatmanur" onChange={e=>setName(e.target.value)} /></label>
        <button className="room-primary" disabled={!name.trim()} onClick={()=>client.create(name)}>Oda oluştur</button>
        <form onSubmit={e=>{e.preventDefault();client.join(name,code);}}>
          <label>Oda kodu<input maxLength={8} value={code} placeholder="8 karakterli kod" onChange={e=>setCode(e.target.value.toUpperCase())} autoCapitalize="characters" /></label>
          <button className="room-secondary" disabled={!name.trim()||code.trim().length!==8}>Odaya katıl</button>
        </form>
        {room.error && <p className="room-error" role="alert">{room.error}</p>}
      </>}
    </section>}
  </div>;
}
