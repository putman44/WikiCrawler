
import * as cheerio from "cheerio";

const BASE = "https://www.ergotech.com/wiki/doku.php";

async function main() {
  const sitemap = await fetch(`${BASE}?id=start&do=index`);
  console.log("Sitemap status:", sitemap.status);

  if (!sitemap.ok) throw new Error("Sitemap access failed");

  const $ = cheerio.load(await sitemap.text());

  console.log("Sitemap tree:", $("#index__tree").length);
  console.log("Sample links:",
    $("#index__tree a").slice(0, 10).map((_, el) => ({
      title: $(el).attr("title"),
      href: $(el).attr("href"),
      class: $(el).attr("class")
    })).get()
  );

  await new Promise(resolve => setTimeout(resolve, 1500));

  const raw = await fetch(`${BASE}?id=start&do=export_raw`);

  console.log("Raw export status:", raw.status);
  console.log("Content type:", raw.headers.get("content-type"));

  if (!raw.ok) throw new Error("Raw export failed");

  console.log("Content preview:", (await raw.text()).slice(0, 500));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
