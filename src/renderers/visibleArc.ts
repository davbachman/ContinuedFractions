/** Visible pieces of an upper semicircle, in world coordinates with y >= 0.
 * Clip before stroking: canvas clipping alone still tessellates offscreen dashes.
 * Preserve traversal direction and arc length from the original start so dashes
 * do not slide when the viewport cuts a different part of the same geodesic.
 */
export function visibleArcParts(
  x: number,
  radius: number,
  from: number,
  to: number,
  min: number,
  max: number,
  top: number,
) {
  if (!(radius > 0) || top < 0 || x + radius < min || x - radius > max)
    return [];
  const angle = (v: number) => Math.acos(Math.max(-1, Math.min(1, v)));
  const low = Math.max(Math.min(from, to), angle((max - x) / radius));
  const high = Math.min(Math.max(from, to), angle((min - x) / radius));
  const ceiling = Math.asin(Math.min(1, top / radius));
  const ranges =
    top >= radius
      ? [[low, high]]
      : [
          [low, Math.min(high, ceiling)],
          [Math.max(low, Math.PI - ceiling), high],
        ];
  const parts = ranges
    .filter(([a, b]) => b > a)
    .map(([a, b]) => ({
      from: from < to ? a : b,
      to: from < to ? b : a,
      offset: radius * Math.abs((from < to ? a : b) - from),
    }));
  return from < to ? parts : parts.reverse();
}
