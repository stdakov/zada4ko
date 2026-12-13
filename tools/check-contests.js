#!/usr/bin/env node
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var JS = path.join(__dirname, "..", "public", "media", "js");
var sandbox = {
  localStorage: { getItem: function () { return null; }, setItem: function () { } },
  navigator: { language: "bg" },
  location: { search: "" },
  document: {}
};
sandbox.window = sandbox;
vm.createContext(sandbox);
function run(rel) { vm.runInContext(fs.readFileSync(path.join(JS, rel), "utf8"), sandbox, { filename: rel }); }

run("core.js");
var files = fs.readdirSync(path.join(JS, "i18n")).filter(function (f) { return /^[a-z]{2}\.js$/.test(f); });
files.forEach(function (f) { run("i18n/" + f); });
["gen/registry.js", "gen/arith.js", "gen/word.js", "gen/measure.js", "gen/advanced.js", "sheet.js"].forEach(run);

var Z = sandbox.Z;
const assert = require("node:assert/strict");
Z.i18n.lang = "bg";

// Solve from the rendered Bulgarian prompt, independently of the solution text.
function verify(id, task, max) {
  const q = task.q;
  const answer = Number(task.a.replace(",", "."));
  const nums = q.match(/\d+/g).map(Number);
  const [a, b, c] = nums;
  if (max) assert(Math.max(...nums, answer) <= max, q);
  switch (id) {
    case "cycles": {
      const period = nums.indexOf(a, 1);
      assert(period >= 2 && nums.length >= 2 * period, q);
      nums.concat(answer).forEach((n, i) => assert.equal(n, nums[i % period], q));
      return;
    }
    case "queue":
      assert.equal(answer + b - 1, a, q);
      return;
    case "balance":
      assert.equal(a - answer, b + answer, q);
      return;
    case "resize": {
      const [inc, cut] = q.match(/\d+(?:,\d+)?/g).map(n => Math.round(Number(n.replace(",", ".")) * 100));
      const perimeter = (x, y) => 2 * (x + y);
      assert.equal(Math.round(answer * 100), perimeter(5000 + inc, 3000 - cut) - perimeter(5000, 3000), q);
      return;
    }
    case "ratios": {
      const x = q.endsWith("x + y = ?") ? (answer - c) / 2 : q.endsWith("y = ?") ? answer - c : answer;
      assert.equal(x * b, (x + c) * a, q);
      return;
    }
    case "quadrants": {
      const [x, y] = q.match(/A\((.*?)\)/)[1].split(";").map(expr =>
        expr.replace(/−/g, "-").replace(/ /g, "").match(/[+-]?\d+/g).reduce((sum, n) => sum + Number(n), 0));
      assert.deepEqual([Math.sign(x), Math.sign(y)], [[1, 1], [-1, 1], [-1, -1], [1, -1]][answer - 1], q);
      return;
    }
    case "digits": {
      const solutions = [];
      for (let n = 11; n <= 99; n++) {
        const tens = Math.floor(n / 10), ones = n % 10, reverse = 10 * ones + tens;
        if (ones && (q.includes("AB + BA") ? n + reverse : tens + ones) === a &&
            (q.includes("AB − BA") ? n - reverse : tens - ones) === b) solutions.push(n);
      }
      assert.deepEqual(solutions, [answer], q);
      return;
    }
    case "perimeters": {
      const side = q.endsWith("4 × □ = ?") ? answer / 4 : q.endsWith("△ = ?") ? answer - b : answer;
      assert.equal(side * 4 + (side + b) * 3, a, q);
      return;
    }
    case "recurrence": {
      const terms = nums.slice(1);
      for (let i = 0; i < q.split("__").length; i++) {
        terms.push(terms.at(-1) + terms.at(-2) + (a === 3 ? terms.at(-3) : 0));
      }
      assert.equal(answer, terms.at(-1), q);
      return;
    }
    case "matches":
      // Four edges per square, minus double-counted shared edges.
      assert.equal(answer, 4 * a * b - (a - 1) * b - (b - 1) * a, q);
      return;
    default: throw new Error(id);
  }
}

let checked = 0;
for (const id of ["cycles", "queue", "balance", "resize", "ratios", "quadrants", "digits", "perimeters", "recurrence", "matches"]) {
  const gen = Z.reg.get(id);
  for (const grade of gen.grades) {
    for (const diff of [0, 1, 2]) {
      for (let i = 0; i < 100; i++) {
        const max = grade === 1 ? [0, ...Z.Sheet.MAX_CHOICES][i % (1 + Z.Sheet.MAX_CHOICES.length)] : 0;
        const make = () => gen.make(new Z.RNG("contest" + i), { grade, diff, max });
        const task = make();
        assert.deepEqual(task, make());
        verify(id, task, max);
        checked++;
      }
    }
  }
}
console.log("Verified " + checked + " competition tasks.");

run("contest.js");
for (let grade = 1; grade <= 7; grade++) {
  for (const count of [10, 15, 20]) {
    const tasks = Z.Contest.build(grade, count, "abc123");
    assert.equal(tasks.length, count);
    assert.equal(new Set(tasks.map(task => task.q)).size, count);
    tasks.forEach((task, i) => {
      assert(Z.reg.get(task.gen).grades.includes(grade));
      assert.equal(task.weight, Math.floor(i * 3 / count) + 1);
      assert(task.sol && task.kind === "num");
    });
  }
}
