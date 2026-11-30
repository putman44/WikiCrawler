// src\download.ts

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";

const BASE = "https://www.ergotech.com/wiki/doku.php";

const DiscoverySchema = z.object({
  pages: z.array(z.string()),
});

async function main() {
  const discovery = DiscoverySchema.parse(
    JSON.parse(await readFile("output/discovery.json", "utf8")),
  );

  const candidates = [
    "start",
    "mistudio",
    "transsecs:start",
    discovery.pages.find((p) => p.startsWith("mistudio:")),
    discovery.pages.find(
      (p) => p.startsWith("transsecs:") && p !== "transsecs:start",
    ),
  ];

  const full = process.argv.includes("--all");

  const pages = full
    ? discovery.pages
    : [
        ...new Set(
          candidates.filter(
            (p): p is string => !!p && discovery.pages.includes(p),
          ),
        ),
      ];

  const output = full ? `output/full-${Date.now()}` : "output/pilot";
  await mkdir(`${output}/raw`, { recursive: true });

  const results = [];
  const errors = [];

  for (const id of pages) {
    console.log(`Downloading: ${id}`);

    try {
      await new Promise((resolve) => setTimeout(resolve, 1500));

      const url = new URL(BASE);
      url.searchParams.set("id", id);
      url.searchParams.set("do", "export_raw");

      const response = await fetch(url, {
        signal: AbortSignal.timeout(30000),
        redirect: "error",
      });

      if (response.status === 429) {
        errors.push({ id, error: "Rate limited" });
        break;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const type = response.headers.get("content-type");

      if (!type?.startsWith("text/plain")) {
        throw new Error(`Unexpected content type: ${type}`);
      }

      const bytes = Buffer.from(await response.arrayBuffer());
      const raw = bytes.toString("utf8");

      const filename = createHash("sha256").update(id).digest("hex") + ".txt";

      await writeFile(`${output}/raw/${filename}`, bytes);

      results.push({
        pageId: id,
        namespace: id.split(":").slice(0, -1).join(":"),
        sourceUrl: url.toString(),
        rawFile: `raw/${filename}`,
        bytes: bytes.length,
        wordCount: raw.trim() ? raw.trim().split(/\s+/).length : 0,
        headings: [...raw.matchAll(/^={2,6}\s*(.*?)\s*={2,6}\s*$/gm)].map(
          (match) => match[1],
        ),
        contentHash: createHash("sha256").update(bytes).digest("hex"),
        lastModified: response.headers.get("last-modified"),
        downloadedAt: new Date().toISOString(),
      });

      console.log(`SUCCESS: ${id}`);
    } catch (error) {
      errors.push({ id, error: String(error) });
      console.error(`FAILED: ${id}`, error);
    }
  }

  await writeFile(
    `${output}/manifest.json`,
    JSON.stringify({ results, errors }, null, 2),
  );

  console.log("Downloaded:", results.length);
  console.log("Errors:", errors.length);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
