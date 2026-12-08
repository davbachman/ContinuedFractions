import { visualColors } from "./visualColors";
import type { Crossing } from "../math/farey";
import { fareyEdgeStyle } from "./fareyColors";
import {
  torusFareyRays,
  surfaceFareyWidth,
  FareyCrossingCue,
  FareyCodingExplanation,
} from "./surfaceFarey";
import type { DomainFocus } from "./domainFocus";
import { useSurfaceRotation, rotationHint } from "./useSurfaceRotation";
import { rollCameraPoint } from "./geometry";
import {
  type SelectedRun,
  playbackRunParts,
  runPreviewCaption,
} from "./selectedRun";
import { useMemo, useState } from "react";
import {
  apply,
  reduce,
  tangent,
  type Point,
  type Segment,
} from "../math/modular";
import {
  coverSheet,
  coverSurface,
  embeddedTorus,
  hexCoordinates,
  hexVertex,
} from "../math/modularTorus";
import {
  coverSquare,
  squareHalfDomains,
  squareFareyEdges,
  squareTraceParts,
  type SquareHalf,
} from "../math/modularSquare";
import { heightAt } from "../math/trajectory";
import {
  DomainEdgeLegend,
  domainEdgeColor,
  domainEdgeDash,
} from "./domainEdges";
import {
  TranslucentSurface,
  type SurfacePoint,
  type SurfaceLine,
} from "./TranslucentSurface";
import { torusDomainColor } from "./torusDomains";
export function surfaceProjection(
  p: readonly number[],
  rotation: number,
  roll = 0,
) {
  const x = p[0] * Math.cos(rotation) - p[1] * Math.sin(rotation),
    d = p[0] * Math.sin(rotation) + p[1] * Math.cos(rotation);
  const q = rollCameraPoint(
    { x, y: p[2] * 0.85 - d * 0.52, depth: d * 0.85 + p[2] * 0.52 },
    roll,
  );
  return { x: 190 + q.x * 73, y: 190 - q.y * 95, depth: q.depth };
}
export const svgPath = (points: readonly Point[]) =>
  points
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(3)},${p.y.toFixed(3)}`)
    .join(" ");
export function ModularTorus({
  alpha,
  time,
  segments,
  limited,
  onSeek,
  lift,
  onLiftChange,
  selectedRun,
  domainFocus,
  crossings,
}: {
  alpha: number;
  time: number;
  segments: readonly Segment[];
  limited: boolean;
  onSeek: (t: number) => void;
  lift: number;
  onLiftChange: (lift: number) => void;
  selectedRun?: SelectedRun;
  domainFocus?: DomainFocus;
  crossings: readonly Crossing[];
}) {
  const [mode, setMode] = useState<"flat" | "surface">("flat"),
    [rotation, setRotation] = useState(-0.6),
    [roll, setRoll] = useState(0),
    [edges, setEdges] = useState(true),
    [farey, setFarey] = useState(true),
    [trail, setTrail] = useState(true),
    [labels, setLabels] = useState(true);
  const rotationControls = useSurfaceRotation(
    rotation,
    setRotation,
    mode === "surface",
    -0.6,
    roll,
    setRoll,
  );
  const selectedParts = playbackRunParts(
    selectedRun?.segments ?? [],
    alpha,
    time,
  );
  const active = segments.find((s) => time >= s.start && time <= s.end),
    z = { x: alpha, y: heightAt(time) },
    matrix = active?.matrix ?? reduce(z).matrix;
  const p = apply(matrix, z),
    sheet = coverSheet(matrix, lift),
    v = tangent(matrix, z, { x: 0, y: -z.y });
  const squareProjection = (p: Point) => ({
    x: 40 + 300 * p.x,
    y: 340 - 300 * p.y,
  });
  const project = (p: Point, j: number, half?: SquareHalf) =>
    mode === "flat"
      ? squareProjection(coverSquare(p, j, half))
      : surfaceProjection(coverSurface(p, j), rotation, roll);
  const current = project(p, sheet),
    moved = project(
      { x: p.x + v.x * 1e-5, y: p.y + v.y * 1e-5 },
      sheet,
      p.x < 0 ? "left" : "right",
    ),
    norm = Math.hypot(moved.x - current.x, moved.y - current.y) || 1;
  const flatTrail =
    mode === "flat" && trail
      ? playbackRunParts(segments, alpha, time)
          .filter((s) => !s.future)
          .flatMap((s) => squareTraceParts(s, alpha))
      : [];
  const flatSelected =
    mode === "flat"
      ? selectedParts.flatMap((s) => squareTraceParts(s, alpha))
      : [];
  const mesh = useMemo(() => {
    const out: { j: number; points: SurfacePoint[]; depth: number }[] = [];
    for (let j = 0; j < 6; j++)
      for (let r = 0; r < 16; r++)
        for (let u = 0; u < 12; u++) {
          const points = [
            [r, u],
            [r + 1, u],
            [r + 1, u + 1],
            [r, u + 1],
          ].map(([r, u]) => {
            const radius = 0.045 + (0.955 * r) / 16,
              t = u / 12,
              a = hexVertex(j),
              b = hexVertex(j + 1);
            return surfaceProjection(
              embeddedTorus(
                hexCoordinates({
                  x: radius * ((1 - t) * a.x + t * b.x),
                  y: radius * ((1 - t) * a.y + t * b.y),
                }),
              ),
              rotation,
              roll,
            );
          });
          out.push({
            j,
            points,
            depth: points.reduce((n, p) => n + p.depth, 0) / 4,
          });
        }
    return out.sort((a, b) => a.depth - b.depth);
  }, [rotation, roll]);
  const surfaceEdges: SurfaceLine[] = [
    ...Array.from({ length: 6 }, (_, j) => ({
      side: "T" as const,
      color: domainEdgeColor.T,
      width: 2.2,
      points: Array.from({ length: 81 }, (_, i) =>
        surfaceProjection(
          coverSurface(
            { x: -0.5, y: Math.sqrt(3) / 2 / (0.045 + (0.955 * i) / 80) },
            j,
          ),
          rotation,
          roll,
        ),
      ),
    })),
    ...Array.from({ length: 3 }, (_, j) => ({
      side: "S" as const,
      color: domainEdgeColor.S,
      width: 2.2,
      points: Array.from({ length: 81 }, (_, i) => {
        const x = -0.5 + i / 80;
        return surfaceProjection(
          coverSurface({ x, y: Math.sqrt(1 - x * x) }, j),
          rotation,
          roll,
        );
      }),
    })),
  ];
  const activeBoundary: SurfaceLine[] = [0, 1, 2, 3].map((edge) => {
    const a = hexVertex(sheet),
      b = hexVertex(sheet + 1);
    const corners = [
      { x: 0.045 * a.x, y: 0.045 * a.y },
      a,
      b,
      { x: 0.045 * b.x, y: 0.045 * b.y },
    ];
    const u = corners[edge === 2 ? 3 : edge],
      v = corners[edge === 2 ? 2 : (edge + 1) % 4];
    const side = edge === 3 ? undefined : edge === 1 ? "S" : "T";
    return {
      color:
        side && domainFocus?.seam === side ? domainEdgeColor[side] : "#344d43",
      width: side && domainFocus?.seam === side ? 5 : 2.5,
      dash: side ? domainEdgeDash[side] : undefined,
      points: Array.from({ length: 49 }, (_, i) =>
        surfaceProjection(
          embeddedTorus(
            hexCoordinates({
              x: u.x + ((v.x - u.x) * i) / 48,
              y: u.y + ((v.y - u.y) * i) / 48,
            }),
          ),
          rotation,
          roll,
        ),
      ),
    };
  });
  const surfaceTrail: SurfaceLine[] = segments.map((s) => {
    const points = s.points.filter((p) => p.time <= time),
      j = coverSheet(s.matrix, lift);
    if (time >= s.start && time <= s.end)
      points.push({ ...apply(s.matrix, z), time });
    return {
      points: points.map((p) =>
        surfaceProjection(coverSurface(p, j), rotation, roll),
      ),
      color: visualColors.trail,
      width: 2.5,
      trail: true,
      onSelect: () => onSeek((s.start + Math.min(time, s.end)) / 2),
    };
  });
  return (
    <>
      <div
        className="quotient-mode"
        role="group"
        aria-label="Punctured torus display"
      >
        <button
          className={mode === "flat" ? "active" : ""}
          onClick={() => setMode("flat")}
        >
          Farey square
        </button>
        <button
          className={mode === "surface" ? "active" : ""}
          onClick={() => setMode("surface")}
        >
          Torus 3D
        </button>
      </div>
      <div className="topology-options">
        <label>
          <input
            type="checkbox"
            checked={edges}
            onChange={(e) => setEdges(e.target.checked)}
          />
          Modular domains
        </label>
        <label>
          <input
            type="checkbox"
            checked={farey}
            onChange={(e) => setFarey(e.target.checked)}
          />
          Farey edges
        </label>
        <label>
          <input
            type="checkbox"
            checked={trail}
            onChange={(e) => setTrail(e.target.checked)}
          />
          Cover trail
        </label>
        <label>
          <input
            type="checkbox"
            checked={labels}
            disabled={!edges}
            onChange={(e) => setLabels(e.target.checked)}
          />
          Sheet labels
        </label>
        <label>
          Lift{" "}
          <select
            aria-label="Cover lift"
            value={lift}
            onChange={(e) => onLiftChange(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
      </div>
      <svg
        {...rotationControls}
        className="topology-svg"
        viewBox="0 0 380 380"
        role="img"
        aria-label={
          mode === "flat"
            ? "Six-sheet punctured torus square with two Farey triangles"
            : "Schematic six-sheet punctured torus"
        }
        data-sheet={sheet}
        data-current-domain={domainFocus?.key}
        data-seam={domainFocus?.seam}
        data-trail-segments={
          trail ? segments.filter((s) => s.start <= time).length : 0
        }
      >
        {mode === "flat" ? (
          <>
            {squareHalfDomains.map((cell) => (
              <path
                key={`${cell.sheet}-${cell.half}`}
                d={
                  svgPath(
                    [cell.cusp, cell.midpoint, cell.center].map(
                      squareProjection,
                    ),
                  ) + "Z"
                }
                fill={edges ? torusDomainColor(cell.sheet) : "#e3e9df"}
                fillOpacity={edges && cell.sheet === sheet ? 0.48 : 0.32}
                data-domain-sheet={cell.sheet}
                data-active-sheet={cell.sheet === sheet}
                data-farey-triangle={cell.triangle}
              />
            ))}
            {edges &&
              squareHalfDomains
                .filter((c) => c.half === "left")
                .map((cell) => (
                  <g key={cell.sheet} fill="none">
                    <path
                      data-domain-side="T"
                      d={svgPath(
                        [cell.cusp, cell.center].map(squareProjection),
                      )}
                      stroke={domainEdgeColor.T}
                      strokeDasharray={domainEdgeDash.T.join(" ")}
                      strokeWidth={
                        domainFocus?.seam === "T" &&
                        (cell.sheet === sheet || (cell.sheet + 5) % 6 === sheet)
                          ? 5
                          : 2
                      }
                    />
                    <path
                      data-domain-side="S"
                      d={svgPath(
                        [cell.midpoint, cell.center].map(squareProjection),
                      )}
                      stroke={domainEdgeColor.S}
                      strokeWidth={
                        domainFocus?.seam === "S" &&
                        (cell.sheet === sheet || (cell.sheet + 3) % 6 === sheet)
                          ? 5
                          : 2
                      }
                    />
                  </g>
                ))}
            {farey &&
              squareFareyEdges.map((edge, i) => (
                <path
                  key={i}
                  data-projected-farey-edge={edge.edge}
                  d={svgPath([edge.from, edge.to].map(squareProjection))}
                  fill="none"
                  stroke={fareyEdgeStyle.color}
                  strokeWidth={surfaceFareyWidth}
                >
                  <title>
                    Farey edge {edge.edge + 1}
                    {edge.edge
                      ? "; opposite sides identified"
                      : "; shared diagonal"}
                  </title>
                </path>
              ))}
            <g className="svg-muted" textAnchor="middle">
              <text x={190} y={32}>
                A →
              </text>
              <text x={190} y={360}>
                A →
              </text>
              <text x={23} y={194}>
                B ↑
              </text>
              <text x={357} y={194}>
                B ↑
              </text>
            </g>
            {[
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ].map((corner, i) => {
              const q = squareProjection(corner);
              return (
                <circle
                  key={i}
                  data-removed-cusp={i}
                  cx={q.x}
                  cy={q.y}
                  r={5}
                  fill="#fbfbf6"
                  stroke="#405e50"
                  strokeDasharray="2 2"
                >
                  <title>Same removed puncture</title>
                </circle>
              );
            })}
          </>
        ) : (
          <>
            <TranslucentSurface
              faces={mesh.map((cell) => ({
                points: cell.points,
                color: edges ? torusDomainColor(cell.j) : "#b6cbb2",
              }))}
              lines={[
                ...(edges ? [...surfaceEdges, ...activeBoundary] : []),
                ...(farey
                  ? torusFareyRays.map((ray) => ({
                      fareyEdge: ray.edge,
                      sheet: ray.sheet,
                      points: ray.points.map((p) =>
                        surfaceProjection(
                          coverSurface(p, ray.sheet),
                          rotation,
                          roll,
                        ),
                      ),
                      color: fareyEdgeStyle.color,
                      width: surfaceFareyWidth,
                    }))
                  : []),
                ...(trail ? surfaceTrail : []),
                ...selectedParts.map((s) => ({
                  points: s.points.map((p) =>
                    surfaceProjection(
                      coverSurface(p, coverSheet(s.matrix, lift)),
                      rotation,
                      roll,
                    ),
                  ),
                  color: visualColors.trail,
                  width: s.future ? 2 : 4,
                  dash: s.future ? [4, 4] : [],
                  futureRun: s.future,
                  selectedRun: selectedRun?.term,
                  onSelect: () => onSeek((s.start + s.end) / 2),
                })),
              ]}
            />
          </>
        )}
        {labels &&
          edges &&
          (mode === "flat"
            ? squareHalfDomains.map((cell) => {
                const a = squareProjection({
                  x: (cell.cusp.x + cell.midpoint.x + cell.center.x) / 3,
                  y: (cell.cusp.y + cell.midpoint.y + cell.center.y) / 3,
                });
                return (
                  <text
                    key={`${cell.sheet}-${cell.half}`}
                    x={a.x}
                    y={a.y + 4}
                    textAnchor="middle"
                    fill="#163d32"
                    fontSize={11}
                  >
                    T{["⁰", "¹", "²", "³", "⁴", "⁵"][cell.sheet]}ℱ
                  </text>
                );
              })
            : [0, 1, 2, 3, 4, 5].map((j) => {
                const a = project({ x: 0.2, y: 1 / 0.65 }, j);
                return (
                  <text
                    key={j}
                    x={a.x}
                    y={a.y}
                    textAnchor="middle"
                    fill="#163d32"
                    fontSize={13}
                  >
                    T{["⁰", "¹", "²", "³", "⁴", "⁵"][j]}ℱ
                  </text>
                );
              }))}
        {flatTrail.map((s, i) => (
          <path
            key={`trail-${i}`}
            data-surface-trail="true"
            data-square-half={s.half}
            data-square-sheet={coverSheet(s.matrix, lift)}
            d={svgPath(
              s.points.map((p) =>
                project(p, coverSheet(s.matrix, lift), s.half),
              ),
            )}
            fill="none"
            stroke={visualColors.trail}
            strokeWidth={2}
            onClick={() => onSeek((s.start + s.end) / 2)}
          />
        ))}
        {flatSelected.map((s, i) => (
          <path
            key={`selected-${i}`}
            data-selected-run={selectedRun?.term}
            data-run-phase={s.future ? "future" : "traveled"}
            data-square-half={s.half}
            data-square-sheet={coverSheet(s.matrix, lift)}
            d={svgPath(
              s.points.map((p) =>
                project(p, coverSheet(s.matrix, lift), s.half),
              ),
            )}
            fill="none"
            stroke={visualColors.trail}
            strokeWidth={s.future ? 2 : 4}
            strokeDasharray={s.future ? "4 4" : undefined}
            strokeOpacity={s.future ? 0.45 : undefined}
            onClick={() => onSeek((s.start + s.end) / 2)}
          />
        ))}
        <line
          x1={current.x}
          y1={current.y}
          x2={current.x + (16 * (moved.x - current.x)) / norm}
          y2={current.y + (16 * (moved.y - current.y)) / norm}
          stroke={visualColors.trail}
          strokeWidth={2}
        />
        <circle
          data-moving-surface-point="true"
          cx={current.x}
          cy={current.y}
          r={5}
          fill={visualColors.point}
          stroke="white"
          strokeWidth={2}
        />
        {farey && (
          <FareyCrossingCue crossings={crossings} time={time} point={current} />
        )}
        {selectedRun && (
          <text
            x={14}
            y={18}
            fill={selectedRun.color}
            fontSize={11}
            stroke="#fbfbf6"
            strokeWidth={3}
            paintOrder="stroke"
            data-run-label={selectedRun.term}
          >
            {selectedRun.term === 0
              ? "a₀ · starting bracket"
              : selectedRun.segments.length
                ? `a${selectedRun.term} · selected interval`
                : `a${selectedRun.term} · outside display`}
          </text>
        )}
      </svg>
      {mode === "surface" && <p className="rotation-hint">{rotationHint}</p>}
      {(edges || farey) && <DomainEdgeLegend domain={edges} farey={farey} />}
      {selectedRun && <p className="quotient-caption">{runPreviewCaption}</p>}
      <p className="quotient-caption">
        Sheet {sheet} ·{" "}
        {!edges
          ? "modular domains hidden."
          : mode === "flat"
            ? "darker pieces contain the moving point’s domain."
            : "outlined domain contains the moving point."}
        {domainFocus?.seam ? ` ${domainFocus.seam} seam.` : ""}
        {farey && " Three green edges bound two ideal Farey triangles."}
        {mode === "flat" &&
          " Opposite sides identify; all four corners are the same removed cusp."}
      </p>
      <details className="workspace-details">
        <summary>About this cover</summary>
        {edges && (
          <div className="domain-edge-legend" aria-label="Cover sheet colors">
            <span>Cover sheets</span>
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <span key={j}>
                <i style={{ background: torusDomainColor(j) }} />
                {j}
              </span>
            ))}
          </div>
        )}
        <p className="quotient-caption">
          When modular domains are shown, muted fills identify cover sheets. The
          geodesic stays red; a thicker segment marks the traveled part of the
          selected coefficient’s interval.
        </p>
        <p className="quotient-caption">
          Sheet {sheet} · χ(T)=1, χ(S)=3 · one cusp of width 6 · genus 1.{" "}
          {limited
            ? "Trajectory stops at the existing precision cutoff."
            : "Same H² trajectory; reverse and seeking preserve its lift."}
        </p>
        <p className="quotient-caption">
          This is the six-sheeted commutator cover, not Γ(2). The square cuts it
          along two Farey edges; the third is its diagonal. Each ideal triangle
          contains six reflection triangles, colored by the same six modular
          sheets as H² and the 3D torus. Blue T and orange S seams subdivide the
          triangles. Crossing an outer green side wraps to the opposite side; a
          path is drawn separately on each side of that cut. The four removed
          corners represent one cusp of width six. These are schematic displays
          of the same hyperbolic surface, not isometric Euclidean embeddings.
        </p>
        <FareyCodingExplanation />
        <p className="quotient-caption">
          The endpoint α is not a homology slope on this torus. A cusp-to-cusp
          trajectory is not automatically simple or closed.
        </p>
      </details>
    </>
  );
}
