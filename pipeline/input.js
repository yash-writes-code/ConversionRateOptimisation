import fs from "node:fs/promises";
import path from "node:path";

import { PipelineError } from "@/pipeline/errors";
import { ensureOutputDir, getOutputPath } from "@/pipeline/fsPaths";

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif"]);

function getExtensionFromType(type) {
  switch (type) {
    case "image/png":
      return ".png";
    case "image/jpeg":
      return ".jpg";
    case "image/gif":
      return ".gif";
    case "image/svg+xml":
      return ".svg";
    default:
      return null;
  }
}

function getExtensionFromUrl(url) {
  const pathname = new URL(url).pathname;
  const extension = path.extname(pathname).toLowerCase();
  return ALLOWED_EXTENSIONS.has(extension) ? extension : ".png";
}

export async function resolveAdInput(formData) {
  await ensureOutputDir();

  const adFile = formData.get("adFile");
  const adUrl = String(formData.get("adUrl") || "").trim();

  if (adFile && typeof adFile === "object" && "arrayBuffer" in adFile && adFile.size > 0) {
    const extension =
      getExtensionFromType(adFile.type) ||
      path.extname(adFile.name || "").toLowerCase() ||
      ".png";

    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new PipelineError("ad creative must be a JPG, PNG, or GIF", 400);
    }

    const buffer = Buffer.from(await adFile.arrayBuffer());
    const outputPath = getOutputPath(`ad_input${extension}`);
    await fs.writeFile(outputPath, buffer);
    return outputPath;
  }

  if (adUrl) {
    let parsedUrl;
    try {
      parsedUrl = new URL(adUrl);
    } catch {
      throw new PipelineError("adUrl must be a valid URL", 400);
    }

    const response = await fetch(parsedUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new PipelineError("ad creative could not be downloaded", 400);
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("image/svg+xml")) {
      throw new PipelineError("ad creative URL must point to a JPG, PNG, or GIF", 400);
    }

    const extension =
      getExtensionFromType(contentType) || getExtensionFromUrl(adUrl);
    const buffer = Buffer.from(await response.arrayBuffer());
    const outputPath = getOutputPath(`ad_input${extension}`);
    await fs.writeFile(outputPath, buffer);
    return outputPath;
  }

  throw new PipelineError("either adFile or adUrl is required", 400);
}

export function resolvePageUrl(formData) {
  const pageUrl = String(formData.get("pageUrl") || "").trim();
  if (!pageUrl) throw new PipelineError("pageUrl is required", 400);

  try {
    const parsed = new URL(pageUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("unsupported protocol");
    }
    return parsed.toString();
  } catch {
    throw new PipelineError("pageUrl must be a valid http or https URL", 400);
  }
}
