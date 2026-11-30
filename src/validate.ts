import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

async function main() {
  const folders = await readdir("output", {
    withFileTypes: true,
  });

  const latest = folders
    .filter((f) => f.isDirectory() && /^full-\d+$/.test(f.name))
    .map((f) => f.name)
    .sort((a, b) => Number(b.slice(5)) - Number(a.slice(5)))[0];

  if (!latest) throw new Error("No full snapshot found");

  const folder = join("output", latest);

  console.log("Validating:", folder);

  const discovery = JSON.parse(await readFile("output/discovery.json", "utf8"));

  const manifest = JSON.parse(
    await readFile(join(folder, "manifest.json"), "utf8"),
  );

  const expected = new Set<string>(discovery.pages);
  const seen = new Set<string>();
  const errors: string[] = [];
  const warnings: string[] = [];

  let verified = 0;

  for (const page of manifest.results) {
    if (seen.has(page.pageId)) {
      errors.push(`Duplicate: ${page.pageId}`);
      continue;
    }

    seen.add(page.pageId);

    if (!expected.has(page.pageId)) {
      errors.push(`Unexpected page: ${page.pageId}`);
      continue;
    }

    try {
      const filename =
        createHash("sha256").update(page.pageId).digest("hex") + ".txt";

      const bytes = await readFile(join(folder, "raw", filename));

      const hash = createHash("sha256").update(bytes).digest("hex");

      if (hash !== page.contentHash) {
        errors.push(`Hash mismatch: ${page.pageId}`);
        continue;
      }

      if (bytes.length !== page.bytes) {
        errors.push(`Size mismatch: ${page.pageId}`);
        continue;
      }

      if (!bytes.toString("utf8").trim()) {
        warnings.push(`Empty page: ${page.pageId}`);
      }

      verified++;
    } catch (error) {
      errors.push(`${page.pageId}: ${String(error)}`);
    }
  }

  const missing = [...expected].filter((id) => !seen.has(id));

  const rawFiles = await readdir(join(folder, "raw"));

  const passed =
    errors.length === 0 &&
    missing.length === 0 &&
    manifest.errors.length === 0 &&
    verified === expected.size &&
    rawFiles.length === expected.size;

  const report = {
    snapshot: folder,
    validatedAt: new Date().toISOString(),
    discovered: expected.size,
    downloaded: manifest.results.length,
    rawFiles: rawFiles.length,
    verified,
    missing,
    downloadErrors: manifest.errors,
    validationErrors: errors,
    warnings,
    passed,
  };

  await writeFile(
    join(folder, "validation.json"),
    JSON.stringify(report, null, 2),
  );

  console.log(report);
  console.log(passed ? "VALIDATION PASSED" : "VALIDATION FAILED");

  if (!passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
