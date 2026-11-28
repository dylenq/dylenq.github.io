(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var darkMq = window.matchMedia("(prefers-color-scheme: dark)");
  var setFilter = null; // set by the work filter, used by the palette

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* Run a DOM change as a crossfade where the browser supports view transitions. */
  function swap(fn) {
    if (!reduceMotion && document.startViewTransition) document.startViewTransition(fn);
    else fn();
  }

  function onceInView(el, cb, threshold) {
    if (reduceMotion || !("IntersectionObserver" in window)) { cb(el); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { io.disconnect(); cb(el); }
      });
    }, { threshold: threshold || 0.35 });
    io.observe(el);
  }

  /* ---------- Toast ---------- */
  var toastEl = $("#toast");
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 1800);
  }

  /* ---------- Theme ---------- */
  var toggle = $("#theme-toggle");
  function currentTheme() {
    var set = root.getAttribute("data-theme");
    if (set) return set;
    return darkMq.matches ? "dark" : "light";
  }
  /* <picture> sources follow the OS by default; point them at the chosen theme instead. */
  function syncThemedImages() {
    var dark = currentTheme() === "dark";
    $$("picture source[media]").forEach(function (s) { s.media = dark ? "all" : "not all"; });
  }
  function setTheme(next) {
    swap(function () {
      root.setAttribute("data-theme", next);
      syncThemedImages();
    });
    try { localStorage.setItem("theme", next); } catch (e) {}
  }
  function toggleTheme() { setTheme(currentTheme() === "dark" ? "light" : "dark"); }
  syncThemedImages();
  if (darkMq.addEventListener) darkMq.addEventListener("change", syncThemedImages);
  if (toggle) toggle.addEventListener("click", toggleTheme);

  /* ---------- Copy email ---------- */
  var copyBtn = $("#copy-email");
  var emailEl = $("#email");
  var copyTimer;
  function selectEmail() {
    var range = document.createRange();
    range.selectNodeContents(emailEl);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  function copyEmail(quiet) {
    if (!emailEl) return;
    var email = emailEl.textContent.trim();
    var label = copyBtn && $(".btn-label", copyBtn);
    var done = function () {
      if (quiet !== true) toast("Email copied");
      if (!label) return;
      copyBtn.classList.add("done");
      label.textContent = "Copied";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        copyBtn.classList.remove("done");
        label.textContent = "Copy email";
      }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(done, selectEmail);
    } else {
      selectEmail();
    }
  }
  if (copyBtn) copyBtn.addEventListener("click", function () { copyEmail(true); });

  /* ---------- Rail: highlight the section being read, with a sliding marker ---------- */
  var links = $$(".index a");
  var byId = {};
  links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
  var ids = Object.keys(byId);
  var navList = $(".index ul");
  var marker = null;
  if (navList) {
    marker = document.createElement("li");
    marker.className = "index-marker";
    marker.setAttribute("aria-hidden", "true");
    navList.appendChild(marker);
  }
  function placeMarker() {
    if (!marker) return;
    var cur = $('.index a[aria-current="true"]');
    if (!cur) { marker.classList.remove("on"); return; }
    marker.style.transform = "translateY(" + cur.offsetTop + "px)";
    marker.style.height = cur.offsetHeight + "px";
    marker.classList.add("on");
  }
  function mark(id) {
    links.forEach(function (a) { a.removeAttribute("aria-current"); });
    if (byId[id]) byId[id].setAttribute("aria-current", "true");
    placeMarker();
  }
  window.addEventListener("scroll", function () {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) mark(ids[ids.length - 1]);
  }, { passive: true });
  window.addEventListener("resize", placeMarker);
  if ("IntersectionObserver" in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) mark(e.target.id); });
    }, { rootMargin: "-20% 0px -70% 0px" });
    ids.concat("top").forEach(function (id) {
      var s = document.getElementById(id);
      if (s) spy.observe(s);
    });
  }

  /* ---------- Scroll reveals ---------- */
  (function () {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        // Wait for anything still below the fold; show what is in view or already passed.
        if (!e.isIntersecting && e.boundingClientRect.bottom > 0) return;
        e.target.style.setProperty("--i", e.isIntersecting ? n++ : 0);
        e.target.classList.add("in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    $$(".sec-head, .filter, .prose, .belief, .facts > div, .plate, .entry, .job, .edu > div, .skill-row, .email, #contact .cta").forEach(function (el) {
      el.setAttribute("data-reveal", "");
      io.observe(el);
    });
  })();

  /* ---------- Terminal panel ---------- */
  (function () {
    var panel = $("#panel");
    if (!panel) return;
    var info = $(".panel-info", panel);
    var counter = $("[data-count]", panel);
    var idle = "…and more. Pick a service to see what it does.";
    var picked = null;
    var buttons = $$(".svc li", panel).map(function (li, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = li.textContent;
      b.setAttribute("data-desc", li.getAttribute("data-desc") || "");
      b.setAttribute("aria-pressed", "false");
      li.textContent = "";
      li.appendChild(b);
      li.style.setProperty("--i", i);
      return b;
    });
    function show(b) {
      info.textContent = b ? b.textContent + ": " + b.getAttribute("data-desc") : idle;
    }
    buttons.forEach(function (b) {
      b.addEventListener("mouseenter", function () { show(b); });
      b.addEventListener("focus", function () { show(b); });
      b.addEventListener("mouseleave", function () { show(picked); });
      b.addEventListener("blur", function () { show(picked); });
      b.addEventListener("click", function () {
        picked = picked === b ? null : b;
        buttons.forEach(function (x) { x.setAttribute("aria-pressed", String(x === picked)); });
        show(picked || b);
      });
    });
    show(null);

    var total = counter ? parseInt(counter.getAttribute("data-count"), 10) : 0;
    if (counter && !reduceMotion) counter.textContent = "0";
    onceInView(panel, function () {
      panel.classList.add("run");
      if (!counter || reduceMotion) return;
      var start = null;
      var delay = 1200;
      var dur = 900;
      requestAnimationFrame(function step(t) {
        if (start === null) start = t + delay;
        var p = Math.min(1, Math.max(0, (t - start) / dur));
        counter.textContent = Math.round(total * p);
        if (p < 1) requestAnimationFrame(step);
      });
    }, 0.3);
  })();

  /* ---------- Diagrams: draw in, then highlight a node and its connections ---------- */
  $$(".diagram").forEach(function (svg) {
    var nodes = $$(".node", svg);
    var edges = $$(".edge", svg);
    nodes.forEach(function (n, i) { n.style.setProperty("--i", i); });
    function activate(node) {
      var id = node ? node.getAttribute("data-node") : null;
      var near = {};
      svg.classList.toggle("has-active", !!node);
      edges.forEach(function (e) {
        var ends = e.getAttribute("data-edge").split(" ");
        var on = !!id && ends.indexOf(id) !== -1;
        e.classList.toggle("active", on);
        if (on) ends.forEach(function (x) { near[x] = true; });
      });
      nodes.forEach(function (n) {
        n.classList.toggle("active", n === node);
        n.classList.toggle("near", n !== node && !!near[n.getAttribute("data-node")]);
      });
    }
    nodes.forEach(function (n) {
      n.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") activate(n); });
    });
    svg.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") activate(null); });
    svg.addEventListener("click", function (e) {
      activate(e.target.closest ? e.target.closest(".node") : null);
    });
    onceInView(svg, function () { svg.classList.add("in"); }, 0.4);
  });

  /* ---------- EQ curve: five draggable bands ---------- */
  (function () {
    var eq = $("#eq");
    if (!eq) return;
    var NS = "http://www.w3.org/2000/svg";
    var MID = 180;   // y of 0 dB
    var PX = 7.5;    // pixels per dB
    var MAX = 12;    // dB
    var SIGMA = 42;  // band width in px
    var curve = $(".eq-curve", eq);
    var readout = $(".eq-readout", eq);
    var idle = readout.textContent;

    function clamp(g) { return Math.max(-MAX, Math.min(MAX, g)); }
    function fmt(g) { return (g > 0 ? "+" : g < 0 ? "−" : "") + Math.abs(g).toFixed(1) + " dB"; }

    var bands = $$(".eq-bands circle", eq).map(function (dot, i) {
      var g = document.createElementNS(NS, "g");
      var hit = document.createElementNS(NS, "circle");
      var x = parseFloat(dot.getAttribute("cx"));
      hit.setAttribute("cx", x);
      hit.setAttribute("r", 26);
      hit.setAttribute("class", "eq-hit");
      dot.setAttribute("class", "eq-dot");
      dot.parentNode.replaceChild(g, dot);
      g.appendChild(hit);
      g.appendChild(dot);
      g.setAttribute("class", "eq-band");
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "slider");
      g.setAttribute("aria-orientation", "vertical");
      g.setAttribute("aria-label", "Band " + (i + 1) + " gain");
      g.setAttribute("aria-valuemin", -MAX);
      g.setAttribute("aria-valuemax", MAX);
      return { n: i + 1, x: x, gain: Math.round((MID - parseFloat(dot.getAttribute("cy"))) / PX * 2) / 2, el: g, dot: dot, hit: hit };
    });

    function draw() {
      var d = "";
      for (var x = 0; x <= 640; x += 4) {
        var y = MID;
        for (var i = 0; i < bands.length; i++) {
          y -= PX * bands[i].gain * Math.exp(-Math.pow((x - bands[i].x) / SIGMA, 2));
        }
        d += (x ? "L" : "M") + x + " " + y.toFixed(1);
      }
      curve.setAttribute("d", d);
      bands.forEach(function (b) {
        var cy = MID - PX * b.gain;
        b.dot.setAttribute("cy", cy);
        b.hit.setAttribute("cy", cy);
        b.el.setAttribute("aria-valuenow", b.gain);
        b.el.setAttribute("aria-valuetext", fmt(b.gain));
      });
    }
    function say(b) { readout.textContent = b ? "Band " + b.n + " · " + fmt(b.gain) : idle; }
    function set(b, g) {
      b.gain = Math.round(clamp(g) * 10) / 10;
      draw();
      say(b);
    }
    function gainAt(evt) {
      var pt = eq.createSVGPoint();
      pt.x = evt.clientX;
      pt.y = evt.clientY;
      return (MID - pt.matrixTransform(eq.getScreenCTM().inverse()).y) / PX;
    }

    bands.forEach(function (b) {
      var offset = null;
      b.el.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        offset = b.gain - gainAt(e);
        b.el.setPointerCapture(e.pointerId);
        b.el.classList.add("dragging");
        if (b.el.focus) b.el.focus();
        say(b);
      });
      b.el.addEventListener("pointermove", function (e) {
        if (offset !== null) set(b, gainAt(e) + offset);
      });
      function end() {
        offset = null;
        b.el.classList.remove("dragging");
      }
      b.el.addEventListener("pointerup", end);
      b.el.addEventListener("pointercancel", end);
      b.el.addEventListener("dblclick", function () { set(b, 0); });
      b.el.addEventListener("focus", function () { say(b); });
      b.el.addEventListener("blur", function () { say(null); });
      b.el.addEventListener("keydown", function (e) {
        var k = e.key;
        var g = b.gain;
        if (k === "ArrowUp" || k === "ArrowRight") g += 0.5;
        else if (k === "ArrowDown" || k === "ArrowLeft") g -= 0.5;
        else if (k === "PageUp") g += 3;
        else if (k === "PageDown") g -= 3;
        else if (k === "Home") g = -MAX;
        else if (k === "End") g = MAX;
        else if (k === "0" || k === "Delete" || k === "Backspace") g = 0;
        else return;
        e.preventDefault();
        set(b, g);
      });
    });

    eq.setAttribute("role", "group");
    eq.setAttribute("aria-label", eq.getAttribute("aria-label") + ". Drag a band or use the arrow keys to change its gain.");
    draw();
    onceInView(eq, function () { eq.classList.add("in"); }, 0.4);
  })();

  /* ---------- Work filter ---------- */
  (function () {
    var bar = $("#work-filter");
    if (!bar) return;
    var chips = $$(".chip", bar);
    var count = $(".filter-count", bar);
    var items = $$("[data-cat]");
    var groups = $$("#more .plates, #more .entries, #projects .plates");
    var valid = chips.map(function (c) { return c.getAttribute("data-filter"); });
    var notes = [$("#more"), $("#projects")].map(function (section) {
      var p = document.createElement("p");
      var b = document.createElement("button");
      p.className = "filter-empty";
      p.hidden = true;
      p.appendChild(document.createTextNode("Nothing in this section matches the filter. "));
      b.type = "button";
      b.textContent = "Clear filter";
      b.addEventListener("click", function () { setFilter("all"); });
      p.appendChild(b);
      section.appendChild(p);
      return { section: section, el: p };
    });

    function apply(f) {
      var shown = 0;
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-filter") === f)); });
      items.forEach(function (it) {
        var ok = f === "all" || it.getAttribute("data-cat").split(" ").indexOf(f) !== -1;
        it.hidden = !ok;
        if (ok) shown++;
      });
      groups.forEach(function (g) { g.hidden = !g.querySelector("[data-cat]:not([hidden])"); });
      notes.forEach(function (n) { n.el.hidden = !!n.section.querySelector("[data-cat]:not([hidden])"); });
      count.textContent = f === "all" ? items.length + " projects" : "showing " + shown + " of " + items.length;
    }
    setFilter = function (f, instant) {
      if (valid.indexOf(f) === -1) f = "all";
      if (instant) apply(f); else swap(function () { apply(f); });
      try {
        var url = new URL(window.location.href);
        if (f === "all") url.searchParams.delete("work"); else url.searchParams.set("work", f);
        history.replaceState(null, "", url);
      } catch (e) {}
    };
    chips.forEach(function (c) {
      c.addEventListener("click", function () { setFilter(c.getAttribute("data-filter")); });
    });
    bar.hidden = false;
    var initial = "all";
    try { initial = new URL(window.location.href).searchParams.get("work") || "all"; } catch (e) {}
    setFilter(initial, true);
  })();

  /* ---------- Lightbox ---------- */
  (function () {
    var dlg = $("#lightbox");
    if (!dlg || !dlg.showModal) return;
    var img = $(".lb-img", dlg);
    var caption = $(".lb-caption", dlg);
    var count = $(".lb-count", dlg);
    var shots = [];
    var at = 0;
    var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';

    function themedSrc(im) {
      var pic = im.parentNode && im.parentNode.tagName === "PICTURE" ? im.parentNode : null;
      var source = pic ? $("source", pic) : null;
      return source && currentTheme() === "dark" ? source.getAttribute("srcset") : im.getAttribute("src");
    }
    function show(i) {
      at = (i + shots.length) % shots.length;
      var shot = shots[at];
      img.src = themedSrc(shot);
      img.alt = shot.alt;
      caption.textContent = shot.alt;
      count.textContent = (at + 1) + " / " + shots.length;
      img.classList.remove("swap");
      void img.offsetWidth;
      img.classList.add("swap");
    }

    $$(".frame, .thumb:not(.thumb-logo)").forEach(function (fig) {
      var imgs = $$("img", fig);
      if (!imgs.length) return;
      fig.classList.add("zoomable");
      imgs.forEach(function (im, i) {
        var idx = shots.push(im) - 1;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "zoom";
        b.setAttribute("aria-label", "Enlarge: " + im.alt);
        b.style.left = (100 * i / imgs.length) + "%";
        b.style.width = (100 / imgs.length) + "%";
        b.innerHTML = ICON;
        b.addEventListener("click", function () {
          show(idx);
          dlg.showModal();
        });
        fig.appendChild(b);
      });
    });

    dlg.addEventListener("click", function (e) {
      var act = e.target.closest("[data-lb]");
      if (act) {
        var what = act.getAttribute("data-lb");
        if (what === "close") dlg.close();
        else show(at + (what === "next" ? 1 : -1));
      } else if (e.target === dlg || e.target.classList.contains("lb-stage")) {
        dlg.close();
      }
    });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") show(at + 1);
      else if (e.key === "ArrowLeft") show(at - 1);
    });
  })();

  /* ---------- Command palette ---------- */
  (function () {
    var dlg = $("#palette");
    if (!dlg || !dlg.showModal) return;
    var input = $("#pal-input");
    var list = $("#pal-list");
    var empty = $(".pal-empty", dlg);
    var opts = [];
    var active = -1;
    var items = [];

    function slug(text) {
      return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    function go(el, flash) {
      if (!el) return;
      el.scrollIntoView();
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
      if (el.id) history.replaceState(null, "", "#" + el.id);
      if (flash) {
        el.classList.add("jumped");
        setTimeout(function () { el.classList.remove("jumped"); }, 1500);
      }
    }

    links.forEach(function (a) {
      items.push({
        group: "Sections",
        label: a.textContent,
        keys: "",
        run: function () { go($(a.getAttribute("href"))); }
      });
    });
    $$(".plate, .entry").forEach(function (art) {
      var h = $("h3", art);
      if (!h) return;
      var label = h.textContent.trim();
      if (!art.id) art.id = slug(label);
      items.push({
        group: "Projects",
        label: label,
        keys: $$(".tags li", art).map(function (t) { return t.textContent; }).join(" "),
        run: function () {
          if (art.hidden && setFilter) setFilter("all", true);
          go(art, true);
        }
      });
    });
    var cv = $("a[download]");
    items.push(
      { group: "Actions", label: function () { return "Switch to " + (currentTheme() === "dark" ? "light" : "dark") + " theme"; }, keys: "appearance mode dark light", run: toggleTheme },
      { group: "Actions", label: "Copy email address", keys: "contact mail", run: function () { copyEmail(); } },
      { group: "Actions", label: "Email me", keys: "contact mail", run: function () { window.location.href = "mailto:" + emailEl.textContent.trim(); } },
      { group: "Actions", label: "Download CV", keys: "resume pdf", run: function () { if (cv) cv.click(); } },
      { group: "Actions", label: "Open GitHub profile", keys: "source code repositories", run: function () { window.location.href = "https://github.com/dylenq"; } }
    );

    function highlight(label, toks) {
      var frag = document.createDocumentFragment();
      var low = label.toLowerCase();
      var hits = [];
      var pos = 0;
      toks.forEach(function (t) {
        var p = low.indexOf(t);
        if (p !== -1) hits.push([p, p + t.length]);
      });
      hits.sort(function (a, b) { return a[0] - b[0]; });
      hits.forEach(function (h) {
        if (h[0] < pos) return;
        frag.appendChild(document.createTextNode(label.slice(pos, h[0])));
        var m = document.createElement("mark");
        m.textContent = label.slice(h[0], h[1]);
        frag.appendChild(m);
        pos = h[1];
      });
      frag.appendChild(document.createTextNode(label.slice(pos)));
      return frag;
    }
    function setActive(i, scroll) {
      if (!opts.length) { active = -1; input.removeAttribute("aria-activedescendant"); return; }
      active = (i + opts.length) % opts.length;
      opts.forEach(function (o, n) { o.el.setAttribute("aria-selected", String(n === active)); });
      input.setAttribute("aria-activedescendant", opts[active].el.id);
      if (scroll) opts[active].el.scrollIntoView({ block: "nearest" });
    }
    function run(item) {
      dlg.close();
      item.run();
    }
    function render() {
      var q = input.value.trim().toLowerCase();
      var toks = q ? q.split(/\s+/) : [];
      var lastGroup = null;
      list.textContent = "";
      opts = [];
      items.forEach(function (it) {
        var label = typeof it.label === "function" ? it.label() : it.label;
        var hay = (label + " " + it.keys + " " + it.group).toLowerCase();
        for (var i = 0; i < toks.length; i++) if (hay.indexOf(toks[i]) === -1) return;
        if (it.group !== lastGroup) {
          var title = document.createElement("li");
          title.className = "pal-group";
          title.setAttribute("role", "presentation");
          title.textContent = it.group;
          list.appendChild(title);
          lastGroup = it.group;
        }
        var idx = opts.length;
        var li = document.createElement("li");
        li.id = "pal-opt-" + idx;
        li.setAttribute("role", "option");
        li.appendChild(highlight(label, toks));
        li.addEventListener("click", function () { run(it); });
        li.addEventListener("mousemove", function () { if (active !== idx) setActive(idx); });
        list.appendChild(li);
        opts.push({ el: li, item: it });
      });
      empty.hidden = opts.length > 0;
      list.scrollTop = 0;
      setActive(0);
    }
    function open() {
      if ($("dialog[open]")) return;
      input.value = "";
      render();
      dlg.showModal();
      input.focus();
    }

    input.addEventListener("input", render);
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1, true); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1, true); }
      else if (e.key === "Enter" && active !== -1) { e.preventDefault(); run(opts[active].item); }
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    $$("[data-palette-open]").forEach(function (b) { b.addEventListener("click", open); });

    var mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
    $$(".palette-trigger kbd").forEach(function (k) { k.textContent = mac ? "⌘K" : "Ctrl K"; });

    document.addEventListener("keydown", function (e) {
      var k = e.key;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === "k" || k === "K")) {
        e.preventDefault();
        if (dlg.open) dlg.close(); else open();
        return;
      }
      if (k !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target;
      var tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
      e.preventDefault();
      open();
    });
  })();

  /* ---------- Live GitHub stars and release tags (static values are the fallback) ---------- */
  var seen = {};
  $$("[data-repo]").forEach(function (card) {
    var repo = card.getAttribute("data-repo");
    if (seen[repo]) return;
    seen[repo] = true;
    var scope = '[data-repo="' + repo + '"] ';
    fetch("https://api.github.com/repos/" + repo, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return;
        $$(scope + "[data-stars]").forEach(function (el) { el.textContent = data.stargazers_count; });
      })
      .catch(function () {});
    if (!$(scope + "[data-release]")) return;
    fetch("https://api.github.com/repos/" + repo + "/releases/latest", { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.tag_name) return;
        $$(scope + "[data-release]").forEach(function (el) {
          el.textContent = data.tag_name;
          if (el.tagName === "A") el.href = data.html_url;
        });
      })
      .catch(function () {});
  });
})();
