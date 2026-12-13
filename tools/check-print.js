#!/usr/bin/env node
// Run with node tools/check-print.js. Exercise the same sheet model as the studio.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sandbox = { document: {}, navigator: { language: "bg" }, location: { search: "" } };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const name of ["core", "i18n/bg", "gen/registry", "gen/arith", "gen/word", "gen/measure", "gen/advanced", "sheet"]) {
  const file = path.join(__dirname, "../public/media/js", name + ".js");
  vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
}
const { Sheet, H, reg, i18n } = sandbox.Z;
i18n.lang = "bg";
for (let grade = 0; grade <= 7; grade++) {
  const cfg = Sheet.defaults();
  Object.assign(cfg, { grade, seed: "PRINT4", mode: "print", variants: 4, title: "Тест & <A>",
    points: 2, color: 0, topics: reg.forGrade(grade).map(g => ({ id: g.id, count: 2 })) });
  const expected = [];
  for (let v = 0; v < cfg.variants; v++) {
    const model = Sheet.build(cfg, v);
    assert.equal(model.count, cfg.topics.length * 2);
    expected.push(Sheet.renderKey(model));
    for (const task of Sheet.allTasks(model)) {
      assert(expected[v].includes('class="no">' + task.no + '.</span><span class="q">' +
        H.esc(H.showAnswer(task.a)) + '</span>'));
    }
  }
  for (const key of ["none", "page", "same", "only"]) {
    cfg.key = key;
    const url = Sheet.encode(cfg);
    const copy = Sheet.decode(url);
    assert.equal(Sheet.encode(copy), url);
    const html = Sheet.renderAll(copy);
    assert(!html.includes("<A>"));
    assert.equal(html.split('class="sh-head"').length - 1, key === "only" ? 0 : 4);
    assert.equal(html.split('class="sh-key"').length - 1, key === "none" ? 0 : 4);
    assert.equal(html.split('class="sheet-fit"').length - 1, { none: 4, page: 8, same: 4, only: 1 }[key]);
    if (key === "page" || key === "only") expected.forEach(answer => assert(html.includes(answer)));
  }
}
console.log("Verified print links, variant keys and worksheet modes for all 8 grade levels.");
