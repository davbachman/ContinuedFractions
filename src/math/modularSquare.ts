import { apply, type Point, type Segment } from "./modular";
import { mod6 } from "./modularTorus";
import { heightAt } from "./trajectory";

export type SquareHalf = "left" | "right";
// Recut the existing hexagonal atlas along its three Farey edges. The even
// finite-vertex class lies in the lower/right triangle, the odd class in the
// upper/left triangle. These are ordinary surface points, not cone points.
const cuspCorners: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
export function squareHalfDomain(sheet: number, half: SquareHalf) {
  const j = mod6(sheet),
    vertex = mod6(j + (half === "right" ? 1 : 0));
  const lower = vertex % 2 === 0;
  const center = lower ? { x: 2 / 3, y: 1 / 3 } : { x: 1 / 3, y: 2 / 3 };
  const midpoint =
    j % 3 === 0
      ? { x: 0.5, y: 0.5 }
      : j % 3 === 1
        ? { x: lower ? 1 : 0, y: 0.5 }
        : { x: 0.5, y: lower ? 0 : 1 };
  return {
    sheet: j,
    half,
    triangle: lower ? 0 : 1,
    cusp: cuspCorners[vertex],
    midpoint,
    center,
  };
}
export const squareHalfDomains = Array.from({ length: 6 }, (_, j) =>
  (["left", "right"] as const).map((half) => squareHalfDomain(j, half)),
).flat();
export const squareFareyEdges = [
  { edge: 0, from: { x: 0, y: 0 }, to: { x: 1, y: 1 } },
  { edge: 1, from: { x: 0, y: 0 }, to: { x: 0, y: 1 } },
  { edge: 1, from: { x: 1, y: 0 }, to: { x: 1, y: 1 } },
  { edge: 2, from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
  { edge: 2, from: { x: 0, y: 1 }, to: { x: 1, y: 1 } },
];

/** Same sheet and local F-coordinate as coverSurface; only the display chart
 * changes. Barycentric coordinates recut the 12 reflection triangles of the
 * hexagonal atlas into two triangles of a square. Explicit half ownership at
 * x=0 lets each side of a square cut retain its own boundary representative.
 */
export function coverSquare(
  p: Point,
  sheet: number,
  half: SquareHalf = p.x < 0 ? "left" : "right",
): Point {
  const { cusp, midpoint, center } = squareHalfDomain(sheet, half);
  const radius = Math.sqrt(Math.max(0.75, 1 - p.x * p.x)) / p.y;
  const vertexWeight = 2 * (half === "left" ? -p.x : p.x);
  return {
    x:
      (1 - radius) * cusp.x +
      radius * ((1 - vertexWeight) * midpoint.x + vertexWeight * center.x),
    y:
      (1 - radius) * cusp.y +
      radius * ((1 - vertexWeight) * midpoint.y + vertexWeight * center.y),
  };
}

/** Split at x=0 in each reduced chart, in addition to the existing S/T cuts.
 * Re-evaluate exact event endpoints using the chart matrix instead of joining
 * samples across the displayed square. Playback and the Farey timeline do not
 * change; this is solely path segmentation for the new coordinates.
 */
export function squareTraceParts<T extends Segment>(
  segment: T,
  alpha: number,
): (T & { half: SquareHalf })[] {
  const [a, b, c, d] = segment.matrix.map(Number);
  const root = -((a * alpha + b) * (c * alpha + d)) / (a * c);
  const crossing =
    root > 0 && Number.isFinite(root) ? Math.log(2 / Math.sqrt(root)) : NaN;
  const cuts = [
    segment.start,
    ...(crossing > segment.start + 1e-10 && crossing < segment.end - 1e-10
      ? [crossing]
      : []),
    segment.end,
  ];
  const at = (time: number) => ({
    ...apply(segment.matrix, { x: alpha, y: heightAt(time) }),
    time,
  });
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    return {
      ...segment,
      start,
      end,
      half: at((start + end) / 2).x < 0 ? "left" : "right",
      points: [
        at(start),
        ...segment.points.filter((p) => p.time > start && p.time < end),
        at(end),
      ],
    };
  });
}
