// Kayseri, metres relative to track.origin. OpenStreetMap contributors, ODbL.
// The deployed strategy hash covers the original slot layout, not this scenery.
const path = [
  [-1156,-199],[-1146,-217],[-1140.6,-225],[-1126,-238.7],
  [-1112,-239],[-1097.7,-240.8],[-1062.3,-253.6],[-1043.6,-262.1],
  [-1025.4,-271.6],[-1002,-285.6],[-989.8,-291.2],[-976.8,-294.6],
  [-963.6,-295.6],[-938.5,-293.3],[-855.3,-273.4]
]
export function point(distance, offset = 0) {
  return along(path, distance, offset)
}
function along(path, distance, offset = 0) {
  for(let i=1; i<path.length; i++){
    const [x,y]=path[i-1], dx=path[i][0]-x, dy=path[i][1]-y
    const length=Math.hypot(dx,dy)
    if(distance<=length || i===path.length-1) return {
      x:x+(dx*distance-dy*offset)/length,
      y:y+(dy*distance+dx*offset)/length,
      heading:Math.atan2(dx,dy)
    }
    distance-=length
  }
  throw new Error('Empty course')
}
export function frame(s,p) {
  const x=s.x-p.x,y=s.y-p.y,east=Math.sin(p.heading),north=Math.cos(p.heading)
  const along = x*east+y*north
  return {along:Math.abs(along)<1e-8 ? 0 : along,side:y*east-x*north}
}
/** Starting place of a seat: rows of two behind the line. The road bends
 * before the start, so the rear rows shift with it. */
export function grid(seat) {
  const back = Math.floor(seat / 2) * 4.5
  return point(-back, (seat % 2 ? 1.15 : -1.15) + Math.max(0, back - 4.5) * 0.13)
}

/** Limits for a track drawn by a player, in metres around track.origin. They
 * keep it inside the modelled centre and inside one WebSocket message. */
export const limits = {
  west: -2100, east: 1500, south: -830, north: 1490,
  shortest: 250, longest: 3000, points: 200,
}
const RUN_UP = 24 // room for five rows of cars behind the start line
const RUN_OUT = 6
const SPACING = 110
const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** The path as every browser and the server will use it, or null. */
export function cleanPath(raw) {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > limits.points) return null
  const path = []
  for (const p of raw) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) return null
    const [x, y] = p.map((v) => Math.round(v * 10) / 10 || 0)
    if (x < limits.west || x > limits.east || y < limits.south || y > limits.north) return null
    const last = path.at(-1)
    if (!last || Math.hypot(x - last[0], y - last[1]) >= 0.5) path.push([x, y])
  }
  let length = 0, heading
  for (let i = 1; i < path.length; i++) {
    const dx = path[i][0] - path[i - 1][0], dy = path[i][1] - path[i - 1][1]
    const next = Math.atan2(dx, dy)
    if (heading !== undefined && turned(next, heading) > 2.8) return null
    heading = next
    length += Math.hypot(dx, dy)
  }
  return length >= limits.shortest && length <= limits.longest ? path : null
}

const standard = {
  custom: false,
  path,
  marks: [0, 50, 100, 150, 200, 250],
  boxMarks: [25, 125, 225],
  rows: [1, 2, 3, 4],
  reach: 5,
  timeLimit: 180000,
  at: point,
  grid,
}
/** Geometry of a race. `marks` are gate distances along the path and `rows`
 * the four gates that can hold traps, so the trap slots stay 3 to 14 on any
 * track. Without a path this is the standard sprint. */
export function layCourse(path) {
  if (!path) return standard
  const at = (distance, offset) => along(path, distance, offset)
  let length = 0
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  const finish = length - RUN_OUT, run = finish - RUN_UP
  const count = Math.max(6, Math.round(run / SPACING) + 1), step = run / (count - 1)
  const marks = Array.from({ length: count }, (_, i) => {
    const even = RUN_UP + step * i
    if (i === 0 || i === count - 1) return even
    // An arch across a junction would face neither street. Slide it off the bend.
    let best = even, least = Infinity
    for (let shift = 0; shift <= step * 0.3; shift += 3)
      for (const d of [even + shift, even - shift]) {
        const bend = turned(at(d - 9).heading, at(d + 9).heading) + turned(at(d).heading, at(d + 9).heading) + shift * 0.004
        if (bend < least) { least = bend; best = d }
      }
    return Math.round(best * 10) / 10
  })
  return {
    custom: true,
    path,
    marks,
    boxMarks: marks.slice(1).map((d, i) => (d + marks[i]) / 2).filter((_, i) => i % 2 === 0),
    rows: [0, 1, 2, 3].map((r) => Math.round(1 + ((count - 3) * r) / 3)),
    // Long tracks have many arches, some near junctions. Passing close beside
    // one still counts, or a cut corner would mean turning back.
    reach: 14,
    timeLimit: Math.max(180000, Math.round(length / 6) * 1000),
    at,
    grid: (seat) => at(RUN_UP - Math.floor(seat / 2) * 4.5, seat % 2 ? 1.15 : -1.15),
  }
}
/** Whether a move from a to b, both relative to a gate, clears it. */
export function clears(a, b, { custom, reach }) {
  // On a bend the car may pass a gate without crossing its line squarely.
  if (custom && b.along >= 0 && Math.hypot(b.along, b.side) <= reach) return true
  if (a.along >= 0 || b.along < 0) return false
  return Math.abs(a.side - ((b.side - a.side) * a.along) / (b.along - a.along)) <= reach
}
export const cleanName = (name) => (typeof name === 'string' ? name.trim().slice(0, 60) : '') || 'Özel pist'
