import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

async function main() {
  const folder = process.argv[2];

  if (!folder) {
    throw new Error("Provide a snapshot folder");
  }

  const validation = JSON.parse(
    await readFile(join(folder, "validation.json"), "utf8"),
  );

  if (!validation.passed) {
    throw new Error("Snapshot validation failed");
  }

  const manifest = JSON.parse(
    await readFile(join(folder, "manifest.json"), "utf8"),
  );

  const results = [];

  for (const page of manifest.results) {
    const raw = await readFile(join(folder, page.rawFile), "utf8");

    const codeBlocks = [
      ...raw.matchAll(/<(code|file)\b[^>]*>([\s\S]*?)<\/\1>/gi),
    ];

    const text = raw.replace(
      /<(code|file|nowiki)\b[^>]*>[\s\S]*?<\/\1>|%%[\s\S]*?%%/gi,
      "",
    );

    const headings = [
      ...text.matchAll(/^(={2,6})[ \t]*(.+?)[ \t]*\1[ \t]*\r?$/gm),
    ].map((m) => ({
      level: 7 - (m[1]?.length ?? 0),
      text: m[2]?.trim(),
    }));

    const links = [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);

    const media = [...text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]);

    const tableRows = text
      .split(/\r?\n/)
      .filter((line) => /^[|^].*[|^]\s*$/.test(line));

    results.push({
      ...page,
      title: headings[0]?.text || page.pageId,
      canonicalUrl:
        "https://www.ergotech.com/wiki/doku.php?id=" +
        encodeURIComponent(page.pageId),
      headings,
      links,
      media,
      codeBlockCount: codeBlocks.length,
      tableRowCount: tableRows.length,
      headingCount: headings.length,
      linkCount: links.length,
      reviewStatus: "Unreviewed",
    });

    console.log(`Parsed: ${page.pageId}`);
  }

  await writeFile(
    join(folder, "parsed.json"),
    JSON.stringify(results, null, 2),
  );

  console.log("Pages parsed:", results.length);
  console.log("Saved: parsed.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
