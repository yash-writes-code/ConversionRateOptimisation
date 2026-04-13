import { OUTPUT_IMAGE_ROUTES, VIEWPORT } from "@/pipeline/constants";

export function buildResponse({
  validatedZones,
  adJson,
  pageUrl,
  overflowCheck,
  injectionSuccess,
  boundingRects,
  fullPageShots,
  banner,
  uiElement
}) {
  return {
    success: injectionSuccess,
    images: {
      before: OUTPUT_IMAGE_ROUTES.before,
      after: injectionSuccess ? OUTPUT_IMAGE_ROUTES.after : OUTPUT_IMAGE_ROUTES.before
    },
    ad_intent: {
      offer: adJson.offer,
      deadline: adJson.deadline,
      cta: adJson.cta
    },
    changes: validatedZones.map((zone) => ({
      zone: zone.zone,
      selector: zone.selector,
      original: zone.current_text,
      new: zone.new_text,
      changed: zone.new_text !== zone.current_text,
      overflow: overflowCheck?.find((item) => item.zone === zone.zone)?.overflow || false,
      rect: boundingRects?.find((item) => item.zone === zone.zone)?.rect || null
    })),
    full_page: fullPageShots || {
      before: [],
      after: []
    },
    banner: banner || null,
    ui_element: uiElement || null,
    meta: {
      page_url: pageUrl,
      zones_found: validatedZones.length,
      zones_changed: validatedZones.filter((zone) => zone.new_text !== zone.current_text).length,
      viewport_width: VIEWPORT.width
    }
  };
}
