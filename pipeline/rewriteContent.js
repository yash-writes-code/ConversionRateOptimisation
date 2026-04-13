import { ollamaClient } from "@/pipeline/http";

function sanitizeModelJson(rawText) {
  return rawText.replace(/```json|```/g, "").trim();
}

export function buildRewritePrompt(adJson, zones) {
  const adFacts = Object.entries(adJson)
    .filter(([, value]) => value !== null)
    .map(([key, value]) => `  ${key}: "${value}"`)
    .join("\n");

  const zoneInstructions = zones
    .map((zone) => `  ${zone.zone} (max ${zone.max_chars} characters):\n    current: "${zone.current_text}"`)
    .join("\n\n");

  return `

AD FACTS — use only these values, do not invent numbers, offers, or claims not listed here:
${adFacts}

ZONES TO REWRITE — for each zone, write new text that creates message-match with the ad:
${zoneInstructions}

RULES:
- Maximum character counts must be respected
- Do not use any numbers, percentages, or statistics not present in AD FACTS
- Write in a direct, benefit-led tone matching the ad
- If a small additional UI element would help message-match, you may request one using the ui_element object
- You must never return HTML, CSS, selectors, JavaScript, or code
- ui_element.text must be plain text only and under 60 characters
- No markdown, no explanation, no extra fields

Return format:
{
  "zones": {
    "headline": "...",
    "subheadline": "...",
    "cta": "...",
    "badge": "..."
  },
  "ui_element": {
    "should_add": true,
    "type": "promo_pill",
    "anchor_zone": "cta",
    "text": "..."
  }
}
`.trim();
}

function normalizeUiElement(uiElement) {
  if (!uiElement || typeof uiElement !== "object") {
    return {
      should_add: false,
      type: null,
      anchor_zone: null,
      text: null
    };
  }

  return {
    should_add: Boolean(uiElement.should_add),
    type: typeof uiElement.type === "string" ? uiElement.type : null,
    anchor_zone: typeof uiElement.anchor_zone === "string" ? uiElement.anchor_zone : null,
    text: typeof uiElement.text === "string" ? uiElement.text : null
  };
}

export async function rewriteContent(adJson, zones) {
  let response;
  try {
    response = await ollamaClient.post("/api/generate", {
      model: "gemma4:e4b",
      prompt: buildRewritePrompt(adJson, zones),
      stream: false,
      system: `You are a CRO copywriter. You rewrite landing page text to match ad creatives.
You return only valid JSON. You never invent facts not given to you.
You never produce HTML, selectors, or code. Only text strings.`,
      options: {
        temperature: 0.2,
        top_p: 0.9
      }
    });
  } catch (error) {
    error.message = `[rewriteContent] Ollama request failed: ${error.message}`;
    throw error;
  }

  const cleaned = sanitizeModelJson(String(response?.data?.response || "").trim());
  let rewritten = {};

  try {
    rewritten = JSON.parse(cleaned);
  } catch {
    console.warn("[rewriteContent] Rewrite JSON parse failed, returning empty object");
  }

  const zoneMap =
    rewritten && typeof rewritten.zones === "object" && rewritten.zones !== null
      ? rewritten.zones
      : rewritten;

  return {
    zones: zones.map((zone) => ({
      ...zone,
      new_text: zoneMap?.[zone.zone] || null
    })),
    uiElement: normalizeUiElement(rewritten?.ui_element)
  };
}
