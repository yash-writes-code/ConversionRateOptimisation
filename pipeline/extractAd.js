import fs from "node:fs/promises";

import { EMPTY_AD_JSON } from "@/pipeline/constants";
import { ollamaClient } from "@/pipeline/http";

function sanitizeModelJson(rawText) {
  return rawText.replace(/```json|```/g, "").trim();
}

export async function extractAd(adFilePath) {
  const imageBuffer = await fs.readFile(adFilePath);
  const base64Image = imageBuffer.toString("base64");

  let response;
  try {
    response = await ollamaClient.post("/api/generate", {
      model: "gemma4:e4b",
      prompt: `Extract the following from this ad creative.
Return only valid JSON. No markdown. No explanation.
If a field is not visible in the ad, set it to null.

{
  "headline": null,
  "offer": null,
  "cta": null,
  "deadline": null,
  "supporting_text": null
}`,
      images: [base64Image],
      stream: false,
      system: `You are an ad parser. Extract only what is literally visible.
Do not infer intent. Do not guess audience. Do not add anything not present in the ad.`
    });
  } catch (error) {
    error.message = `[extractAd] Ollama request failed: ${error.message}`;
    throw error;
  }

  const cleaned = sanitizeModelJson(String(response?.data?.response || "").trim());

  try {
    const parsed = JSON.parse(cleaned);
    return {
      headline: parsed.headline ?? null,
      offer: parsed.offer ?? null,
      cta: parsed.cta ?? null,
      deadline: parsed.deadline ?? null,
      supporting_text: parsed.supporting_text ?? null
    };
  } catch {
    console.warn("[extractAd] Ad extraction JSON parse failed, using empty structure");
    return { ...EMPTY_AD_JSON };
  }
}
