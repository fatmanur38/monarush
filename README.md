# MONARUSH

**Every Street Is a Racetrack.** Kayseri sokaklarında arkadaşlarınla yarış. Gizli tuzakların ortak pisti nasıl değiştireceğini keşfet.

Geliştirme planı için [AGENTS.md](AGENTS.md) ve [beş saatlik görev dağılımını](docs/SPRINT.md) oku. Mevcut sürüş ve oda altyapısı OpenWorld üzerinden geliştirildi. Kaynak geçmişini, görsel atıfları ve lisans bilgilerini koru.

## Garaj ve araç kontrolleri

Garajda Kia Rio, Fiat Tipo, Renault Broadway, Renault Clio, Suzuki Carry, 1968 Volkswagen Beetle ve Toyota Corolla E170 ücretsizdir. Tarayıcı ücretsiz seçimini hatırlar. **Garaj** ekranında Sarı Taksi için cüzdan sahipliği doğrulanır. [Garaj kurulumu](docs/VEHICLE-MARKET.md) ve [reklam panoları](docs/BILLBOARD-MARKET.md) ayrı Testnet kontratları kullanır. Linea hareket ederken egzozundan siyah duman çıkar.

- H tuşunu basılı tutarak korna çal. L ile çift selektör yap, tekrarlamak için basılı tut.
- Serbest sürüşte F de selektör yapar. Ekrandaki korna ve selektör düğmeleri dokunmayla çalışır.
- Yarışta F ekipmanı kullanır. Yakındaki oyuncular kornanı duyabilir, farlarını ve seçtiğin aracı görebilir.

