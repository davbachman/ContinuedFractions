import { expect, it } from "vitest";
import {
  coverSquare,
  squareHalfDomains,
  squareHalfDomain,
  squareTraceParts,
} from "../src/math/modularSquare";
import { apply, type Point } from "../src/math/modular";
import { coverSheet } from "../src/math/modularTorus";
import { parseInput, approximate } from "../src/math/continuedFraction";
import { derive, heightAt } from "../src/math/trajectory";
const close = (a: Point, b: Point) => {
  expect(a.x).toBeCloseTo(b.x, 8);
  expect(a.y).toBeCloseTo(b.y, 8);
};
const sameOnTorus = (a: Point, b: Point) => {
  expect(a.x - b.x).toBeCloseTo(Math.round(a.x - b.x), 8);
  expect(a.y - b.y).toBeCloseTo(Math.round(a.y - b.y), 8);
};

it("recuts twelve reflection cells into two triangles covering the square once", () => {
  expect(squareHalfDomains).toHaveLength(12);
  const areas = [0, 0];
  for (const c of squareHalfDomains) {
    const { cusp: a, midpoint: b, center: d } = c;
    const area =
      Math.abs((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x)) / 2;
    expect(area).toBeCloseTo(1 / 12, 12);
    areas[c.triangle] += area;
    for (const p of [a, b, d]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
      expect(c.triangle === 0 ? p.x - p.y : p.y - p.x).toBeGreaterThanOrEqual(
        0,
      );
    }
  }
  expect(areas[0]).toBeCloseTo(0.5, 12);
  expect(areas[1]).toBeCloseTo(0.5, 12);
  // Every interior grid sample belongs to exactly one small cell (excluding edges).
  for (let x = 0.013 * Math.SQRT2; x < 1; x += 0.047)
    for (let y = 0.019 * Math.sqrt(3); y < 1; y += 0.053) {
      const contained = squareHalfDomains.filter((c) => {
        const v = [c.cusp, c.midpoint, c.center];
        const d = v.map((a, i) => {
          const b = v[(i + 1) % 3];
          return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        });
        return d.every((n) => n > 1e-10) || d.every((n) => n < -1e-10);
      });
      expect(contained, `at ${x},${y}`).toHaveLength(1);
    }
});

it("preserves every S and T identification in the square, including finite vertices", () => {
  for (let j = 0; j < 6; j++) {
    for (const y of [Math.sqrt(3) / 2, 1, 2, 50])
      close(coverSquare({ x: 0.5, y }, j), coverSquare({ x: -0.5, y }, j + 1));
    for (const x of [-0.5, -0.31, 0, 0.2, 0.5]) {
      const y = Math.sqrt(1 - x * x);
      for (const half of x === 0
        ? (["left", "right"] as const)
        : ([x < 0 ? "left" : "right"] as const)) {
        close(
          coverSquare({ x, y }, j, half),
          coverSquare({ x: -x, y }, j + 3, half === "left" ? "right" : "left"),
        );
      }
    }
    for (const y of [1, 1.1, 2, 1000])
      sameOnTorus(
        coverSquare({ x: 0, y }, j, "left"),
        coverSquare({ x: 0, y }, j, "right"),
      );
  }
});

it("maps all six lifted Farey rays to their three edge classes with matching midpoint joins", () => {
  for (let j = 0; j < 6; j++)
    for (const half of ["left", "right"] as const) {
      const cell = squareHalfDomain(j, half),
        partner = squareHalfDomain(j + 3, half === "left" ? "right" : "left");
      close(cell.midpoint, partner.midpoint);
      expect(cell.cusp).not.toEqual(partner.cusp);
      close(coverSquare({ x: 0, y: 1 }, j, half), cell.midpoint);
      close(coverSquare({ x: 0, y: Infinity }, j, half), cell.cusp);
      for (const y of [1, 2, 10]) {
        const p = coverSquare({ x: 0, y }, j, half);
        if (j % 3 === 0) expect(p.x).toBeCloseTo(p.y, 12);
        else if (j % 3 === 1) expect(p.x === 0 || p.x === 1).toBe(true);
        else expect(p.y === 0 || p.y === 1).toBe(true);
      }
    }
});

it.each(["19/27", "13/20", "5/13", "1/2", "3", "phi", "sqrt2", "-5/13"])(
  "splits square traces at Farey crossings and preserves all lifts and reverse seeking: %s",
  (input) => {
    const spec = parseInput(input),
      alpha = approximate(spec),
      math = derive(spec, 12);
    const parts = math.quotient.segments.flatMap((s) =>
      squareTraceParts(s, alpha),
    );
    for (const part of parts) {
      expect(part.start).toBeLessThan(part.end);
      for (const p of part.points)
        expect(part.half === "left" ? p.x <= 1e-8 : p.x >= -1e-8).toBe(true);
    }
    for (const event of math.farey.crossings) {
      expect(
        parts.some(
          (p) =>
            Math.abs(p.start - event.time) < 1e-8 ||
            Math.abs(p.end - event.time) < 1e-8,
        ),
      ).toBe(true);
      const part = parts.find(
        (p) => p.start <= event.time + 1e-8 && p.end >= event.time - 1e-8,
      )!;
      for (let lift = 0; lift < 6; lift++) {
        const q = coverSquare(
          apply(part.matrix, { x: alpha, y: heightAt(event.time) }),
          coverSheet(part.matrix, lift),
          part.half,
        );
        expect(
          Math.min(
            Math.abs(q.x - q.y),
            Math.abs(q.x),
            Math.abs(q.x - 1),
            Math.abs(q.y),
            Math.abs(q.y - 1),
          ),
        ).toBeLessThan(1e-7);
      }
    }
    for (let lift = 0; lift < 6; lift++)
      for (let i = 1; i < parts.length; i++) {
        const a = parts[i - 1],
          b = parts[i];
        expect(a.end).toBe(b.start);
        const p = coverSquare(
          a.points.at(-1)!,
          coverSheet(a.matrix, lift),
          a.half,
        );
        const q = coverSquare(b.points[0], coverSheet(b.matrix, lift), b.half);
        sameOnTorus(p, q);
        sameOnTorus(q, p);
      }
  },
);
