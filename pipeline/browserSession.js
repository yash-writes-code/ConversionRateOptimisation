import puppeteer from "puppeteer";

import { VIEWPORT } from "@/pipeline/constants";
import { PipelineError } from "@/pipeline/errors";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

async function delay(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createSession(pageUrl) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport(VIEWPORT);
    await page.setUserAgent(USER_AGENT);
    await page.goto(pageUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000
    });

    return { browser, page };
  } catch {
    await browser.close();
    throw new PipelineError("page could not be loaded", 400);
  }
}

export async function preparePage(page) {
  await page.evaluate(() => {
    window.scrollTo(0, Math.floor(document.body.scrollHeight * 0.5));
  });
  await delay(400);

  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });

  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        transition: none !important;
        animation: none !important;
        animation-duration: 0s !important;
      }
    `
  });

  await delay(600);
}

export async function takeBeforeScreenshot(page, outputDir) {
  const beforePath = `${outputDir}/before.png`;

  await page.screenshot({
    path: beforePath,
    fullPage: false,
    type: "png",
    clip: {
      x: 0,
      y: 0,
      width: VIEWPORT.width,
      height: VIEWPORT.height
    }
  });

  return beforePath;
}

export async function extractStyleProfile(page) {
  return page.evaluate(() => {
    function firstVisibleButton() {
      const candidates = Array.from(document.querySelectorAll("button, a, input[type='button'], input[type='submit']"));
      return candidates.find((node) => {
        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      }) || null;
    }

    const bodyStyle = window.getComputedStyle(document.body);
    const button = firstVisibleButton();
    const buttonStyle = button ? window.getComputedStyle(button) : null;

    return {
      fontFamily: bodyStyle.fontFamily || "inherit",
      textColor: bodyStyle.color || "#111827",
      surfaceColor: bodyStyle.backgroundColor && bodyStyle.backgroundColor !== "rgba(0, 0, 0, 0)"
        ? bodyStyle.backgroundColor
        : "#ffffff",
      accentColor: buttonStyle?.backgroundColor && buttonStyle.backgroundColor !== "rgba(0, 0, 0, 0)"
        ? buttonStyle.backgroundColor
        : bodyStyle.color || "#111827",
      accentTextColor: buttonStyle?.color || "#ffffff",
      accentSoftColor: buttonStyle?.backgroundColor && buttonStyle.backgroundColor !== "rgba(0, 0, 0, 0)"
        ? buttonStyle.backgroundColor.replace("rgb(", "rgba(").replace(")", ", 0.12)")
        : "rgba(17, 24, 39, 0.08)",
      accentBorderColor: buttonStyle?.borderColor && buttonStyle.borderColor !== "rgba(0, 0, 0, 0)"
        ? buttonStyle.borderColor
        : "rgba(17, 24, 39, 0.12)",
      borderRadius: buttonStyle?.borderRadius || "16px",
      cardRadius: bodyStyle.borderRadius || buttonStyle?.borderRadius || "18px",
      shadow: buttonStyle?.boxShadow && buttonStyle.boxShadow !== "none"
        ? buttonStyle.boxShadow
        : "0 12px 28px rgba(15, 23, 42, 0.18)",
      softShadow: "0 12px 24px rgba(15, 23, 42, 0.08)"
    };
  });
}

export function buildBannerData(adJson, styleProfile) {
  const parts = [adJson.offer, adJson.deadline, adJson.headline].filter(Boolean);
  const text = parts.join(" | ").trim();

  if (!text) {
    return null;
  }

  return {
    text,
    backgroundColor: styleProfile?.accentColor || "#111827",
    textColor: styleProfile?.accentTextColor || "#ffffff"
  };
}

export async function injectScript(page, injectionScript) {
  try {
    await page.evaluate(injectionScript);
    return { success: true };
  } catch (error) {
    console.warn("[inject] page.evaluate failed:", error.message);
    return { success: false, error: error.message };
  }
}

export async function waitForPostInjectionStability(page) {
  void page;
  await delay(600);
}

function trimToWordBoundary(text, maxChars) {
  if (!text || text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace <= 0) return slice.trim();
  return slice.slice(0, lastSpace).trim();
}

export async function checkOverflow(page, validatedZones) {
  const overflows = await page.evaluate(
    (zones) =>
      zones.map((zone) => {
        const el = document.querySelector(zone.sel);
        if (!el) return { zone: zone.zone, overflow: false };

        const isOverflowing =
          el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;

        return { zone: zone.zone, overflow: isOverflowing };
      }),
    validatedZones.map((zone) => ({ zone: zone.zone, sel: zone.selector }))
  );

  overflows
    .filter((item) => item.overflow)
    .forEach((item) => console.warn(`[overflow] ${item.zone} is overflowing its container`));

  return overflows;
}

export async function truncateOverflowingZones(page, validatedZones, overflowCheck) {
  const trimmedZones = validatedZones.map((zone) => {
    const overflow = overflowCheck.find((item) => item.zone === zone.zone)?.overflow;
    if (!overflow) return zone;

    return {
      ...zone,
      new_text: trimToWordBoundary(zone.new_text, zone.max_chars)
    };
  });

  const changedZones = trimmedZones.filter(
    (zone, index) => zone.new_text !== validatedZones[index].new_text
  );

  if (changedZones.length > 0) {
    await page.evaluate(
      (zones) => {
        zones.forEach((zone) => {
          try {
            const el = document.querySelector(zone.sel);
            if (!el) return;
            el.innerText = zone.text;
          } catch (error) {
            console.warn("[troopod] overflow reinjection failed:", zone.sel, error.message);
          }
        });
      },
      changedZones.map((zone) => ({ sel: zone.selector, text: zone.new_text }))
    );

    await waitForPostInjectionStability(page);
  }

  return trimmedZones;
}

export async function getBoundingRects(page, validatedZones) {
  return page.evaluate(
    (zones) =>
      zones.map((zone) => {
        const el = document.querySelector(zone.sel);
        if (!el) return { zone: zone.zone, rect: null };

        const rect = el.getBoundingClientRect();
        return {
          zone: zone.zone,
          rect: {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height
          }
        };
      }),
    validatedZones.map((zone) => ({ zone: zone.zone, sel: zone.selector }))
  );
}

export async function captureFullPageTiles(page, outputDir, prefix) {
  const pageMetrics = await page.evaluate(() => ({
    height: Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight,
      document.body.clientHeight,
      document.documentElement.clientHeight
    )
  }));

  const tiles = [];
  const totalHeight = pageMetrics.height;
  const tileCount = Math.max(1, Math.ceil(totalHeight / VIEWPORT.height));

  for (let index = 0; index < tileCount; index += 1) {
    const top = index * VIEWPORT.height;
    const clipHeight = Math.min(VIEWPORT.height, totalHeight - top);

    await page.evaluate((y) => {
      window.scrollTo(0, y);
    }, top);
    await delay(180);

    const filename = `${prefix}-tile-${index}.png`;
    const outputPath = `${outputDir}/${filename}`;

    await page.screenshot({
      path: outputPath,
      fullPage: false,
      type: "png",
      clip: {
        x: 0,
        y: 0,
        width: VIEWPORT.width,
        height: clipHeight
      }
    });

    tiles.push({
      src: `/output/${filename}`,
      top,
      width: VIEWPORT.width,
      height: clipHeight
    });
  }

  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await delay(120);

  return {
    totalHeight,
    tiles
  };
}

export async function takeAfterScreenshot(page, outputDir) {
  const afterPath = `${outputDir}/after.png`;

  await page.screenshot({
    path: afterPath,
    fullPage: false,
    type: "png",
    clip: {
      x: 0,
      y: 0,
      width: VIEWPORT.width,
      height: VIEWPORT.height
    }
  });

  await page.close();
  return afterPath;
}

export async function closeBrowser(browser) {
  if (browser) await browser.close();
}
