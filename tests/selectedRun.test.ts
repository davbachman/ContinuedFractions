import { expect, it } from "vitest";
import { approximate, parseInput } from "../src/math/continuedFraction";
import { derive, heightAt } from "../src/math/trajectory";
import { apply, matrixKey, tangent } from "../src/math/modular";
import {
  coefficientTrace,
  playbackRunParts,
} from "../src/renderers/selectedRun";

it("19/27 crosses the center Farey edge continuously, without a modular seam", () => {
  const alpha = 19 / 27,
    math = derive(parseInput("19/27"), 12);
  const crossing = math.farey.crossings[0];
  const segmentAt = (t: number) =>
    math.quotient.segments.find((s) => s.start <= t && t <= s.end)!;
  const before = segmentAt(crossing.time - 1e-6),
    after = segmentAt(crossing.time + 1e-6);
  expect(matrixKey(before.matrix)).toBe(matrixKey(after.matrix));
  expect(
    math.quotient.seams.every((s) => Math.abs(s.time - crossing.time) > 0.1),
  ).toBe(true);
  const z = { x: alpha, y: heightAt(crossing.time) };
  expect(apply(before.matrix, z).x).toBeCloseTo(0, 12);
  expect(apply(before.matrix, z).y).toBeGreaterThan(1);
  expect(tangent(before.matrix, z, { x: 0, y: -z.y })).toEqual(
    tangent(after.matrix, z, { x: 0, y: -z.y }),
  );
  const a = apply(before.matrix, {
    x: alpha,
    y: heightAt(crossing.time - 1e-6),
  });
  const b = apply(after.matrix, {
    x: alpha,
    y: heightAt(crossing.time + 1e-6),
  });
  expect(a.x).toBeLessThan(0);
  expect(b.x).toBeGreaterThan(0);
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(4e-6);
});

it("the apparent extra branch at 19/27, t=1.58 is a future chart visit, never solid traveled highlight", () => {
  const alpha = 19 / 27,
    math = derive(parseInput("19/27"), 12);
  const run = coefficientTrace(
    math.quotient.segments,
    math.farey.crossings,
    1,
    alpha,
    12,
  );
  const parts = playbackRunParts(run, alpha, 1.58);
  const traveled = parts.filter((s) => !s.future),
    future = parts.filter((s) => s.future);
  expect(traveled).toHaveLength(1);
  expect(future).toHaveLength(2);
  expect(traveled[0].points[0].x).toBeCloseTo(0, 12);
  expect(traveled[0].end).toBe(1.58);
  expect(traveled[0].points.at(-1)).toEqual(future[0].points[0]);
  expect(future[1].points[0].x).toBeCloseTo(-0.5, 12);
  expect(future[1].start).toBeGreaterThan(1.58);
  expect(future[0].end).toBe(future[1].start);
});

it.each(["19/27", "13/20", "5/13", "phi", "sqrt2"])(
  "separates past and preview at the exact playback head in either time direction: %s",
  (input) => {
    const math = derive(parseInput(input), 12);
    const alpha = approximate(parseInput(input));
    for (const time of [0, 1.58, 3, 12, 3, 1.58, 0]) {
      const parts = playbackRunParts(math.quotient.segments, alpha, time);
      expect(parts[0].start).toBe(0);
      expect(parts.at(-1)!.end).toBe(12);
      for (const part of parts) {
        expect(part.start).toBeLessThan(part.end);
        expect(part.future ? part.start >= time : part.end <= time).toBe(true);
        expect(part.points[0].time).toBe(part.start);
        expect(part.points.at(-1)!.time).toBe(part.end);
        for (const point of part.points) {
          expect(point).toEqual({
            ...apply(part.matrix, { x: alpha, y: heightAt(point.time) }),
            time: point.time,
          });
        }
      }
      for (let i = 1; i < parts.length; i++)
        expect(parts[i].start).toBe(parts[i - 1].end);
    }
  },
);
