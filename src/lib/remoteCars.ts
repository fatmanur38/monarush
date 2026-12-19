import type { Exhaust } from './exhaust';
import * as THREE from 'three';
import { MercatorCoordinate } from 'maplibre-gl';
import { buildCar, disposeCar } from './car';
import type { RoomClient, PlayerState } from './multiplayer';

type RemoteCar = {
  car: ReturnType<typeof buildCar>;
  wheels: THREE.Object3D[];
  state: PlayerState;
  brake?: THREE.MeshStandardMaterial;
};
export class RemoteCars {
  hornLevel = 0;
  private cars = new Map<string, RemoteCar>();
  constructor(privateClient: RoomClient) {
    this.client = privateClient;
  }
  private client: RoomClient;
  update(
    scene: THREE.Scene,
    origin: MercatorCoordinate,
    scale: number,
    dt: number,
    exhaust: Exhaust,
    now: number,
  ) {
    this.hornLevel = 0;
    const peers = this.client.getSnapshot().peers;
    for (const [id, item] of this.cars) {
      if (!peers.some((p) => p.id === id)) {
        scene.remove(item.car);
        disposeCar(item.car);
        this.cars.delete(id);
      }
    }
    for (const peer of peers) {
      let item = this.cars.get(peer.id);
      const vehicle = peer.state.vehicle === 'linea' ? 'linea' : 'rio';
      if (item && item.car.vehicle !== vehicle) {
        scene.remove(item.car);
        disposeCar(item.car);
        item = undefined;
      }
      if (!item) {
        const car = buildCar(vehicle);
        car.name = `remote-player:${peer.id}`;
        const wheels: THREE.Object3D[] = [];
        let brake: THREE.MeshStandardMaterial | undefined;
        car.traverse((o) => {
          if (o.name === 'wheel') {
            o.rotation.order = 'ZXY';
            wheels.push(o);
          }
          if (o.name === 'brake-light' && o instanceof THREE.Mesh)
            brake = o.material;
        });
        item = { car, wheels, state: { ...peer.state }, brake };
        this.cars.set(peer.id, item);
        scene.add(car);
      }
      const target = peer.state,
        s = item.state;
      const jump = Math.hypot(target.lng - s.lng, target.lat - s.lat) > 0.001;
      const t = jump ? 1 : 1 - Math.exp(-14 * dt);
      s.lng += (target.lng - s.lng) * t;
      s.lat += (target.lat - s.lat) * t;
      const angle = target.heading - s.heading;
      s.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * t;
      const coordinate = MercatorCoordinate.fromLngLat([s.lng, s.lat], 0);
      const x = (coordinate.x - origin.x) / scale,
        y = -(coordinate.y - origin.y) / scale;
      const distance = Math.hypot(x, y);
      item.car.visible = distance < 2000;
      if (vehicle === 'linea' && distance < 90)
        exhaust.emit(item.car, coordinate, scale, s.heading, target.speed, now);
      if (target.horn)
        this.hornLevel = Math.max(this.hornLevel, 1 - distance / 65);
      item.car.position.set(x, y, 0);
      item.car.rotation.z = -s.heading;
      for (const w of item.wheels) {
        if (w.position.y > 0) w.rotation.z = -target.wheelAngle;
        w.rotation.x -= (target.speed * dt) / 0.325;
      }
      item.car.updateSignals(target, dt);
      if (item.brake)
        item.brake.emissiveIntensity = target.braking ? 2.8 : 0.35;
    }
    return this.cars.size > 0;
  }
  dispose() {
    for (const item of this.cars.values()) disposeCar(item.car);
    this.cars.clear();
  }
}
