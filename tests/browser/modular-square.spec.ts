import { expect, test } from "@playwright/test";
import { parseInput } from "../../src/math/continuedFraction";
import { derive, heightAt } from "../../src/math/trajectory";
import { apply } from "../../src/math/modular";
import { coverSheet } from "../../src/math/modularTorus";
import { coverSquare } from "../../src/math/modularSquare";
import { torusDomainColor } from "../../src/renderers/torusDomains";

test("Farey square preserves sheet colors, lifts, selected runs and wrapped playback beside H²", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?left=torus&right=h2");
  const left = page.getByRole("region", {
    name: "Left representation",
    exact: true,
  });
  await page.getByLabel("ENDPOINT α", { exact: true }).fill("19/27");
  await page
    .getByRole("button", { name: "Apply endpoint", exact: true })
    .click();
  await expect(
    left.getByRole("button", { name: "Farey square", exact: true }),
  ).toHaveClass(/active/);
  const model = left.getByRole("img"),
    point = left.locator("[data-moving-surface-point]");
  await expect(left.locator("[data-domain-sheet]")).toHaveCount(12);
  for (let j = 0; j < 6; j++) {
    const halves = left.locator(`[data-domain-sheet="${j}"]`);
    await expect(halves).toHaveCount(2);
    for (const cell of await halves.all())
      await expect(cell).toHaveAttribute("fill", torusDomainColor(j));
  }
  await expect(left.locator('[data-farey-triangle="0"]')).toHaveCount(6);
  await expect(left.locator('[data-farey-triangle="1"]')).toHaveCount(6);
  await expect(left.locator("[data-projected-farey-edge]")).toHaveCount(5);
  await expect(left.locator("[data-removed-cusp]")).toHaveCount(4);
  const clock = page.getByRole("slider", {
    name: "Scrub trajectory",
    exact: true,
  });
  const math = derive(parseInput("19/27"), 12),
    alpha = 19 / 27;
  for (const lift of [0, 2, 5]) {
    await left
      .getByLabel("Cover lift", { exact: true })
      .selectOption(String(lift));
    for (const time of [1.474, 1.478, 1.58, 6, 1.474]) {
      await clock.fill(String(time));
      const segment = math.quotient.segments.find(
        (s) => s.start <= time && s.end >= time,
      )!;
      const sheet = coverSheet(segment.matrix, lift),
        p = coverSquare(
          apply(segment.matrix, { x: alpha, y: heightAt(time) }),
          sheet,
        );
      await expect(model).toHaveAttribute("data-sheet", String(sheet));
      expect(Number(await point.getAttribute("cx"))).toBeCloseTo(
        40 + 300 * p.x,
        5,
      );
      expect(Number(await point.getAttribute("cy"))).toBeCloseTo(
        340 - 300 * p.y,
        5,
      );
      await expect(
        left.locator(
          `[data-domain-sheet="${sheet}"][data-active-sheet="true"]`,
        ),
      ).toHaveCount(2);
      await expect(page.locator("canvas")).toHaveAttribute(
        "data-current-domain",
        (await model.getAttribute("data-current-domain"))!,
      );
    }
  }
  await left.getByLabel("Cover lift", { exact: true }).selectOption("0");
  await clock.fill("1.58");
  await expect(
    left.locator('[data-selected-run="1"][data-run-phase="future"]').first(),
  ).toHaveAttribute("stroke-dasharray", "4 4");
  await expect(
    left.locator('[data-selected-run="1"][data-run-phase="traveled"]').first(),
  ).toHaveAttribute("stroke", "#c7744d");
  const position = {
    x: await point.getAttribute("cx"),
    y: await point.getAttribute("cy"),
  };
  await left.getByRole("button", { name: "Torus 3D", exact: true }).click();
  await expect(clock).toHaveValue("1.58");
  await left.getByRole("button", { name: "Farey square", exact: true }).click();
  await expect(point).toHaveAttribute("cx", position.x!);
  await expect(point).toHaveAttribute("cy", position.y!);
  await left.getByLabel("Modular domains", { exact: true }).uncheck();
  await expect(left.locator("[data-domain-side]")).toHaveCount(0);
  await expect(left.locator("[data-projected-farey-edge]")).toHaveCount(5);
  await left.getByLabel("Modular domains", { exact: true }).check();
  await left.getByLabel("Farey edges", { exact: true }).uncheck();
  await expect(left.locator("[data-projected-farey-edge]")).toHaveCount(0);
  await left.getByLabel("Farey edges", { exact: true }).check();
  await left.screenshot({
    path: `test-results/${info.project.name}-farey-square.png`,
  });
  await page.getByLabel("ENDPOINT α", { exact: true }).fill("13/20");
  await page
    .getByRole("button", { name: "Apply endpoint", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Undo number edit", exact: true })
    .click();
  await expect(page.getByLabel("ENDPOINT α", { exact: true })).toHaveValue(
    "19/27",
  );
});
