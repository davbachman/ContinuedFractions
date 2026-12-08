import { coefficientInterval } from "../math/coefficientTimeline";
import { apply, type Segment } from "../math/modular";
import type { Crossing } from "../math/farey";
import { heightAt } from "../math/trajectory";
export type SelectedRun = { segments: Segment[]; term: number; color: string };
/** Split the inspection overlay at the playback head, within each modular chart.
 * Future chart visits are a preview, not part of the traveled geodesic.
 */
export function playbackRunParts(
  segments: readonly Segment[],
  alpha: number,
  time: number,
) {
  return segments.flatMap((segment) =>
    [false, true].flatMap((future) => {
      const start = future ? Math.max(time, segment.start) : segment.start;
      const end = future ? segment.end : Math.min(time, segment.end);
      if (end - start < 1e-10) return [];
      const at = (t: number) => ({
        ...apply(segment.matrix, { x: alpha, y: heightAt(t) }),
        time: t,
      });
      return [
        {
          ...segment,
          start,
          end,
          points: [
            at(start),
            ...segment.points.filter((p) => p.time > start && p.time < end),
            at(end),
          ],
          future,
        },
      ];
    }),
  );
}
export const runPreviewCaption =
  "Solid red: traveled path. Dashed red: selected interval ahead.";
export function coefficientTrace(
  segments: readonly Segment[],
  crossings: readonly Crossing[],
  term: number,
  alpha: number,
  end: number,
): Segment[] {
  const interval = coefficientInterval(crossings, term, end);
  if (!interval) return [];
  return segments.flatMap((s) => {
    const start = Math.max(s.start, interval.start),
      stop = Math.min(s.end, interval.end);
    // A Farey crossing can coincide with a modular seam up to roundoff.
    // Omit sub-pixel, zero-length chart slivers from the inspection overlay.
    if (stop - start < 1e-10) return [];
    const at = (time: number) => ({
      ...apply(s.matrix, { x: alpha, y: heightAt(time) }),
      time,
    });
    return [
      {
        ...s,
        start,
        end: stop,
        points: [
          at(start),
          ...s.points.filter((p) => p.time > start && p.time < stop),
          at(stop),
        ],
      },
    ];
  });
}
