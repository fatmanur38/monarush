import { register } from '../race/effects/feed';
import { Exhaust } from './exhaust';
import * as THREE from 'three';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MlMap,
} from 'maplibre-gl';
import { buildCar, disposeCar } from './car';
import { carLighting } from './carFinish';
import type { BikeController } from './BikeController';
import { driftAngle } from './drivePhysics';
import { TyreTracks } from './tyreTracks';

import { Streetscape } from './streetscape';
import type { District } from './district';
import type { RoomClient } from './multiplayer';
import { RemoteCars } from './remoteCars';

/**
 * A MapLibre custom layer that renders the car into the map's own
 * WebGL camera, so the avatar stays locked to real-world coordinates while the
 * map draws the streets and 3D buildings beneath it.
 *
 * The model is built Z-up (matching mercator world space), so no axis swap is
 * needed — only a north/south flip baked into the scale, plus a steering
 * rotation about the vertical (Z) axis.
 */
export class AvatarLayer implements CustomLayerInterface {
  id = 'cyclist-avatar';
  type = 'custom' as const;
  renderingMode = '3d' as const;

  private unregister?: () => void;
  private map!: MlMap;
  private district?: District;
  private streets?: Streetscape;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera = new THREE.Camera();
  private car!: ReturnType<typeof buildCar>;
  private wheels: THREE.Object3D[] = [];
  private brakeLight?: THREE.MeshStandardMaterial;
  private exhaust = new Exhaust();
  private tracks = new TyreTracks();
  private controller: BikeController;
  private lastFrame = 0;
  private remotes?: RemoteCars;
  private room?: RoomClient;
  private unsubscribe?: () => void;

  constructor(
    controller: BikeController,
    district?: District,
    room?: RoomClient,
  ) {
    this.district = district;
    this.controller = controller;
    this.room = room;
    if (room) {
      this.remotes = new RemoteCars(room, controller.contacts);
      controller.contacts.send = room.sendBump;
      const stop = room.subscribe(() => this.map?.triggerRepaint());
      const stopBumps = room.listenBump((bump) => controller.receiveBump(bump));
      this.unsubscribe = () => {
        stop();
        stopBumps();
        controller.contacts.send = undefined;
      };
    }
  }

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;

    this.scene = new THREE.Scene();
    if (this.district) this.streets = new Streetscape(this.district, map, (rings) => this.controller.obstacles.setProps(rings));

    carLighting(this.scene);

    this.installCar();
    this.unregister = register(map, {
      driver: this.controller.state,
      room: this.room,
      vehicle: () => this.car.vehicle,
      offset: 0,
    });
    this.scene.add(this.tracks.mesh, this.exhaust.mesh);

    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
    });
    this.renderer.autoClear = false;
    // Without this the first sight of a full grid compiles every car at once
    // and freezes the start.
    if (this.remotes)
      this.remotes.onLoad = (car) => {
        this.renderer.compile(car, this.camera, this.scene);
        car.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          for (const material of [node.material].flat())
            for (const value of Object.values(material))
              if (value instanceof THREE.Texture) this.renderer.initTexture(value);
        });
        this.renderer.resetState();
        map.triggerRepaint();
      };
  }

  private installCar() {
    if (this.car) {
      this.scene.remove(this.car);
      disposeCar(this.car);
      this.wheels = [];
      this.brakeLight = undefined;
    }
    this.car = buildCar(this.room?.getVehicle(), () => this.map.triggerRepaint());
    this.car.traverse((o) => {
      if (o.name === 'wheel') {
        o.rotation.order = 'ZXY';
        this.wheels.push(o);
      }
      if (o.name === 'brake-light' && o instanceof THREE.Mesh)
        this.brakeLight = o.material;
    });
    this.scene.add(this.car);
  }

  render(
    _gl: WebGLRenderingContext | WebGL2RenderingContext,
    args: CustomRenderMethodInput,
  ) {
    if (this.room && this.car.vehicle !== this.room.getVehicle())
      this.installCar();
    const s = this.controller.state;

    // Place + steer the car at its live position.
    const mc = MercatorCoordinate.fromLngLat([s.lng, s.lat], 0);
    const scale = mc.meterInMercatorCoordinateUnits();

    // Heading is clockwise from north; rotate the (north-facing) model to match.
    this.car.rotation.z = -s.heading;

    // Roll the wheels about their axle (X) for a sense of motion.
    const now = performance.now();
    const dt = this.lastFrame
      ? Math.min((now - this.lastFrame) / 1000, 0.05)
      : 0;
    this.lastFrame = now;
    this.tracks.update(mc, scale, s.heading, driftAngle(s) > 0, now);
    for (const w of this.wheels) {
      const front = w.position.y > 0;
      if (front) w.rotation.z = -s.wheelAngle;
      w.rotation.x -= (s.speed * dt * (front ? 1 : 1 - s.rearLock)) / 0.325;
    }
    if (this.brakeLight)
      this.brakeLight.emissiveIntensity = s.braking ? 2.8 : 0.35;

    const model = new THREE.Matrix4()
      .makeTranslation(mc.x, mc.y, mc.z)
      .scale(new THREE.Vector3(scale, -scale, scale));

    const mvp = new THREE.Matrix4().fromArray(
      Array.from(args.defaultProjectionData.mainMatrix),
    );
    const clip = mvp.multiply(model);
    // MapLibre provides a combined projection. Recover its eye in local
    // coordinates so the metal and windows reflect the correct viewing angle.
    const eye = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(
      clip.clone().invert(),
    );
    this.camera.position.set(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w);
    this.camera.up.set(0, 0, 1);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camera.projectionMatrix.multiplyMatrices(
      clip,
      this.camera.matrixWorld,
    );
    this.camera.projectionMatrixInverse
      .copy(this.camera.projectionMatrix)
      .invert();

    const active = this.car.updateSignals(s, dt);
    if (this.car.vehicle === 'linea')
      this.exhaust.emit(this.car, mc, scale, s.heading, s.speed, now);
    const hasPeers = this.remotes?.update(
      this.scene,
      mc,
      scale,
      dt,
      this.exhaust,
      now,
      s.heading,
    );
    this.exhaust.update(mc, scale, now);
    this.controller.nearbyHorn(this.remotes?.hornLevel ?? 0);
    this.renderer.resetState();
    // A tall facade between the chase camera and the car can hide the player.
    // The avatar is the final layer, so keep depth testing local to its mesh.
    this.renderer.clearDepth();
    if (this.streets) {
      this.streets.render(this.map, this.renderer, this.camera, s.lng, s.lat);
      this.renderer.clearDepth();
    }
    this.renderer.render(this.scene, this.camera);
    if (
      active ||
      this.exhaust.mesh.visible ||
      s.speed ||
      this.tracks.mesh.visible ||
      hasPeers
    )
      this.map.triggerRepaint();
  }

  onRemove() {
    this.unregister?.();
    this.unsubscribe?.();
    this.remotes?.dispose();
    this.streets?.dispose();
    disposeCar(this.car);
    this.scene.environment?.dispose();
    this.exhaust.dispose();
    this.tracks.mesh.geometry.dispose();
    this.tracks.mesh.material.dispose();
    this.wheels = [];
    this.renderer.dispose();
  }
}
