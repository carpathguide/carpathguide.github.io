import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

const files = await walk(root);
const htmlFiles = files.filter((file) => file.endsWith(".html"));
const failures = [];
let indexableArticles = 0;

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const relative = path.relative(root, file);
  const noindex = /name="robots"[^>]+noindex/i.test(html);

  if (!noindex && !/rel="canonical"/i.test(html)) failures.push(`${relative}: canonical مفقود`);
  if (!noindex && !/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/i.test(html)) failures.push(`${relative}: كود AdSense مفقود`);
  if (relative.startsWith("articles/") && !noindex) {
    indexableArticles += 1;
    if (!/class="article-sources"/i.test(html)) failures.push(`${relative}: قسم المصادر مفقود`);
    if (!/application\/ld\+json/i.test(html)) failures.push(`${relative}: Article schema مفقود`);
  }

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1].split("#")[0].split("?")[0];
    if (!value || /^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(value)) continue;
    const target = path.resolve(path.dirname(file), value);
    try {
      await access(target);
    } catch {
      failures.push(`${relative}: رابط محلي مفقود ${match[1]}`);
    }
  }
}

const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
for (const match of sitemap.matchAll(/<loc>https:\/\/carpathguide\.github\.io\/([^<]*)<\/loc>/g)) {
  const relative = match[1] || "index.html";
  const target = path.join(root, relative);
  try {
    await access(target);
    const html = await readFile(target, "utf8");
    if (/name="robots"[^>]+noindex/i.test(html)) failures.push(`sitemap.xml: صفحة noindex مدرجة ${relative}`);
  } catch {
    failures.push(`sitemap.xml: صفحة مفقودة ${relative}`);
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Audit passed: ${htmlFiles.length} HTML files, ${indexableArticles} indexable guides, no broken local links.`);
}
