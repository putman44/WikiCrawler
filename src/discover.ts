
import * as cheerio from "cheerio";
import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://www.ergotech.com/wiki/doku.php";

const pages = new Set<string>();
const visited = new Set<string>();

async function discover(namespace = "") {
  if (visited.has(namespace)) return;
  visited.add(namespace);

  console.log(`Scanning: ${namespace || "ROOT"}`);

  const url = new URL(BASE);
  url.searchParams.set("id", "start");
  url.searchParams.set("do", "index");

  if (namespace) {
    url.searchParams.set("idx", namespace);
  }

  await new Promise(resolve => setTimeout(resolve, 1500));

  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${namespace}`);
  }

  const $ = cheerio.load(await response.text());

  if (!$("#index__tree").length) {
    throw new Error(`Missing sitemap: ${namespace}`);
  }

  const folders = new Set<string>();

  $("#index__tree a").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;

    const link = new URL(href, BASE);

    if ($(el).hasClass("idx_dir")) {
      const folder = link.searchParams.get("idx");
      if (folder) folders.add(folder);
    }

    if ($(el).hasClass("wikilink1")) {
      const id = link.searchParams.get("id");
      if (id) pages.add(id);
    }
  });

  for (const folder of folders) {
    await discover(folder);
  }
}

async function main() {
  await discover();

  const result = {
    discoveredAt: new Date().toISOString(),
    namespaceCount: visited.size - 1,
    pageCount: pages.size,
    namespaces: [...visited].filter(Boolean).sort(),
    pages: [...pages].sort()
  };

  await mkdir("output", { recursive: true });

  await writeFile(
    "output/discovery.json",
    JSON.stringify(result, null, 2)
  );

  console.log("Namespaces:", result.namespaceCount);
  console.log("Pages discovered:", result.pageCount);
  console.log("Saved: output/discovery.json");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
