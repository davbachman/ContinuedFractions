import { expect, it } from "vitest";
import { visibleArcParts } from "../src/renderers/visibleArc";
import { visibleFarey } from "../src/math/farey";
import { visibleModularArcs } from "../src/renderers/modularGeometry";
import { cameraScale } from "../src/renderers/camera";

it("clips both sides below the ceiling and preserves traversal and dash distance", () => {
  const parts = visibleArcParts(0, 2, Math.PI, 0, -3, 3, 1);
  expect(parts).toHaveLength(2);
  expect(parts[0].from).toBe(Math.PI);
  expect(parts[0].to).toBeCloseTo((5 * Math.PI) / 6, 12);
  expect(parts[1].from).toBeCloseTo(Math.PI / 6, 12);
  expect(parts[1].to).toBe(0);
  const reverse = visibleArcParts(0, 2, 0, Math.PI, -3, 3, 1);
  for (const [i, part] of parts.entries()) {
    expect(reverse[1 - i].from).toBe(part.to);
    expect(reverse[1 - i].to).toBe(part.from);
    expect(part.offset).toBeCloseTo(2 * (Math.PI - part.from), 12);
  }
  const horizontal = visibleArcParts(0, 2, 0, Math.PI, -1, 1, 3);
  expect(horizontal).toHaveLength(1);
  expect(horizontal[0].from).toBeCloseTo(Math.PI / 3, 12);
  expect(horizontal[0].to).toBeCloseTo((2 * Math.PI) / 3, 12);
});

it("omits invisible, degenerate and tangent-only pieces", () => {
  expect(visibleArcParts(0, 0, 0, Math.PI, -1, 1, 1)).toEqual([]);
  expect(visibleArcParts(4, 1, 0, Math.PI, -1, 1, 1)).toEqual([]);
  expect(visibleArcParts(0, 2, 0, Math.PI, -0.5, 0.5, 1)).toEqual([]);
  expect(visibleArcParts(0, 2, 0, Math.PI, 2, 3, 1)).toEqual([]);
  expect(visibleArcParts(0, 2, 1, 1, -3, 3, 3)).toEqual([]);
});

it("keeps every visible part and excludes every invisible part of a partial geodesic", () => {
  for (const [min, max, top] of [
    [-0.8, 0.3, 2],
    [-3, 1, 0.7],
    [-0.3, 0.6, 0.3],
  ]) {
    const from = 0.2,
      to = 2.8,
      radius = 1.4,
      x = 0.1;
    const parts = visibleArcParts(x, radius, from, to, min, max, top);
    for (let i = 0; i <= 500; i++) {
      const t = from + ((to - from) * i) / 500;
      const px = x + radius * Math.cos(t),
        py = radius * Math.sin(t);
      expect(parts.some((p) => p.from <= t && t <= p.to)).toBe(
        px >= min && px <= max && py <= top,
      );
    }
  }
});

it("bounds stroked arc length by the viewport throughout the 19/27 zoom", () => {
  const width = 638,
    height = 380,
    alpha = 19 / 27;
  for (const time of [0, 3, 6, 8, 10, 12, 16]) {
    const scale = cameraScale(height, 1, time, true, alpha);
    const min = alpha - width / (2 * scale),
      max = alpha + width / (2 * scale);
    const arcs = visibleModularArcs(
      visibleFarey(min, max, scale),
      min,
      max,
      scale,
      height,
    );
    for (const arc of arcs) {
      if (arc.kind !== "circle") continue;
      for (const p of visibleArcParts(
        arc.x,
        arc.radius,
        arc.high,
        arc.low,
        min,
        max,
        height / scale,
      )) {
        expect(arc.radius * Math.abs(p.to - p.from) * scale).toBeLessThan(
          width + 2 * height + 1,
        );
        for (const t of [p.from, (p.from + p.to) / 2, p.to]) {
          const x =
            (arc.x + arc.radius * Math.cos(t) - alpha) * scale + width / 2;
          const y = arc.radius * Math.sin(t) * scale;
          expect(x).toBeGreaterThan(-0.01);
          expect(x).toBeLessThan(width + 0.01);
          expect(y).toBeLessThan(height + 0.01);
        }
      }
    }
  }
});
