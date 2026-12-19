export interface PlayerState {
  lng:number; lat:number; heading:number; speed:number; wheelAngle:number; braking:boolean;
}
export interface Peer { id:string; name:string; state:PlayerState }
export interface RoomSnapshot {
  status:'offline'|'connecting'|'online'|'reconnecting'|'error';
  room:string; id:string; peers:Peer[]; error:string; spawn:PlayerState|null;
}
const initial=():RoomSnapshot=>({status:'offline',room:'',id:'',peers:[],error:'',spawn:null});

/** One socket survives map changes; pose messages stay independent of React frames. */
export class RoomClient {
  private snapshot=initial();
  private listeners=new Set<()=>void>();
  private socket:WebSocket|null=null;
  private timer:ReturnType<typeof setInterval>|undefined;
  private retry:ReturnType<typeof setTimeout>|undefined;
  private wanted=false;
  private name='';
  private local:PlayerState|null=null;
  private attempt=0;
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
  getSnapshot=()=>this.snapshot;
  private change(patch:Partial<RoomSnapshot>){this.snapshot={...this.snapshot,...patch};for(const l of this.listeners)l();}
  updateLocal=(state:PlayerState)=>{this.local={lng:state.lng,lat:state.lat,heading:state.heading,speed:state.speed,wheelAngle:state.wheelAngle,braking:state.braking};};
  getLocal=()=>this.local;
  create(name:string){
    if(!this.local){this.change({status:'error',error:'Harita yüklenince sürüşteyken oda oluşturabilirsin.'});return;}
    this.connect(name,'',true);
  }
  join(name:string,code:string){
    if(!/^[A-Fa-f0-9]{8}$/.test(code.trim())){this.change({status:'error',error:'8 karakterli oda kodunu gir.'});return;}
    this.connect(name,code.trim().toUpperCase(),false);
  }
  private connect(name:string,room:string,create:boolean){
    this.leave();
    this.name=name.trim().slice(0,24);
    if(!this.name){this.change({status:'error',error:'Oyuncu adını yaz.'});return;}
    this.wanted=true;this.attempt=0;
    this.change({status:'connecting',room,error:''});this.open(create);
  }
  private open(create:boolean){
    const url=new URL('/multiplayer',window.location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';
    const socket=new WebSocket(url);this.socket=socket;
    socket.onopen=()=>{
      if(this.socket!==socket)return;
      socket.send(JSON.stringify({type:'join',name:this.name,room:this.snapshot.room,create,state:this.local}));
    };
    socket.onmessage=event=>{
      if(this.socket!==socket)return;
      let data;try{data=JSON.parse(event.data);}catch{return;}
      if(data.type==='welcome'){
        this.attempt=0;
        if(!create)this.local={...data.spawn};
        this.change({status:'online',room:data.room,id:data.id,spawn:create?null:data.spawn,peers:data.players.filter((p:Peer)=>p.id!==data.id),error:''});
        this.timer=setInterval(()=>{
          if(this.local && socket.readyState===WebSocket.OPEN && socket.bufferedAmount<8192)socket.send(JSON.stringify({type:'state',state:this.local}));
        },100);
      }else if(data.type==='state'){
        this.change({peers:this.snapshot.peers.map(p=>p.id===data.id?{...p,state:data.state}:p)});
      }else if(data.type==='joined'){
        this.change({peers:[...this.snapshot.peers.filter(p=>p.id!==data.player.id),data.player]});
      }else if(data.type==='left'){
        this.change({peers:this.snapshot.peers.filter(p=>p.id!==data.id)});
      }else if(data.type==='error'){
        this.wanted=false;this.change({status:'error',error:data.message,peers:[]});
      }
    };
    socket.onerror=()=>{};
    socket.onclose=()=>{
      if(this.socket!==socket)return;
      clearInterval(this.timer);
      this.change({peers:[]});
      if(!this.wanted)return;
      if(!this.snapshot.room){this.wanted=false;this.change({status:'error',error:'Çok oyunculu sunucuya bağlanılamadı. Tekrar dene.'});return;}
      this.change({status:'reconnecting',error:''});
      this.retry=setTimeout(()=>{if(this.wanted)this.open(false);},Math.min(5000,1000*2**this.attempt++));
    };
  }
  leave=()=>{
    this.wanted=false;clearInterval(this.timer);clearTimeout(this.retry);
    const socket=this.socket;this.socket=null;socket?.close();this.change(initial());
  };
}
