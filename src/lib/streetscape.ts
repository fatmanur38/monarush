import { landmarks } from './landmarks';
import { square } from './meydan';
import { replacedBlock } from './squareGeometry';
import { squareMaterials } from './squareMaterials';
import { skyline } from './skyline';
import * as THREE from 'three';
import type { Map as MlMap } from 'maplibre-gl';
import { buildBlock } from './blocks';
import { boulevard } from './boulevard';
import { cityCells } from './cityCells';
import { closest, localXY, roadSegments, type District, type Segment, type XY } from './district';
import { scenePixels } from './kayseriScene';
import { KAYSERI_IMAGE } from './kayseriImagery';
import { WALLS } from './buildings';
import { StreetMesh } from './streetMesh';
import { leaves, SHOP_TYPES, signAtlas, streetMaterials } from './streetMaterials';

function disposeGroup(group: THREE.Group) {
  group.traverse((m) => {
    if (m instanceof THREE.Mesh) m.geometry.dispose();
  });
  group.clear();
}

// Intersect the camera-to-car segment with footprint edges in local metres.
function between(ring: XY[], x: number, y: number, dx: number, dy: number) {
  return ring.some(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length];
    const cross = dx * (d - b) - dy * (c - a);
    if (Math.abs(cross) < 1e-7) return false;
    const t = ((a - x) * (d - b) - (b - y) * (c - a)) / cross;
    const u = ((a - x) * dy - (b - y) * dx) / cross;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  });
}

interface Section {
  center: XY;
  city: THREE.Group;
  ground: THREE.Group;
  props: THREE.Group;
  nearby: { mesh: THREE.Group; ring: XY[] }[];
  solids: XY[][];
}

export class Streetscape {
  private materials: Record<string, THREE.MeshBasicMaterial>;
  private roads: Segment[];
  private data: District;
  private centreData: District;
  private version = 0;
  private pixels?: ImageData;
  private scene = new THREE.Scene();
  private horizon = skyline();
  private current?: Section;
  private centre?: { city: THREE.Group; props: THREE.Group; ground: THREE.Group; solids: XY[][] };
  private onSolids: (rings: XY[][]) => void;
  private published: unknown[] = [];
  // The square is fixed. Cache its geometry separately from the moving neighbourhood.
  private renderSquare(x: number, y: number, cityVisible: boolean, groundVisible: boolean) {
    const near = Math.hypot(x + 1050, y + 322) < 525;
    if (near && !this.centre) {
      const city = new StreetMesh(),
        props = new StreetMesh(),
        ground = new StreetMesh();
      Object.assign(this.materials, squareMaterials());
      landmarks(city, ground);
      square(props, ground, this.data.parks);
      this.centre = {
        city: city.build(this.materials),
        props: props.build(this.materials),
        ground: ground.build(this.materials),
        solids: [...city.solids, ...props.solids],
      };
      this.scene.add(this.centre.city, this.centre.props, this.centre.ground);
    }
    if (!this.centre) return;
    this.centre.city.visible = near && cityVisible;
    this.centre.props.visible = this.centre.ground.visible = near && groundVisible;
  }
  // Only what is on screen can be hit.
  private publishSolids() {
    const shown = [this.current?.props.visible && this.current.solids, this.centre?.props.visible && this.centre.solids];
    if (shown.every((s, i) => s === this.published[i])) return;
    this.published = shown;
    this.onSolids(shown.flatMap((s) => s || []));
  }
  private pending?: Generator<void, Section>;
  private dirty = false;
  private removed = false;

