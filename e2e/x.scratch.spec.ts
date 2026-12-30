import { test } from "@playwright/test";

test("icon", async ({ page }) => {
  await page.goto("/");
  const all = await page.evaluate(async () => {
    const { paintIcon } = await import("/src/art/icon.ts" as string);
    return Array.from({ length: 24 }, () => {
      const canvas = document.createElement("canvas");
      paintIcon(canvas, Math.floor(Math.random() * 2 ** 31));
      return canvas.toDataURL();
    });
  });
  await page.setContent(
    `<body style="margin:8px;background:#dee1e6">${all.map((src) => `<img src="${src}" width="128" style="margin:2px"><img src="${src}" width="16">`).join("")}</body>`,
  );
  await page.screenshot({ path: "test-results/icon.png" });
});
