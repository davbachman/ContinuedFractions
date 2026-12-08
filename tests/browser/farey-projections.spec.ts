import { expect, test, type Page } from "@playwright/test";
import { parseInput } from "../../src/math/continuedFraction";
import { coefficientAtTime } from "../../src/math/coefficientTimeline";
import { derive } from "../../src/math/trajectory";
import { fareyEdgeStyle } from "../../src/renderers/fareyColors";
import { domainEdgeColor } from "../../src/renderers/domainEdges";
const pane = (page: Page, side: string) =>
  page.getByRole("region", { name: `${side} representation`, exact: true });

test("independent green edges in all four surface models preserve state and match legends", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?left=orbifold&right=torus");
  const orbifold = pane(page, "Left"),
    torus = pane(page, "Right");
  const green = (p: ReturnType<typeof pane>) =>
    p.locator("path[data-projected-farey-edge]");
  await expect(green(orbifold)).toHaveCount(1);
  await expect(green(torus)).toHaveCount(5);
  for (const p of [orbifold, torus]) {
    await expect(green(p).first()).toHaveAttribute(
      "stroke",
      fareyEdgeStyle.color,
    );
    await expect(green(p).first()).toHaveAttribute("stroke-width", "3");
    for (const side of ["T", "S"] as const)
      await expect(
        p.locator(`[data-domain-side="${side}"]`).first(),
      ).toHaveAttribute("stroke", domainEdgeColor[side]);
    await expect(p.locator('[data-domain-side="T"]').first()).toHaveAttribute(
      "stroke-dasharray",
      "6 4",
    );
    await expect(
      p.locator('[data-domain-side="S"]').first(),
    ).not.toHaveAttribute("stroke-dasharray");
    await expect(green(p).first()).not.toHaveAttribute("stroke-dasharray");
    await expect(p.locator(".domain-edge-legend").first()).toContainText(
      "Farey edges",
    );
  }
  await page.locator('.comparison-coefficients [data-coefficient="2"]').click();
  const scrub = page.getByRole("slider", {
      name: "Scrub trajectory",
      exact: true,
    }),
    time = await scrub.inputValue();
  await orbifold.getByLabel("Farey edges", { exact: true }).uncheck();
  await expect(green(orbifold)).toHaveCount(0);
  await expect(green(torus)).toHaveCount(5);
  await expect(orbifold.locator('[data-domain-side="T"]')).toHaveCount(1);
  await torus.getByLabel("Modular domains", { exact: true }).uncheck();
  await expect(torus.locator("[data-domain-side]")).toHaveCount(0);
  await expect(green(torus)).toHaveCount(5);
  await orbifold.getByLabel("Farey edges", { exact: true }).check();
  await torus.getByLabel("Modular domains", { exact: true }).check();
  await page.screenshot({
    path: `test-results/${info.project.name}-farey-flat-surfaces.png`,
    fullPage: true,
  });
  await orbifold
    .getByRole("button", { name: "Schematic 3D", exact: true })
    .click();
  await torus.getByRole("button", { name: "Torus 3D", exact: true }).click();
  for (const p of [orbifold, torus]) {
    await expect(green(p).first()).toHaveAttribute(
      "stroke",
      fareyEdgeStyle.color,
    );
    await expect(p.locator("[data-surface-fill]")).toHaveAttribute(
      "opacity",
      "0.78",
    );
    const model = p.getByRole("img");
    await model.press("ArrowRight");
    await model.press("ArrowDown");
    await expect(green(p).first()).toHaveAttribute(
      "stroke",
      fareyEdgeStyle.color,
    );
    const tSeams = p.locator('[data-domain-side="T"]');
    await expect(tSeams.first()).toHaveAttribute("stroke", "#56B4E9");
    await expect(tSeams.first()).toHaveAttribute("stroke-dasharray", "6 4");
    expect(
      await tSeams.evaluateAll(
        (els) =>
          new Set(els.map((e) => e.getAttribute("stroke-dashoffset"))).size,
      ),
    ).toBeGreaterThan(1);
    await expect(
      p.locator('[data-domain-side="S"]').first(),
    ).not.toHaveAttribute("stroke-dasharray");
    await expect(green(p).first()).not.toHaveAttribute("stroke-dasharray");
    await model.press("Home");
    await p.getByLabel("Farey edges", { exact: true }).uncheck();
    await expect(green(p)).toHaveCount(0);
    await p.getByLabel("Farey edges", { exact: true }).check();
  }
  const ids = await green(torus).evaluateAll((els) =>
    [
      ...new Set(els.map((e) => e.getAttribute("data-projected-farey-edge"))),
    ].sort(),
  );
  expect(ids).toEqual(["0", "1", "2"]);
  expect(
    await green(torus).evaluateAll(
      (els) => new Set(els.map((e) => e.getAttribute("data-farey-sheet"))).size,
    ),
  ).toBe(6);
  expect(
    await torus
      .locator('[data-projected-farey-edge][data-surface-front="false"]')
      .count(),
  ).toBeGreaterThan(0);
  expect(
    await torus
      .locator('[data-projected-farey-edge][data-surface-front="true"]')
      .count(),
  ).toBeGreaterThan(0);
  await expect(scrub).toHaveValue(time);
  await expect(page.getByLabel("ENDPOINT α")).toHaveValue("5/13");
  await expect(
    page.getByLabel("Edit coefficient a2", { exact: true }),
  ).toHaveValue("1");
  await expect(
    page.getByRole("button", { name: "Undo number edit", exact: true }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/${info.project.name}-farey-3d-surfaces.png`,
    fullPage: true,
  });
});

test("surface crossing cues use the Farey timeline, not S/T seams, through forward and reverse seeks", async ({
  page,
}) => {
  await page.goto("/?left=orbifold&right=torus");
  await page.getByLabel("ENDPOINT α").fill("13/20");
  await page
    .getByRole("button", { name: "Apply endpoint", exact: true })
    .click();
  const data = derive(parseInput("13/20"), 12),
    scrub = page.getByRole("slider", { name: "Scrub trajectory", exact: true });
  for (const e of [
    ...data.farey.crossings,
    ...[...data.farey.crossings].reverse(),
  ]) {
    await scrub.fill((Math.round(e.time * 1000) / 1000).toString());
    for (const side of ["Left", "Right"]) {
      const cue = pane(page, side).locator("[data-farey-crossing]");
      await expect(cue).toHaveAttribute("data-farey-crossing", e.id);
      await expect(cue).toHaveAttribute("data-crossing-term", String(e.term));
    }
    const selected = coefficientAtTime(
      data.farey.crossings,
      Number(await scrub.inputValue()),
    );
    await expect(
      page.getByLabel(`Edit coefficient a${selected}`, { exact: true }),
    ).toBeVisible();
  }
  const seam = data.quotient.seams.find((s) =>
    data.farey.crossings.every((c) => Math.abs(s.time - c.time) > 0.15),
  )!;
  await scrub.fill(seam.time.toFixed(3));
  await expect(page.locator("[data-farey-crossing]")).toHaveCount(0);
  await scrub.fill(data.farey.crossings[0].time.toFixed(3));
  await pane(page, "Left").getByLabel("Farey edges", { exact: true }).uncheck();
  await expect(pane(page, "Left").locator("[data-farey-crossing]")).toHaveCount(
    0,
  );
  await expect(
    pane(page, "Right").locator("[data-farey-crossing]"),
  ).toHaveCount(1);
  // A coefficient edit and shared undo update both projected trajectories.
  await page.locator('.comparison-coefficients [data-coefficient="2"]').click();
  await page.getByLabel("Edit coefficient a2", { exact: true }).fill("2");
  await page.getByLabel("Edit coefficient a2", { exact: true }).press("Enter");
  await expect(page.getByLabel("ENDPOINT α")).not.toHaveValue("13/20");
  await page
    .getByRole("button", { name: "Undo number edit", exact: true })
    .click();
  await expect(page.getByLabel("ENDPOINT α")).toHaveValue("13/20");
});

for (const view of ["h2", "farey"]) {
  test(`${view} uses the same sage-green Farey edges as the cover with independent overlays`, async ({
    page,
  }, info) => {
    await page.goto(`/?left=${view}&right=torus`);
    const plane = pane(page, "Left"),
      torus = pane(page, "Right");
    await plane
      .getByRole("button", { name: "Match surface layers", exact: true })
      .click();
    await expect(
      plane.getByLabel("Farey edges", { exact: true }),
    ).toBeChecked();
    await expect(
      plane.getByLabel("Modular domains", { exact: true }),
    ).toBeChecked();
    if (view === "farey") {
      await expect(
        plane.locator('[data-domain-side="T"]').first(),
      ).toHaveAttribute("stroke", "#56B4E9");
      await expect(
        plane.locator('[data-domain-side="T"]').first(),
      ).toHaveAttribute("stroke-dasharray", "6 4");
      await expect(
        plane.locator('[data-domain-side="S"]').first(),
      ).not.toHaveAttribute("stroke-dasharray");
      await expect(plane.locator("[data-disk-farey]")).toHaveAttribute(
        "stroke",
        fareyEdgeStyle.color,
      );
      await expect(plane.locator("[data-disk-farey]")).toHaveAttribute(
        "stroke-width",
        String(fareyEdgeStyle.width),
      );
    } else {
      const canvas = plane.getByRole("img", { name: /Upper half-plane/ });
      await expect
        .poll(() =>
          canvas.evaluate((el) => {
            const c = el as HTMLCanvasElement,
              data = c
                .getContext("2d")!
                .getImageData(0, 0, c.width, c.height).data;
            let count = 0;
            for (let i = 0; i < data.length; i += 4)
              if (data[i] === 66 && data[i + 1] === 91 && data[i + 2] === 72)
                count++;
            return count;
          }),
        )
        .toBeGreaterThan(20);
    }
    await expect(
      torus.locator("[data-projected-farey-edge]").first(),
    ).toHaveAttribute("stroke", fareyEdgeStyle.color);
    await plane.getByLabel("Farey edges", { exact: true }).uncheck();
    await expect(torus.locator("[data-projected-farey-edge]")).toHaveCount(5);
    await plane.getByLabel("Farey edges", { exact: true }).check();
    await page.screenshot({
      path: `test-results/${info.project.name}-${view}-projected-farey.png`,
      fullPage: true,
    });
  });
}
