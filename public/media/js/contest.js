/* Timed or untimed practice rounds. Keep the worksheet and its seed independent. */
"use strict";
(function (Z) {
  var H = Z.H, el = H.el, $ = H.$, t = Z.t;
  var levels = ["diffEasy", "diffNormal", "diffHard"];
  var setup, play, round, timer;

  function build(grade, count, seed) {
    var rng = new Z.RNG(seed);
    var pool = Z.reg.forGrade(grade).filter(function (g) { return g.contest; });
    var bag = [], seen = new Set(), tasks = [];
    for (var i = 0; i < count; i++) {
      if (!bag.length) bag = rng.shuffle(pool.slice());
      var gen = bag.pop(), diff = Math.floor(i * 3 / count);
      for (var attempt = 0; attempt < 50; attempt++) {
        var task = gen.make(rng, { grade: grade, diff: diff });
        if (!seen.has(task.q)) break;
      }
      seen.add(task.q);
      task.gen = gen.id;
      task.genName = Z.i18n.gen(gen, "name");
      task.weight = diff + 1;
      tasks.push(task);
    }
    return tasks;
  }

  function options(id, values, label) {
    values.forEach(function (value, i) {
      $("#" + id).appendChild(el("label", {}, [
        el("input", { type: "radio", name: id, value: value, checked: i ? null : "checked" }),
        el("span", { text: label(value) })
      ]));
    });
  }

  function init() {
    setup = $("#raceSetup");
    play = $("#racePlay");
    var robot = $(".stage .mascot").cloneNode(true);
    robot.querySelector("defs").remove();
    robot.querySelector('[fill="url(#mg)"]').setAttribute("fill", "#ffd76a");
    $(".race-head").appendChild(robot);
    options("raceGrades", [1, 2, 3, 4, 5, 6, 7], function (g) { return t("grade" + g); });
    options("raceCounts", [10, 15, 20], String);
    options("raceTimes", [0, 15, 30, 45], function (m) { return m ? m + ":00" : t("untimed"); });
    levels.forEach(function (key, i) {
      $("#raceLevels").appendChild(el("span", { text: t(key) + " × " + (i + 1) }));
    });
    setup.onsubmit = function (e) {
      e.preventDefault();
      var data = new FormData(setup);
      var minutes = +data.get("raceTimes");
      var grade = +data.get("raceGrades"), seed = Z.newSeed();
      round = {
        grade: grade, seed: seed, tasks: build(grade, +data.get("raceCounts"), seed),
        index: 0, answers: [], end: minutes ? Date.now() + minutes * 60000 : 0
      };
      setup.hidden = true;
      show();
      if (minutes) timer = setInterval(tick, 500);
    };
  }

  function translate() {
    H.$$("#raceGrades span").forEach(function (span, i) { span.textContent = t("grade" + (i + 1)); });
    $("#raceTimes span").textContent = t("untimed");
    H.$$("#raceLevels span").forEach(function (span, i) { span.textContent = t(levels[i]) + " × " + (i + 1); });
    if (round) {
      round.tasks = build(round.grade, round.tasks.length, round.seed);
      if (round.finished) renderReview();
      else show();
    }
  }

  function tick() {
    if (!round || !round.end) return;
    var left = Math.ceil((round.end - Date.now()) / 1000);
    if (left <= 0) return finish(true);
    $("#raceClock").textContent = "⏱ " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  }

  function show() {
    var i = round.index, tasks = round.tasks, task = tasks[i];
    play.replaceChildren();
    var field = el("input", { class: "inp", inputmode: "decimal", autocomplete: "off",
      placeholder: t("answerPh"), "aria-label": t("answerPh"), value: round.answers[i] || "",
      oninput: function () { round.answers[i] = field.value; } });
    var last = i === tasks.length - 1;
    var form = el("form", { class: "card card-pad race-card" }, [
      el("div", { class: "race-meta" }, [
        el("strong", { text: (i + 1) + " / " + tasks.length }),
        el("span", { text: t(levels[task.weight - 1]) + " × " + task.weight }),
        el("strong", { id: "raceClock" })
      ]),
      el("progress", { value: i + 1, max: tasks.length }),
      el("h3", { text: task.genName }),
      el("p", { html: task.q }),
      field,
      el("div", { class: "race-actions" }, [
        el("button", { type: "button", class: "btn btn-paper", disabled: i ? null : "disabled",
          text: "← " + t("prevTask"), onclick: function () { round.index--; show(); } }),
        el("button", { class: "btn btn-grape", text: last ? t("finishRound") : t("nextTask") + " →" })
      ])
    ]);
    form.onsubmit = function (e) {
      e.preventDefault();
      if (round.end && Date.now() >= round.end) return finish(true);
      if (last) return finish(false);
      round.index++;
      show();
    };
    play.appendChild(form);
    tick();
    window.scrollTo(0, 0);
    if (window.innerWidth > 760) field.focus({ preventScroll: true });
  }

  function finish(expired) {
    clearInterval(timer);
    round.finished = true;
    round.expired = expired;
    var streak = 0;
    round.tasks.forEach(function (task, i) {
      task.ok = Z.Solve.isCorrect(task, round.answers[i] || "");
      streak = task.ok ? streak + 1 : 0;
      Z.Store.answer(task.gen, task.ok, streak);
    });
    round.results = round.tasks.map(function (task) { return task.ok; });
    Z.Store.finishSheet(round.results.every(Boolean));
    renderReview();
    if ($("#view-contest").classList.contains("on")) {
      window.scrollTo(0, 0);
      if (round.results.filter(Boolean).length >= round.tasks.length / 2) Z.Solve.burst(1);
    }
  }

  function renderReview() {
    var score = 0, max = 0, correct = 0;
    var review = el("div", { class: "race-review" });
    round.tasks.forEach(function (task, i) {
      var given = round.answers[i] || "";
      var ok = round.results[i];
      max += task.weight;
      if (ok) { score += task.weight; correct++; }
      review.appendChild(el("details", { class: "card", open: ok ? null : "open" }, [
        el("summary", { text: (ok ? "✅ " : "❌ ") + (i + 1) + ". " + task.genName + " · " + (ok ? task.weight : 0) + "/" + task.weight }),
        el("p", { html: task.q }),
        el("p", { text: t("yourAnswer") + " · " + (given || "—") }),
        el("strong", { text: t("correctIs") + " " + H.showAnswer(task.a) }),
        el("div", { class: "sol", html: task.sol })
      ]));
    });
    play.replaceChildren(el("div", { class: "card card-pad tac" }, [
      el("h2", { text: round.expired ? t("timeUp") : t("resultTitle") }),
      el("div", { class: "score-big", text: score + " / " + max + " " + t("scorePoints") }),
      el("p", { text: "✅ " + correct + " / " + round.tasks.length }),
      el("button", { class: "btn btn-grape", text: t("newTasks"), onclick: function () {
        round = null; play.replaceChildren(); setup.hidden = false;
      } })
    ]), review);
  }

  Z.Contest = { init: init, build: build, translate: translate };
})(window.Z);
