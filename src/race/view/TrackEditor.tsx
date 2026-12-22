import { useEffect, useMemo, useRef, useState } from 'react';
import { dimensions, loadDistrict, type District, type XY } from '../../lib/district';
import { limits } from '../../../server/route.mjs';
import { RoadGraph } from '../roadGraph';
import { kilometres, type SavedTrack } from '../savedTrack';
import { customCourse, standard } from '../track';
import { Icon } from '../ui/Graphics';
import './trackEditor.css';

const MAX_TAPS = 12;

/** The outline of a track, north up. */
export function TrackShape({ path }: { path: XY[] }) {
  const xs = path.map((p) => p[0]),
    ys = path.map((p) => p[1]);
  const west = Math.min(...xs),
    north = Math.max(...ys);
  const size = Math.max(Math.max(...xs) - west, north - Math.min(...ys), 1);
  const at = ([x, y]: XY) => [
    4 + (40 * (x - west + (size - (Math.max(...xs) - west)) / 2)) / size,
    4 + (40 * (north - y + (size - (north - Math.min(...ys))) / 2)) / size,
  ];
  const [sx, sy] = at(path[0]),
    [fx, fy] = at(path.at(-1)!);
  return (
    <svg className="trackShape" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <polyline points={path.map((p) => at(p).join()).join(' ')} />
      <circle cx={sx} cy={sy} r="3.4" className="from" />
      <circle cx={fx} cy={fy} r="3.4" className="to" />
    </svg>
  );
}

function lengthOf(path: XY[]) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return sum;
}

/** City drawing in metres, north up, grouped so a frame needs few calls. */
function draw(data: District) {
  const buildings = new Path2D(),
    parks = new Path2D();
  const ring = (path: Path2D, points: XY[]) => {
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  };
  for (const [, , , r] of data.buildings) ring(buildings, r);
  for (const r of data.parks) ring(parks, r);
  const roads = new Map<string, { path: Path2D; width: number; main: boolean }>();
  const labels = new Map<string, { name: string; at: XY; angle: number; len: number; main: boolean }>();
  for (const street of data.streets) {
    const [kind, name, , , tunnel, line] = street;
    const { width, main, foot, track } = dimensions(street);
    if (foot || track || tunnel || kind === 'service') continue;
    const key = main + '|' + Math.round(width);
    let group = roads.get(key);
    if (!group) roads.set(key, (group = { path: new Path2D(), width, main }));
    line.forEach(([x, y], i) => (i ? group.path.lineTo(x, y) : group.path.moveTo(x, y)));
    if (!name) continue;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len <= (labels.get(name)?.len ?? 0)) continue;
      let angle = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.cos(angle) < 0) angle += Math.PI;
      labels.set(name, { name, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], angle, len, main });
    }
  }
  return {
    buildings,
    parks,
    roads: [...roads.values()].sort((a, b) => Number(a.main) - Number(b.main)),
    labels: [...labels.values()].sort((a, b) => Number(b.main) - Number(a.main) || b.len - a.len),
    places: data.places,
  };
}