  constructor(data: District, map: MlMap, onSolids: (rings: XY[][]) => void) {
    this.onSolids = onSolids;
    this.data = this.centreData = data;
    this.roads = roadSegments(data);
    this.materials = {
      ...streetMaterials(),
      leaves: leaves(),
      signs: signAtlas([
        ...SHOP_TYPES,
        ...data.places.map(([name]) => name.toLocaleUpperCase('tr-TR')),
        ...data.stops.filter(([kind]) => kind === 'tram_stop').map(([, name]) => name.toLocaleUpperCase('tr-TR')),
      ]),
      shade: new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.31,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexColors: true,
      }),
    };
    this.materials.buildingShade = this.materials.shade.clone();
    this.scene.fog = new THREE.Fog(0xc3d4de, 55, 315);
    this.scene.add(this.horizon);
    scenePixels()
      .then((image) => {
        if (this.removed) return;
        this.pixels = image;
        this.dirty = true;
        map.triggerRepaint();
      })
      .catch(() => {
        /* Neutral roof finish until imagery becomes available. */
      });
  }

  /** Join the centre and the loaded cells. Their shops have no signs of their own. */
  private join() {
    this.version = cityCells.version;
    const parts = [this.centreData, ...cityCells.parts.map((c) => c.data)];
    this.data = {
      ...this.centreData,
      buildings: parts.flatMap((d) => d.buildings),
      streets: parts.flatMap((d) => d.streets),
      stops: parts.flatMap((d) => d.stops),
      parks: parts.flatMap((d) => d.parks),
      trees: parts.flatMap((d) => d.trees),
    };
    this.roads = [...roadSegments(this.centreData), ...cityCells.parts.flatMap((c) => c.segments)];
    this.dirty = true;
  }

  // Keep drawing the last complete neighbourhood during generation.
  private *build(x: number, y: number): Generator<void, Section> {
    const { data } = this;
    const roads = this.roads.filter((s) => closest(x, y, s.a, s.b) < 310);
    const ground = new StreetMesh(),
      city = new StreetMesh(),
      props = new StreetMesh();
    const nearby: Section['nearby'] = [];
    const pixels = this.pixels;
    yield* boulevard(data, roads, [x, y], ground, props);
    yield;
    const scenery = props.build(this.materials);
    yield;
    let count = 0;
    for (const block of data.buildings) {
      const ring = block[3];
      const distance = Math.hypot(ring[0][0] - x, ring[0][1] - y);
      if (distance > 315 || replacedBlock(ring)) continue;
      const local = distance < 112;
      const geom = local ? new StreetMesh() : city;
      buildBlock(geom, ground, data, roads, block, distance, pixels);
      if (local) nearby.push({ mesh: geom.build(this.materials), ring });
      if (++count % 10 === 0) yield;
    }
    const buildings = city.build(this.materials);
    for (const n of nearby) buildings.add(n.mesh);
    yield;
    return { center: [x, y], ground: ground.build(this.materials), city: buildings, props: scenery, nearby, solids: props.solids };
  }

  private release() {
    if (!this.current) return;
    for (const group of [this.current.city, this.current.props, this.current.ground]) {
      this.scene.remove(group);
      disposeGroup(group);
    }
    this.current = undefined;
  }

  render(map: MlMap, renderer: THREE.WebGLRenderer, camera: THREE.Camera, lng: number, lat: number) {
    const [x, y] = localXY(lng, lat);
    cityCells.update(x, y);
    if (this.version !== cityCells.version) this.join();
    const dist = this.current ? Math.hypot(x - this.current.center[0], y - this.current.center[1]) : Infinity;
    if (!this.pending && (this.dirty || dist > 44)) {
      this.dirty = false;
      this.pending = this.build(x, y);
    }
    if (this.pending) {
      const deadline = performance.now() + 4;
      do {
        const result = this.pending.next();
        if (result.done) {
          this.release();
          this.current = result.value;
          this.scene.add(this.current.ground, this.current.city, this.current.props);
          this.pending = undefined;
          break;
        }
      } while (dist > 92 || performance.now() < deadline);
      if (this.pending || this.dirty) map.triggerRepaint();
    }
    if (!this.current) return;
    const { ground, props, city, nearby } = this.current;
    this.scene.position.set(-x, -y, 0);
    this.horizon.position.copy(camera.position).sub(this.scene.position);
    ground.visible =
      cityCells.covers(lng, lat) &&
      !!map.getLayer(KAYSERI_IMAGE) &&
      map.getLayoutProperty(KAYSERI_IMAGE, 'visibility') !== 'none';
    props.visible = ground.visible;
    city.visible = map.getLayoutProperty(WALLS, 'visibility') !== 'none';
    this.materials.buildingShade.visible = city.visible;
    for (const { mesh, ring } of nearby) mesh.visible = !between(ring, x, y, camera.position.x, camera.position.y);
    this.renderSquare(x, y, city.visible, ground.visible);
    this.publishSolids();
    // The aerial tour climbs above the driving fog. Keep haze on the far side
    // of the frame and preserve contrast on objects below the camera.
    const fog = this.scene.fog as THREE.Fog;
    fog.near = Math.max(55, camera.position.z * 1.55);
    fog.far = fog.near + 260;
    renderer.render(this.scene, camera);
  }

  dispose() {
    this.removed = true;
    if (this.centre) for (const group of [this.centre.city, this.centre.props, this.centre.ground]) disposeGroup(group);
    this.onSolids([]);
    this.pending = undefined;
    this.horizon.geometry.dispose();
    this.horizon.material.dispose();
    this.release();
    for (const m of Object.values(this.materials)) {
      m.map?.dispose();
      m.dispose();
    }
  }
}
