import { visualColors, DOMAIN_FILL_OPACITY } from "./visualColors";
import type { DomainFocus } from "./domainFocus";
import type { SelectedRun } from "./selectedRun";
import {
  flip,
  triangulationPath,
  type TriangulationState,
  type Triangulation,
} from "../math/triangulation";
import {
  planeTriangle,
  insidePolygon,
  flipColors,
} from "./triangulationGeometry";
import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut, LocateFixed, Move } from "lucide-react";
import { type Scene } from "../state";
import { approximate, convergents, terms } from "../math/continuedFraction";
import { visibleFarey, type Crossing } from "../math/farey";
import { rational, label, value, type Rational, snap } from "../math/rational";
import { domainEdgeColor, domainEdgeDash } from "./domainEdges";
import { visibleModularArcs } from "./modularGeometry";
import { visibleArcParts } from "./visibleArc";
import { torusDomainColor, visibleTorusDomains } from "./torusDomains";
import { cameraScale, endpointAtPointer, zoomFromVerticalDrag } from "./camera";
import { triangleCenter } from "./fareyDisk";
import { stageColor } from "./dissectionColors";
import { heightAt } from "../math/trajectory";
import {
  fareyTriangleColor,
  visibleFareyTriangles,
  FAREY_FILL_OPACITY,
  fareyEdgeStyle,
} from "./fareyColors";
type Props = {
  domainFocus?: DomainFocus;
  inspection?: { rational: Rational; label: string; color: string };
  selectedRun?: SelectedRun;
  selectedEdge?: number;
  scene: Scene;
  torusLift?: number;
  colorFarey?: boolean;
  triangulation?: Triangulation;
  flipPath?: TriangulationState;
  onFlipTriangle?: (edge: number) => void;
  crossings: readonly Crossing[];
  selectedTerm: number;
  onInspect: (r: Rational) => void;
  onEndpointStart: () => void;
  onEndpointMove: (r: Rational) => void;
  onEndpointEnd: (cancelled: boolean) => void;
};
export function HalfPlane({
  domainFocus,
  inspection,
  selectedRun,
  selectedEdge,
  scene,
  torusLift,
  colorFarey = true,
  triangulation,
  flipPath,
  onFlipTriangle,
  crossings,
  selectedTerm,
  onInspect,
  onEndpointStart,
  onEndpointMove,
  onEndpointEnd,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [size, setSize] = useState({ width: 800, height: 430 }),
    [zoom, setZoom] = useState(1),
    [baseCenter, setBaseCenter] = useState(() => approximate(scene.spec)),
    [anchorTime, setAnchorTime] = useState(scene.time);
  const triangleTargets = useRef<
    { edge: number; points: { x: number; y: number }[] }[]
  >([]);
  const targets = useRef<
      { x: number; y: number; radius: number; r: Rational }[]
    >([]),
    drag = useRef<{
      x: number;
      y: number;
      center: number;
      scale: number;
      endpoint: boolean;
      lastX: number;
    } | null>(null),
    pointers = useRef(new Map<number, { x: number; y: number }>()),
    zoomGesture = useRef<{ lastY: number } | null>(null);
  const pointerMidpointY = () => {
    const points = [...pointers.current.values()];
    return points.reduce((sum, p) => sum + p.y, 0) / points.length;
  };
  function releasePointer(id: number, cancelled: boolean) {
    if (!pointers.current.delete(id)) return;
    if (zoomGesture.current) {
      // Do not turn the remaining finger into an endpoint edit or a pan.
      if (!pointers.current.size) zoomGesture.current = null;
      else zoomGesture.current.lastY = pointerMidpointY();
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.endpoint) onEndpointEnd(cancelled);
    else if (!cancelled && Math.abs(d.lastX - d.x) < 4) {
      const neighbor = triangleTargets.current.find((t) =>
        insidePolygon({ x: d.x, y: d.y }, t.points),
      );
      if (neighbor && onFlipTriangle) {
        onFlipTriangle(neighbor.edge);
        return;
      }
      const target = targets.current
        .filter(
          (t) => Math.hypot(t.x - d.x, t.y - d.y) <= Math.max(t.radius, 8),
        )
        .sort((a, b) => a.radius - b.radius)[0];
      if (target) onInspect(target.r);
    }
  }
  const alpha = approximate(scene.spec),
    y = heightAt(scene.time),
    scale = cameraScale(size.height, zoom, scene.time, scene.follow, alpha),
    anchorScale = cameraScale(
      size.height,
      zoom,
      anchorTime,
      scene.follow,
      alpha,
    ),
    center = alpha + ((baseCenter - alpha) * anchorScale) / scale,
    bottom = size.height - 32;
  const toWorld = (x: number) => center + (x - size.width / 2) / scale;
  useEffect(() => {
    if (drag.current?.endpoint) return;
    setBaseCenter(approximate(scene.spec));
    setAnchorTime(scene.time);
    setZoom(1);
  }, [scene.spec]);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (drag.current || zoomGesture.current) return;
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? node.clientHeight
            : 1;
      setZoom((z) => zoomFromVerticalDrag(z, event.deltaY * unit));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    const parent = canvas.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(
      ([entry]) =>
        entry.contentRect.width > 0 &&
        entry.contentRect.height > 60 &&
        setSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        }),
    );
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const node = canvas.current;
    if (!node || size.width < 1 || size.height < 60) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    node.width = size.width * dpr;
    node.height = size.height * dpr;
    const ctx = node.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size.width, size.height);
    targets.current = [];
    triangleTargets.current = [];
    const X = (x: number) => size.width / 2 + (x - center) * scale,
      Y = (y: number) => bottom - y * scale,
      min = toWorld(0),
      max = toWorld(size.width);
    const strokeArc = (x: number, radius: number, from: number, to: number) => {
      const margin = (ctx.lineWidth + 2) / scale;
      const dashPeriod = ctx.getLineDash().reduce((sum, n) => sum + n, 0);
      for (const part of visibleArcParts(
        x,
        radius,
        from,
        to,
        min - margin,
        max + margin,
        (bottom + 4) / scale,
      )) {
        ctx.beginPath();
        ctx.lineDashOffset = dashPeriod
          ? (part.offset * scale) % dashPeriod
          : 0;
        ctx.arc(
          X(x),
          bottom,
          radius * scale,
          -part.from,
          -part.to,
          part.to > part.from,
        );
        ctx.stroke();
      }
      ctx.lineDashOffset = 0;
    };
    const geometry = visibleFarey(min, max, scale);
    const tiles =
      !scene.overlays.modular || (torusLift === undefined && !domainFocus)
        ? []
        : visibleTorusDomains(
            geometry,
            min,
            max,
            scale,
            bottom,
            torusLift ?? 0,
          );
    node.dataset.torusDomainCount = String(tiles.length);
    node.dataset.torusLift = torusLift === undefined ? "" : String(torusLift);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size.width, bottom);
    ctx.clip();
    const triangles =
      scene.overlays.modular &&
      colorFarey &&
      torusLift === undefined &&
      scene.overlays.farey
        ? visibleFareyTriangles(geometry, min, max)
        : [];
    node.dataset.fareyTriangleCount = String(triangles.length);
    ctx.globalAlpha = FAREY_FILL_OPACITY;
    for (const triangle of triangles) {
      const finite = triangle
        .filter((r) => r.q)
        .sort((a, b) => (a.p * b.q < b.p * a.q ? -1 : 1));
      // Analytic semicircles avoid polygon facets when the H² camera zooms.
      const arc = (a: Rational, b: Rational) => {
        const delta = Number(b.p * a.q - a.p * b.q) / Number(a.q * b.q);
        ctx.arc(
          X(value(a) + delta / 2),
          bottom,
          (Math.abs(delta) * scale) / 2,
          delta > 0 ? Math.PI : 0,
          delta > 0 ? 2 * Math.PI : -Math.PI,
          delta < 0,
        );
      };
      ctx.beginPath();
      if (finite.length === 2) {
        ctx.moveTo(X(value(finite[0])), 0);
        ctx.lineTo(X(value(finite[1])), 0);
        ctx.lineTo(X(value(finite[1])), bottom);
        arc(finite[1], finite[0]);
      } else {
        ctx.moveTo(X(value(finite[0])), bottom);
        arc(finite[0], finite[2]);
        arc(finite[2], finite[1]);
        arc(finite[1], finite[0]);
      }
      ctx.closePath();
      ctx.fillStyle = fareyTriangleColor(triangle);
      ctx.fill();
    }
    ctx.globalAlpha = DOMAIN_FILL_OPACITY;
    for (const tile of tiles) {
      if (torusLift !== undefined) {
        ctx.beginPath();
        tile.boundaries.forEach((boundary, i) => {
          if (boundary.kind === "line") {
            if (i === 0) ctx.moveTo(X(boundary.from.x), Y(boundary.from.y));
            else ctx.lineTo(X(boundary.from.x), Y(boundary.from.y));
            ctx.lineTo(X(boundary.to.x), Y(boundary.to.y));
          } else {
            const { x, radius, from, to } = boundary;
            if (i === 0)
              ctx.moveTo(
                X(x + radius * Math.cos(from)),
                Y(radius * Math.sin(from)),
              );
            ctx.arc(X(x), bottom, radius * scale, -from, -to, to > from);
          }
        });
        ctx.closePath();
        ctx.fillStyle = torusDomainColor(tile.sheet);
        ctx.fill();
      }
      if (domainFocus?.key === tile.key) {
        ctx.save();
        ctx.globalAlpha = 1;
        for (const index of [0, 2]) {
          const b = tile.boundaries[index],
            side = index === 0 ? "S" : "T";
          ctx.strokeStyle =
            domainFocus.seam === side ? domainEdgeColor[side] : "#344d43";
          ctx.lineWidth = domainFocus.seam === side ? 5 : 2.5;
          ctx.setLineDash(domainEdgeDash[side]);
          ctx.beginPath();
          if (b.kind === "line") {
            ctx.moveTo(X(b.from.x), Y(b.from.y));
            ctx.lineTo(X(b.to.x), Y(b.to.y));
            ctx.stroke();
          } else strokeArc(b.x, b.radius, b.from, b.to);
        }
        ctx.restore();
      }
    }
    ctx.restore();
    if (triangulation) {
      const draw = (
        tri: Triangulation,
        color?: string,
        width = fareyEdgeStyle.currentWidth,
      ) => {
        const points = planeTriangle(tri, bottom / scale).map((p) => ({
          x: X(p.x),
          y: Y(p.y),
        }));
        if (!points.length) return points;
        ctx.beginPath();
        points.forEach((p, i) =>
          i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
        );
        ctx.closePath();
        if (color) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.stroke();
        }
        return points;
      };
      for (let i = 0; i < 3; i++)
        triangleTargets.current.push({
          edge: i,
          points: draw(
            flip(triangulation, i),
            flipPath ? flipColors[i] + "80" : undefined,
            fareyEdgeStyle.neighborWidth,
          ),
        });
      if (flipPath || scene.overlays.farey)
        draw(triangulation, fareyEdgeStyle.currentColor);
    }
    const edge = (l: number, r: number, color: string, width = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      strokeArc((l + r) / 2, (r - l) / 2, Math.PI, 0);
    };
    if (scene.overlays.ford) {
      const rationals = new Map<string, Rational>();
      geometry.forEach((e) => {
        rationals.set(label(e.left), e.left);
        rationals.set(label(e.right), e.right);
      });
      convergents(terms(scene.spec, 30)).forEach((r) =>
        rationals.set(label(r), r),
      );
      for (const r of rationals.values()) {
        const v = value(r),
          radius = scale / (2 * Number(r.q) ** 2);
        if (radius < 2 || v < min - 1 || v > max + 1) continue;
        const cx = X(v),
          cy = Y(radius / scale);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = "#b7caba24";
        ctx.fill();
        ctx.strokeStyle = "#7b9b8270";
        ctx.lineWidth = 1;
        ctx.stroke();
        targets.current.push({ x: cx, y: cy, radius, r });
        if (scene.overlays.labels && radius > 15) {
          ctx.fillStyle = "#56785f";
          ctx.font = "11px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.fillText(label(r), cx, cy + 4);
        }
      }
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#7b9b8270";
      ctx.beginPath();
      ctx.moveTo(0, Y(1));
      ctx.lineTo(size.width, Y(1));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (scene.overlays.farey) {
      for (const e of geometry)
        edge(
          value(e.left),
          value(e.right),
          fareyEdgeStyle.color,
          fareyEdgeStyle.width,
        );
      ctx.strokeStyle = fareyEdgeStyle.color;
      ctx.lineWidth = fareyEdgeStyle.width;
      for (let n = Math.ceil(min); n <= max; n++) {
        ctx.beginPath();
        ctx.moveTo(X(n), 0);
        ctx.lineTo(X(n), bottom);
        ctx.stroke();
      }
    }
    const modularArcs = scene.overlays.modular
      ? visibleModularArcs(geometry, min, max, scale, bottom)
      : [];
    node.dataset.modularArcCount = String(modularArcs.length);
    ctx.lineWidth = 1.35;
    for (const arc of modularArcs) {
      ctx.strokeStyle = domainEdgeColor[arc.side];
      ctx.setLineDash(domainEdgeDash[arc.side]);
      ctx.beginPath();
      if (arc.kind === "vertical") {
        ctx.moveTo(X(arc.x), Y(arc.low));
        ctx.lineTo(X(arc.x), Y(Math.min(arc.high, bottom / scale)));
        ctx.stroke();
      } else strokeArc(arc.x, arc.radius, arc.high, arc.low);
    }
    ctx.setLineDash([]);
    if (triangulation) {
      if (flipPath)
        triangulation.forEach((_, i) => {
          const a = triangulation[(i + 1) % 3],
            b = triangulation[(i + 2) % 3];
          ctx.strokeStyle = flipColors[i];
          ctx.lineWidth = selectedEdge === i ? 4 : 2;
          if (!a.q || !b.q) {
            const x = X(value(a.q ? a : b));
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, bottom);
            ctx.stroke();
          } else
            edge(
              Math.min(value(a), value(b)),
              Math.max(value(a), value(b)),
              flipColors[i],
              selectedEdge === i ? 4 : 2,
            );
        });
      ctx.font = "bold 12px ui-monospace, monospace";
      triangulation.forEach((r, i) => {
        const x = r.q ? X(value(r)) : size.width - 32;
        if (x < 0 || x > size.width) return;
        ctx.fillStyle = flipColors[i];
        ctx.textAlign = "center";
        ctx.fillText(label(r), x, r.q ? bottom - 8 : 18);
      });
    }
    if (scene.overlays.farey && !flipPath)
      for (const e of crossings.filter((e) => e.term === selectedTerm))
        edge(
          value(e.left),
          value(e.right),
          fareyEdgeStyle.color,
          fareyEdgeStyle.selectedWidth,
        );
    if (flipPath) {
      const path = triangulationPath(flipPath);
      for (let i = 0; i < flipPath.steps.length; i++) {
        const a = triangleCenter(path[i]),
          b = triangleCenter(path[i + 1]);
        const ax = value(a.x),
          bx = value(b.x);
        ctx.beginPath();
        if (Math.abs(ax - bx) < 1e-15) {
          ctx.moveTo(X(ax), Y(a.y));
          ctx.lineTo(X(bx), Y(b.y));
        } else {
          const dx = bx - ax,
            offset = (dx * dx + b.y * b.y - a.y * a.y) / (2 * dx);
          const cx = ax + offset,
            radius = Math.hypot(offset, a.y);
          const start = Math.atan2(-a.y, ax - cx),
            end = Math.atan2(-b.y, bx - cx);
          ctx.arc(X(cx), bottom, radius * scale, start, end, end < start);
        }
        const step = flipPath.steps[i];
        ctx.strokeStyle = stageColor(step.term ?? 0);
        ctx.lineWidth = step.term === selectedTerm ? 3.5 : 1.6;
        ctx.globalAlpha = i < flipPath.cursor ? 1 : 0.35;
        ctx.setLineDash(i < flipPath.cursor ? [] : [3, 3]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    }
    if (scene.overlays.trajectory) {
      const x = X(alpha);
      ctx.strokeStyle = visualColors.trail + "57";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = visualColors.trail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, Y(2));
      ctx.lineTo(x, Y(y));
      ctx.stroke();
      if (selectedRun?.segments.length) {
        ctx.beginPath();
        ctx.moveTo(x, Y(heightAt(selectedRun.segments[0].start)));
        ctx.lineTo(x, Y(heightAt(selectedRun.segments.at(-1)!.end)));
        ctx.strokeStyle = "#fffdf7";
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = visualColors.trail;
        ctx.lineWidth = 5;
        ctx.stroke();
        for (const t of [
          selectedRun.segments[0].start,
          selectedRun.segments.at(-1)!.end,
        ]) {
          ctx.beginPath();
          ctx.arc(x, Y(heightAt(t)), 4, 0, 2 * Math.PI);
          ctx.fillStyle = "#fffdf7";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        const labelY = Y(heightAt(selectedRun.segments[0].start));
        if (labelY > 20 && labelY < bottom - 20) {
          ctx.font = "bold 12px ui-monospace, monospace";
          ctx.fillStyle = selectedRun.color;
          ctx.textAlign = "left";
          ctx.fillText(`a${selectedRun.term}`, x + 9, labelY - 5);
        }
      }
      for (const e of crossings) {
        if (e.time > scene.time) continue;
        ctx.beginPath();
        ctx.arc(x, Y(e.height), 3, 0, Math.PI * 2);
        ctx.fillStyle = visualColors.trail;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, Y(y), 12, 0, Math.PI * 2);
      ctx.fillStyle = visualColors.point + "20";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, Y(y), 5, 0, Math.PI * 2);
      ctx.fillStyle = visualColors.point;
      ctx.fill();
      ctx.strokeStyle = "#fffdf7";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const endpointX = X(alpha);
    ctx.beginPath();
    ctx.arc(endpointX, bottom, 8, 0, 2 * Math.PI);
    ctx.fillStyle = "#fbfbf6";
    ctx.fill();
    ctx.strokeStyle = visualColors.endpoint;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = "bold 16px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = visualColors.endpoint;
    ctx.fillText("α", endpointX, bottom - 14);
    ctx.strokeStyle = "#c7cdc2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, bottom);
    ctx.lineTo(size.width, bottom);
    ctx.stroke();
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillStyle = "#788077";
    ctx.textAlign = "center";
    const tickStep = Math.max(
      Math.pow(10, Math.floor(Math.log10(80 / scale))),
      Math.pow(10, Math.ceil(Math.log10(55 / scale))) / 2,
    );
    for (
      let x = Math.ceil(min / tickStep) * tickStep;
      x <= max;
      x += tickStep
    ) {
      ctx.fillText(
        x.toFixed(Math.max(0, -Math.floor(Math.log10(tickStep)))),
        X(x),
        bottom + 19,
      );
    }
    if (scene.overlays.convergents) {
      for (const r of convergents(terms(scene.spec, 12))) {
        const x = X(value(r));
        if (x < 0 || x > size.width) continue;
        ctx.beginPath();
        ctx.arc(x, bottom, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#285d51";
        ctx.fill();
      }
    }
    if (inspection && (scene.overlays.convergents || scene.overlays.ford)) {
      const r = inspection.rational,
        x = r.q ? X(value(r)) : size.width - 22;
      if (!r.q && scene.overlays.ford) {
        ctx.strokeStyle = inspection.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, Y(1));
        ctx.lineTo(size.width, Y(1));
        ctx.stroke();
        ctx.font = "bold 12px ui-monospace, monospace";
        ctx.textAlign = "right";
        ctx.fillStyle = inspection.color;
        ctx.fillText("∞ · Ford horocycle y = 1", size.width - 10, Y(1) - 9);
      } else if (r.q && x >= -20 && x <= size.width + 20) {
        ctx.strokeStyle = inspection.color;
        ctx.lineWidth = 3;
        if (scene.overlays.ford && r.q) {
          const radius = scale / Number(2n * r.q * r.q);
          ctx.beginPath();
          ctx.arc(x, bottom - radius, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, bottom, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#fbfbf6";
        ctx.fill();
        ctx.stroke();
        ctx.font = "bold 12px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = inspection.color;
        ctx.fillText(
          `${inspection.label} = ${label(r)}`,
          Math.max(65, Math.min(size.width - 65, x)),
          bottom - 24,
        );
      }
    }
  }, [
    domainFocus,
    inspection,
    selectedRun,
    selectedEdge,
    scene,
    size,
    zoom,
    crossings,
    selectedTerm,
    triangulation,
    flipPath,
    torusLift,
    colorFarey,
    scale,
    center,
    bottom,
    alpha,
    y,
  ]);
  return (
    <div className="canvas-wrap">
      <canvas
        ref={canvas}
        data-current-domain={domainFocus?.key}
        data-seam={domainFocus?.seam}
        data-inspected-rational={
          inspection ? label(inspection.rational) : undefined
        }
        data-selected-run={selectedRun?.term}
        data-flip-path={flipPath ? flipPath.steps.length : undefined}
        data-flip-cursor={flipPath?.cursor}
        data-triangulation={triangulation?.map(label).join(" | ")}
        data-farey-coloring={colorFarey}
        data-triangle-color={
          colorFarey && triangulation
            ? fareyTriangleColor(triangulation)
            : undefined
        }
        data-selected-term={selectedTerm}
        data-scale={scale}
        data-manual-zoom={zoom}
        data-point-y={bottom - y * scale}
        data-alpha-x={size.width / 2 + (alpha - center) * scale}
        aria-label={`Upper half-plane. Vertical geodesic at ${label(scene.spec.kind === "rational" ? scene.spec.value : snap(alpha, 100))}; height ${y.toPrecision(4)}. Use the labeled controls and rational inspector for keyboard access.`}
        role="img"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          e.currentTarget.setPointerCapture(e.pointerId);
          if (pointers.current.size >= 2 || zoomGesture.current) {
            if (drag.current?.endpoint) onEndpointEnd(false);
            drag.current = null;
            zoomGesture.current = { lastY: pointerMidpointY() };
            return;
          }
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left,
            py = e.clientY - rect.top;
          setBaseCenter(center);
          setAnchorTime(scene.time);
          drag.current = {
            x,
            y: py,
            center,
            scale,
            endpoint:
              Math.abs(x - (size.width / 2 + (alpha - center) * scale)) < 18 &&
              Math.abs(py - bottom) < 25,
            lastX: x,
          };
          if (drag.current.endpoint) onEndpointStart();
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (zoomGesture.current) {
            if (pointers.current.size >= 2) {
              const midpoint = pointerMidpointY();
              const delta = midpoint - zoomGesture.current.lastY;
              zoomGesture.current.lastY = midpoint;
              setZoom((z) => zoomFromVerticalDrag(z, delta));
            }
            return;
          }
          if (!drag.current) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          drag.current.lastX = x;
          const d = drag.current;
          if (d.endpoint) {
            const world =
              d.center +
              (Math.max(0, Math.min(size.width, x)) - size.width / 2) / d.scale;
            onEndpointMove(endpointAtPointer(world, d.scale));
          } else setBaseCenter(d.center - (x - d.x) / d.scale);
        }}
        onPointerCancel={(e) => releasePointer(e.pointerId, true)}
        onLostPointerCapture={(e) => releasePointer(e.pointerId, true)}
        onPointerUp={(e) => {
          releasePointer(e.pointerId, false);
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
      />
      <div className="plot-coordinate">
        ℍ² <span>z = α + iy</span>
      </div>
      <div className="plot-tools">
        <button
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(z * 1.5, 10000))}
        >
          <ZoomIn size={16} />
        </button>
        <button
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(z / 1.5, 0.4))}
        >
          <ZoomOut size={16} />
        </button>
        <button
          aria-label="Reset camera"
          onClick={() => {
            setZoom(1);
            setBaseCenter(alpha);
            setAnchorTime(scene.time);
          }}
        >
          <LocateFixed size={16} />
        </button>
        <button
          aria-label="Pan left"
          onClick={() => {
            setBaseCenter(center - 100 / scale);
            setAnchorTime(scene.time);
          }}
        >
          ←
        </button>
        <button
          aria-label="Pan right"
          onClick={() => {
            setBaseCenter(center + 100 / scale);
            setAnchorTime(scene.time);
          }}
        >
          →
        </button>
      </div>
      <div className="plot-hint">
        <Move size={12} /> Drag to pan · drag α to move · two fingers ↑ zoom in
        / ↓ out
      </div>
      <span className="boundary-label">ideal boundary · y = 0</span>
    </div>
  );
}
