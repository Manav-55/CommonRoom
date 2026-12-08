const EPS = 1e-8;
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < EPS;
function distanceSquared(p, a, b) {
  const x = b[0] - a[0], y = b[1] - a[1], length = x * x + y * y;
  const t = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / length)) : 0;
  return (p[0] - a[0] - t * x) ** 2 + (p[1] - a[1] - t * y) ** 2;
}
/** Subtract a swept circular eraser from a polyline. null means unchanged;
 * [] means fully removed. Each returned path is a separate surviving fragment.
 * @param {number[][]} points @param {number[]} a @param {number[]} b @param {number} radius
 * @returns {number[][][] | null} */
export function erasePolyline(points, a, b, radius) {
  if (!points.length || radius <= 0) return null;
  const inside = p => distanceSquared(p, a, b) < radius * radius;
  if (points.length === 1) return inside(points[0]) ? [] : null;
  const fragments = []; let current = [], changed = false;
  const flush = () => { if (current.length) fragments.push(current); current = []; };
  const add = p => { if (!current.length || !same(current[current.length - 1], p)) current.push(p); };
  const vx = b[0] - a[0], vy = b[1] - a[1], eraserLength = Math.hypot(vx, vy);
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], dx = q[0] - p[0], dy = q[1] - p[1];
    const quadratic = dx * dx + dy * dy;
    if (quadratic < EPS) { if (inside(p)) { changed = true; flush(); } else add(p); continue; }
    const cuts = [0, 1];
    // Capsule boundaries: the two endpoint circles and the two parallel sides.
    for (const center of [a, b]) {
      const ox = p[0] - center[0], oy = p[1] - center[1];
      const linear = 2 * (ox * dx + oy * dy), constant = ox * ox + oy * oy - radius * radius;
      const discriminant = linear * linear - 4 * quadratic * constant;
      if (discriminant >= 0) for (const sign of [-1, 1]) {
        const t = (-linear + sign * Math.sqrt(discriminant)) / (2 * quadratic);
        if (t > EPS && t < 1 - EPS) cuts.push(t);
      }
    }
    const cross = vx * dy - vy * dx;
    if (eraserLength > EPS && Math.abs(cross) > EPS) for (const sign of [-1, 1]) {
      const t = (sign * radius * eraserLength - (vx * (p[1] - a[1]) - vy * (p[0] - a[0]))) / cross;
      if (t > EPS && t < 1 - EPS) cuts.push(t);
    }
    cuts.sort((x, y) => x - y);
    const point = t => [p[0] + t * dx, p[1] + t * dy];
    for (let c = 1; c < cuts.length; c++) {
      const lo = cuts[c - 1], hi = cuts[c]; if (hi - lo < EPS) continue;
      if (inside(point((lo + hi) / 2))) { changed = true; flush(); }
      else {
        const start = point(lo);
        if (current.length && !same(current[current.length - 1], start)) flush();
        add(start); add(point(hi));
      }
    }
  }
  flush();
  return changed ? fragments : null;
}
