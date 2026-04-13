import fs from "node:fs/promises";
import path from "node:path";

const outputDir = path.join(process.cwd(), "public", "output");

export function getOutputDir() {
  return outputDir;
}

export function getOutputPath(filename) {
  return path.join(outputDir, filename);
}

export async function ensureOutputDir() {
  await fs.mkdir(outputDir, { recursive: true });
}
