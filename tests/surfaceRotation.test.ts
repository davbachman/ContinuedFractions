import { it, expect } from "vitest";
import { project3d, rollCameraPoint } from "../src/renderers/geometry";
import { surfaceProjection } from "../src/renderers/ModularTorus";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TranslucentSurface } from "../src/renderers/TranslucentSurface";
it("vertical rolling rotates height and depth together and reverses exactly", () => {
  const p = { x: 0.3, y: 0.4, depth: 0.8 };
  for (const angle of [-2, -0.5, 0, 0.7, Math.PI]) {
    const q = rollCameraPoint(p, angle),
      back = rollCameraPoint(q, -angle);
    expect(q.x).toBe(p.x);
    expect(q.y ** 2 + q.depth ** 2).toBeCloseTo(p.y ** 2 + p.depth ** 2, 12);
    expect(back.y).toBeCloseTo(p.y, 12);
    expect(back.depth).toBeCloseTo(p.depth, 12);
  }
  const front = rollCameraPoint({ x: 0, y: 0, depth: 1 }, -0.1);
  expect(front.y).toBeLessThan(0); // downward drag moves a front point down the screen
});

it("carries dash phase along a bent seam across front/back depth fragments", () => {
  const markup = renderToStaticMarkup(
    createElement(TranslucentSurface, {
      faces: [
        {
          color: "#b6cbb2",
          points: [
            { x: 5, y: -1, depth: 1 },
            { x: 11, y: -1, depth: 1 },
            { x: 11, y: 11, depth: 1 },
            { x: 5, y: 11, depth: 1 },
          ],
        },
      ],
      lines: [
        {
          side: "T",
          color: "#56B4E9",
          width: 2,
          points: [
            { x: 0, y: 0, depth: 0 },
            { x: 10, y: 0, depth: 0 },
            { x: 10, y: 10, depth: 0 },
          ],
        },
      ],
    }),
  );
  const paths = [
    ...markup.matchAll(/<path\b[^>]*data-domain-side="T"[^>]*>/g),
  ].map((m) => m[0]);
  expect(paths).toHaveLength(2);
  expect(paths.some((p) => p.includes('data-surface-front="false"'))).toBe(
    true,
  );
  expect(paths.some((p) => p.includes('data-surface-front="true"'))).toBe(true);
  expect(
    paths.every(
      (p) =>
        p.includes('stroke-dasharray="6 4"') &&
        p.includes('stroke-linecap="butt"'),
    ),
  ).toBe(true);
  // The front five units and the rear fifteen units each paint as one path,
  // including the bend. Depth changes paint order, never the dash phase.
  const offsets = paths
    .map((p) => Number(p.match(/stroke-dashoffset="([^"]+)"/)![1]))
    .sort((a, b) => b - a);
  expect(offsets).toEqual([0, -5]);
  expect(paths.some((p) => p.includes("10.000,10.000"))).toBe(true);
});
it("orbifold and torus projections roll both geometry and depth", () => {
  for (const project of [project3d, surfaceProjection]) {
    const first = project([0.5, 0.7, 0.2], -0.4, 0);
    const rolled = project([0.5, 0.7, 0.2], -0.4, -0.5);
    expect(rolled.x).toBe(first.x);
    expect(rolled.y).not.toBe(first.y);
    expect(rolled.depth).not.toBe(first.depth);
    expect(project([0.5, 0.7, 0.2], -0.4, 2 * Math.PI).y).toBeCloseTo(
      first.y,
      10,
    );
  }
});
