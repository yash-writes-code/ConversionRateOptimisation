function checkLength(zone) {
  if (!zone.new_text) return { ...zone, new_text: zone.current_text, fail: "null_output" };
  if (zone.new_text.length > zone.max_chars) {
    console.warn(`[validate] ${zone.zone} too long (${zone.new_text.length} > ${zone.max_chars}), fallback`);
    return { ...zone, new_text: zone.current_text, fail: "length" };
  }
  return zone;
}

function extractNumbers(text) {
  if (!text) return new Set();
  const matches = text.match(/\d+(\.\d+)?%?/g) || [];
  return new Set(matches.map((match) => match.replace("%", "")));
}

function checkFactAnchor(zone, adJson) {
  const adText = Object.values(adJson).filter(Boolean).join(" ");
  const adNums = extractNumbers(adText);
  const outNums = extractNumbers(zone.new_text);
  const invented = [...outNums].filter((num) => !adNums.has(num));

  if (invented.length > 0) {
    console.warn(`[validate] ${zone.zone} invented facts: ${invented.join(", ")}, fallback`);
    return { ...zone, new_text: zone.current_text, fail: "invented_fact" };
  }

  return zone;
}

async function checkSelector(zone, page) {
  const exists = await page.$(zone.selector);
  if (!exists) {
    console.warn(`[validate] ${zone.zone} selector not found, zone dropped`);
    return null;
  }
  return zone;
}

export async function validateZones(zones, adJson, page) {
  const validated = [];

  for (let zone of zones) {
    zone = checkLength(zone);
    if (!zone.fail) zone = checkFactAnchor(zone, adJson);

    const verified = await checkSelector(zone, page);
    if (verified === null) continue;

    validated.push(verified);
  }

  return validated;
}

export function validateUiElement(uiElement, adJson) {
  const safeDefault = {
    should_add: false,
    type: null,
    anchor_zone: null,
    text: null,
    fail: "disabled"
  };

  if (!uiElement?.should_add) {
    return safeDefault;
  }

  const allowedTypes = new Set(["promo_pill", "support_card"]);
  const allowedAnchors = new Set(["headline", "subheadline", "cta", "badge"]);

  if (!allowedTypes.has(uiElement.type || "")) {
    return { ...safeDefault, fail: "invalid_type" };
  }

  if (!allowedAnchors.has(uiElement.anchor_zone || "")) {
    return { ...safeDefault, fail: "invalid_anchor" };
  }

  const text = typeof uiElement.text === "string" ? uiElement.text.trim() : "";
  if (!text) {
    return { ...safeDefault, fail: "missing_text" };
  }

  if (text.length > 60) {
    return { ...safeDefault, fail: "length" };
  }

  const adText = Object.values(adJson).filter(Boolean).join(" ");
  const adNums = extractNumbers(adText);
  const outNums = extractNumbers(text);
  const invented = [...outNums].filter((num) => !adNums.has(num));

  if (invented.length > 0) {
    return { ...safeDefault, fail: "invented_fact" };
  }

  return {
    should_add: true,
    type: uiElement.type,
    anchor_zone: uiElement.anchor_zone,
    text
  };
}