### Toyota Corolla E170
[Blender Boy](https://sketchfab.com/Blender_Boy1) tarafından hazırlanan [toyota-corolla-e170-2017](https://sketchfab.com/3d-models/toyota-corolla-e170-2017-d87af59849814c5cb35a0c233f2c2f19) modelinden uyarlanmıştır. Kaynak ve [oyun için düzenlenen model](assets/corolla.glb) [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) lisanslıdır. Geometri sadeleştirildi, eksenler ve ölçek değiştirildi, malzemeler gruplandı ve tekerlekler için ortak bir parça oluşturuldu. Oyun plakayı, ışıkları ve sürücüyü ekler.

Vite, Corolla dosyasını derleme çıktısına ekler. Oyun bu dosyayı ilk kullanımda yükler. Oda sunucusu araç seçimini paylaşır. Yeni aracı herkesin görmesi için istemci ve oda sunucusunu aynı sürümden dağıtın. Linea modelini kullanmak için [yerel kurulum adımlarını](docs/TESTING.md) izleyin.

## Arkadaşlarla yarış

[Bağlantı kontrolü](https://monarush.vercel.app/?check=1) iki geçici istemciyle oda kurulumunu ve karşılıklı hareket iletimini sınar.

İki ila dört oyuncu aynı Node sunucusunu açar. Aynı ağda `npm run dev -- --host 0.0.0.0` ile başlatıp bilgisayarın yerel IP adresini ve Vite portunu kullanabilirsin. İnternet üzerinden tek sunucu örneği, HTTPS ve `/multiplayer` için WebSocket yükseltme desteği gerekir. Üretimde `npm start` varsayılan olarak 3000 portunu kullanır.

1. Herkes adını ve aynı modu seçer. **Hızlı Yarış** sunucuda çalışır. Oda sahibi sekiz karakterli kodu paylaşır.
2. Her oyuncu 200 MKR ile araç yükseltmelerini, ekipmanını, gizli tuzağını ve iki farklı yuvayı seçip hazır olur. Oda sahibi yarışı kilitler. Yerel modda commit ve reveal otomatik yürür.
3. Geri sayımdan sonra W ile hızlan, F ile ekipmanı kullan, 1 ile bomba, 2 ile kalkan, Shift ile nitro kullan. Nitro önce stoktan, sonra 15 enerjiden düşer. Ağ yarışında R kapalıdır. Kapı kaçırırsan gerisine dönüp ileri yönde tekrar geç.
4. Bitişte oda sahibi rövanş açabilir. Bağlantının kopması yarış sırasında DNF sayılır.

**Monad Testnet** için [RaceRoomV2 kurulumunu](docs/MKR-CONTRACTS.md) izle. Doğrulanmış adresi derleme sırasında `VITE_MONAD_CONTRACT`, sunucuda `MONAD_CONTRACT` olarak ayarla. İsteğe bağlı `MONAD_RPC_URL` yalnızca sunucu içindir. Her oyuncu 10143 ağında test MON bakiyesi olan ayrı bir cüzdanla imza verir. Oda sahibi createRound işlemini onaylar. Oyuncular ayrı cihazlarda 20 saniyelik commit ve 10 saniyelik reveal pencerelerinde işlemlerini onaylar. Resolve işlemini bir katılımcı gönderir. Makbuz doğrulaması başarısız olursa aynı aşamada yeniden dene. Yerel Anvil testi gerçek Testnet dağıtımını doğrulamaz.

## Existing OpenWorld driving features

Start on **Sivas Bulvarı in Kayseri**. Use **Konuma git** to switch to
İstasyon Caddesi, Fuzuli Caddesi, Kocasinan Bulvarı or Cumhuriyet Meydanı. Choose **← Küre**
to pick a location anywhere on Earth.

The **Haziran 2026** view adds street-level scenery in central Kayseri.
The car, buildings, tram tracks and lane widths use the same metre scale.
Press **E** to look at the shops or drag to inspect the skyline.

![Sivas Bulvarı, Kayseri](assets/kayseri-sivas.jpg)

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
| `Space` | Handbrake. Turn while carrying speed to slide the rear wheels |
| `R` | Stop and realign with the nearest road |
| `Q` / `E` | Hold to look left / right |
| `C` | Hold to look behind |
| Drag horizontally / vertically | Orbit around the vehicle / change the camera height |
| Wheel / pinch | Change the camera distance |
| `V` / double click | Reset the driving camera |
| Street View | Pause and open a nearby panorama in Google Maps |
| 🔊 | Toggle engine sound |
| Harita / Uydu | Switch between the street map and satellite imagery on the globe or while driving |
| Kayseri’yi gör | Zoom to Kayseri on the globe, then select a starting point |
| Haziran 2026 / Detaylı uydu | Switch between summer imagery and older, higher-resolution aerial imagery in Kayseri |
| 3D Binalar | Show or hide 3D buildings while driving |

Satellite imagery and 3D buildings start enabled. Switching views keeps your
car on the same OpenStreetMap road network.

While parked, drag to inspect the car from any angle. While moving, release
the pointer to return to the chase view. The camera moves independently of
steering. Kayseri buildings in the camera’s path disappear temporarily to
keep the road visible.

### Drifting

Try a wide junction at 45–60 km/h. Keep `W` down, turn with `A` or `D` and
hold `Space` for about half a second. Release the handbrake and ease off
the steering to regain grip. Briefly steer the other way to catch a slide.
The angle beside the speedometer shows how far the car points away from
its direction of travel. The rear tyres leave fading tracks as they slip.

![Rear tyre tracks and drift angle during a turn](assets/kayseri-drift.jpg)

### Street View

The game pauses while the Street View menu is open. Choosing the vehicle
link sends its coordinates and heading to [Google Maps](https://developers.google.com/maps/documentation/urls/get-started#street-view-action)
in a new tab. Coverage varies by street. The Kayseri menu also includes
İstasyon Caddesi and Cumhuriyet Meydanı. Panorama dates are independent
of the satellite layer. Return to the game and press `Esc` or **Sürüşe dön**.

### Cumhuriyet Meydanı

Select **Konuma git → Cumhuriyet Meydanı**, keep **Haziran 2026** and
**3D Binalar** enabled, then select **Meydanı havadan gör**. The car stops
while you browse six views using the arrows. Press **Esc** or **Sürüşe dön**
to return to the car at the same spot.

![Castle gardens, tram line and square](assets/kayseri-meydan-havadan.jpg)

The [20 October 2026 municipal aerial photographs](https://www.kayseri.bel.tr/haberler/baskan-buyukkilicin-vizyonuyla-cumhuriyet-meydaninin-cehresi-degisiyor3312633126)
guide the three circular planting beds, paving, tram lawn, memorial and flag
placement. The [4 December 2026 opening photographs](https://www.kayseri.bel.tr/haberler/baskan-buyukkilictan-yeralti-carsisina-engelsiz-ulasim-hamlesi333313333133331)
guide the lift enclosure. The underlying satellite mosaic retains its June date.
The [castle museum](https://www.kayseri.bel.tr/kesfet-listeleme/ic-kale-arkeoloji-muzesi)
and [Sahabiye Medresesi](https://www.kayseri.bel.tr/kesfet-listeleme/sahabiye-medresesi-ve-cesmesi)
pages provide additional architectural references. The photos are not bundled.

The [square extract](src/lib/meydan.json) includes the castle perimeter,
museum inner rings, madrasa courtyard, mosque outline, memorial, plane tree
and tram platforms. Building profiles, garden details, lift position,
street furniture and finishes are approximate. The tram and pedestrians are
static scenery. The tour shows exteriors only.

To regenerate the extract, save [the OpenStreetMap bounding box](https://api.openstreetmap.org/api/0.6/map.json?bbox=35.4855,38.7200,35.4904,38.7239)
as `square.json` and run `node scripts/meydan.mjs square.json`. The derived
database is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Run `npm test` after refreshing. Changes to the order of the perimeter points
may require updating wall sections in `src/lib/landmarks.ts`.

### Central Kayseri

The detailed area spans 35.475–35.518° E and 38.717–38.739° N, about 9 km².
The [district extract](public/kayseri-centre.json) contains 5,027 building
outlines and 1,604 ways including roads, paths and tram lines. The driving
controller and renderer share this road geometry. Road widths are estimates
based on lane counts and road type. Outside the area the game uses
OpenFreeMap tiles.

Only 69 buildings in this extract have a floor count and 9 have an explicit
height. The game prefers recorded heights, then floor counts, and estimates
the rest from use, area and proximity to main roads. Roof colours sample the
June image. Each 10 m pixel can include trees or neighbouring buildings.
Facade details, shop placement, street furniture, extra trees, parked cars
and lane markings are illustrative. Parked vehicles are scenery. Underpasses
and crossings share a flat driving surface.

![View towards the clock tower from Sivas Bulvarı](assets/kayseri-meydan.jpg)

The [municipal inventory of the clock tower](https://www.kayseri.bel.tr/kesfet-listeleme/saat-kulesi)
provides its 15 m height and reference photographs. The street design draws on
[Kayseri Ansiklopedisi](https://www.kayseri.bel.tr/uploads/pdf/kayseri-ansiklopedisi-cilt6.pdf#page=27)
and [street photography from Arkitera](https://www.arkitera.com/gorus/tarihsel-surekliligin-dayanilmaz-hafifligi/).
The mountain profile represents one viewpoint in central Kayseri, sampled
every quarter degree out to 40 km. It turns with the camera.

#### Data credits and regeneration

The district database, dated 17 December 2026, is © [OpenStreetMap
contributors](https://www.openstreetmap.org/copyright) and distributed under
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Export the following
two Overpass QL queries separately as raw JSON and run
`node scripts/kayseri.mjs streets.json greenery.json` from the repository root.
New exports may change the counts.

```overpass
[out:json][timeout:35][bbox:38.717,35.475,38.739,35.518];
(way[highway];way[railway];node[highway];node[railway];way[building];);
out geom;
```

```overpass
[out:json][timeout:35][bbox:38.717,35.475,38.739,35.518];
(way[leisure];way[landuse~"grass|forest|recreation_ground|meadow|village_green"];
 way[natural];node[natural=tree];node[shop][name];node[amenity][name];);
out geom;
```

Terrain data © [Mapzen and its sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md),
including SRTM (NASA/USGS) and EU-DEM (European Union, Copernicus).
To regenerate `src/lib/horizon.json`, download the Terrarium tiles from
`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{x}/{y}.png`
for x = 611–614 and y = 391–393 into a folder as `{x}-{y}.png`.
Install NumPy and rasterio, then run `python3 scripts/horizon.py path/to/folder`.

### Kayseri imagery

**Haziran 2026** is the default satellite layer around Kayseri city centre
(35.32–35.65° E, 38.62–38.83° N, zoom 11 and above). The bundled snapshot
was captured on 28 June 2026. One pixel spans 10 m, so
the game draws roads over the image at street level. The lane
markings and widths are illustrative. This snapshot needs a new mosaic to
update the capture dates.

Contains modified Copernicus Sentinel data (2026).
[Sentinel-2](https://dataspace.copernicus.eu/data-collections/copernicus-sentinel-missions/sentinel-2)
The Level-2A true-colour layers from
[36SYH](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_36SYH_20260628_1_L2A)
and [36SYJ](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_36SYJ_20260628_1_L2A)
were reprojected to EPSG:3857 and combined in that order. The scene
classification layers showed no snow or ice pixels in the selected area.

**Detaylı uydu** and locations outside this area use
[Esri World Imagery](https://www.arcgis.com/home/item.html?id=2a060171c43e44888911e0d89145fd0c)
with OpenFreeMap building shapes. Resolution and coverage vary by location.
The detailed mode in Kayseri uses satellite tiles up to zoom 18. At the original four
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
  [driving physics](src/lib/drivePhysics.ts) at 120 Hz and blends the chase
  camera toward the car's direction of travel. Speed-dependent steering and
  rear grip control the slip angle. The model draws on the distinction between
  longitudinal and lateral forces in [Car Physics for Games](https://rsms.me/etc/car-physics/).
- **Staying on the road** — [`RoadNetwork`](src/lib/roads.ts) uses the local street
  extract in central Kayseri and the vector tile `transportation` layer elsewhere. The
  car snaps to the nearest road on spawn. At the edge of the combined road
  corridors, glancing hits let it keep moving along the kerb.
- **Engine sound** — [`engineSound.ts`](src/lib/engineSound.ts) synthesises a
  looped buffer of exhaust firing pulses and revs it by changing playback speed,
  with a manual-gearbox model so the pitch climbs within a gear and dips on each
  upshift.

## Run it

```bash
npm ci
npm --prefix contracts ci
npm run dev      # dev server (Vite)
npm test         # camera, driving and road tests (Node 22.13+)
npm run build    # production bundle
```

## Ideas / next steps

- Route the car along the road *graph* (turn-by-turn) rather than a free-drive
  corridor.
- A real recorded engine sample, pitch-shifted by RPM, for extra realism.
- Mini-map, photo mode, day/night lighting.

## Custom car and destination search

![Kia Rio and the surrounding shops](assets/kayseri-side.jpg)

The game and **Garaj** share a silver Kia Rio sedan built in Three.js.
The front and rear references guide the grille, lamps, four rear parking
sensors and **06 DHF 54** plate frames. Side contours, wheels and cabin
dimensions are approximations from the available views. The model generates
its materials and textures locally. The original photos are not bundled.
Open **Garaj** to rotate and inspect the car. Top speed is 500 km/h.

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

## Two-player rooms

Follow the [Vercel and Render deployment guide](docs/DEPLOYMENT.md).
Use the free Node web service on `feat/integration` for race and free-drive rooms.

Open **Birlikte sür**, enter a player name and choose **Oda oluştur**. Share the
invite link, or send the eight-character room code. The second player enters a
name and chooses **Odaya katıl**; they spawn a few metres behind the first player.
Each player sees the other Rio, name marker, steering, wheel motion and brake
lights. **Yanına git** reunites players who have travelled apart. Rooms accept two
players and are isolated from each other. Cars do not collide with each other.
Opening the room panel stops your own car. A connection drop removes remote
cars and starts reconnection; empty rooms expire after about one minute. Server
restarts clear rooms, so create a new room after a deployment or restart.

The client sends poses at 10 Hz via `VITE_MULTIPLAYER_URL` or the same-origin WebSocket (`/multiplayer`).
`server/rooms.mjs` validates and relays them. Remote cars smooth their movement
between packets. There is no third-party multiplayer account, database or API
key. Room state is in server memory; run **one server instance**. Horizontal
scaling would require shared room state and a pub/sub adapter.

Use Node 22.13+ (`nvm use` selects the version in `.nvmrc`).

```bash
npm ci
npm --prefix contracts ci
npm run dev             # Vite also runs the room server
npm test                # physics, camera, local map and multiplayer tests
npm run build
npm start               # production game + WebSocket server, port 3000 or PORT
```

For friends on different networks, deploy the built game and Node server to a
public HTTPS **web service**. A static-only deployment cannot run this room
server. `render.yaml` is a ready-to-deploy Render web-service configuration;
connect this private repository to Render, then create a Blueprint from it.
Render must be allowed to read the repository. Its WebSocket support is described
at https://render.com/docs/websocket. The free plan may sleep; the first load may
need time to wake up. Both players must use the same deployed URL. The browser
uses secure `wss://` automatically on HTTPS. Publishing a build alone does not
make a local `localhost` invite reachable over the internet.
