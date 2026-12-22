// Kayseri, metres relative to track.origin. OpenStreetMap contributors, ODbL.
// The deployed strategy hash covers the original slot layout, not this scenery.
const path = [
  [-1156,-199],[-1146,-217],[-1140.6,-225],[-1126,-238.7],
  [-1112,-239],[-1097.7,-240.8],[-1062.3,-253.6],[-1043.6,-262.1],
  [-1025.4,-271.6],[-1002,-285.6],[-989.8,-291.2],[-976.8,-294.6],
  [-963.6,-295.6],[-938.5,-293.3],[-855.3,-273.4]
]
export function point(distance, offset = 0) {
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
