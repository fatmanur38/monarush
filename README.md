# 🌍 OpenWorld

Start on **Sivas Bulvarı in Kayseri**. Use **Konuma git** to switch to
İstasyon Caddesi, Fuzuli Caddesi or Kocasinan Bulvarı. Choose **← Küre**
to pick a location anywhere on Earth.

The 3D view uses mapped building footprints with illustrated facades and
roofs. In the Kayseri area, ground-level buildings tagged with the common
5 m rendering height are shown at an estimated 13 m. Missing heights are
estimated too. Streets without mapped footprints may have no 3D buildings.

![OpenWorld demo — globe to driving on real streets](assets/demo.gif)

## What it does

1. **Globe** — an interactive 3D Earth (MapLibre globe projection). Drag to spin,
   scroll to zoom, and click any point to drop in. Or hit **Drive from my
   location** to start from where you actually are.
2. **Drill in** — the camera dives down into the real geography of wherever you
   clicked, rendered with stylized 3D buildings from OpenStreetMap.
3. **Drive** — a third-person 3D car you steer with the keyboard, **locked to the
   real road network** (any street, big or small — but no driving through
   buildings), with a procedural manual-gearbox engine sound.

## Controls

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate (revs up to 500 km/h) |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `← →` | Steer |
| 🔊 | Toggle engine sound |
| Harita / Uydu | Switch between the street map and satellite imagery on the globe or while driving |
| 3D Binalar | Show or hide 3D buildings while driving |

Satellite imagery and 3D buildings start enabled. Switching views keeps your
car on the same OpenStreetMap road network. The satellite view uses
[Esri World Imagery](https://www.arcgis.com/home/item.html?id=2a060171c43e44888911e0d89145fd0c)
with OpenFreeMap building shapes. Resolution and coverage vary by location.
Rides starting in Kayseri use satellite tiles up to zoom 18. At the four
presets, these tiles had newer imagery than zoom 19 when tested. The camera
keeps the same zoom, so close-up imagery can look softer.
The street map remains underneath while imagery loads. Check the imagery
provider's [terms of use](https://www.esri.com/en-us/legal/terms/web-site-service)
before deploying this local demo.

## Tech

- **React + Vite + TypeScript**
- **[MapLibre GL JS](https://maplibre.org)** — globe projection + 3D building
  extrusions, all client-side.
- **[OpenFreeMap](https://openfreemap.org)** — free, key-less vector tiles
  (OpenStreetMap data).
- **[three.js](https://threejs.org)** — the car, rendered through a MapLibre
  *custom layer* so it shares the map's WebGL camera and stays locked to
  real-world coordinates while the map draws the world beneath it.
- **Web Audio** — procedural engine sound (no audio files).

### How it works

- **The car on the map** — the car isn't a separate 3D scene floating over the
  map. [`AvatarLayer`](src/lib/avatarLayer.ts) is a MapLibre custom layer: each
  frame it reads the car's live `lng/lat/heading` from the
  [`BikeController`](src/lib/BikeController.ts), builds the mercator model matrix,
  and renders the three.js car into MapLibre's own camera. The controller runs
  the physics loop and drives the camera to follow behind the car.
- **Staying on the road** — [`RoadNetwork`](src/lib/roads.ts) pulls drivable road
  segments straight from the loaded vector tiles (`transportation` layer). Every
  frame a proposed move is only committed if it stays within the nearest road's
  corridor, and the car snaps onto the nearest road when it spawns.
- **Engine sound** — [`engineSound.ts`](src/lib/engineSound.ts) synthesises a
  looped buffer of exhaust firing pulses and revs it by changing playback speed,
  with a manual-gearbox model so the pitch climbs within a gear and dips on each
  upshift.

## Run it

```bash
npm install
npm run dev      # dev server (Vite)
npm run build    # production bundle
```

## Ideas / next steps

- Route the car along the road *graph* (turn-by-turn) rather than a free-drive
  corridor.
- A real recorded engine sample, pitch-shifted by RPM, for extra realism.
- Mini-map, photo mode, day/night lighting.

## Custom car and destination search

The default vehicle is a procedural silver Kia Rio inspired by the supplied
reference photo, with front and rear Turkish plates **06 DHF 54**. This is a
stylized Three.js model, not a scanned or manufacturer CAD model. Open **Garaj**
to rotate and inspect it. Top speed is 500 km/h.

Use **Konuma git** while driving, or the search panel on the globe, to enter a
place/address and press **Ara**. Choose **Buradan sür** to relocate there; this is
instant travel, not turn-by-turn navigation. Coordinates work without a search
service: enter **latitude, longitude**, e.g. `39.9208, 32.8543`. The vehicle snaps
to a nearby drivable road after map tiles load. Search and garage pause driving.

Place search uses the [Photon demo API](https://github.com/komoot/photon#demo-server)
with OpenStreetMap attribution. Only explicit submissions make requests; results
are cached in memory. The public demo is for occasional searches and has no
availability guarantee. For a larger deployment, set `VITE_GEOCODER_URL` to your
own Photon endpoint. Map tiles and online place search require internet access.
