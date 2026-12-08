import type { Crossing } from "../math/farey";
import type { Point } from "../math/modular";
import { fareyEdgeStyle } from "./fareyColors";

// The Farey edge (0, infinity) meets F in x=0, y>=1. Use the same
// compact height coordinates as the existing surface meshes; no cusp is
// represented by a finite mathematical endpoint.
export const orbifoldFareyRay: Point[] = Array.from({ length: 81 }, (_, i) => {
  const h = (0.975 * i) / 80;
  return { x: 0, y: Math.exp(h / (1 - h)) };
});
export const torusFareyRays = Array.from({ length: 6 }, (_, sheet) => ({
  sheet,
  edge: sheet % 3,
  pairedSheet: (sheet + 3) % 6,
  points: Array.from({ length: 81 }, (_, i) => ({
    x: 0,
    y: 1 / (0.045 + (0.955 * i) / 80),
  })),
}));
export const surfaceFareyWidth = 3;

/** A cue from the existing Farey timeline, never from a chart/seam change. */
export function FareyCrossingCue({
  crossings,
  time,
  point,
}: {
  crossings: readonly Crossing[];
  time: number;
  point: Point;
}) {
  const crossing = crossings.reduce<Crossing | undefined>(
    (nearest, c) =>
      Math.abs(c.time - time) <
      Math.min(0.075, nearest ? Math.abs(nearest.time - time) : Infinity)
        ? c
        : nearest,
    undefined,
  );
  if (!crossing) return null;
  return (
    <circle
      data-farey-crossing={crossing.id}
      data-crossing-term={crossing.term}
      cx={point.x}
      cy={point.y}
      r={9}
      fill="none"
      stroke={fareyEdgeStyle.color}
      strokeWidth={2}
      pointerEvents="none"
    >
      <title>
        {crossing.direction === "initial"
          ? "Initial Farey crossing (counted separately)"
          : `${crossing.direction} turn · coefficient a${crossing.term}`}
      </title>
    </circle>
  );
}

export function FareyCodingExplanation() {
  return (
    <p className="quotient-caption">
      Following the ray through ideal Farey triangles gives left and right
      turns. Consecutive turns in the same direction encode continued-fraction
      coefficients, as in Caroline Series’s{" "}
      <a
        href="https://doi.org/10.1112/jlms/s2-31.1.69"
        target="_blank"
        rel="noreferrer"
      >
        The Modular Surface and Continued Fractions (1985)
      </a>
      . Here a₀ chooses the starting bracket; the entry crossing is separate.
      The first run has a₁ − 1 turns, interior runs have aₙ turns, and the
      rational last run has one fewer (both deductions apply to a sole run). A
      zero-length run still has a selectable coefficient. Blue T and orange S
      seam transitions are separate events; only green-edge crossings enter the
      Farey timeline. Integer rays lie along an edge with no transverse
      crossings; rational rays approach their cusp only in infinite time.
    </p>
  );
}
