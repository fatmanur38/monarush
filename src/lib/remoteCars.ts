import { availableVehicle } from '../market/vehicles/showroom';
import type { Exhaust } from './exhaust';
import * as THREE from 'three';
import { MercatorCoordinate } from 'maplibre-gl';
import { buildCar, disposeCar } from './car';
import { RemoteMotion } from './remoteMotion';
import type { RoomClient } from './multiplayer';

type RemoteCar = {
  car: ReturnType<typeof buildCar>;
  wheels: THREE.Object3D[];
  motion: RemoteMotion;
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
      const vehicle = availableVehicle(peer.state.vehicle);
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
        item = { car, wheels, motion: new RemoteMotion(), brake };
        this.cars.set(peer.id, item);
        scene.add(car);
      }
      const s = item.motion.read(peer.state, now);
      const coordinate = MercatorCoordinate.fromLngLat([s.lng, s.lat], 0);
      const x = (coordinate.x - origin.x) / scale,
        y = -(coordinate.y - origin.y) / scale;
      const distance = Math.hypot(x, y);
      item.car.visible = distance < 2000;
      if (vehicle === 'linea' && distance < 90)
        exhaust.emit(item.car, coordinate, scale, s.heading, s.speed, now);
      if (peer.state.horn)
        this.hornLevel = Math.max(this.hornLevel, 1 - distance / 65);
      item.car.position.set(x, y, 0);
      item.car.rotation.z = -s.heading;
      for (const w of item.wheels) {
        if (w.position.y > 0) w.rotation.z = -s.wheelAngle;
        w.rotation.x -= (s.speed * dt) / 0.325;
      }
      item.car.updateSignals(peer.state, dt);
      if (item.brake)
        item.brake.emissiveIntensity = peer.state.braking ? 2.8 : 0.35;
    }
    return this.cars.size > 0;
  }
  dispose() {
    for (const item of this.cars.values()) disposeCar(item.car);
    this.cars.clear();
  }
}
