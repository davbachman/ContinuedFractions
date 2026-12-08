import { expect, test } from "@playwright/test";
const pane = (page: import("@playwright/test").Page, side: string) =>
  page.getByRole("region", { name: `${side} representation`, exact: true });

for (const view of ["h2", "farey"])
  test(`${view}: disabling modular domains removes all background triangle colors with any partner`, async ({
    page,
  }, info) => {
    await page.goto(`/?left=${view}&right=torus`);
    const left = pane(page, "Left"),
      right = pane(page, "Right"),
      toggle = left.getByLabel("Modular domains", { exact: true });
    const clock = page.getByRole("slider", {
      name: "Scrub trajectory",
      exact: true,
    });
    await clock.fill("1.58");
    for (const partner of ["torus", "orbifold", "symbolic"]) {
      await page
        .getByRole("combobox", { name: "Right representation", exact: true })
        .selectOption(partner);
      await toggle.check();
      if (view === "h2") {
        const count =
          partner === "torus"
            ? "data-torus-domain-count"
            : "data-farey-triangle-count";
        expect(
          Number(await left.locator("canvas").getAttribute(count)),
        ).toBeGreaterThan(0);
      } else
        expect(
          await left
            .locator("[data-disk-domains] path, [data-farey-fills] path")
            .count(),
        ).toBeGreaterThan(0);
      await toggle.uncheck();
      if (view === "h2") {
        for (const attr of [
          "data-torus-domain-count",
          "data-farey-triangle-count",
          "data-modular-arc-count",
        ])
          await expect(left.locator("canvas")).toHaveAttribute(attr, "0");
      } else {
        await expect(
          left.locator(
            "[data-disk-domains], [data-farey-fills], [data-disk-modular]",
          ),
        ).toHaveCount(0);
        await expect(left.locator("[data-current-domain] path")).toHaveCount(0);
        expect(
          await left.locator("[data-disk-farey] path").count(),
        ).toBeGreaterThan(0);
        await expect(left.locator("[data-moving-disk-point]")).toHaveCount(1);
      }
      await expect(clock).toHaveValue("1.58");
      await expect(
        left.getByLabel("Farey edges", { exact: true }),
      ).toBeChecked();
      await expect(page.getByLabel("ENDPOINT α", { exact: true })).toHaveValue(
        "5/13",
      );
      if (partner === "torus")
        await expect(
          right.getByLabel("Modular domains", { exact: true }),
        ).toBeChecked();
    }
    await left.screenshot({
      path: `test-results/${info.project.name}-${view}-domains-hidden.png`,
    });
  });

test("torus domain toggle removes sheet colors and labels in both models while preserving Farey edges and playback", async ({
  page,
}, info) => {
  await page.goto("/?left=torus&right=h2");
  const left = pane(page, "Left"),
    toggle = left.getByLabel("Modular domains", { exact: true });
  const clock = page.getByRole("slider", {
    name: "Scrub trajectory",
    exact: true,
  });
  await clock.fill("1.58");
  for (const model of ["Farey square", "Torus 3D"]) {
    await left.getByRole("button", { name: model, exact: true }).click();
    await toggle.check();
    const faces = left.locator(
      model === "Farey square" ? "[data-domain-sheet]" : "[data-surface-face]",
    );
    const colored = await faces.evaluateAll((ns) =>
      ns.map((n) => n.getAttribute("fill")),
    );
    await toggle.uncheck();
    const neutral = await faces.evaluateAll((ns) =>
      ns.map((n) => n.getAttribute("fill")),
    );
    expect(neutral).not.toEqual(colored);
    if (model === "Farey square")
      expect(new Set(neutral)).toEqual(new Set(["#e3e9df"]));
    else
      await expect(left.locator("[data-surface-fill]")).toHaveAttribute(
        "opacity",
        "0.78",
      );
    await expect(
      left.getByLabel("Sheet labels", { exact: true }),
    ).toBeDisabled();
    await expect(left.locator("[data-domain-side]")).toHaveCount(0);
    expect(
      await left.locator("[data-projected-farey-edge]").count(),
    ).toBeGreaterThan(0);
    await expect(left.locator("[data-moving-surface-point]")).toHaveCount(1);
    await left.getByLabel("Cover lift", { exact: true }).selectOption("2");
    expect(
      await faces.evaluateAll((ns) => ns.map((n) => n.getAttribute("fill"))),
    ).toEqual(neutral);
    await expect(clock).toHaveValue("1.58");
    await left.screenshot({
      path: `test-results/${info.project.name}-${model.replaceAll(" ", "-")}-domains-hidden.png`,
    });
    await toggle.check();
    await expect(
      left.getByLabel("Sheet labels", { exact: true }),
    ).toBeEnabled();
    expect(
      await faces.evaluateAll((ns) => ns.map((n) => n.getAttribute("fill"))),
    ).toEqual(colored);
  }
});
