const fs = require("node:fs");
const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const base = process.argv[2] || "http://127.0.0.1:4173";
const label = process.argv[3] || "local";
(async function () {
  const results = [];
  fs.mkdirSync("qa/screenshots", { recursive: true });
  const reportDirectory = process.env.QA_REPORT_DIR || "qa";
  fs.mkdirSync(reportDirectory, { recursive: true });
  for (const [name, engine] of [
    ["chromium", chromium],
    ["webkit", webkit],
  ]) {
    const browser = await engine.launch({ headless: true });
    try {
      const context = await browser.newContext({
        ...devices["iPhone 13"],
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      for (const file of [
        "index.html",
        "about.html",
        "services.html",
        "contact.html",
      ]) {
        await page.goto(base + "/" + file, {
          waitUntil: "domcontentloaded",
          timeout: 90000,
        });
        // A mobile navigation can reach DOMContentLoaded before the stylesheet
        // has applied. Check the rendered colour after CSS is ready.
        await page.waitForFunction(
          () => getComputedStyle(document.querySelector('.brand-mark')).color === 'rgb(233, 172, 131)',
          null,
          { timeout: 30000 },
        );
        const check = await page.evaluate(function () {
          const mark = document.querySelector(".brand-mark svg");
          const dimensions = mark.getBoundingClientRect();
          return {
            logoIsSvg: mark instanceof SVGElement,
            logoColour: getComputedStyle(mark).color,
            logoWidth: dimensions.width,
            logoHeight: dimensions.height,
            emojiSymbols: /[✳↗]/.test(document.body.textContent),
            arrows: document.querySelectorAll("svg.arrow-icon").length,
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
        assert.equal(check.logoIsSvg, true);
        assert.equal(check.emojiSymbols, false);
        assert.equal(check.logoColour, "rgb(233, 172, 131)");
        assert.ok(check.logoWidth > 0 && check.logoHeight > 0);
        assert.equal(check.overflow, false);
        assert.ok(check.arrows > 0);
        if (file === "index.html")
          await page.screenshot({
            path: `qa/screenshots/${label}-${name}-phone-icons.png`,
          });
        results.push({ browser: name, file, ...check });
        console.log(
          "PASS " + name + " " + file + " ember SVG logo and drawn arrows",
        );
      }
      await context.close();
    } finally {
      await browser.close();
    }
  }
  fs.writeFileSync(
    `${reportDirectory}/${label}-phone-icons-results.json`,
    JSON.stringify({ base, date: new Date().toISOString(), results }, null, 2),
  );
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
