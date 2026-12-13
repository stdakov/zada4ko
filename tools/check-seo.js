"use strict";

// Run after build-pages.js to check the static HTML served to crawlers.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.join(__dirname, "../public");
const site = "https://zada4ko.com";
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const titles = new Set(), descriptions = new Set();
const languages = new Map();
assert(read("robots.txt").includes("Sitemap: " + site + "/sitemap.xml"));

function visit(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), {withFileTypes: true})) {
    if (entry.isDirectory()) visit(path.join(dir, entry.name));
    if (entry.name !== "index.html") continue;
    const url = site + "/" + (dir ? dir + "/" : "");
    const html = read(path.join(dir, entry.name));
    function single(pattern) {
      const matches = [...html.matchAll(pattern)];
      assert.equal(matches.length, 1, url + " " + pattern);
      return matches[0][1];
    }
    assert(urls.includes(url), url);
    assert.equal(single(/<link rel="canonical" href="([^"]+)"/g), url);
    assert.equal(single(/<meta property="og:url" content="([^"]+)"/g), url);
    titles.add(single(/<title>([^<]+)<\/title>/g));
    descriptions.add(single(/<meta name="description" content="([^"]+)"/g));
    assert.match(html, /<h1[ >]/);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const schema = JSON.parse(json);
      if (schema.url) assert.equal(schema.url, url);
    }
    if (!dir || /^[a-z]{2}$/.test(dir)) {
      const lang = dir || "bg";
      assert.equal(single(/<html lang="([^"]+)"/g), lang);
      languages.set(lang, url);
    }
  }
}
visit("");
assert.equal(titles.size, urls.length);
assert.equal(descriptions.size, urls.length);
for (const url of languages.values()) {
  const html = read(new URL(url).pathname + "index.html");
  for (const [lang, target] of [...languages, ["x-default", site + "/"]]) {
    assert(html.includes('rel="alternate" hreflang="' + lang + '" href="' + target + '"'), url + " " + lang);
  }
}
console.log("SEO checks passed for", urls.length, "pages and", languages.size, "languages");
