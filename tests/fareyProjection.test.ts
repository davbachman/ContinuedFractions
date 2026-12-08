import { describe, expect, it } from "vitest";
import { approximate, parseInput, terms } from "../src/math/continuedFraction";
import {
  coefficientAtTime,
  coefficientInterval,
} from "../src/math/coefficientTimeline";
import { fareyCrossings } from "../src/math/farey";
import {
  apply,
  inverse,
  reduce,
  tangent,
  type Point,
} from "../src/math/modular";
import {
  circularPairing,
  coverHex,
  coverSheet,
  coverSurface,
  hexCoordinates,
  mod6,
} from "../src/math/modularTorus";
import { derive, heightAt } from "../src/math/trajectory";
import { schematicPoint } from "../src/renderers/geometry";
import {
  orbifoldFareyRay,
  torusFareyRays,
} from "../src/renderers/surfaceFarey";

const close = (a: readonly number[], b: readonly number[], digits = 8) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

describe("projected Farey edges", () => {
  it("splits F into two (0, pi/2, pi/3) reflection triangles", () => {
    // The three sides are x=0, x=±1/2, and the intervening unit-circle arc.
    for (const sign of [-1, 1]) {
      const cone2 = { x: 0, y: 1 },
        cone3 = { x: sign / 2, y: Math.sqrt(3) / 2 };
      const angle = (a: Point, b: Point) =>
        Math.acos(
          (a.x * b.x + a.y * b.y) / Math.hypot(a.x, a.y) / Math.hypot(b.x, b.y),
        );
      expect(angle({ x: 0, y: 1 }, { x: sign, y: 0 })).toBeCloseTo(Math.PI / 2);
      expect(angle({ x: 0, y: 1 }, { x: -sign * cone3.y, y: 0.5 })).toBeCloseTo(
        Math.PI / 3,
      );
      expect(Math.PI - Math.PI / 2 - Math.PI / 3).toBeCloseTo(Math.PI / 6);
      expect(cone2.x ** 2 + cone2.y ** 2).toBe(1);
      // The two vertical sides have the same ideal endpoint infinity (angle 0).
    }
    expect(orbifoldFareyRay[0]).toEqual({ x: 0, y: 1 });
    expect(orbifoldFareyRay.every((p) => p.x === 0 && p.y >= 1)).toBe(true);
    close(schematicPoint(orbifoldFareyRay[0]), [-1, 0, -0.65]);
    const end = schematicPoint(orbifoldFareyRay.at(-1)!);
    expect(Math.hypot(end[0], end[1])).toBeLessThan(0.03);
    expect(end[2]).toBeGreaterThan(1.29); // approaches, does not attain, the cusp
  });

  it("joins six half-edges into three smooth cusp-to-cusp edges under the specified circular pairings", () => {
    expect(new Set(torusFareyRays.map((r) => r.edge)).size).toBe(3);
    for (const ray of torusFareyRays) {
      const j = ray.sheet,
        k = ray.pairedSheet,
        pair = circularPairing(j);
      expect(torusFareyRays[k].edge).toBe(ray.edge);
      expect(torusFareyRays[k].pairedSheet).toBe(j);
      expect(ray.points.every((p) => p.x === 0 && p.y >= 1)).toBe(true);
      const p = { x: j, y: 1 },
        q = apply(pair, p);
      close([q.x, q.y], [k, 1]);
      close(coverSurface({ x: 0, y: 1 }, j), coverSurface({ x: 0, y: 1 }, k));
      const a = hexCoordinates(coverHex({ x: 0, y: 1 }, j));
      const b = hexCoordinates(coverHex({ x: 0, y: 1 }, k));
      close(
        [a.x - b.x, a.y - b.y],
        [Math.round(a.x - b.x), Math.round(a.y - b.y)],
      );
      // Intrinsic downward tangent joins the upward tangent on the paired ray.
      const v = tangent(pair, p, { x: 0, y: -1 });
      close([v.x, v.y], [0, 1]);
      const back = tangent(inverse(pair), q, v);
      close([back.x, back.y], [0, -1]);
      // The schematic embedding also has matching one-sided derivatives here.
      const e = 1e-6,
        mid = coverSurface({ x: 0, y: 1 }, j);
      const before = coverSurface({ x: 0, y: Math.exp(e) }, j);
      const after = coverSurface({ x: 0, y: Math.exp(e) }, k);
      close(
        mid.map((x, i) => (x - before[i]) / e),
        mid.map((x, i) => (after[i] - x) / e),
        4,
      );
      const cusp = coverHex({ x: 0, y: 1e10 }, j);
      expect(Math.hypot(cusp.x, cusp.y)).toBeLessThan(1e-9);
    }
  });

  it("glues twelve reflection halves into exactly two ideal triangles when only green edges are cut", () => {
    // Cell 2j is x<0, cell 2j+1 is x>0 in T^j F. T and S glue
    // their respective non-green sides. Derive faces from those identifications.
    const neighbors = (cell: number) => {
      const j = Math.floor(cell / 2),
        right = cell % 2;
      return [
        2 * mod6(j + (right ? 1 : -1)) + (1 - right), // T
        2 * mod6(j + 3) + (1 - right), // S reverses x
      ];
    };
    const unseen = new Set(Array.from({ length: 12 }, (_, i) => i)),
      faces: number[][] = [];
    while (unseen.size) {
      const stack = [unseen.values().next().value!],
        face: number[] = [];
      while (stack.length) {
        const c = stack.pop()!;
        if (!unseen.delete(c)) continue;
        face.push(c);
        stack.push(...neighbors(c));
      }
      faces.push(face);
    }
    expect(faces.map((f) => f.length)).toEqual([6, 6]);
    for (const face of faces) {
      // Two halves of each ideal edge; the six pi/3 corners form an ordinary point.
      expect(
        face.map((c) => torusFareyRays[Math.floor(c / 2)].edge).sort(),
      ).toEqual([0, 0, 1, 1, 2, 2]);
      expect((face.length * Math.PI) / 3).toBeCloseTo(2 * Math.PI);
      expect((face.length * Math.PI) / 6).toBeCloseTo(Math.PI);
    }
    expect(1 - 3 + faces.length).toBe(0); // compactified torus V-E+F
  });
});

