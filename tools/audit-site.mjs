import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const baseUrl = "https://carpathguide.github.io/";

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

function visibleWordCount(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[^;]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean).length;
}

const files = await walk(root);
const htmlFiles = files.filter((file) => file.endsWith(".html"));
const failures = [];
const indexablePages = new Set();
const noindexPages = new Set();
const calculators = new Set();
let indexableArticles = 0;

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const relative = path.relative(root, file);
  const noindex = /name="robots"[^>]+noindex/i.test(html);
  const hasAdsense = /googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/i.test(html);
  const isArticle = relative.startsWith("articles/");

  for (const match of html.matchAll(/data-(fuel|car-budget|maintenance)-calculator/g)) {
    calculators.add(match[1]);
  }

  if (noindex) noindexPages.add(relative);
  else indexablePages.add(relative);

  if (!noindex && !/rel="canonical"/i.test(html)) {
    failures.push(`${relative}: canonical مفقود`);
  }

  if ((relative === "index.html" || (isArticle && !noindex)) && !hasAdsense) {
    failures.push(`${relative}: كود التحقق من AdSense مفقود`);
  }

  if (hasAdsense && relative !== "index.html" && !isArticle) {
    failures.push(`${relative}: كود AdSense موجود على صفحة غير تحريرية`);
  }

  if (noindex && hasAdsense) {
    failures.push(`${relative}: صفحة noindex تحمل كود AdSense`);
  }

  if (isArticle && !noindex) {
    indexableArticles += 1;
    if (!/class="article-sources"/i.test(html)) {
      failures.push(`${relative}: قسم المصادر مفقود`);
    }
    if (!/application\/ld\+json/i.test(html) || !/"@type":"Article"/i.test(html)) {
      failures.push(`${relative}: Article schema مفقود`);
    }
    if (!/"author":\{"@type":"Person","name":"محمد"/i.test(html)) {
      failures.push(`${relative}: هوية الكاتب في Schema غير صحيحة`);
    }
    if (!/rel="author"[^>]*>محمد، محرر مسار السيارات/i.test(html)) {
      failures.push(`${relative}: سطر الكاتب المرئي مفقود`);
    }
    if (visibleWordCount(html) < 450) {
      failures.push(`${relative}: محتوى المقال أقصر من بوابة الجودة`);
    }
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

if (indexableArticles !== 12) {
  failures.push(`عدد الأدلة المفهرسة ${indexableArticles} بدلًا من 12`);
}

for (const expectedCalculator of ["fuel", "car-budget", "maintenance"]) {
  if (!calculators.has(expectedCalculator)) {
    failures.push(`الأداة التفاعلية مفقودة: ${expectedCalculator}`);
  }
}

const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const sitemapPages = new Set();
for (const match of sitemap.matchAll(/<loc>https:\/\/carpathguide\.github\.io\/([^<]*)<\/loc>/g)) {
  const relative = match[1] || "index.html";
  sitemapPages.add(relative);
  if (noindexPages.has(relative)) {
    failures.push(`sitemap.xml: صفحة noindex مدرجة ${relative}`);
  }
  try {
    await access(path.join(root, relative));
  } catch {
    failures.push(`sitemap.xml: صفحة مفقودة ${relative}`);
  }
}

for (const relative of indexablePages) {
  if (!sitemapPages.has(relative)) {
    failures.push(`sitemap.xml: صفحة قابلة للفهرسة غير مدرجة ${relative}`);
  }
}

const adsTxt = (await readFile(path.join(root, "ads.txt"), "utf8")).trim();
if (adsTxt !== "google.com, pub-6982277711220470, DIRECT, f08c47fec0942fa0") {
  failures.push("ads.txt: معرّف الناشر غير مطابق");
}

if (!sitemap.includes(baseUrl)) {
  failures.push("sitemap.xml: نطاق الموقع غير موجود");
}

const robotsTxt = await readFile(path.join(root, "robots.txt"), "utf8");
if (!robotsTxt.includes("Allow: /ads.txt") || !robotsTxt.includes(`${baseUrl}sitemap.xml`)) {
  failures.push("robots.txt: السماح لملف ads.txt أو رابط الخريطة مفقود");
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    `Audit passed: ${htmlFiles.length} HTML files, ${indexableArticles} indexable guides, ${calculators.size} interactive tools, focused sitemap, ads only on editorial pages, and no broken local links.`
  );
}