export function TrackEditor({
  initial,
  onUse,
  onClose,
}: {
  initial?: SavedTrack;
  /** Undefined selects the standard track. */
  onUse: (track?: SavedTrack) => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<District | null>();
  const [taps, setTaps] = useState<XY[]>(initial?.taps ?? []);
  const [missed, setMissed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, y: 0, zoom: 0 });
  const paint = useRef<() => void>(undefined);

  useEffect(() => {
    let live = true;
    void loadDistrict().then((d) => live && setData(d ?? null));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const graph = useMemo(() => (data ? new RoadGraph(data) : undefined), [data]);
  const city = useMemo(() => (data ? draw(data) : undefined), [data]);
  const route = useMemo(() => (graph && taps.length ? graph.route(taps) : undefined), [graph, taps]);
  const course = useMemo(
    () =>
      graph && route && route.path.length > 1
        ? customCourse({ path: route.path, name: graph.name(route.path) })
        : undefined,
    [graph, route],
  );
  const length = course?.length ?? (route ? lengthOf(route.path) : 0);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !city) return;
    const c = el.getContext('2d')!;
    let frame = 0;
    const fit = () => {
      const v = view.current;
      if (v.zoom || !el.clientWidth) return;
      const all = route?.path.length ? route.path : standard.path.slice(0, 14);
      const xs = all.map((p) => p[0]),
        ys = all.map((p) => p[1]);
      v.x = (Math.min(...xs) + Math.max(...xs)) / 2;
      v.y = (Math.min(...ys) + Math.max(...ys)) / 2;
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 700);
      v.zoom = Math.min(el.clientWidth, el.clientHeight) / (span * 1.35);
    };
    const render = () => {
      frame = 0;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const w = el.clientWidth,
        h = el.clientHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      fit();
      const { x, y, zoom } = view.current;
      const screen = ([px, py]: XY): XY => [w / 2 + (px - x) * zoom, h / 2 - (py - y) * zoom];
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.fillStyle = '#17132b';
      c.fillRect(0, 0, w, h);
      const k = ratio * zoom;
      c.setTransform(k, 0, 0, -k, ratio * (w / 2 - x * zoom), ratio * (h / 2 + y * zoom));
      c.lineCap = c.lineJoin = 'round';
      c.fillStyle = '#1d3a35';
      c.fill(city.parks);
      if (zoom > 0.22) {
        c.fillStyle = '#29234a';
        c.fill(city.buildings);
      }
      for (const { path, width, main } of city.roads) {
        c.strokeStyle = main ? '#8f86c9' : '#5a5387';
        c.lineWidth = Math.max(width, (main ? 2.6 : 1.2) / zoom);
        c.stroke(path);
      }
      // Outside this frame the city has no detailed scenery to race through.
      c.strokeStyle = '#ff475f';
      c.lineWidth = 2 / zoom;
      c.setLineDash([10 / zoom, 8 / zoom]);
      c.strokeRect(limits.west, limits.south, limits.east - limits.west, limits.north - limits.south);
      c.setLineDash([]);
      if (route && route.path.length > 1) {
        const line = new Path2D();
        route.path.forEach(([px, py], i) => (i ? line.lineTo(px, py) : line.moveTo(px, py)));
        c.strokeStyle = '#100d20';
        c.lineWidth = 10 / zoom;
        c.stroke(line);
        c.strokeStyle = '#35e7ff';
        c.lineWidth = 5.5 / zoom;
        c.stroke(line);
      }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.strokeStyle = '#100d20';
      c.lineWidth = 3.5;
      const taken: XY[] = [];
      const label = (name: string, at: XY, angle: number, color: string, size: number) => {
        const [sx, sy] = screen(at);
        if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) return;
        if (taken.some(([a, b]) => Math.abs(a - sx) < 95 && Math.abs(b - sy) < 26)) return;
        taken.push([sx, sy]);
        c.save();
        c.translate(sx, sy);
        c.rotate(angle);
        c.font = `700 ${size}px system-ui, sans-serif`;
        c.fillStyle = color;
        c.strokeText(name, 0, 0);
        c.fillText(name, 0, 0);
        c.restore();
      };
      for (const s of city.labels) {
        if (!s.main && zoom < 0.7) break;
        if (s.len * zoom > 34) label(s.name, s.at, s.angle, s.main ? '#f7f5ff' : '#beb9d8', s.main ? 12 : 11);
      }
      if (zoom > 0.42) for (const [name, at] of city.places) label(name, at, 0, '#ffd447', 11);
      if (route && course)
        for (const g of course.gates.slice(1, -1)) {
          const [sx, sy] = screen([g.x, g.y]);
          c.fillStyle = '#836ef9';
          c.beginPath();
          c.arc(sx, sy, 3.6, 0, 7);
          c.fill();
        }
      route?.stops.forEach((p, i, all) => {
        const [sx, sy] = screen(p);
        const last = i > 0 && i === all.length - 1;
        c.beginPath();
        c.arc(sx, sy, i === 0 || last ? 13 : 9, 0, 7);
        c.fillStyle = i === 0 ? '#40e59b' : last ? '#ffd447' : '#f7f5ff';
        c.fill();
        c.stroke();
        c.fillStyle = '#100d20';
        c.font = '900 12px system-ui, sans-serif';
        c.fillText(i === 0 ? 'B' : last ? 'F' : String(i), sx, sy + 0.5);
      });
    };
    const queue = () => {
      frame ||= requestAnimationFrame(render);
    };
    paint.current = queue;
    queue();
    const resize = new ResizeObserver(queue);
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      paint.current = undefined;
    };
  }, [city, route, course]);

  /** Zoom by a factor, keeping the given screen place still. */
  function zoomBy(factor: number, sx?: number, sy?: number) {
    const el = canvas.current!;
    const v = view.current;
    const dx = (sx ?? el.clientWidth / 2) - el.clientWidth / 2,
      dy = (sy ?? el.clientHeight / 2) - el.clientHeight / 2;
    const zoom = Math.max(0.12, Math.min(4, v.zoom * factor));
    v.x += dx / v.zoom - dx / zoom;
    v.y -= dy / v.zoom - dy / zoom;
    v.zoom = zoom;
    paint.current?.();
  }
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const pointers = new Map<number, XY>();
    let travelled = 0;
    const place = (e: PointerEvent | WheelEvent): XY => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      if (!pointers.size) travelled = 0;
      else travelled = Infinity; // a pinch is never a tap
      pointers.set(e.pointerId, place(e));
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const old = pointers.get(e.pointerId);
      if (!old) return;
      const now = place(e);
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      const share = other ? 2 : 1;
      travelled += Math.hypot(now[0] - old[0], now[1] - old[1]);
      pointers.set(e.pointerId, now);
      if (travelled < 7) return;
      const v = view.current;
      v.x = Math.max(limits.west, Math.min(limits.east, v.x - (now[0] - old[0]) / share / v.zoom));
      v.y = Math.max(limits.south, Math.min(limits.north, v.y + (now[1] - old[1]) / share / v.zoom));
      if (other) {
        const before = Math.hypot(old[0] - other[0], old[1] - other[1]),
          after = Math.hypot(now[0] - other[0], now[1] - other[1]);
        if (before > 5) zoomBy(after / before, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      }
      paint.current?.();
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || e.type !== 'pointerup' || travelled >= 7 || !graph) return;
      const [sx, sy] = place(e);
      const v = view.current;
      const at: XY = [v.x + (sx - el.clientWidth / 2) / v.zoom, v.y - (sy - el.clientHeight / 2) / v.zoom];
      const hit = graph.stops(at).length > 0;
      setMissed(!hit);
      if (hit) setTaps((all) => (all.length < MAX_TAPS ? [...all, at] : all));
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...place(e));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [graph]);

  const hint =
    data === null
      ? 'Harita yüklenemedi. Bağlantını kontrol edip tekrar aç.'
      : !data
        ? 'Kayseri haritası yükleniyor…'
        : missed
          ? 'Orada yol yok. Bir yolun üstüne dokun.'
          : !taps.length
            ? 'Yarışın başlayacağı yola dokun.'
            : taps.length === 1
              ? 'Şimdi gitmek istediğin yere dokun. Pist yolları izler.'
              : course
                ? taps.length < MAX_TAPS
                  ? 'Pist hazır. Uzatmak için dokunmaya devam et.'
                  : 'Pist hazır. En fazla ' + MAX_TAPS + ' nokta eklenebilir.'
                : !route
                  ? 'Oradan ileri giden yol yok. Son noktayı geri alıp başka yere dokun.'
                : length < limits.shortest
                  ? 'Pist çok kısa. En az ' + limits.shortest + ' m olmalı.'
                  : length > limits.longest
                    ? 'Pist çok uzun. En fazla ' + kilometres(limits.longest) + ' olabilir.'
                    : 'Pist bu haliyle kullanılamıyor. Son noktayı geri al.';
  return (
    <div className="trackEditor" role="dialog" aria-modal="true" aria-label="Pistini çiz">
      <canvas ref={canvas} aria-label="Kayseri haritası" />
      <header>
        <div>
          <h2>Pistini çiz</h2>
          <p role="status" data-alert={missed || (taps.length > 1 && !course) || undefined}>
            {hint}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Kapat">
          ✕
        </button>
      </header>
      <div className="zoom">
        <button type="button" onClick={() => zoomBy(1.5)} aria-label="Yakınlaştır">
          +
        </button>
        <button type="button" onClick={() => zoomBy(1 / 1.5)} aria-label="Uzaklaştır">
          −
        </button>
        <small>© OSM</small>
      </div>
      <footer>
        <div className="facts">
          <strong>{length ? kilometres(length) : '—'}</strong>
          <small>{course ? course.name + ' · ' + course.gates.length + ' kapı' : 'B başlangıç · F finiş'}</small>
        </div>
        <button
          type="button"
          disabled={!taps.length}
          onClick={() => {
            setMissed(false);
            setTaps(taps.slice(0, -1));
          }}
        >
          Geri al
        </button>
        <button
          type="button"
          disabled={!taps.length}
          onClick={() => {
            setMissed(false);
            setTaps([]);
          }}
        >
          Temizle
        </button>
        <button type="button" onClick={() => onUse(undefined)}>
          Hazır pist
        </button>
        <button
          type="button"
          className="hot"
          disabled={!course}
          onClick={() => course && onUse({ path: course.path, name: course.name, taps })}
        >
          <Icon name="check" />
          Bu pisti kullan
        </button>
      </footer>
    </div>
  );
}