describe("Farey timeline versus modular seams", () => {
  for (const input of [
    "13/20",
    "5/13",
    "13/5",
    "1/2",
    "1/3",
    "-5/13",
    "355/113",
    "phi",
    "sqrt2",
  ]) {
    it(`projects exactly the existing crossings for ${input}, in either playback direction`, () => {
      const spec = parseInput(input),
        alpha = approximate(spec),
        end = 10;
      const data = derive(spec, end),
        expected = data.farey.crossings;
      // Independently solve Re(R(alpha+i*y))=0 inside every modular chart.
      // Deduplicate roots at S seams (notably alpha=1/2 through order 2).
      const roots: number[] = [];
      for (const seg of data.quotient.segments) {
        const [a, b, c, d] = seg.matrix.map(Number);
        if (a * c === 0) continue; // no isolated zero, or lies along the edge
        const y2 = -((a * alpha + b) * (c * alpha + d)) / (a * c);
        if (y2 <= 0) continue;
        const t = Math.log(2 / Math.sqrt(y2));
        if (t < seg.start - 1e-8 || t > seg.end + 1e-8) continue;
        const p = apply(seg.matrix, { x: alpha, y: heightAt(t) });
        if (p.y >= 1 - 1e-7 && !roots.some((r) => Math.abs(r - t) < 1e-7))
          roots.push(t);
      }
      roots.sort((a, b) => a - b);
      expect(roots.length).toBe(expected.length);
      close(
        roots,
        expected.map((c) => c.time),
        7,
      );
      for (const event of [...expected, ...[...expected].reverse()]) {
        const z = { x: alpha, y: event.height },
          reduced = reduce(z);
        expect(reduced.point.x).toBeCloseTo(0, 7);
        expect(reduced.point.y).toBeGreaterThanOrEqual(1 - 1e-7);
        for (let lift = 0; lift < 6; lift++) {
          const j = coverSheet(reduced.matrix, lift),
            ray = torusFareyRays[j];
          close(
            coverSurface(reduced.point, j),
            coverSurface({ x: 0, y: reduced.point.y }, ray.sheet),
            6,
          );
        }
      }
      expect(
        data.events.filter((e) => e.kind === "farey").map((e) => e.id),
      ).toEqual(expected.map((e) => e.id));
      // Many S/T crossings are not Farey crossings and cannot increment this word.
      expect(
        data.quotient.seams.some(
          (s) => !expected.some((c) => Math.abs(c.time - s.time) < 1e-7),
        ),
      ).toBe(true);
    });
  }

  it("keeps the entry, a1=1, terminal offsets and selectable zero-length runs", () => {
    const s = parseInput("13/20"),
      f = fareyCrossings(s, 12);
    expect(terms(s)).toEqual([0n, 1n, 1n, 1n, 6n]);
    expect(f.word).toBe("RLRRRRR");
    expect(f.crossings.map((c) => c.term)).toEqual([0, 2, 3, 4, 4, 4, 4, 4]);
    expect(coefficientAtTime(f.crossings, 0)).toBe(0);
    const a1 = coefficientInterval(f.crossings, 1, 12)!;
    expect(a1.start).toBe(f.crossings[0].time);
    expect(coefficientAtTime(f.crossings, (a1.start + a1.end) / 2)).toBe(1);
    expect(fareyCrossings(parseInput("1/2")).crossings).toHaveLength(1);
    for (const input of ["0", "3", "-2"]) {
      const f = fareyCrossings(parseInput(input));
      expect(f.onEdge).toBe(true);
      expect(f.crossings).toHaveLength(0);
      for (const t of [0, 0.5, 2, 6]) {
        const p = reduce({ x: Number(input), y: heightAt(t) }).point;
        expect(p.x).toBeCloseTo(0);
        expect(p.y).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
