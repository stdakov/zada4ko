/* ==========================================================================
   zada4ko.com — application shell: routing, studio UI, printing, progress
   ========================================================================== */
"use strict";

(function (Z) {
  var H = Z.H, el = H.el, $ = H.$, $$ = H.$$, t = Z.t;
  var Sheet = Z.Sheet;

  var App = {
    cfg: null,
    mode: "solve",          // solve | print
    view: "home",
    dirty: true
  };

  var GRADES = [
    { g: 0, emoji: "🧸", age: "5–6" },
    { g: 1, emoji: "🍎", age: "6–7" },
    { g: 2, emoji: "🚀", age: "7–8" },
    { g: 3, emoji: "🎨", age: "8–9" },
    { g: 4, emoji: "🔭", age: "9–10" },
    { g: 5, emoji: "🧪", age: "10–11" },
    { g: 6, emoji: "🤖", age: "11–12" },
    { g: 7, emoji: "🏅", age: "12–13" }
  ];
  App.GRADES = GRADES;

  /** A sensible starting number of tasks for a topic. */
  function defaultCount(gen) {
    if (gen.cols === 1) return 4;
    if (gen.cols >= 3) return 8;
    return 6;
  }

  /* ------------------------------- Toast --------------------------------- */
  Z.toast = function (msg) {
    var wrap = $("#toasts");
    if (!wrap) return;
    var n = el("div", { class: "toast", text: msg });
    wrap.appendChild(n);
    setTimeout(function () {
      n.style.transition = "opacity .35s, transform .35s";
      n.style.opacity = "0";
      n.style.transform = "translateY(10px)";
      setTimeout(function () { n.remove(); }, 380);
    }, 2600);
  };

  /* ------------------------------ Routing -------------------------------- */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, "");
    var qi = h.indexOf("?");
    return { view: (qi < 0 ? h : h.slice(0, qi)) || "home", query: qi < 0 ? "" : h.slice(qi + 1) };
  }

  function go(view, query, replace) {
    var hash = "#/" + view + (query ? "?" + query : "");
    if (replace) history.replaceState(null, "", hash);
    else location.hash = hash;
    if (replace) route();
  }
  App.go = go;

  function route() {
    var r = parseHash();
    var known = ["home", "contest", "studio", "teachers", "progress", "about"];
    if (known.indexOf(r.view) === -1) r.view = "home";
    if (r.view !== App.view) window.scrollTo(0, 0);
    App.view = r.view;

    if (r.view === "studio") {
      var incoming = Sheet.decode(r.query);
      if (incoming && Sheet.encode(incoming) !== (App.cfg ? Sheet.encode(App.cfg) : "")) {
        App.cfg = incoming;
        App.dirty = true;
        fillPanel();
        if (incoming.mode && incoming.mode !== App.mode) applyMode(incoming.mode);
      }
      if (!App.cfg) { App.cfg = starterConfig(2); fillPanel(); }
      renderStudio();
    }
    if (r.view === "progress") renderProgress();

    $$(".view").forEach(function (v) { v.classList.toggle("on", v.id === "view-" + r.view); });
    $$(".topnav a").forEach(function (a) {
      a.classList.toggle("on", a.getAttribute("href") === "#/" + r.view);
    });
    $("#topnav").classList.remove("open");

    document.title = r.view === "home" ? t("seoTitle") :
      t("nav" + r.view.charAt(0).toUpperCase() + r.view.slice(1)) + " · " + t("docTitle");
  }

  /* --------------------------- Config helpers ---------------------------- */
  function starterConfig(grade) {
    var cfg = Sheet.defaults();
    cfg.grade = grade;
    var gens = Z.reg.forGrade(grade);
    var picked = gens.slice(0, 3);
    cfg.topics = picked.map(function (g) { return { id: g.id, count: defaultCount(g) }; });
    cfg.title = "";
    return cfg;
  }
  App.starterConfig = starterConfig;

  function syncUrl() {
    if (App.view !== "studio") return;
    history.replaceState(null, "", "#/studio?" + Sheet.encode(App.cfg));
  }

  /* ----------------------------- Grade cards ----------------------------- */
  function gradeCard(g, onClick) {
    return el("button", {
      class: "grade", "data-g": g.g, type: "button",
      onclick: function () { onClick(g.g); }
    }, [
      el("span", { class: "g-emoji", text: g.emoji }),
      el("span", { class: "g-name", text: t("grade" + g.g) }),
      el("span", { class: "g-age", text: g.age + " " + t("ageLabel") }),
      el("span", { class: "g-bar" })
    ]);
  }

  function renderHomeGrades() {
    var box = $("#homeGrades");
    box.innerHTML = "";
    GRADES.forEach(function (g) {
      box.appendChild(gradeCard(g, function (grade) {
        App.cfg = starterConfig(grade);
        applyMode("solve");
        App.dirty = true;
        fillPanel();
        go("studio", Sheet.encode(App.cfg));
      }));
    });
  }

  /* ------------------------------- Panel --------------------------------- */
  function renderGradePicker() {
    var box = $("#panelGrades");
    box.innerHTML = "";
    GRADES.forEach(function (g) {
      var id = "pg" + g.g;
      box.appendChild(el("input", {
        type: "radio", name: "pgrade", id: id, value: g.g,
        checked: App.cfg.grade === g.g ? "checked" : null,
        onchange: function () {
          App.cfg.grade = g.g;
          // keep only topics that still exist for the new grade
          var avail = Z.reg.forGrade(g.g).map(function (x) { return x.id; });
          App.cfg.topics = App.cfg.topics.filter(function (x) { return avail.indexOf(x.id) !== -1; });
          if (!App.cfg.topics.length) App.cfg.topics = starterConfig(g.g).topics;
          App.dirty = true;
          renderTopics();
          renderMaxPicker();
          refresh();
        }
      }));
      box.appendChild(el("label", { for: id, text: t("gshort" + g.g), title: t("grade" + g.g) }));
    });
  }

  function topicCount(id) {
    var found = App.cfg.topics.filter(function (x) { return x.id === id; })[0];
    return found ? found.count : 0;
  }

  function renderTopics() {
    var box = $("#panelTopics");
    box.innerHTML = "";
    var gens = Z.reg.forGrade(App.cfg.grade);
    var groups = [
      ["arithmetic", "🔢", "counting addsub columnar times bigmuldiv order compare rounding place roman"],
      ["everyday", "📚", "word clock units money"],
      ["geoGroup", "📐", "geometry pythagoras"],
      ["puzzles", "🧩", "logic missing sequence"],
      ["algebraGroup", "🧮", "fractions decimals percent divis powers negatives equations algebra"],
      ["navContest", "🏆", ""]
    ];
    var sections = {};
    groups.forEach(function (group) {
      var items = gens.filter(function (gen) {
        return group[0] === "navContest" ? gen.contest : group[2].split(" ").includes(gen.id);
      });
      if (!items.length) return;
      var details = el("details", { class: "topic-group" }, [
        el("summary", {}, [group[1] + " " + t(group[0]), el("small")])
      ]);
      items.forEach(function (gen) { sections[gen.id] = details; });
      box.appendChild(details);
    });
    gens.forEach(function (gen) {
      var on = topicCount(gen.id) > 0;
      var row = el("div", { class: "topic" + (on ? " on" : ""), "data-id": gen.id });
      row.appendChild(el("span", { class: "t-ico", text: gen.icon }));
      row.appendChild(el("span", { class: "t-txt" }, [
        el("span", { class: "t-name", text: Z.i18n.gen(gen, "name") }),
        el("span", { class: "t-desc", html: Z.i18n.gen(gen, "desc") })
      ]));
      var cnt = el("input", {
        class: "t-cnt", type: "number", min: "1", max: "40", value: String(on ? topicCount(gen.id) : defaultCount(gen)),
        "aria-label": Z.i18n.gen(gen, "name") + " — " + t("countLabel"),
        onclick: function (e) { e.stopPropagation(); },
        onchange: function (e) {
          e.stopPropagation();
          var v = H.clamp(H.toInt(e.target.value, defaultCount(gen)), 1, 40);
          e.target.value = v;
          row.classList.add("on");
          setTopic(gen.id, v);
        }
      });
      row.appendChild(cnt);
      row.appendChild(el("span", { class: "t-check", text: "✓" }));
      row.addEventListener("click", function () {
        var nowOn = !row.classList.contains("on");
        setTopic(gen.id, nowOn ? H.toInt(cnt.value, defaultCount(gen)) : 0);
        row.classList.toggle("on", nowOn);
      });
      var toggle = $(".t-txt", row);
      toggle.tabIndex = 0;
      toggle.setAttribute("role", "checkbox");
      toggle.onkeydown = function (e) {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); row.click(); }
      };
      var section = sections[gen.id];
      section.appendChild(row);
      if (on && gen.contest) section.open = true;
    });
    updateTotal();
  }

  function setTopic(id, count, keepOrder) {
    var list = App.cfg.topics.slice();
    var idx = -1;
    list.forEach(function (x, i) { if (x.id === id) idx = i; });
    if (count < 1) { if (idx >= 0) list.splice(idx, 1); }
    else if (idx >= 0) list[idx].count = count;
    else list.push({ id: id, count: count });
    App.cfg.topics = list;
    App.dirty = true;
    updateTotal();
    refresh();
  }

  function updateTotal() {
    var n = App.cfg.topics.reduce(function (s, x) { return s + x.count; }, 0);
    var node = $("#totalCount");
    if (node) node.textContent = n;
    $("#jumpTasks").disabled = !n;
    $("#btnPrint").disabled = !n;
    $("#optSpace").disabled = App.mode === "print" && App.cfg.key === "only";
    $("#btnShare").disabled = !n;
    $("#pageEstWrap").classList.toggle("hidden", !n);
    var selected = $("#selectedTopics");
    selected.replaceChildren();
    App.cfg.topics.forEach(function (item) {
      var name = Z.i18n.gen(Z.reg.get(item.id), "name");
      selected.appendChild(el("button", {
        type: "button", text: name + " × " + item.count + "  ✕",
        onclick: function () {
          setTopic(item.id, 0);
          renderTopics();
        }
      }));
    });
    $$(".topic-group").forEach(function (section) {
      var rows = $$(".topic", section);
      var active = rows.filter(function (row) {
        var selected = topicCount(row.dataset.id) > 0;
        $(".t-txt", row).setAttribute("aria-checked", selected);
        return selected;
      });
      $("small", section).textContent = active.length + " / " + rows.length;
    });
  }

  /** Push current cfg values into the form controls. */
  function fillPanel() {
    if (!$("#panelTopics")) return;
    renderGradePicker();
    renderTopics();
    $("#optTitle").value = App.cfg.title;
    $("#optDiff").value = String(App.cfg.diff);
    renderMaxPicker();
    $("#optCols").value = String(App.cfg.cols);
    $("#optKey").value = App.cfg.key;
    $("#optPoints").value = String(App.cfg.points);
    $("#optSpace").value = String(App.cfg.space);
    $("#optColor").value = App.cfg.color ? "1" : "0";
    $("#optVariants").value = String(App.cfg.variants);
    $("#seedBox").textContent = App.cfg.seed;
  }

  /** "Numbers up to" only makes sense while children still learn the numbers one by one. */
  function renderMaxPicker() {
    var sel = $("#optMax");
    if (sel.options.length === 1) {
      Sheet.MAX_CHOICES.forEach(function (n) { sel.appendChild(el("option", { value: n, text: String(n) })); });
    }
    sel.value = String(App.cfg.max || 0);
    $("#rowMax").classList.toggle("hidden", Sheet.MAX_GRADES.indexOf(App.cfg.grade) === -1);
  }

  function bindPanel() {
    $("#optTitle").addEventListener("input", function (e) {
      App.cfg.title = e.target.value.slice(0, 90); syncUrl(); softRefresh();
    });
    $("#optDiff").addEventListener("change", function (e) {
      App.cfg.diff = H.toInt(e.target.value, 1); App.dirty = true; refresh();
    });
    $("#optMax").addEventListener("change", function (e) {
      App.cfg.max = H.toInt(e.target.value, 0); App.dirty = true; refresh();
    });
    $("#optCols").addEventListener("change", function (e) {
      App.cfg.cols = H.toInt(e.target.value, 0); softRefresh();
    });
    $("#optKey").addEventListener("change", function (e) {
      App.cfg.key = e.target.value; updateTotal(); softRefresh();
    });
    $("#optPoints").addEventListener("change", function (e) {
      App.cfg.points = H.toInt(e.target.value, 0); softRefresh();
    });
    $("#optSpace").addEventListener("change", function (e) {
      App.cfg.space = H.clamp(H.toInt(e.target.value, 1), 0, 2); softRefresh();
    });
    $("#optColor").addEventListener("change", function (e) {
      App.cfg.color = e.target.value === "1" ? 1 : 0; softRefresh();
    });
    $("#optVariants").addEventListener("change", function (e) {
      App.cfg.variants = H.toInt(e.target.value, 1); softRefresh();
    });
    $("#btnReshuffle").addEventListener("click", function () {
      App.cfg.seed = Z.newSeed();
      $("#seedBox").textContent = App.cfg.seed;
      App.dirty = true;
      refresh();
      Z.toast("🎲 " + t("reshuffle"));
    });
  }

  /* ------------------------------- Studio -------------------------------- */
  /** Switch mode state + tab chrome, without triggering a render. */
  function applyMode(m) {
    App.mode = m;
    $("#paperOptions").classList.toggle("hidden", m !== "print");
    $(".solo").classList.toggle("hidden", m === "print");
    $("#jumpTasks").textContent = t(m === "print" ? "modePrint" : "begin");
    if (App.cfg) App.cfg.mode = m;
    $$("#modeTabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-m") === m); });
    $("#printTools").classList.toggle("hidden", m !== "print");
  }

  function setMode(m) {
    applyMode(m);
    syncUrl();
    renderStudio();
  }

  /** Full rebuild (tasks change). */
  function refresh() { App.dirty = true; syncUrl(); renderStudio(); }
  /** Layout-only rebuild (same tasks). */
  function softRefresh() { syncUrl(); if (App.mode === "print" && App.cfg.topics.length) renderPaper(); }

  var renderStudio = H.debounce(function () {
    if (App.view !== "studio") return;
    updateTotal();
    if (!App.cfg.topics.length) {
      Z.Solve.stop();
      $("#studioOut").innerHTML = '<div class="card card-pad tac muted" style="font-weight:700">🐣 ' + t("noTopics") + "</div>";
      return;
    }
    if (App.mode === "print") renderPaper();
    else renderSolve();
  }, 120);

  function renderPaper() {
    Z.Solve.stop();
    $("#studioOut").innerHTML = '<div class="paper-scroll">' + Sheet.renderAll(App.cfg) + "</div>";
    fitAndMeasure();

    // Column fitting measures text, so it needs the real font. On a cold load
    // Nunito may still be downloading, and the fallback font has different
    // metrics — so measure again once the font is in. fitColumns always starts
    // from data-maxcols, which makes re-running it safe and idempotent.
    if (document.fonts && document.fonts.status !== "loaded") {
      document.fonts.ready.then(function () {
        if (App.view === "studio" && App.mode === "print") fitAndMeasure();
      });
    }
  }

  function fitAndMeasure() {
    updatePageEstimate();   // transforms do not affect layout metrics
    scaleSheets();
  }

  /**
   * A printable sheet keeps its A4 geometry everywhere, so on a narrow screen it
   * is scaled down rather than reflowed. Reflowing it (which is what the old
   * viewport media queries did) meant a phone previewed — and printed — a
   * different arrangement than a desktop.
   *
   * Scaling uses `transform`, not `zoom`: zoom is a legacy property with uneven
   * behaviour across engines, and the wrapper's height is set explicitly so the
   * scaled page does not leave a gap beneath it.
   */
  function scaleSheets() {
    var wrap = $(".paper-scroll", $("#studioOut"));
    if (!wrap) return;
    var boxes = $$(".sheet-fit", wrap);
    if (!boxes.length) return;
    var avail = wrap.clientWidth;

    boxes.forEach(function (box) {
      var sh = box.firstElementChild;
      if (!sh) return;

      // reset first, so the measurement is of the unscaled page
      sh.style.transform = "";
      sh.style.transformOrigin = "";
      box.style.height = "";

      var natural = sh.offsetWidth;
      if (!natural || !avail) return;
      var scale = Math.min(1, avail / natural);
      if (scale > 0.995) return;

      sh.style.transformOrigin = "top left";
      sh.style.transform = "scale(" + scale + ")";
      box.style.height = Math.ceil(sh.offsetHeight * scale) + "px";
    });
  }

  /**
   * Measure what we just laid out and report how many A4 pages it will take.
   * The printed text block is 275mm tall (A4 minus the @page margins).
   */
  function updatePageEstimate() {
    var out = $("#pageEst");
    if (!out) return;
    var probe = el("div", { style: "height:100mm;position:absolute;visibility:hidden;pointer-events:none" });
    document.body.appendChild(probe);
    var pxPerMm = probe.getBoundingClientRect().height / 100;
    probe.remove();
    if (!pxPerMm) return;
    var pages = 0;
    $$("#studioOut .sheet").forEach(function (sh) {
      var cs = window.getComputedStyle(sh);
      var inner = sh.scrollHeight - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0);
      pages += Math.max(1, Math.ceil(inner / pxPerMm / 275));
    });
    out.textContent = pages;
  }

  function renderSolve() {
    if (!App.dirty && Z.Solve.state) return;
    App.dirty = false;
    Z.Solve.stop();
    var model = Sheet.build(App.cfg, 0);
    var out = $("#studioOut");
    out.innerHTML = "";
    Z.Solve.start(model, out, function (what) {
      if (what === "new") { App.cfg.seed = Z.newSeed(); $("#seedBox").textContent = App.cfg.seed; App.dirty = true; refresh(); }
      else if (what === "retry") { App.dirty = true; renderSolve(); }
      else if (what === "print") doPrint();
    });
  }

  function doPrint() {
    if (!App.cfg.topics.length) return;
    applyMode("print");
    syncUrl();
    // Grade, count and difficulty changes debounce the preview. Print the current
    // configuration even when the user clicks before that preview has settled.
    renderPaper();
    Z.Store.countPrint();
    window.print();
  }

  function share() {
    var url = location.origin + location.pathname + "#/studio?" + Sheet.encode(App.cfg);
    var done = function () { Z.toast("🔗 " + t("linkCopied")); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { prompt("URL:", url); });
    } else {
      var ta = el("textarea", { });
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { prompt("URL:", url); }
      ta.remove();
    }
  }

  /* ------------------------------ Progress ------------------------------- */
  function renderProgress() {
    var d = Z.Store.data;
    var box = $("#progStats");
    var cells = [
      ["🧮", d.solved, t("progSolved")],
      ["✅", d.correct, t("progCorrect")],
      ["🎯", Z.Store.accuracy() + "%", t("progAccuracy")],
      ["📄", d.sheets, t("progSheets")]
    ];
    box.innerHTML = "";
    cells.forEach(function (c) {
      box.appendChild(el("div", { class: "feat tac" }, [
        el("div", { style: "font-size:2rem", text: c[0] }),
        el("div", { style: "font-family:var(--f-display);font-size:1.9rem;font-weight:700", text: String(c[1]) }),
        el("div", { class: "tiny muted", style: "font-weight:800", text: c[2] })
      ]));
    });

    var bb = $("#progBadges");
    bb.innerHTML = "";
    Z.Store.badges.forEach(function (b) {
      var got = d.badges.indexOf(b.id) !== -1;
      bb.appendChild(el("div", { class: "badge-i" + (got ? "" : " locked") }, [
        el("span", { text: b.icon }), el("span", { text: Z.i18n.badge(b.id) })
      ]));
    });

    var tb = $("#progTopics");
    tb.innerHTML = "";
    var ids = Object.keys(d.topics);
    if (!ids.length) {
      tb.appendChild(el("p", { class: "muted", style: "font-weight:700", text: t("progEmpty") }));
    } else {
      ids.sort(function (a, b) { return d.topics[b].n - d.topics[a].n; }).forEach(function (id) {
        var gen = Z.reg.get(id);
        if (!gen) return;
        var s = d.topics[id];
        var pct = Math.round((s.ok / s.n) * 100);
        tb.appendChild(el("div", { class: "row center", style: "gap:10px;margin-bottom:10px" }, [
          el("span", { style: "font-size:1.3rem;width:1.6em", text: gen.icon }),
          el("span", { style: "flex:0 0 34%;font-weight:800;font-size:.9rem", text: Z.i18n.gen(gen, "name") }),
          el("span", { class: "progressbar grow" }, [el("i", { style: "width:" + pct + "%" })]),
          el("span", { class: "tiny mono", style: "font-weight:800;width:5.5em;text-align:right", text: s.ok + "/" + s.n + " · " + pct + "%" })
        ]));
      });
    }
  }

  /* ----------------------------- Language -------------------------------- */
  /**
   * Keep the address on the language's own page (/fr/, /de/, "/" for
   * Bulgarian), so a copied link or a bookmark opens in the same language.
   * Only the path changes; the "#/studio?…" part stays as it is.
   */
  function syncLangUrl(lang) {
    var path = Z.i18n.path(lang);
    var search = location.search.replace(/[?&]lang=[a-z]{2}/i, "").replace(/^&/, "?");
    if (location.pathname !== path || search !== location.search) {
      history.replaceState(null, "", path + search + location.hash);
    }
    var link = $('link[rel="canonical"]');
    if (link) {
      link.href = new URL(path, link.href).href;
      $('meta[property="og:url"]').content = link.href;
    }
    $('meta[name="description"]').content = t("seoDesc");
    $('meta[property="og:description"]').content = t("seoDesc");
    $('meta[property="og:title"]').content = t("docTitle");
  }

  /** Switch language; other than bg/en the words are fetched first. */
  function setLang(lang) {
    Z.i18n.load(lang).then(function () {
      Z.i18n.lang = lang;
      try { localStorage.setItem("z4_lang", lang); } catch (e) { }
      applyLang();
      renderHomeGrades();
      Z.Contest.translate();
      if (App.cfg) { fillPanel(); applyMode(App.mode); }
      App.dirty = true;
      route();
      if (App.view === "studio") renderStudio();
    }, function () { Z.toast("⚠️ " + lang); });
  }

  function applyLang() {
    var lang = Z.i18n.lang;
    document.documentElement.setAttribute("lang", lang);
    syncLangUrl(lang);
    Z.i18n.apply();
    var sel = $("#langSel");
    if (sel) sel.value = lang;
    var hint = $("#langHint");
    if (hint) hint.remove();
  }

  /**
   * Closed, the picker shows only "🇳🇱 NL" so it fits in the top bar; while it
   * is open the options read "🇳🇱 Nederlands", so the choice is still clear.
   */
  function renderLangPicker(current) {
    var sel = $("#langSel");
    var opts = Z.i18n.LANGS.map(function (l) {
      var o = el("option", { value: l.code });
      sel.appendChild(o);
      return { o: o, l: l };
    });
    function label(full) {
      opts.forEach(function (x) {
        x.o.textContent = x.l.flag + " " + (full ? x.l.name : x.l.code.toUpperCase());
      });
    }
    label(false);
    sel.value = current;
    sel.addEventListener("mousedown", function () { label(true); });
    sel.addEventListener("focus", function () { label(true); });
    sel.addEventListener("blur", function () { label(false); });
    sel.addEventListener("change", function () { label(false); setLang(sel.value); });
  }

  /**
   * The page always opens in Bulgarian (see i18n.detect), so a first-time
   * visitor whose browser speaks another supported language gets a one-click
   * offer instead of an automatic switch.
   */
  function offerLang() {
    var code = Z.i18n.suggest();
    var asked = false;
    try { asked = !!localStorage.getItem("z4_lang") || !!localStorage.getItem("z4_lang_hint"); } catch (e) { }
    if (!code || asked || /[?&]lang=/.test(location.search) || Z.i18n.fromPath()) return;
    var l = Z.i18n.LANGS.filter(function (x) { return x.code === code; })[0];
    var close = function () { bar.remove(); try { localStorage.setItem("z4_lang_hint", "1"); } catch (e) { } };
    var bar = el("div", { class: "lang-hint noprint", id: "langHint" }, [
      el("button", { class: "btn btn-sm btn-grape", type: "button", text: l.flag + " " + l.name,
        onclick: function () { close(); setLang(code); } }),
      el("button", { class: "btn btn-sm btn-ghost", type: "button", "aria-label": t("close"), text: "✕", onclick: close })
    ]);
    document.body.appendChild(bar);
  }

  /* -------------------------------- Init --------------------------------- */
  function init() {
    var want = Z.i18n.detect();
    // the picker goes up at once, so it is never an empty box while a language downloads
    renderLangPicker(want);
    // bg and en ship with the page; any other language is fetched before the first render
    Z.i18n.load(want).then(function () { start(want); }, function () { start("bg"); });
  }

  function start(lang) {
    Z.i18n.lang = lang;
    Z.Store.load();
    applyLang();
    offerLang();

    $("#burger").addEventListener("click", function () { $("#topnav").classList.toggle("open"); });

    renderHomeGrades();
    bindPanel();
    Z.Contest.init();
    $$("[data-launch]").forEach(function (button) {
      button.onclick = function () {
        if (!App.cfg) { App.cfg = starterConfig(1); fillPanel(); }
        applyMode(button.dataset.launch);
        go("studio", Sheet.encode(App.cfg));
      };
    });
    $("#jumpTasks").onclick = function () { $(".studio .tools").scrollIntoView({ block: "start" }); };
    $("#solo").checked = window.innerWidth <= 760;
    $("#solo").onchange = function () { Z.Solve.layout(); };

    $$("#modeTabs button").forEach(function (b) {
      b.addEventListener("click", function () { setMode(b.getAttribute("data-m")); });
    });
    $("#btnPrint").addEventListener("click", doPrint);
    $("#btnShare").addEventListener("click", share);

    $$("[data-quick]").forEach(function (b) {
      b.addEventListener("click", function () {
        var spec = b.getAttribute("data-quick").split(":");
        var grade = H.toInt(spec[0], 1);
        var cfg = Sheet.defaults();
        cfg.grade = grade;
        cfg.topics = spec[1].split(",").map(function (p) {
          var bits = p.split(".");
          return { id: bits[0], count: H.toInt(bits[1], 6) };
        }).filter(function (x) { return !!Z.reg.get(x.id); });
        if (spec[2]) cfg.diff = H.toInt(spec[2], 1);
        cfg.mode = b.getAttribute("data-mode") || "solve";
        App.cfg = cfg;
        App.mode = cfg.mode;
        App.dirty = true;
        fillPanel();
        setMode(App.mode);
        go("studio", Sheet.encode(cfg));
      });
    });

    $("#progReset").addEventListener("click", function () {
      if (confirm(t("progResetAsk"))) { Z.Store.reset(); renderProgress(); Z.toast("🧹"); }
    });

    // the preview width feeds the column fitting, so re-fit after a resize
    window.addEventListener("resize", H.debounce(function () {
      if (App.view === "studio" && App.mode === "print") scaleSheets();
    }, 200));

    window.addEventListener("hashchange", route);
    route();

    // Keyboard: Ctrl/Cmd+P prints the sheet rather than the whole page
    window.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p" && App.view === "studio") {
        e.preventDefault();
        doPrint();
      }
    });
  }

  Z.App = App;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window.Z);
