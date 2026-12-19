import { useEffect } from 'react';
import maplibregl from 'maplibre-gl';
import type { RoomClient } from '../lib/multiplayer';

export default function PeerMarkers({map,client}:{map:maplibregl.Map;client:RoomClient}){
  useEffect(()=>{
    const markers=new Map<string,maplibregl.Marker>();
    const refresh=()=>{
      const peers=client.getSnapshot().peers;
      for(const [id,marker] of markers)if(!peers.some(p=>p.id===id)){marker.remove();markers.delete(id);}
      for(const peer of peers){
        let marker=markers.get(peer.id);
        if(!marker){
          const element=document.createElement('div');element.className='peer-marker';element.textContent=peer.name;element.title=`${peer.name} · diğer oyuncu`;
          marker=new maplibregl.Marker({element,anchor:'bottom',offset:[0,-24]}).setLngLat([peer.state.lng,peer.state.lat]).addTo(map);markers.set(peer.id,marker);
        }
        marker.setLngLat([peer.state.lng,peer.state.lat]);
      }
      map.triggerRepaint();
    };
    refresh();const unsubscribe=client.subscribe(refresh);
    return ()=>{unsubscribe();for(const marker of markers.values())marker.remove();};
  },[map,client]);
  return null;
}
