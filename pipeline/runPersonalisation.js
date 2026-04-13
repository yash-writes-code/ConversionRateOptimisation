import { buildResponse } from "@/pipeline/buildResponse";
import { buildInjectionScript } from "@/pipeline/buildScript";
import {
  buildBannerData,
  checkOverflow,
  closeBrowser,
  extractStyleProfile,
  createSession,
  captureFullPageTiles,
  getBoundingRects,
  injectScript,
  preparePage,
  takeAfterScreenshot,
  takeBeforeScreenshot,
  truncateOverflowingZones,
  waitForPostInjectionStability
} from "@/pipeline/browserSession";
import { PipelineError } from "@/pipeline/errors";
import { extractAd } from "@/pipeline/extractAd";
import { extractZones } from "@/pipeline/extractZones";
import { ensureOutputDir, getOutputDir } from "@/pipeline/fsPaths";
import { resolveAdInput, resolvePageUrl } from "@/pipeline/input";
import { rewriteContent } from "@/pipeline/rewriteContent";
import { validateUiElement, validateZones } from "@/pipeline/validate";

export async function runPersonalisation(formData) {
  const pageUrl = resolvePageUrl(formData);
  const adFilePath = await resolveAdInput(formData);
  await ensureOutputDir();
  const outputDir = getOutputDir();

  let browser = null;
  let page = null;

  try {
    const pagePipelinePromise = (async () => {
      const session = await createSession(pageUrl);
      browser = session.browser;
      page = session.page;

      await preparePage(page);
      const zones = await extractZones(page);
      console.log("zones", zones);
      const styleProfile = await extractStyleProfile(page);
      const beforePath = await takeBeforeScreenshot(page, outputDir);
      const beforeFullPage = await captureFullPageTiles(page, outputDir, "before");

      return { zones, beforePath, styleProfile, beforeFullPage };
    })();

    const [adJson, pageData] = await Promise.all([extractAd(adFilePath), pagePipelinePromise]);

    if (!pageData.zones.length) {
      throw new PipelineError("no personalisable zones found", 400);
    }

    const rewrittenPayload = await rewriteContent(adJson, pageData.zones);
    let validatedZones = await validateZones(rewrittenPayload.zones, adJson, page);
    const validatedUiElement = validateUiElement(rewrittenPayload.uiElement, adJson);
    const banner = buildBannerData(adJson, pageData.styleProfile);

    const injectionResult = await injectScript(
      page,
      buildInjectionScript({
        validatedZones,
        styleProfile: pageData.styleProfile,
        banner,
        uiElement: validatedUiElement
      })
    );
    if (injectionResult.success) {
      await waitForPostInjectionStability(page);
    }

    let overflowCheck = [];
    if (injectionResult.success) {
      overflowCheck = await checkOverflow(page, validatedZones);
      validatedZones = await truncateOverflowingZones(page, validatedZones, overflowCheck);
      overflowCheck = await checkOverflow(page, validatedZones);
    } else {
      overflowCheck = validatedZones.map((zone) => ({ zone: zone.zone, overflow: false }));
    }

    const boundingRects = await getBoundingRects(page, validatedZones);
    const afterFullPage = await captureFullPageTiles(page, outputDir, "after");
    await takeAfterScreenshot(page, outputDir);
    page = null;

    return buildResponse({
      validatedZones,
      adJson,
      pageUrl,
      overflowCheck,
      injectionSuccess: injectionResult.success,
      boundingRects,
      fullPageShots: {
        before: pageData.beforeFullPage?.tiles || [],
        after: injectionResult.success
          ? afterFullPage.tiles
          : pageData.beforeFullPage?.tiles || [],
        totalHeight: Math.max(
          pageData.beforeFullPage?.totalHeight || 0,
          injectionResult.success ? afterFullPage.totalHeight : 0
        )
      },
      banner,
      uiElement: validatedUiElement
    });
  } finally {
    if (page) {
      try {
        await page.close();
      } catch {
        // Ignore cleanup errors.
      }
    }

    await closeBrowser(browser);
  }
}
