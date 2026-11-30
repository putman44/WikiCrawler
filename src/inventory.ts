import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

function classify(id: string) {
  if (id === "start") return "General";
  if (/^mistudio($|[:_])/.test(id)) return "MIStudio";
  if (/^transsecs|^gemhost|^gemtool/.test(id)) return "TransSECS";
  if (/^mix|^installingmix|^startmix/.test(id)) return "MIX";
  if (/^wiki:|^playground:/.test(id)) return "Wiki Administration";

  return "Needs Classification";
}

function csvCell(value: unknown) {
  let text = String(value ?? "");

  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;

  return `"${text.replace(/"/g, '""')}"`;
}

async function main() {
  const folder = process.argv[2];

  if (!folder) throw new Error("Provide snapshot folder");

  const pages = JSON.parse(await readFile(join(folder, "parsed.json"), "utf8"));

  const hashes = new Map<string, string[]>();

  for (const page of pages) {
    const group = hashes.get(page.contentHash) ?? [];
    group.push(page.pageId);
    hashes.set(page.contentHash, group);
  }

  const inventory = pages.map((page: any) => ({
    pageId: page.pageId,
    title: page.title,
    product: classify(page.pageId),
    namespace: page.namespace,
    category: page.pageId.split(":").slice(1, -1).join(" / "),
    url: page.canonicalUrl,
    wordCount: page.wordCount,
    headingCount: page.headingCount,
    linkCount: page.linkCount,
    mediaCount: page.media.length,
    codeBlockCount: page.codeBlockCount,
    tableRowCount: page.tableRowCount,
    duplicatePages: (hashes.get(page.contentHash) ?? [])
      .filter((id) => id !== page.pageId)
      .join("; "),
    contentHash: page.contentHash,
    rawFile: page.rawFile,
    lastModified: page.lastModified,
    applicableVersion: "Unknown",
    reviewStatus: "Unreviewed",
    recommendedAction: "Review",
    proposedLocation: "",
    reviewer: "",
    notes: "",
  }));

  if (!inventory.length) throw new Error("Empty inventory");

  const columns = Object.keys(inventory[0]);

  const csv = [
    columns.map(csvCell).join(","),
    ...inventory.map((row: any) =>
      columns.map((key) => csvCell(row[key])).join(","),
    ),
  ].join("\r\n");

  await writeFile(join(folder, "inventory.csv"), "\uFEFF" + csv);

  await writeFile(
    join(folder, "inventory.json"),
    JSON.stringify(inventory, null, 2),
  );

  const counts: Record<string, number> = {};

  for (const page of inventory) {
    counts[page.product] = (counts[page.product] ?? 0) + 1;
  }

  console.table(counts);
  console.log("Total pages:", inventory.length);
  console.log("Saved: inventory.csv");
  console.log("Saved: inventory.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
