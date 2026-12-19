import { RoomClient } from './multiplayer.ts';

export async function checkRoom() {
  const host = new RoomClient(), guest = new RoomClient();
  const pose = { lng:35.5, lat:38.725, heading:0, speed:0, wheelAngle:0, braking:false };
  host.updateLocal(pose);
  guest.updateLocal(pose);
  let joined = false, moved = false;
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => finish('Sunucu zamanında yanıt vermedi.'), 65000);
    function finish(error?: string) {
      clearTimeout(timeout);
      offHost();
      offGuest();
      guest.leave();
      host.leave();
      if (error) reject(new Error(error));
      else resolve();
    }
    function update() {
      const a = host.getSnapshot(), b = guest.getSnapshot();
      if (a.error || b.error) return finish(a.error || b.error);
      if (a.status === 'online' && !joined) {
        joined = true;
        guest.join('Kontrol B', a.room, 'local');
      }
      if (!a.peers.length || !b.peers.length || a.room !== b.room) return;
      if (!moved) {
        moved = true;
        host.updateLocal({...pose, speed:7});
        guest.updateLocal({...pose, speed:9});
      }
      if (a.peers[0].state.speed === 9 && b.peers[0].state.speed === 7) finish();
    }
    const offHost = host.subscribe(update), offGuest = guest.subscribe(update);
    host.create('Kontrol A', 'local');
  });
}
