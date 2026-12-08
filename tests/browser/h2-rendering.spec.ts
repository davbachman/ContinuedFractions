import { expect, test } from "@playwright/test";
import { visibleArcParts } from "../../src/renderers/visibleArc";

test("clipped dashed geodesics retain the original visible pixels and dash phase", async ({
  page,
}) => {
  await page.goto("/");
  for (const [from, to] of [
    [Math.PI, 0],
    [0, Math.PI],
    [0.1, 2.9],
  ]) {
    const parts = visibleArcParts(0, 600, from, to, -650, 650, 120);
    const difference = await page.evaluate(
      ({ from, to, parts }) => {
        const render = (clipped: boolean) => {
          const canvas = document.createElement("canvas");
          canvas.width = 1300;
          canvas.height = 120;
          const ctx = canvas.getContext("2d")!;
          ctx.strokeStyle = "#56B4E9";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          for (const p of clipped ? parts : [{ from, to, offset: 0 }]) {
            ctx.beginPath();
            ctx.lineDashOffset = p.offset % 10;
            ctx.arc(650, 120, 600, -p.from, -p.to, p.to > p.from);
            ctx.stroke();
          }
          return ctx.getImageData(0, 0, 1300, 120).data;
        };
        const a = render(false),
          b = render(true);
        let error = 0,
          ink = 0;
        // Ignore only the clipping boundary's antialiasing at the top row.
        for (let i = 1300 * 4 + 3; i < a.length; i += 4) {
          error += Math.abs(a[i] - b[i]);
          ink += a[i];
        }
        return error / ink;
      },
      { from, to, parts },
    );
    // Canvas approximates a whole semicircle and its clipped subarcs with
    // different Bezier segments; allow small rasterization differences, not
    // the >30% mismatch caused by reversing the dash phase.
    expect(difference).toBeLessThan(0.08);
  }
});

test("19/27 modular/H² playback strokes only viewport-sized dashed arcs at deep zoom", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype,
      original = proto.arc;
    (window as any).longestDashedArc = 0;
    proto.arc = function (x, y, r, start, end, anticlockwise) {
      if (this.getLineDash().length)
        (window as any).longestDashedArc = Math.max(
          (window as any).longestDashedArc,
          r * Math.abs(end - start),
        );
      return original.call(this, x, y, r, start, end, anticlockwise);
    };
  });
  await page.goto("/?left=orbifold&right=h2");
  await page.getByLabel("ENDPOINT α", { exact: true }).fill("19/27");
  await page
    .getByRole("button", { name: "Apply endpoint", exact: true })
    .click();
  await page.getByLabel("Modular domains", { exact: true }).check();
  const clock = page.getByRole("slider", {
    name: "Scrub trajectory",
    exact: true,
  });
  for (const t of [6, 9, 12, 6]) {
    await page.evaluate(() => ((window as any).longestDashedArc = 0));
    await clock.fill(String(t));
    await page.evaluate(
      () =>
        new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    );
    const bounds = await page.locator("canvas").boundingBox();
    expect(
      await page.evaluate(() => (window as any).longestDashedArc),
    ).toBeLessThan(bounds!.width + 2 * bounds!.height + 100);
    await expect(page.getByLabel("ENDPOINT α", { exact: true })).toHaveValue(
      "19/27",
    );
  }
  await page.locator(".comparison-grid").screenshot({
    path: `test-results/${info.project.name}-modular-deep-zoom.png`,
  });
});
