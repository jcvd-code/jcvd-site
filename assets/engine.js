(function () {
  "use strict";
  var S = window.SCENES, C = window.JCVD;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var FIG = "assets/fig/", IMG = "assets/img/";
  var DESIGN = { d: { W: 1440, H: 900 }, m: { W: 402, H: 826 } };

  /* ---------------- chrome measurements (Figma frame coordinates) ---------------- */
  var CH = {
    d: {
      hdrLogo: { x: 72, y: 48, w: 112 }, tileGap: 34,
      menu: { x: 72, base: [129, 150, 171, 192], size: 14 },   // as in the Figma desktop frames (menu top 116)
      homeMenu: { x: 66, base: [110, 137, 164, 191], size: 20 },
      crumb: { x: 151, base: 196 },
      cart: { x: 1328, y: 51, w: 26, h: 32 },
      footer: { x: 72, base: 880 },
      hero: { ox: -79, oy: 0, s: 0.799 },
      partnertag: { x: 171, y: 88, size: 26, ix: 23, iy: -10 }
    },
    m: {
      hdrLogo: { x: 20, y: 28, w: 110 }, tileGap: 60,
      menu: { x: 20, base: [118, 145, 172, 199], size: 17 },
      homeMenu: { xs: [27, 102, 202, 305], base: 763, size: 15 },
      cart: { x: 360, y: 29, w: 22, h: 27 },
      hero: { ox: -239, oy: 85, s: 0.439 },
      partnertag: { x: 146, y: 34, size: 21, ix: -13, iy: 12 }
    }
  };
  var TILES = { A: { w: 276, h: 333, vx: 5, vy: 0 }, B: { w: 281, h: 330, vx: 0, vy: 313 }, C: { w: 283, h: 330, vx: 260, vy: 313 }, D: { w: 283, h: 326, vx: 260, vy: 623 } };
  var KEYS = ["A", "B", "C", "D"], M = 18, REF = { x: 717, y: 87 };

  var HOME_SENT = null, mode, sc, scName, scale = 1, ox = 0, EX = 0, OY = 0, FB = 0, SHIFT = 0, EXTRA = 0, HOMEDY = 0, nodes = [], stateName = null, stateT = 0, route = {}, current = null;
  var stage = $("#stage"), chrome = $("#chrome");
  /* SCROLLING RULE (keep for every new page): pages scroll natively. The stage sits in the page and the browser moves it,
     so nothing is repositioned by script while you scroll. A page only falls back to the fixed, script-driven stage when
     its Figma frames really animate between scroll positions (see decideNative). Never read layout (offsetHeight,
     getBoundingClientRect) or write per-element styles inside a scroll handler. */
  var NATIVE = false, HGEN = 0, crumbs = [], PADX = 0;
  var stagefix = document.createElement("div"); stagefix.id = "stagefix"; stagefix.className = "layer"; stage.parentNode.insertBefore(stagefix, stage.nextSibling);
  new MutationObserver(function () { stagefix.className = "layer " + stage.className.replace(/\b(layer|native)\b/g, "").trim(); }).observe(stage, { attributes: true, attributeFilter: ["class"] });

  /* the height that is really visible (in-app browsers report toolbars and overlays differently) */
  function zoomed() { return !!(window.visualViewport && window.visualViewport.scale > 1.01); }   // the visitor pinched in
  function viewH() {
    if (zoomed()) return document.documentElement.clientHeight;   // pinch-zoom: keep the page's own size, don't re-lay it out
    var h = [window.innerHeight, document.documentElement.clientHeight || 1e9];
    if (window.visualViewport) h.push(window.visualViewport.height);
    return Math.min.apply(null, h.filter(function (v) { return v > 100; }));
  }
  /* phone safe box: what browser chrome hides (status bar under Safari, the floating Safari bar at the bottom) */
  var SAFE = { t: 0, b: 0 };
  function measureSafe() {
    var p = document.createElement("div");
    p.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
    document.body.appendChild(p); var cs = getComputedStyle(p); var t = parseFloat(cs.paddingTop) || 0, b = parseFloat(cs.paddingBottom) || 0; p.remove();
    var ua = navigator.userAgent, ig = /Instagram|FBAN|FBAV/.test(ua), ios = /iPhone|iPad|iPod/.test(ua);
    var safari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !ig;
    SAFE.t = t; SAFE.b = ig ? Math.max(b, 16) : safari ? Math.max(b, 88) : Math.max(b, 24);
  }
  function ST() { return mode === "m" ? SAFE.t / scale : 0; }
  function vwNow() { return document.documentElement.clientWidth || window.innerWidth; }   // layout width: unaffected by pinch-zoom
  function pickMode() { return vwNow() <= 760 ? "m" : "d"; }
  function layout() {
    mode = pickMode(); measureSafe();
    var D = DESIGN[mode], vw = vwNow(), vh = viewH();
    /* phone side margins: the whole 402-wide layout sits PADX in from each screen edge (20 + 10 = 30 design units),
       so logo, photos, text and footer all keep their alignment; full-width pieces (logo strip) still run edge to edge */
    PADX = mode === "m" ? 10 : 0;
    scale = mode === "d" ? Math.min(vw / D.W, vh / D.H) : vw / (D.W + 2 * PADX);
    ox = 0; EX = mode === "d" ? Math.max(0, vw / scale - D.W) : 0;
    OY = 0; FB = mode === "d" ? Math.max(0, vh / scale - D.H) : 0;
    HOMEDY = mode === "m" ? vh / scale - D.H : 0;   // short phones (Instagram browser): Home moves up to fit   // tall windows: footer stays at the bottom edge
    HGEN++;
    [stage, stagefix, chrome].forEach(function (l) {
      l.style.width = (D.W + EX + (l === chrome ? 0 : 2 * PADX)) + "px"; l.style.height = (vh / scale) + "px";
      var vo = window.visualViewport && !zoomed() ? window.visualViewport.offsetTop : 0;   // follow the visible area if the browser pans it (not while pinch-zoomed)
      l.style.transform = "translate(" + (l === chrome ? PADX * scale : 0) + "px," + ((l === chrome ? OY * scale : 0) + vo) + "px) scale(" + scale + ")";
    });
    syncStage();
    document.body.classList.toggle("is-m", mode === "m");
  }

  /* ---------------- element factory ---------------- */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpG(a, b, t) {
    if (t <= 0) return a; if (t >= 1) return b;
    var o = {}; for (var k in a) o[k] = (typeof a[k] === "number" && typeof b[k] === "number") ? lerp(a[k], b[k], t) : a[k];
    return o;
  }
  function build(e) {
    var n = document.createElement("div"); n.className = "el"; n.dataset.key = e.key;
    if (e.k === "text") {
      n.classList.add("t");
      if (e.align === "justify") n.classList.add("j"); else if (e.align === "right") n.classList.add("r"); else if (e.align === "center") n.classList.add("c");
      if (e.muted) n.classList.add("muted");
      if (e.xl) n.style.fontWeight = 200;
      if (e.wrap) n.style.whiteSpace = "normal";
      var keep = scName === "home" || /^(Innovative biomaterials|fashion and interiors|Request access|Produz algo legal)/.test(e.txt || "");   // Home and the catalog callout keep their drawn sizes
      var ts = keep ? e.s + (scName === "home" ? 2 : 0) : typeSize(e.s), tl = e.lh * ts / e.s;
      n.style.fontSize = ts + "px"; n.style.lineHeight = tl + "px";
      n.innerHTML = relabel(e.html);
    } else if (e.k === "vtext") {
      n.classList.add("v"); n.style.fontSize = (e.f[0].g.w * 0.94) + "px";
      if (e.vtop) n.classList.add("vtop");
      n.innerHTML = "<span>" + e.html + "</span>";
    } else if (e.k === "img") {
      var far = rectOf(e, e.f[0].g)[1] > 1400;      // well below the first screens: load when it gets close
      n.innerHTML = '<img class="im" alt="" decoding="async"' + (far ? ' loading="lazy"' : "") + ' src="' + FIG + e.src + '">';
      if (e.soft) n.style.boxShadow = "3px 5px 14px rgba(40,36,32,.16)";
      if (e.f.some(function (f) { return f.g.c0 !== undefined; }) || Object.keys(e.st).some(function (s) { return e.st[s].g.c0 !== undefined; })) n.classList.add("clip");
    } else if (e.k === "box") { n.style.background = e.col; }
    else if (e.k === "frame") { n.classList.add("pframe"); n.style.border = Math.max(2, e.sw) + "px solid " + e.col; }
    else if (e.k === "icon") { n.classList.add("icon"); n.innerHTML = '<img alt="" src="' + FIG + e.src + '">'; }
    else if (e.k === "flogo") {       // footer logo = the header logo (same relief tiles), centred in its box
      var fg = e.f[0].g, gapT = 60, tot = KEYS.reduce(function (a, k) { return a + TILES[k].w - 2 * M; }, 0) + 3 * gapT, fs = fg.w / tot, fx = -M * fs, html = "";
      KEYS.forEach(function (k) { html += '<img alt="" src="assets/logo/' + k + '-s.webp" style="position:absolute;left:' + fx + 'px;top:' + ((fg.h - 333 * fs) / 2 + (333 - TILES[k].h) * fs - M * fs) + 'px;width:' + TILES[k].w * fs + 'px;height:' + TILES[k].h * fs + 'px">'; fx += (TILES[k].w - 2 * M + gapT) * fs; });
      n.innerHTML = html; n.setAttribute("aria-label", "JCVD");
    }
    else if (e.k === "marquee") {
      n.classList.add("marq");
      n.innerHTML = '<div class="track">' + C.pastWork.concat(C.pastWork).concat(C.pastWork).map(function (l) { return '<a href="' + l[1] + '" target="_blank" rel="noopener"><img src="' + IMG + l[0] + '" alt="" style="height:' + logoH(l[0]) + '%"></a>'; }).join("") + "</div>";
    }
    return n;
  }
  function RDX() { return spread(1104.5); }   // shared shift of everything aligned to the right margin
  function spread(cx) { return EX * Math.max(0, Math.min(1, (cx - 260) / 920)); }   // left column stays put, right edge moves fully
  function cxOf(g) { return g.c0 !== undefined ? (g.c0 + g.c2) / 2 : g.cx !== undefined ? g.cx : g.x + (g.w || 0) / 2; }
  /* an extra image placed in frame coordinates (case studies, partner pieces) */
  function addImg(it, opts) {
    opts = opts || {};
    var g = { cx: it.x + it.w / 2, cy: it.y + it.h / 2, w: it.w, h: it.h, r: 0, c0: it.x, c1: it.y, c2: it.x + it.w, c3: it.y + it.h };
    var e = { k: "img", src: "../img/" + it.src, f: sc.els.length ? sc.els[0].f.map(function () { return { g: g, o: 1 }; }) : [{ g: g, o: 1 }], st: {}, ralign: opts.ralign ? 1 : 0, key: "X:" + it.src };
    var n = build(e); n.firstChild.style.objectFit = it.contain ? "contain" : "cover"; if (it.contain) n.style.background = "#fff";
    stage.appendChild(n); var nd = { e: e, n: n }; nodes.push(nd);
    if (it.href) { nd.n.classList.add("go"); nd.n.addEventListener("click", function () { window.open(it.href, "_blank", "noopener"); }); }
    return nd;
  }
  function addText(html, x, y, w, opts) {
    opts = opts || {};
    var e = { k: "text", html: html, txt: html.replace(/<[^>]+>/g, ""), s: opts.s || 15, lh: opts.lh || 23, align: opts.align || "left", st: {}, ralign: opts.ralign ? 1 : 0,
      f: (sc.els.length ? sc.els[0].f : [0]).map(function () { return { g: { x: x, y: y, w: w, h: opts.lh || 23 }, o: 1 }; }) };
    var n = build(e); n.style.whiteSpace = "normal"; stage.appendChild(n); var nd = { e: e, n: n }; nodes.push(nd); return nd;
  }
  function wireLinks(root) { $$("[data-to]", root).forEach(function (a) { a.addEventListener("click", function (ev) { ev.stopPropagation(); nav(a.dataset.to); }); }); }
  /* phone footer on every page: header-style logo (links to Contact) with "JCVD, LLC 2026" centred under it */
  function phoneFooter() {
    var fl = nodes.filter(function (nd) { return nd.e.k === "flogo" && !nd.hidden; }).pop();
    nodes.forEach(function (nd) { if (nd.e.k === "text" && /^(INSTAGRAM|JCVD, LLC)/.test(nd.e.txt || "")) nd.hidden = true; });
    if (!fl) return;
    if (fl.hidden) return;
    var e2 = { k: "text", key: "T:footcap", txt: "JCVD, LLC 2026", html: "JCVD, LLC 2026", s: 12, lh: 16, align: "center", st: {}, noanchor: 1,
      f: fl.e.f.map(function (f) { var g = f.g, cx = g.x + g.w / 2; return { g: { x: cx - 80, y: g.y + g.h + 8, w: 160, h: 16 }, o: f.o }; }) };
    var n = build(e2); n.style.whiteSpace = "nowrap"; n.style.color = "var(--foot)"; stage.appendChild(n); nodes.push({ e: e2, n: n, dy: fl.dy || 0, push: fl.push || 0, anchor: null });
  }
  /* phone landing pages: logo on top, the whole hero photo below it, caption under the photo,
     everything kept inside the part of the screen that browser chrome leaves visible */
  var HEROM = { about: ["180.jpg", /^JCVD is me/], projects: ["72.jpg", /^My work is truly/], products: ["190.jpg", /^the CARTA bag/], partners: ["eie-still.jpg", /^eie\. artisanal/] };
  function heroM(name) {
    var h = HEROM[name]; if (!h) return;
    var im = nodes.filter(function (nd) { return nd.e.k === "img" && nd.e.src && nd.e.src.indexOf(h[0]) >= 0; })[0];
    var cap = nodes.filter(function (nd) { return nd.e.k === "text" && h[1].test(nd.e.txt || ""); })[0];
    if (!im) return;
    var vh = viewH() / scale, st = SAFE.t / scale, sb = SAFE.b / scale;
    var g0 = im.e.f[0].g, aspect = g0.w / g0.h, oldBot = rectOf(im.e, g0)[3];
    var top = CH.m.hdrLogo.y + st + 30 + 16, capH = cap ? 70 : 0;
    var avail = vh - sb - top - capH - 12, w = 362, hh = w / aspect;
    if (hh > avail) { hh = Math.max(220, avail); w = hh * aspect; }
    var x0 = 20, box = { c0: x0, c1: top, c2: x0 + w, c3: top + hh, cx: x0 + w / 2, cy: top + hh / 2, w: w, h: hh, r: 0 };
    var d1 = im.e.f.length > 1 ? rectOf(im.e, im.e.f[1].g)[1] - rectOf(im.e, g0)[1] : 0;
    im.e = Object.assign({}, im.e, { f: im.e.f.map(function (f, k) { var g = Object.assign({}, box); if (k) { g.c1 += d1; g.c3 += d1; g.cy += d1; } return { g: g, o: f.o }; }) });
    im.n.classList.add("clip"); im.dy = 0; im.anchor = null;
    var capBot = top + hh;
    if (cap) {
      cap.n.style.whiteSpace = "normal"; cap.n.style.textAlign = "right"; cap.wfix = 240; cap.n.style.width = "240px";
      var cg = cap.e.f[0].g, cy = top + hh + 12;
      cap.e = Object.assign({}, cap.e, { f: cap.e.f.map(function (f, k) { return { g: Object.assign({}, f.g, { x: 382 - 240, y: cy + (k ? d1 : 0), w: 240 }), o: f.o }; }) });
      cap.dy = 0; cap.anchor = null; capBot = cy + cap.n.offsetHeight;
    }
    var bodyTop = capBot + 56, below = nodes.filter(function (nd) { return nd !== im && nd !== cap && rectOf(nd.e, nd.e.f[0].g)[1] > oldBot - 10; });
    if (!below.length) return;
    var first = Math.min.apply(null, below.map(function (nd) { return rectOf(nd.e, nd.e.f[0].g)[1] + (nd.dy || 0); }));
    below.forEach(function (nd) { nd.dy = (nd.dy || 0) + bodyTop - first; });
  }
  /* ---------------- layout system (landing pages) ----------------
     One template for About, Projects, Products and Partners, on both screen sizes.
     Spacing scale: phone 8 / 16 / 24 / 56, desktop 60 / 120.  Hero photos are 4:5.
     phone:   logo -24- hero (20 margins) -24- caption (left, 170 wide) -56- body (260, centred) -56- next section
     desktop: menu top = hero top = caption top; caption sits left of the hero (right-aligned, 60 away);
              body starts 120 under the menu, 260 wide; next section 120 under the body.
     Everything is stacked from measured heights, so nothing can overlap. */
  var LAND = {
    about:    { img: "hero-about-3.jpg",    src: /^180\.jpg$/,       cap: /^JCVD is me/,        capHtml: "JCVD is me: João Campos do Vale Dourado." },
    projects: { img: "hero-projects-2.jpg", src: /^72\.jpg$/,      cap: /^My work is truly/,  capHtml: "Material sourcing for the<br>CFDA/Vogue Fashion Fund.", to: "case-0" },
    products: { img: "hero-products-2.jpg", src: /^190\.jpg$/,     cap: /^the CARTA bag/,     capHtml: "the tattooed CARTA handbag<br>inverno 26", to: "product-020" },
    partners: { img: "hero-partners.jpg", src: /eie-still\.jpg$/, cap: /^eie\. artisanal/,   capHtml: "eie. artisanal jewelry", to: "p-eie" }
  };
  var COPY = {
    "I grew up in": "I grew up in Belo Horizonte, Brazil, and moved to Philadelphia at 18 to study international relations. For my first job, I interned at the social impact team of India’s largest garment manufacturer. After moving to NYC, I did a bit of everything: consulting, modeling, and over 5 years of helping companies become B Corps — the highest global sustainability rating.<br><br>In 2025, I founded JCVD as a way to bring all my experiences together.",
    "JCVD is now a design": "Now, JCVD is a multidisciplinary design studio. My practice flows between designer brand, international showroom, and sourcing and production agency. Ultimately, I’m working to bring Brazil to the world, e o mundo de volta ao Brasil.<br><br><a class=\"go\" data-to=\"contact\"><u>Bora nessa juntos?</u></a>",
    "With a focus on": "With a focus on accessories, I design products for the JCVD brand and for select global clients. My design philosophy is inspired by Brazilian modernism and anchored by my research on sustainable biomaterials. Every product I create values the people involved in its supply chain and the raw beauty of nature’s imperfections.",
    "Each one of my projects": "When I say I’m a designer, I don’t mean I just create products. I design production systems, partnership structures, and everything my clients need to solve their creative or commercial challenges. From producing a fashion show to curating an exhibit or setting up international distribution, my projects aim to find that sweet spot where a beautiful image meets an even better story.<br><br><a class=\"go\" data-to=\"contact\"><u>Reach out</u></a> to explore a custom project.",
    "explore collections": "<a class=\"go\" data-to=\"contact\"><u>Reach out to inquire about custom products.</u></a><br><br><u>Explore past collections.</u>",
    "Artistic collaboration": "Artistic collaboration is a core part of the JCVD universe. My partner products span pieces that I designed for select clients, as well as work from Brazilian designers who trust me to share their art with the world."
  };
  var SYS = {
    d: { menuTop: 115.7, menuBot: 195.6, heroW: 505.7, heroH: 674.3, heroBot: 790, right: 1362, capW: 150, capGap: 24, m: 60, l: 120, bodyX: 72, bodyW: 376 },   // desktop: wide text column, its last line level with the photo's bottom edge
    m: { logoBot: 58, x: 20, heroW: 362, m: 24, l: 56, capW: 220, bodyW: 362 }
  };
  function landing(name) {
    var L = LAND[name], Y = SYS[mode], isD = mode === "d";
    var im = nodes.filter(function (nd) { return nd.e.k === "img" && L.src.test(nd.e.src || ""); })[0];
    var cap = nodes.filter(function (nd) { return nd.e.k === "text" && L.cap.test(nd.e.txt || ""); })[0];
    if (!im) return;
    var body = nodes.filter(function (nd) { return nd.e.k === "text" && (isD ? nd.e.botal : nd.e.flow); });
    if (name === "partners") body = nodes.filter(function (nd) { return nd.e.k === "text" && /^Artistic collaboration/.test(nd.e.txt || ""); });
    body.sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; });
    body.forEach(function (nd) { for (var k in COPY) if ((nd.e.txt || "").indexOf(k) === 0) { nd.n.innerHTML = COPY[k]; nd.e = Object.assign({}, nd.e, { txt: nd.n.textContent }); wireLinks(nd.n); } });   // never touch the shared scene data
    var r0 = rectOf(im.e, im.e.f[0].g), oldBodyTop = body.length ? body[0].e.f[0].g.y : r0[3];
    var oldBodyBot = body.reduce(function (a, nd) { var g = nd.e.f[0].g; return Math.max(a, g.y + (g.h || 0)); }, oldBodyTop);
    // 1. hero: fixed 4:5 box, each scroll frame keeps its own offset from the first
    var top = isD ? Y.heroBot - Y.heroH : Y.logoBot + ST() + Y.m, W = Y.heroW, H = isD ? Y.heroH : W * 5 / 4;
    var x0 = isD ? Y.right - W : Y.x;
    im.e = Object.assign({}, im.e, { ralign: isD ? 1 : 0, f: im.e.f.map(function (f) { var r = rectOf(im.e, f.g), dx = r[0] - r0[0], dy = r[1] - r0[1];
      return { o: f.o, g: { c0: x0 + dx, c1: top + dy, c2: x0 + W + dx, c3: top + H + dy, cx: x0 + W / 2 + dx, cy: top + H / 2 + dy, w: W, h: H, r: 0 } }; }) });
    im.n.classList.add("clip"); im.n.firstChild.src = IMG + L.img; im.n.firstChild.alt = L.capHtml.replace(/<br>/g, ", "); im.n.firstChild.style.objectFit = "cover"; im.dy = 0; im.anchor = null;
    if (L.to) go(im, function () { nav(L.to); });
    // 2. caption
    var capBot = top + H;
    if (cap) {
      cap.n.innerHTML = L.capHtml; cap.n.style.whiteSpace = "normal"; cap.wfix = Y.capW; cap.n.style.width = Y.capW + "px";
      cap.n.style.textAlign = isD ? "right" : "left"; cap.n.classList.remove("j", "c", "r");
      if (!isD) { cap.n.style.fontSize = "15px"; cap.n.style.lineHeight = "22px"; }   // phone: captions one step under the text
      var cw = Y.capW;
      if (isD) {   // desktop: the caption box widens until the text sits on 2–3 lines (never one word per line)
        cap.n.style.textWrap = "balance"; var lh = parseFloat(getComputedStyle(cap.n).lineHeight) || 23, nbr = (L.capHtml.match(/<br>/g) || []).length, maxL = Math.min(3, nbr ? nbr + 1 : 2);   // each written line on one line where it fits
        while (cw < 360 && cap.n.offsetHeight > maxL * lh + 2) { cw += 10; cap.n.style.width = cw + "px"; }
        cap.wfix = cw;
      }
      var cy = isD ? top : top + H + Y.m, cx = isD ? x0 - Y.capGap - cw : Y.x, c0 = cap.e.f[0].g;
      cap.e = Object.assign({}, cap.e, { txt: cap.n.textContent, noanchor: 1, capbot: undefined, capimg: undefined, ralign: isD ? 1 : 0, f: cap.e.f.map(function (f, k) { var r = rectOf(im.e, im.e.f[k].g);
        return { o: f.o, g: Object.assign({}, f.g, { x: cx, y: cy + (r[1] - top), w: cw }) }; }) });
      cap.dy = 0; cap.anchor = im; cap.push = 0;
      if (!isD) capBot = cy + Math.max(cap.n.offsetHeight, 2 * 19.5);   // caption slot: at least two lines, so the body lands at the same height on every page
      if (L.to) go(cap, function () { nav(L.to); });
    }
    // 3. body column, paragraphs one blank line apart
    var yy = isD ? Y.menuBot + Y.l : capBot + Y.l, bx = isD ? Y.bodyX : (402 - Y.bodyW) / 2;
    if (isD) {   // desktop: the whole text is on screen at load, its last line level with the photo's bottom edge
      var tot = 0; body.forEach(function (nd, i) { nd.n.style.width = Y.bodyW + "px"; nd.n.style.whiteSpace = "normal"; tot += nd.n.offsetHeight + (i ? (body[i - 1].e.lh || 23) : 0); });
      yy = Math.max(Y.menuBot + Y.m, Y.heroBot - tot);
    }
    body.forEach(function (nd, i) {
      nd.wfix = Y.bodyW; nd.n.style.width = Y.bodyW + "px"; nd.n.style.whiteSpace = "normal"; nd.n.classList.add("j"); nd.anchor = null;
      nd.e = Object.assign({}, nd.e, { noanchor: 1, f: nd.e.f.map(function (f) { return { o: f.o, g: Object.assign({}, f.g, { x: bx, w: Y.bodyW }) }; }) });
      nd.dy = yy - nd.e.f[0].g.y;
      if (nd.e.endTop !== undefined) nd.e.f.forEach(function (f, k) { if (k > 0) f.g = Object.assign({}, f.g, { y: (isD ? Y.menuBot + Y.l : nd.e.endTop) - nd.dy }); });
      var h = nd.n.offsetHeight; yy += h + (nd.e.lh || 23);
      nd.oneLine = isD && h < 1.6 * (nd.e.lh || 20); nd.prevNode = body[i - 1];
    });
    var bodyBot = yy - (body.length ? (body[body.length - 1].e.lh || 23) : 0);

    // 4. everything below the old body moves so the next section starts one large step under the new one
    var rest = nodes.filter(function (nd) { return nd !== im && nd !== cap && body.indexOf(nd) < 0 && rectOf(nd.e, nd.e.f[0].g)[1] > oldBodyBot - 4; });
    if (!rest.length) return;
    var restTop = Math.min.apply(null, rest.map(function (nd) { return rectOf(nd.e, nd.e.f[0].g)[1]; }));
    var shift = isD ? 0 : bodyBot + Y.l - restTop;
    if (isD && name === "partners") {   // desktop: the partner list sits one step under the text, the list's last line level with the photo's bottom
      var restBot = Math.max.apply(null, rest.map(function (nd) { return rectOf(nd.e, nd.e.f[0].g)[1] + (nd.e.k === "text" ? nd.n.offsetHeight : 0); }));
      var up = (restBot - restTop) + Y.m; body.forEach(function (nd) { nd.dy -= up; }); bodyBot -= up;
      shift = bodyBot + Y.m - restTop;
    }
    if (isD && name === "products") {   // desktop: the collection list arrives with the scroll and rests with its last line level with the photo's bottom
      var L = cum.length - 1, lst = rest.filter(function (nd) { return nd.e.k === "text" && !/^JCVD, LLC/.test(nd.e.txt || "") && nd.e.f[Math.min(L, nd.e.f.length - 1)].o > 0.5; });
      if (lst.length) { var lb = Math.max.apply(null, lst.map(function (nd) { return rectOf(nd.e, nd.e.f[Math.min(L, nd.e.f.length - 1)].g)[1] + (nd.dy || 0) + nd.n.offsetHeight + (/^PARTNER PRODUCTS$/.test(nd.e.txt || "") ? 2 * (nd.e.lh || 23) : 0); }));   // (the list gains two lines later, see relabelPush)
        var dd = Y.heroBot - lb; lst.forEach(function (nd) { nd.dy = (nd.dy || 0) + dd; }); }
    }
    if (isD && name === "projects") { stackD(im, cap, rest, top, H, Y); return; }
    if (isD && name !== "partners") return;        // desktop: later sections arrive with the scroll, as drawn
    rest.forEach(function (nd) { nd.dy = (nd.dy || 0) + shift; });
    if (!isD && name === "projects") {   // phone: sections stacked one large step apart (callout, then the case studies)
      var cl = clusters(rest.filter(function (nd) { return nd.e.k !== "flogo" && !/^(INSTAGRAM|JCVD, LLC)/.test(nd.e.txt || ""); }), 0, 40);
      var XL = 96;   // text -> callout card -> case studies -> next card: one extra-large step each
      var yS = bodyBot + XL;   // the case-study block gets extra air from the paper cards above and below it
      cl.forEach(function (c, i) { var isCase = c.nodes.some(function (nd) { return nd.e.k === "vtext"; }), prev = cl[i - 1];
        if (isCase && prev) yS += XL - Y.l;
        var d = yS - c.top; c.nodes.forEach(function (nd) { nd.dy = (nd.dy || 0) + d; }); yS = c.bot + d + Y.l; });
    }
    if (!isD && (name === "products" || name === "partners")) {   // phone: the list sits low, so scrolling to the end leaves the text under the logo and the list at the bottom
      var lst = rest.filter(function (nd) { return nd.e.k === "text" && /OUTONO|PARTNER PRODUCTS|AREWÀ|Arewà|JCVD PRODUCTS/.test(nd.e.txt || ""); });
      if (lst.length) {
        lst.forEach(function (nd) { var g = nd.e.f[0].g; setGeo(nd, Y.x, topOf(nd), g.w); nd.dy = (nd.dy || 0); });   // on the left margin, like everything else
        var lt = Math.min.apply(null, lst.map(topOf)), lb = Math.max.apply(null, lst.map(botOf)), bt = topOf(body[0]);
        if (name === "products") {      // "Explore collections." sits one large step under the text and leads to the list
          var exn = mText('<a class="go" data-to="contact"><u>Reach out to inquire about custom products.</u></a><br><br><u>Explore past collections.</u>', Y.x, bodyBot + Y.l, Y.bodyW, { ref: body[0] });   // moves with the text
          EXPLORE.node = exn; exn.n.style.transition = "opacity .45s";
          go(exn, function () { scrollToY((EXPLORE.y - SYS.m.logoBot - ST() - SYS.m.l) * scale); });   // the list lands under the logo
        }
        var target = bodyBot + (name === "products" ? 440 : Y.l);      // Products: the list sits well below the text (the floating link leads to it); the footer one step under it
        if (name === "products") EXPLORE.y = target;
        lst.forEach(function (nd) { nd.dy = (nd.dy || 0) + target - lt; });
        var fy = target + (lb - lt) + (name === "products" ? 2 * Y.l : Y.l), fl = nodes.filter(function (nd) { return nd.e.k === "flogo" && !nd.hidden; }).pop();
        if (fl) { setGeo(fl, 154, fy, 94, 30.13); fl.dy = 0; } else fl = footerM(fy);
        var ref = lst[0], r0 = ref.e.f[0].g.y;   // the footer scrolls with the list
        fl.e = Object.assign({}, fl.e, { f: fl.e.f.map(function (f, k) { var rk = ref.e.f[Math.min(k, ref.e.f.length - 1)].g.y; return { o: f.o, g: Object.assign({}, f.g, { y: fy - (ref.dy || 0) + (ref.dy || 0) + (rk - r0) }) }; }) });
      }
    }
    if (!isD && name === "about") aboutEndM(bodyBot);
    if (!isD && name === "partners") partnersM();
  }
  /* ---------------- phone templates (from the Chagas frames) ---------------- */
  /* place a node at (x, y) in display coordinates; its later scroll frames keep their own offsets */
  function setGeo(nd, x, y, w, h) {
    var r0 = rectOf(nd.e, nd.e.f[0].g); y -= (nd.dy || 0);
    nd.e = Object.assign({}, nd.e, { f: nd.e.f.map(function (f) { var r = rectOf(nd.e, f.g), dx = r[0] - r0[0], dy = r[1] - r0[1], g;
      if (nd.e.k === "img") g = { c0: x + dx, c1: y + dy, c2: x + w + dx, c3: y + h + dy, cx: x + w / 2 + dx, cy: y + h / 2 + dy, w: w, h: h, r: 0 };
      else g = Object.assign({}, f.g, { x: x + dx, y: y + dy, w: w, h: h === undefined ? f.g.h : h });
      return { o: f.o, g: g }; }) });
    nd.anchor = null; nd.e.noanchor = 1; nd.e.ralign = 0;
    if (nd.e.k === "img") { nd.n.classList.add("clip"); nd.n.firstChild.style.objectFit = "cover"; }
  }
  function topOf(nd) { return rectOf(nd.e, nd.e.f[0].g)[1] + (nd.dy || 0) + (nd.push || 0); }
  function botOf(nd) { return nd.e.k === "text" ? topOf(nd) + nd.n.offsetHeight : rectOf(nd.e, nd.e.f[0].g)[3] + (nd.dy || 0) + (nd.push || 0); }
  /* a text block in display coordinates; with `ref` it scrolls together with that node */
  function mText(html, x, y, w, o) {
    o = o || {};
    var nd = addText(html, x, y, w, { s: o.s || 15, lh: o.lh || (o.s ? o.s * 1.5 : 23), align: o.align || "left" });
    nd.wfix = w; nd.n.style.width = w + "px"; nd.e.noanchor = 1;
    if (o.align === "justify") nd.n.classList.add("j");
    if (o.caps) nd.n.style.textTransform = "uppercase";
    if (o.ref) { var r0 = rectOf(o.ref.e, o.ref.e.f[0].g); nd.e.f = nd.e.f.map(function (f, k) { var r = rectOf(o.ref.e, o.ref.e.f[Math.min(k, o.ref.e.f.length - 1)].g); return { o: f.o, g: Object.assign({}, f.g, { y: f.g.y + r[1] - r0[1] }) }; }); }
    wireLinks(nd.n); return nd;
  }
  function mImg(src, x, y, w, h) { var nd = addImg({ src: src, x: x, y: y, w: w, h: h }); nd.e.noanchor = 1; return nd; }
  /* phone footer block: the header logo with INSTAGRAM - EMAIL under it */
  function footerM(y) {
    var e = { k: "flogo", key: "X:flogo", st: {}, f: (sc.els.length ? sc.els[0].f : [0]).map(function () { return { g: { x: 154, y: y, w: 94, h: 30.13 }, o: 1 }; }) };
    var n = build(e); stage.appendChild(n); var nd = { e: e, n: n }; nodes.push(nd); go(nd, function () { nav("contact"); });
    return nd;
  }
  /* About, after the text: past work, the logo strip, then Projects | Products (same size photos, cropped), then the footer */
  function aboutEndM(y) {
    byText(/^explore (projects|products)$/i).forEach(function (nd) { nd.n.innerHTML = nd.n.textContent; nd.n.style.fontSize = "15px"; nd.n.style.lineHeight = "22px"; });   // labels: caption size
    var pw = byText(/^past work$/)[0], mq = els(function (e) { return e.k === "marquee"; })[0];
    var lp = byText(/^explore projects$/i)[0], lr = byText(/^explore products$/i)[0];
    var ip = els(function (e) { return e.k === "img" && e.oid === 272; })[0], ir = els(function (e) { return e.k === "img" && e.oid === 358; })[0];
    var fl = els(function (e) { return e.k === "flogo"; })[0], M2 = SYS.m;
    [pw, mq, lp, lr, ip, ir, fl].forEach(function (nd) { if (nd) nd.dy = 0; });   // placed in absolute page positions below
    y += M2.l + 16;   // same visual gap as from the logo strip down to "explore"
    if (pw) { setGeo(pw, 20, y, 362); pw.dy = 0; pw.wfix = 362; pw.n.style.textAlign = "left"; y += 20 + M2.m; }
    if (mq) { setGeo(mq, 0, y, 402, 73); mq.dy = 0; y += 73 + M2.l; }
    if (lp) { setGeo(lp, 20, y, 154); lp.dy = 0; lp.wfix = 154; lp.n.style.textAlign = "right"; }
    if (lr) { setGeo(lr, 228, y, 154); lr.dy = 0; lr.wfix = 154; lr.n.style.textAlign = "left"; }
    y += 20 + 8;
    if (ip) { setGeo(ip, 0, y, 174, 232); ip.dy = 0; ip.n.firstChild.src = IMG + "hero-projects-2.jpg"; }
    if (ir) { setGeo(ir, 228, y, 174, 232); ir.dy = 0; ir.n.firstChild.src = IMG + "hero-products-2.jpg"; }
    y += 232 + M2.l;
    if (fl) { setGeo(fl, 154, y, 94, 30.13); fl.dy = 0; }
  }
  /* phone contact: one size, everything centred on the page */
  function contactM() {
    var isD = mode === "d", M2 = SYS.m, x = isD ? 420 : 20, w = isD ? 600 : 362, mid = x + w / 2;
    if (isD) nodes.forEach(function (nd) { if (nd.e.k === "text" || nd.e.k === "icon") nd.hidden = true; });
    else { nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; }); }   // built page: plain scrolling
    var L = C.links, o = { align: "center" }, parts = [], y = 0;
    function t(html, gap) { var nd = mText(html, x, 0, w, o); parts.push([nd, y]); y += nd.n.offsetHeight + gap; }
    t("Showrooms, appointments, custom projects<br>and products, press inquiries:", 8);
    t('<a href="mailto:' + L.email + '">' + L.email + '</a><br><a href="mailto:' + L.press + '">' + L.press + "</a>", M2.l);
    t('Marcas e produtores no Brasil:<br><a href="' + L.whatsapp + '" target="_blank" rel="noopener"><u>pode vir de zap</u></a>', M2.l);
    var row = [["icon-d4.png", 28, 28, L.instagram], ["icon-d5.png", 30, 27, L.linkedin], ["icon-wa.svg", 28, 28, L.whatsapp]], gapI = 24;
    var rowW = row.reduce(function (a, r) { return a + r[1]; }, 0) + gapI * (row.length - 1), iy = y; y += 28 + M2.l;
    t('Peek into my brain through my blog, <a href="' + L.blog + '" target="_blank" rel="noopener"><u>Impactado.</u></a>', 0);
    var top = isD ? SYS.d.menuTop : M2.logoBot + ST(), foot = isD ? 860 : 874 - 24 - 52 + ST(), y0 = Math.max(top + M2.l, top + (foot - top - y) / 2);
    parts.forEach(function (p) { setGeo(p[0], x, y0 + p[1], w); p[0].dy = 0; p[0].wfix = w; p[0].n.style.textAlign = "center"; });
    var ix = mid - rowW / 2;
    row.forEach(function (r, k) {
      var e = { k: "icon", src: r[0], key: "X:ci" + k, st: {}, f: (sc.els.length ? sc.els[0].f : [0]).map(function () { return { g: { x: ix, y: y0 + iy + (28 - r[2]) / 2, w: r[1], h: r[2] }, o: 1 }; }) };
      var n = build(e); stage.appendChild(n); var nd = { e: e, n: n }; nodes.push(nd); n.setAttribute("aria-label", ["Instagram", "LinkedIn", "WhatsApp"][k]);
      go(nd, function () { window.open(r[3], "_blank", "noopener"); }); ix += r[1] + gapI;
    });
    if (!isD) footerM(Math.max(foot, y0 + y + M2.l));
  }
  /* phone case study (opened): label, title, date, text in the body column, the photo collage under it, footer */
  function caseDetailM(i) {
    var c = C.cases[i], M2 = SYS.m;
    nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; });   // built page: plain scrolling
    var x = (402 - M2.bodyW) / 2, w = M2.bodyW, y = M2.logoBot + ST() + M2.l;
    var a = mText(c.label, x, y, w, { caps: 1 }); y += a.n.offsetHeight + M2.m;
    var t = mText(c.title, x, y, w); y += t.n.offsetHeight;
    var d = mText(c.when, x, y, w, { s: 13, lh: 19.5, caps: 1 }); y += d.n.offsetHeight + M2.m;
    var b = mText(c.body, x, y, w, { align: "justify" }); y += b.n.offsetHeight + M2.l;
    var bot = y;
    (c.mcollage || []).forEach(function (it, k) { var im = mImg(it.src, it.x, y + it.y, it.w, it.h); im.n.style.animation = "fin .6s " + (0.2 + k * 0.22) + "s both"; bot = Math.max(bot, y + it.y + it.h); });
    footerM(bot + M2.l);
    caseNav({ prev: function () { nav("case-" + ((i + C.cases.length - 1) % C.cases.length)); }, next: function () { nav("case-" + ((i + 1) % C.cases.length)); }, close: function () { nav("projects"); } });
  }
  /* phone collection / partner page: description, SEE ALL (opens the collection list), products alternating sides */
  var ASPECT = { "cut-usb-v.webp": 900 / 163, "cut-carta-chocolate.webp": 346 / 512, "cut-carta-olive.webp": 344 / 468, "cut-volta-black.webp": 619 / 353, "cut-usb.webp": 163 / 900, "cut-beanie.webp": 679 / 900, "carta-white.jpg": 934 / 1400, "necklace1.jpg": 217 / 175 };
  function collectionM(o) {
    var col = C.collections.filter(function (c) { return c.handle === o.collection; })[0]; if (!col) return;
    if (col.partner) {                              // header reads "JCVD x <partner>"
      var pt = C.partners.filter(function (x) { return x.handle === col.partner; })[0];
      if (pt) $("#partnertag").innerHTML = "<i>x</i>" + (pt.logo ? '<img src="' + IMG + pt.logo + '" alt="' + pt.name + '" style="height:1.15em;width:auto;vertical-align:-0.2em">' : pt.name);
    }
    var isD = mode === "d", M2 = SYS.m, D = SYS.d;
    nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; });   // built page: plain scrolling
    $("#crumb").style.display = "none";
    if (isD) return collectionD(col);
    var y, tx = 20, tw = 362;
    var top = M2.logoBot + ST() + M2.m;
    var heroBot = top;
    if (col.heroes.length) {
      var W = 362, H = W * 5 / 4, hx = 20;
      var car = heroCarousel(col.heroes, hx, top, W, H);
      heroBot = top + H + 40;                       // the dots sit in this gap
    }
    // title + description under the photo
    y = heroBot;
    var t = mText(col.label, tx, y, tw, { s: 13, lh: 19.5 }); y += 19.5 + M2.m;
    var d = mText(col.desc + (col.released ? "<br><br>" + col.released : ""), tx, y, tw, { s: 15, lh: 23, align: "justify" }); y += d.n.offsetHeight;
    // the products, hand-placed as drawn
    var base = y + M2.l, bot = y;
    col.pieces.forEach(function (pc) {
      var p = C.products[pc.product]; if (!p) return;
      var im = mImg(pc.img, pc.x, base + pc.y, pc.w, pc.h); im.n.firstChild.style.objectFit = "contain"; im.n.firstChild.alt = pTitle(p);
      var lab = mText('<span class="pn">' + pTitle(p) + "</span><br><i>" + (p.soldOut ? "out of stock" : p.price ? "$" + p.price : "price on request") + "</i>", pc.lx, base + pc.ly, 170, { s: 12, lh: 18 });
      lab.n.classList.add("plabel");
      var to = function () { nav("product-" + pc.product); }; go(im, to); go(lab, to);
      bot = Math.max(bot, base + pc.y + pc.h, base + pc.ly + 2 * 18);
    });
    footerM(bot + M2.l);
  }
  /* desktop collection / partner page: the text stays put on the left, its last line level with the photo's bottom edge;
     on the right the photos scroll up and the products follow, the last row ending on that same line */
  var COLEND = 0;
  function collectionD(col) {
    var D = SYS.d, tx = D.bodyX, tw = D.bodyW, bot = D.heroBot;
    var top = D.menuTop + (col.partner ? 22 : 0), HH = bot - top, W = HH * 3 / 4, hx = D.right - W, y;   // photo runs from the top of the menu to the bottom line (4:5)
    if (col.heroes.length) heroCarousel(col.heroes, hx, top, W, HH);
    // text, measured, then placed so its last line sits on the bottom line
    var d = mText(col.desc + (col.released ? "<br><br>" + col.released : ""), tx, 0, tw, { s: 15, lh: 23, align: "justify" });
    var dh = d.n.offsetHeight, ty = bot - dh;
    setGeo(d, tx, ty, tw); d.wfix = tw; d.n.classList.add("j"); d.pin = true;
    var t = mText(col.label, tx, ty - 21 - 24, tw, { s: 13, lh: 21 }); t.n.style.fontSize = "14px"; t.pin = true;
    // products: the phone arrangement, larger, starting one step under the photo's arrows
    var k = 1.5, x0 = D.right - 402 * k, base = (col.heroes.length ? bot + 60 + D.l : bot - D.heroH), end = base;
    if (!col.heroes.length) {   // no photo (Outono): the products sit centred in the space beside the text, all on the first screen
      var ok = col.pieces.filter(function (pc) { return C.products[pc.product]; }), y0 = Math.min.apply(null, ok.map(function (pc) { return Math.min(pc.y, pc.ly); }));
      var hOf = function (kk) { return Math.max.apply(null, ok.map(function (pc) { return Math.max((pc.y + pc.h) * kk, pc.ly * kk + 2 * 22); })) - y0 * kk; };
      while (k > 0.8 && hOf(k) > HH) k -= 0.05;
      base = top + (HH - hOf(k)) / 2 - y0 * k;
      x0 = (tx + tw + D.m + D.right) / 2 - 201 * k;
    }
    col.pieces.forEach(function (pc) {
      var p = C.products[pc.product]; if (!p) return;
      var im = mImg(pc.img, x0 + pc.x * k, base + pc.y * k, pc.w * k, pc.h * k); im.n.firstChild.style.objectFit = "contain"; im.n.firstChild.alt = pTitle(p);
      var lab = mText('<span class="pn">' + pTitle(p) + "</span><br><i>" + (p.soldOut ? "out of stock" : p.price ? "$" + p.price : "price on request") + "</i>", x0 + pc.lx * k, base + pc.ly * k, 170 * k, { s: 15, lh: 22 });
      lab.n.classList.add("plabel");
      var to = function () { nav("product-" + pc.product); }; go(im, to); go(lab, to);
      end = Math.max(end, base + (pc.y + pc.h) * k, base + pc.ly * k + 2 * 22);
    });
    COLEND = Math.max(0, end - bot);                // the page scrolls until the last row rests on the bottom line
  }
  var EXPLORE = { y: null, node: null };
  /* scripted scroll, clamped to the page: in-app browsers (iOS web views) can otherwise pan the whole view past the end */
  function scrollToY(target) {
    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    target = Math.max(0, Math.min(max, Math.round(target)));
    var y0 = window.scrollY, d = target - y0, t0 = performance.now(), dur = Math.min(900, 300 + Math.abs(d) * 0.4);
    if (Math.abs(d) < 2) return;
    (function step(now) { var q = Math.min(1, (now - t0) / dur), e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; window.scrollTo(0, y0 + d * e); if (q < 1) requestAnimationFrame(step); })(t0);
  }
  function exploreCheck() {   // the link fades away once the collection list is on screen (stored numbers only, no layout reads)
    var nd = EXPLORE.node; if (!nd || EXPLORE.y === null) return;
    var gone = window.scrollY + window.innerHeight > (EXPLORE.y + 40) * scale;
    if (gone !== nd._gone) { nd._gone = gone; nd.n.style.opacity = gone ? 0 : 1; nd.n.style.pointerEvents = gone ? "none" : ""; }
  }   // phone Products: where the collection list starts (stage coordinates)
  /* phone Partner products: intro text under the logo, then the partners, low on the first screen, then the footer */
  function partnersM() {
    var M2 = SYS.m;
    nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; });   // built page: plain scrolling
    var y = M2.logoBot + ST() + M2.m + 24;
    var t = mText("Artistic collaboration is a core part of the JCVD universe. My partner products span pieces that I designed for select clients, as well as work from Brazilian designers who trust me to share their art with the world.", M2.x, y, 362, { align: "justify" }); y += t.n.offsetHeight;
    var list = C.collections.filter(function (c) { return c.partner; }).map(function (c) { return '<a class="go" data-to="p-' + c.handle + '">' + c.label + "</a>"; }).join("<br>") + '<br><br><a class="go" data-to="products">JCVD PRODUCTS</a>';
    var ln = mText(list, M2.x, 0, 260); var lh = ln.n.offsetHeight;
    var ly = Math.max(y + 2 * M2.l, viewH() / scale - lh - M2.l - 30 - 8 - 16 - 24);   // list low on the first screen, the footer one standard step under it, resting at the bottom
    setGeo(ln, M2.x, ly, 260); markCurrent(ln.n);
    footerM(ly + lh + M2.l);
  }
  /* Policies: shipping, refunds and terms, one after the other, with the privacy policy linked */
  function policiesM() {
    var isD = mode === "d", M2 = SYS.m, D = SYS.d, x = isD ? 472 : M2.x, w = isD ? 600 : 362;
    nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; });   // built page: plain scrolling
    var y = isD ? D.menuTop : M2.logoBot + ST() + M2.m + 24, P = C.policies || {};
    [["SHIPPING", P.shipping], ["RETURNS AND REFUNDS", P.refund], ["TERMS OF SERVICE", P.terms]].forEach(function (s, k) {
      if (!s[1]) return;
      var h = mText(s[0], x, y, w, { s: 13, lh: 19.5 }); y += 19.5 + M2.m;
      var b = mText(s[1], x, y, w, { s: 15, lh: 23, align: "justify" }); b.n.classList.add("poltext"); y += b.n.offsetHeight + M2.l;
    });
    var pv = mText('<a href="https://checkout.shopify.com/72497823797/policies/38229278773.html?locale=en" target="_blank" rel="noopener"><u>Privacy policy</u></a>', x, y, w, { s: 15, lh: 23 }); y += 23;
    if (!isD) footerM(y + M2.l);
    // close: back to the exact spot the page was opened from (cart reopened if it came from there)
    var xb = mText('<svg viewBox="0 0 22 22" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M2 2l18 18M20 2 2 20"/></svg>', isD ? D.right - 22 : 402 - M2.x - 22, isD ? D.menuTop - 2 : M2.logoBot + ST() + M2.m - 2, 22, { s: 13, lh: 22 });
    xb.pin = true; xb.n.classList.add("polx"); xb.n.setAttribute("role", "button"); xb.n.setAttribute("aria-label", "Close policies");
    go(xb, closePolicies);
  }
  var RET = null;   // where the policies page was opened from
  function closePolicies() { if (RET) history.back(); else nav("products"); }
  /* product title as written in the sheet: number + name */
  function pTitle(p) { return p.num ? p.num + " " + p.name : p.name; }
  /* 4:5 photo carousel with dots under it: swipe or tap to move, dots jump */
  function heroCarousel(imgs, x, y, W, H, pin) {
    var fit = function (src) { return /^cut-|-whole\./.test(src) ? "contain" : "cover"; };   // "-whole" photos are shown uncropped   // cut-out product shots sit whole on the wall
    /* desktop product page: a landscape photo is shown larger, whole, as tall as the box is wide, centred on the box's middle and held at its right edge */
    var moveDots = function () { if (!dots || !dots.e || api.cx === undefined) return; dots.e = Object.assign({}, dots.e, { f: dots.e.f.map(function (f) { return { o: f.o, g: Object.assign({}, f.g, { x: api.cx - 100 }) }; }) }); };   // arrows stay centred under the photo
    var api = {}, WIDE = mode === "d", box = function (r) {   // every desktop carousel (product pages and collection headers)
      var w = W, h = H, xx = x, yy = y;
      if (r) { w = W * 1.145; h = w / r; if (h > H) { h = H; w = h * r; } xx = x + W - w; yy = y + H - h; }   // landscape: same bottom-right corner, reaches further left (Figma: 587 wide against the 513 portrait box)
      im.e = Object.assign({}, im.e, { f: im.e.f.map(function (f) { return { o: f.o, g: { c0: xx, c1: yy, c2: xx + w, c3: yy + h, cx: xx + w / 2, cy: yy + h / 2, w: w, h: h, r: 0 } }; }) });
      var vis = r || !api.narrow ? w : Math.min(w, h * api.narrow);   // a contained (uncropped) portrait narrower than the box: things line up with the photo, not the box
      if (api.onBox) api.onBox(!!r, { x: xx + w - vis, y: yy, w: vis, h: h });
      api.cx = xx + w - vis / 2; moveDots();
      render();
    };
    var keepWide = function (img) { var f = function () {
      var land = img.naturalWidth > img.naturalHeight * 0.95;
      if (WIDE) { var nar = !land && img.style.objectFit === "contain"; img.style.objectPosition = nar ? "100% 100%" : ""; api.narrow = nar ? img.naturalWidth / img.naturalHeight : 0; box(land && !/^cut-/.test(img.src.split("/").pop()) ? img.naturalWidth / img.naturalHeight : 0); if (land) img.style.objectFit = "cover"; return; }
      if (land) img.style.objectFit = "contain"; }; if (img.complete) f(); img.addEventListener("load", f); };   // landscape photos stay whole, centred in the box
    var im = mImg(/\.mp4$/.test(imgs[0]) ? imgs[0].replace(/\.mp4$/, "-poster.jpg") : imgs[0], x, y, W, H); im.pin = !!pin; im.n.firstChild.style.objectFit = fit(imgs[0]); keepWide(im.n.firstChild);
    imgs.slice(1).forEach(function (s) { if (!/\.mp4$/.test(s)) { var i = new Image(); i.src = IMG + s; } });   // ready before the first swipe (videos load only when shown)
    /* a clip in the gallery: silent, looping, plays inline; fetched only when its slide comes up */
    var vid = null, showSlide = function (src) {
      var isV = /\.mp4$/.test(src), img = im.n.firstChild;
      if (isV) {
        if (!vid) { vid = document.createElement("video"); vid.muted = true; vid.defaultMuted = true; vid.loop = true; vid.playsInline = true; vid.autoplay = true; vid.setAttribute("muted", ""); vid.setAttribute("playsinline", ""); vid.preload = "auto";
          vid.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none"; im.n.appendChild(vid); }
        if (vid.dataset.src !== src) { vid.dataset.src = src; vid.poster = IMG + src.replace(/\.mp4$/, "-poster.jpg"); vid.src = IMG + src; }
        vid.style.display = ""; img.style.visibility = "hidden"; var pl = vid.play(); if (pl && pl.catch) pl.catch(function () {});
      } else { if (vid) { vid.pause(); vid.style.display = "none"; } img.style.visibility = ""; img.src = IMG + src; img.style.objectFit = fit(src); }
    };
    /* three dots at most: first photo, the ones in between, last photo */
    var i = 0, dotOf = function (n) { return imgs.length <= 3 ? n : n === 0 ? 0 : n === imgs.length - 1 ? 2 : 1; };
    var dots = mText("", x + W / 2 - 100, y + H + 8, 200, { s: 13, lh: 16, align: "center" }); dots.pin = !!pin;
    if (mode === "d") { im.e.ralign = 1; dots.e.ralign = 1; }   // desktop: photo and its arrows move with the right margin on wide screens
    var setI = function (n) { i = (n + imgs.length) % imgs.length; showSlide(imgs[i]); $$("span", dots.n).forEach(function (d, k) { d.style.opacity = k === dotOf(i) ? 1 : .3; }); };
    if (mode === "d") { dots.e.f = dots.e.f.map(function (f) { return { o: f.o, g: Object.assign({}, f.g, { y: f.g.y + 16 }) }; }); moveDots(); }   // arrows: a little lower than the dots were
    /* trackpad: a sideways two-finger swipe over the photo moves through the photos (one step per gesture) */
    var wx = 0, wLock = 0;
    im.n.addEventListener("wheel", function (ev) {
      if (imgs.length < 2 || Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return;
      ev.preventDefault(); var now = performance.now(); if (now < wLock) return;
      wx += ev.deltaX; if (Math.abs(wx) > 40) { setI(i + (wx > 0 ? 1 : -1)); wx = 0; wLock = now + 600; }
    }, { passive: false });
    var drawDots = function () {
      if (mode === "d") {   // desktop: arrows under the photo instead of dots
        dots.n.innerHTML = imgs.length < 2 ? "" : '<button type="button" class="harr" data-d="-1" aria-label="Previous photo">' + chev("M12 2 2 12l10 10") + '</button><button type="button" class="harr" data-d="1" aria-label="Next photo">' + chev("M2 2l10 10L2 22") + "</button>";
        $$("button", dots.n).forEach(function (bt) { bt.addEventListener("click", function (ev) { ev.stopPropagation(); setI(i + +bt.dataset.d); }); });
        return;
      }
      dots.n.innerHTML = imgs.length < 2 ? "" : imgs.slice(0, Math.min(3, imgs.length)).map(function (s, k) { return '<span data-k="' + k + '" style="opacity:' + (k ? .3 : 1) + '">•</span>'; }).join("&nbsp;&nbsp;&nbsp;");
      $$("span", dots.n).forEach(function (d) { d.style.cursor = "pointer"; d.addEventListener("click", function (ev) { ev.stopPropagation(); var k = +d.dataset.k; setI(imgs.length <= 3 ? k : k === 0 ? 0 : k === 2 ? imgs.length - 1 : (dotOf(i) === 1 && i < imgs.length - 2 ? i + 1 : 1)); }); });
    };
    var x0 = null;
    im.n.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    im.n.addEventListener("touchend", function (e) { if (x0 === null || imgs.length < 2) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 30) setI(i + (dx < 0 ? 1 : -1)); x0 = null; });
    if (imgs.length > 1) go(im, function () { if (imgs.length > 1) setI(i + 1); });
    drawDots();
    /* a product with colours swaps in that colour's photos */
    var swap = function (arr) { imgs = arr.slice(); imgs.slice(1).forEach(function (s) { if (!/\.mp4$/.test(s)) { var q = new Image(); q.src = IMG + s; } }); drawDots(); setI(0); keepWide(im.n.firstChild); };
    return Object.assign(api, { im: im, dots: dots, swap: swap });
  }
  /* phone product page: photo (3:4, swipe), name + price, collection + add to cart, description, specs / care / policies */
  function pdpM(id) {
    var p = C.products[id], M2 = SYS.m, D = SYS.d, isD = mode === "d";
    var col = C.collections.filter(function (c) { return c.handle === p.collection; })[0];
    nodes.forEach(function (nd) { nd.hidden = true; }); cum = cum.map(function () { return 0; });   // built page: plain scrolling
    $("#crumb").style.display = "none";
    /* phone: one column. desktop: the photo stays put on the right, the text column on the left scrolls */
    var W = isD ? D.heroW : 362, H = isD ? D.heroH : W * 5 / 4, ix = isD ? D.right - W : 20, iy = isD ? D.heroBot - H : M2.logoBot + ST() + M2.m;
    /* desktop: portrait photos first, then landscape ones, so the layout switches only once while browsing */
    var landOf = function (src) { var d = (C.dims || {})[src]; return d && d[0] > d[1] * 0.95 && !/^cut-/.test(src) ? 1 : 0; };   // square-ish shots count as wide, so they are shown whole
    var order = function (arr) { if (!isD || !arr.length) return arr; var f0 = landOf(arr[0]); return arr.map(function (s0, k) { return [s0, k]; }).sort(function (a, b) { return (landOf(a[0]) !== f0) - (landOf(b[0]) !== f0) || a[1] - b[1]; }).map(function (q) { return q[0]; }); };
    var OI = p.options && p.options.images;
    if (OI && isD) { var OI2 = {}; Object.keys(OI).forEach(function (k) { OI2[k] = order(OI[k]); }); OI = OI2; }
    var hc = heroCarousel(OI && OI[p.options.values[0]] ? OI[p.options.values[0]] : order(p.images), ix, iy, W, H, isD);
    var L0 = isD ? D.bodyX : 20, CW = isD ? D.bodyW : 362, R0 = L0 + CW;
    var opt = p.options ? p.options.values[0] : "", iqA = null, optExtra = 0;
    var inqHref = function () { return C.links.whatsapp + "?text=" + encodeURIComponent("Hi João! I’m interested in the " + pTitle(p) + (opt ? " (" + opt + ")" : "") + "."); };
    var wireOpts = function (op) { $$("a", op.n).forEach(function (a) { a.addEventListener("click", function (ev) { ev.stopPropagation(); opt = a.dataset.v; $$("a", op.n).forEach(function (b) { b.classList.toggle("on", b === a); }); if (iqA) iqA.href = inqHref(); if (OI && OI[opt] && hc.swap) hc.swap(OI[opt]); }); }); };
    var optHtml = p.options && !p.soldOut ? p.options.values.map(function (v, i) { return '<a class="go opt' + (i ? "" : " on") + '" data-v="' + v + '" style="white-space:nowrap">' + v + "</a>"; }).join('<span class="osep"> · </span>') : "";
    var y, parts = [["MATERIALS", p.materials], ["DIMENSIONS", p.dimensions], ["CARE", (C.care || {})[p.care]], ["SHIPPING", C.shippingNote]].filter(function (q) { return q[1]; });
    var accHtml = '<div class="acc">' + parts.map(function (q, k) { return '<a class="go" data-acc="' + k + '">' + q[0] + '</a><div class="accb"><div><p>' + q[1] + "</p></div></div>"; }).join("") + "</div>";   // headings are labels (13); the text inside is body (15, see .accb p)
    if (isD) {
      /* desktop: photo fixed on the right; price + ADD TO CART pinned just left of it, level with its bottom edge;
         the text column ends on the same line, the details below it come up as you scroll */
      /* price block: beside a portrait photo (left of it, level with its bottom); above a landscape one (right-aligned to it) */
      var BW = 230, iq = null, btn = null, op = null;
      if (!p.soldOut && !p.price) { iq = mText('<a href="' + inqHref() + '" target="_blank" rel="noopener"><u>INQUIRE</u></a>', 0, 0, BW, { s: 15, lh: 24 }); iq.n.style.textAlign = "right"; iqA = $("a", iq.n); }
      else if (!p.soldOut) { btn = mText('<svg viewBox="0 0 96 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 .6H95.4C95.8 12 92 19.4 80 19.4H2C1.2 19.4 .6 18.8 .6 18V2C.6 1.2 1.2 .6 2 .6Z"/></svg><span>ADD TO CART</span>', 0, 0, 150, { s: 15, lh: 34 }); btn.n.classList.add("atc", "atc2", "atcd"); go(btn, function () { cartAdd(id, opt); }); }
      var pr = mText(p.soldOut ? "<i>out of stock</i>" : p.price ? "$" + p.price : "", 0, 0, BW, { s: p.soldOut ? 18 : 24, lh: p.soldOut ? 27 : 30 }); pr.n.style.textAlign = "right";
      if (optHtml) { op = mText(optHtml, 0, 0, BW, { s: 12, lh: 22 }); op.n.style.textTransform = "uppercase"; op.n.style.whiteSpace = "normal"; op.n.style.textAlign = "right"; wireOpts(op); }
      var placePrice = function (RX, by) {
        if (iq) { setGeo(iq, RX - BW, by - 24, BW); by -= 24 + 14; }
        if (btn) { setGeo(btn, RX - 150, by - 34, 150); by -= 34 + 16; }
        setGeo(pr, RX - BW, by - pr.n.offsetHeight, BW); by -= pr.n.offsetHeight + 14;
        if (op) setGeo(op, RX - BW, by - op.n.offsetHeight, BW);
        [iq, btn, pr, op].forEach(function (q) { if (q) { q.e.ralign = 1; q.pin = true; } });
      };
      placePrice(ix - D.capGap, D.heroBot);
      hc.onBox = function (land, r) { if (land) placePrice(r.x + r.w, r.y - 16); else placePrice(r.x - D.capGap, D.heroBot); };
      // left column, measured, then placed so the description's last line sits on the photo's bottom line
      var tt = mText(pTitle(p), L0, 0, CW, { s: 18, lh: 27 }), cl = col ? mText('<a class="go" data-to="c-' + col.handle + '">' + col.label.replace(/ 26$/, " 2026") + "</a>", L0, 0, CW, { s: 13, lh: 16 }) : null;
      var d = p.desc ? mText(p.desc, L0, 0, CW, { s: 15, lh: 23, align: "justify" }) : null, dh = d ? d.n.offsetHeight + 36 : 0;
      y = Math.max(D.menuBot + D.m, D.heroBot - dh - 29 - 16);
      setGeo(tt, L0, y, CW); if (cl) setGeo(cl, L0, y + 29, CW); y += 29 + 16;
      if (d) { setGeo(d, L0, y + 36, CW); d.wfix = CW; y += dh; }
      y += 90;   // the details start under the footer line, out of view until you scroll
    } else {
      y = iy + H + 40;
      mText(pTitle(p), L0, y, 280, { s: 18, lh: 27 });
      if (col) mText('<a class="go" data-to="c-' + col.handle + '">' + col.label.replace(/ 26$/, " 2026") + "</a>", L0, y + 29, 200, { s: 13, lh: 16 });
      var prm = mText(p.soldOut ? "<i>out of stock</i>" : p.price ? "$" + p.price : "<i>price on request</i>", R0 - 160, y + 27, 160, { s: 13, lh: 19.5 }); prm.n.style.textAlign = "right";
      if (optHtml) {   // variants: a row of choices under the collection name; the picked one is dark and underlined
        var opm = mText(optHtml, L0, y + 80, CW, { s: 12, lh: 24 });   // choices start under the ADD TO CART button
        opm.n.style.textTransform = "uppercase"; opm.n.style.whiteSpace = "normal"; optExtra = opm.n.offsetHeight + 10; wireOpts(opm);
      }
      if (!p.soldOut && !p.price) { var iqm = mText('<a href="' + inqHref() + '" target="_blank" rel="noopener"><u>INQUIRE</u></a>', R0 - 96, y + 53, 96, { s: 12, lh: 20 }); iqm.n.style.textAlign = "right"; iqA = $("a", iqm.n); }
      else if (!p.soldOut) { var btnm = mText('<svg viewBox="0 0 96 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 .6H95.4C95.8 12 92 19.4 80 19.4H2C1.2 19.4 .6 18.8 .6 18V2C.6 1.2 1.2 .6 2 .6Z"/></svg><span>ADD TO CART</span>', R0 - 120, y + 50, 120, { s: 12, lh: 24 }); btnm.n.classList.add("atc", "atc2"); go(btnm, function () { cartAdd(id, opt); }); }
      y += 53 + 20 + M2.l + optExtra;   // a long list of colours pushes the text down
      if (p.desc) { var dm = mText(p.desc, L0, y, CW, { s: 15, lh: 23, align: "justify" }); y += dm.n.offsetHeight + M2.l; }
    }
    var acc = mText(accHtml, L0, y, CW, { s: 13, lh: 19.5 });
    acc.n.classList.add("j");
    var fl = isD ? { push: 0 } : footerM(y + acc.n.offsetHeight + M2.l), h0 = acc.n.offsetHeight;
    var bodies = $$(".accb", acc.n);
    $$("[data-acc]", acc.n).forEach(function (a) { a.addEventListener("click", function (ev) {
      ev.stopPropagation(); var k = +a.dataset.acc, open = !bodies[k].classList.contains("open");
      bodies.forEach(function (b, j) { b.classList.toggle("open", j === k && open); });
    }); });
    var ro = new ResizeObserver(function () { if (!document.body.contains(acc.n)) { ro.disconnect(); return; } fl.push = Math.max(0, acc.n.offsetHeight - h0); nodes.forEach(function (nd) { if (nd.e.key === "T:footcap") nd.push = fl.push; }); fixEnd(); render(); });   // only what sits under the accordion moves
    ro.observe(acc.n);
  }
  /* header arrows (‹ › ×) next to the logo: case studies on the phone */
  var cnav = document.createElement("div"); cnav.id = "casenav"; chrome.appendChild(cnav);
  var chev = function (d) { return '<svg viewBox="0 0 14 24" width="14" height="24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="' + d + '"/></svg>'; };
  cnav.innerHTML = '<button type="button" data-a="prev" aria-label="Previous">' + chev("M12 2 2 12l10 10") + '</button><button type="button" data-a="next" aria-label="Next">' + chev("M2 2l10 10L2 22") + '</button><button type="button" data-a="close" aria-label="Close"><svg viewBox="0 0 22 22" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 2l18 18M20 2 2 20"/></svg></button>';
  var cnavFn = {};
  $$("button", cnav).forEach(function (b) { b.addEventListener("click", function (ev) { ev.stopPropagation(); var f = cnavFn[b.dataset.a]; if (f) f(); }); });
  function caseNav(fns, noClose) {
    cnavFn = fns || {}; cnav.style.display = fns ? "flex" : "none";
    $("[data-a=close]", cnav).style.display = fns && fns.close ? "" : "none";
    cnav.style.transform = "translate(" + (382 + EX - (fns && fns.close ? 92 : 56)) + "px," + (SYS.m.logoBot - 25 + ST()) + "px)";
  }
  /* collection lists: new labels; a list that gains a line pushes what sits right under it */
  function relabel(h) {
    if (!h) return h;
    h = h.replace(/JCVD is a sustainable design studio with one(<br>| )foot (<b>)?in(<\/b>)? Brooklyn and the other (<b>)?in(<\/b>)? Brazil\./, function (m, br) { return "JCVD is a design studio and showroom" + (br === "<br>" ? "<br>" : " ") + "connecting Brazil with the world."; });
    h = h.replace(/002 - OUTONO (2026|‘26)/g, "OUTONO 26").replace(/001 - PRIMAVERA (2026|‘26)/g, "PRIMAVERA 26").replace(/JCVD x AREWÀ/g, "Arewà Basit").replace(/^PARTNER PRODUCTS<br>(?=Arewà)/, "");
    if (/^(<[^>]+>)*OUTONO 26/.test(h) && /<br>/.test(h)) h = "INVERNO 26<br>OCA<br>" + h;   // lists only: the collections, newest first
    return h;
  }
  function relabelPush() {
    nodes.forEach(function (nd) {
      if (nd.e.k !== "text" || !/OUTONO 2026<br>|^002 - OUTONO 2026/.test(nd.e.html || "") || nd.hidden) return;
      var g = nd.e.f[0].g, bot = g.y + (g.h || 0);
      nodes.forEach(function (o) { if (o === nd || o.e.k !== "text") return; var h = o.e.f[0].g; if (Math.abs(h.x - g.x) < 8 && h.y >= bot - 2 && h.y < bot + 60) o.push = (o.push || 0) + 2 * (nd.e.lh || 23); });   // two lines added (INVERNO, OCA)
    });
  }
  /* type scale: Title 18, Body 15, Label 13, Small 12 (Home keeps its own sizes) */
  function typeSize(s) { return mode === "m" ? (s >= 16.5 ? 20 : s >= 14 ? 16 : s >= 12.5 ? 15 : 13) : (s >= 16.5 ? 18 : s >= 14 ? 15 : s >= 12.5 ? 13 : 12); }   // phone runs one step up so nothing lands under 12px on screen
  /* landing pages: left text column starts at the same line on every page, paragraphs equally spaced */
  function restack() {
    if (mode === "m") return flowM();
    var bal = nodes.filter(function (nd) { return nd.e.botal; });
    if (!bal.length) return;
    bal.forEach(function (nd) { nd.wfix = nd.e.botw; nd.n.style.width = nd.e.botw + "px"; });
    bal.sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; });
    var yy = 655;
    if (bal.some(function (nd) { return nd.e.fitstart; })) {      // Products: "explore collections" must be fully visible on the first screen
      var tot = 0; bal.forEach(function (nd, i) { tot += nd.n.offsetHeight + (i ? 0.6 * (nd.e.lh || 20) : 0); });
      yy = Math.min(655, 792 - tot);
    }
    bal.forEach(function (nd, i) { nd.dy = yy - nd.e.f[0].g.y;
      if (nd.e.endTop !== undefined) nd.e.f.forEach(function (f, k) { if (k > 0) f.g = Object.assign({}, f.g, { y: nd.e.endTop - nd.dy }); });
      yy += nd.n.offsetHeight + 0.6 * (nd.e.lh || 20); nd.oneLine = nd.n.offsetHeight < 1.6 * (nd.e.lh || 20); nd.prevNode = bal[i - 1]; });
  }
  /* phone: rewritten paragraphs keep their spacing; everything under them moves down by the extra length */
  /* group nodes into sections: boxes that overlap or sit within `thr` of each other vertically, at frame k (display y incl. dy) */
  function clusters(list, k, thr) {
    var items = list.map(function (nd) { var r = rectOf(nd.e, nd.e.f[Math.min(k, nd.e.f.length - 1)].g), h = nd.e.k === "text" ? Math.max(r[3] - r[1], nd.n.offsetHeight) : r[3] - r[1], t = r[1] + (k === 0 ? (nd.dy || 0) : 0); return { nd: nd, t: t, b: t + h }; }).sort(function (a, b) { return a.t - b.t; });
    var out = [];
    items.forEach(function (it) { var c = out[out.length - 1]; if (c && it.t <= c.bot + thr) { c.nodes.push(it.nd); c.bot = Math.max(c.bot, it.b); } else out.push({ nodes: [it.nd], top: it.t, bot: it.b }); });
    return out;
  }
  /* desktop: the right column is one stack (hero, then each section one large step under the last) that scrolls 1:1;
     the paragraph on the left stays pinned as before */
  function stackD(im, cap, rest, top, H, Y) {
    var L = cum.length - 1, cl = clusters(rest, L, 40);
    var y = top + H + Y.l, tgt = [];
    cl.forEach(function (c) { tgt.push(y); y += (c.bot - c.top) + Y.l; });
    var last = cl[cl.length - 1], endTop = 233;                  // the last section rests where it was drawn to rest
    var travel = Math.max(cum[1] || 0, tgt[tgt.length - 1] - endTop);
    var old = cum.slice(); cum = cum.map(function (v) { return old[L] ? v * travel / old[L] : v; });
    function moveY(nd, yk) { nd.e = Object.assign({}, nd.e, { noanchor: 1, f: nd.e.f.map(function (f, k) { var r = rectOf(nd.e, f.g), d = yk(k) - r[1], g = Object.assign({}, f.g);
      if (g.c0 !== undefined) { g.c1 += d; g.c3 += d; } if (g.cy !== undefined) g.cy += d; if (g.y !== undefined) g.y += d; return { o: f.o, g: g }; }) }); nd.dy = 0; nd.push = 0; nd.anchor = null; }
    moveY(im, function (k) { return top - cum[k]; });
    if (cap) moveY(cap, function (k) { return top - cum[k]; });
    cl.forEach(function (c, i) { c.nodes.forEach(function (nd) { var r = rectOf(nd.e, nd.e.f[L].g), off = r[1] - c.top; moveY(nd, function (k) { return tgt[i] + off - cum[k]; }); }); });
  }
  function flowM() {
    var fl = nodes.filter(function (nd) { return nd.e.flow; }).sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; });
    if (!fl.length) return;
    var y0 = fl[0].e.f[0].g.y, yy = y0, oldBot = 0;
    fl.forEach(function (nd) { nd.n.style.width = nd.e.f[0].g.w + "px"; nd.n.style.whiteSpace = "normal";
      oldBot = Math.max(oldBot, nd.e.f[0].g.y + (nd.e.f[0].g.h || 0)); nd.dy = yy - nd.e.f[0].g.y; yy += nd.n.offsetHeight + (nd.e.lh || 20); });
    var d = (yy - (fl[fl.length - 1].e.lh || 20)) - oldBot;
    nodes.forEach(function (nd) { if (nd.e.flow || nd.e.k === "marquee" && false) return; var r = rectOf(nd.e, nd.e.f[0].g); if (r[1] > y0 + 4) nd.dy = (nd.dy || 0) + d; });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { HGEN++; if (sc && LAND[scName] && window.scrollY < 5) mount(scName); else if (sc) { restack(); render(); } });
  function rectOf(e, g) {
    if (e.k === "img") return g.c0 !== undefined ? [g.c0, g.c1, g.c2, g.c3] : [g.cx - g.w / 2, g.cy - g.h / 2, g.cx + g.w / 2, g.cy + g.h / 2];
    return [g.x, g.y, g.x + (g.w || 0), g.y + (g.h || 0)];
  }
  function gapOf(a, b, hx, vy) {
    var ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    var gx = Math.max(a[0], b[0]) - Math.min(a[2], b[2]), gy = Math.max(a[1], b[1]) - Math.min(a[3], b[3]);
    if (ox > 0 && gy < vy) return Math.max(0, gy); if (oy > 0 && gx < hx) return Math.max(0, gx); return -1;
  }
  /* wide screens: labels, captions, prices and thumbnails move with the photo they sit next to */
  function anchors() {
    var imgs = nodes.filter(function (nd) { return nd.e.k === "img"; });
    nodes.forEach(function (nd) {
      nd.anchor = null; if (nd.e.k === "marquee" || nd.e.noanchor) return;
      var best = null, bg = 1e9, f = nd.e.f;
      imgs.forEach(function (im) {
        if (im === nd) return;
        if (nd.e.k === "img") { var a = f[0].g, b = im.e.f[0].g; if (b.w * b.h < 2.2 * a.w * a.h) return; }
        for (var i = 0; i < f.length; i++) if (f[i].o > 0.5 && im.e.f[i].o > 0.5) {
          var gp = gapOf(rectOf(nd.e, f[i].g), rectOf(im.e, im.e.f[i].g), 120, 40); if (gp >= 0 && gp < bg) { bg = gp; best = im; } break;
        }
      });
      nd.anchor = best;
    });
    nodes.forEach(function (nd) { var a = nd.anchor, k = 0; while (a && a.anchor && k++ < 6) a = a.anchor; nd.anchor = a; });
    nodes.forEach(function (nd) { if (nd.e.capimg) nd.anchor = imgs.filter(function (im) { return im.e.src === nd.e.capimg; })[0] || nd.anchor; });   // hero captions always travel with their photo
  }
  function apply(nd, g, o) {
    var e = nd.e, n = nd.n;
    g = Object.assign({}, g);
    var ndy = nd.dy || 0;
    var dx = (nd.dx || 0) + (nd.hx || 0) + PADX, dy = ndy + (nd.push || 0) - (nd.pin ? 0 : SHIFT) + OY;
    if (e.k === "marquee") { g.w += EX + 2 * PADX; }
    else if (dx) { if (g.cx !== undefined) { g.cx += dx; if (g.c0 !== undefined) { g.c0 += dx; g.c2 += dx; } } else g.x += dx; }
    if (dy) ["y", "cy", "c1", "c3"].forEach(function (k) { if (g[k] !== undefined) g[k] += dy; });
    if (e.k === "img") {
      var cl = n.classList.contains("clip"), c0 = cl ? (g.c0 !== undefined ? g.c0 : g.cx - g.w / 2) : 0, c1 = cl ? (g.c1 !== undefined ? g.c1 : g.cy - g.h / 2) : 0;
      if (cl) { var cw = g.c0 !== undefined ? g.c2 - g.c0 : g.w, chh = g.c0 !== undefined ? g.c3 - g.c1 : g.h; n.style.width = cw + "px"; n.style.height = chh + "px"; }
      n.style.transform = "translate(" + c0 + "px," + c1 + "px)";
      var im = n.firstChild; im.style.width = g.w + "px"; im.style.height = g.h + "px";
      im.style.transform = "translate(" + (g.cx - g.w / 2 - c0) + "px," + (g.cy - g.h / 2 - c1) + "px) rotate(" + (g.r || 0) + "deg)" + (e.flip ? " scaleY(-1)" : "");
    } else if (e.k === "vtext") {
      n.style.transform = "translate(" + g.x + "px," + g.y + "px)"; n.style.width = g.w + "px"; n.style.height = g.h + "px"; n.style.lineHeight = g.w + "px";
    } else {
      n.style.transform = "translate(" + g.x + "px," + g.y + "px)";
      n.style.width = (nd.wfix || (e.k === "text" && e.align !== "justify" ? g.w + 1 : g.w)) + "px";
      if (e.k !== "text") n.style.height = g.h + "px";
    }
    if (nd.oneLine && mode === "d") { if (nd._hg !== HGEN) { nd._hg = HGEN; nd._h = n.offsetHeight || 20; } if (g.y + nd._h > 800 + FB) o = 0; }
    n.style.opacity = o;
    n.style.visibility = o < 0.02 ? "hidden" : "visible";
  }

  /* ---------------- scenes ---------------- */
  var cum = [];
  function mount(name, opts) {
    scName = name; sc = S[mode][name]; stateName = null; stateT = 0;
    stage.innerHTML = ""; stagefix.innerHTML = ""; nodes = []; HGEN++; EXPLORE.y = null; EXPLORE.node = null; stripCtl = null; stateHook = function () {}; caseNav(null);
    sc.els.forEach(function (e) { var n = build(e); stage.appendChild(n); nodes.push({ e: e, n: n }); });
    cum = [0]; (sc.dist || []).forEach(function (d) { cum.push(cum[cum.length - 1] + d); });
    anchors();
    if (name === "home" && mode === "d") nodes.forEach(function (nd) {   // desktop: the sentence runs on two lines, bottom edge kept where it was
      if (!/^JCVD is a (sustainable )?design studio/.test(nd.e.txt || "")) return;
      var g = nd.e.f[0].g; nd.wfix = 400; nd.n.style.width = "400px"; nd.n.style.whiteSpace = "normal"; nd.n.style.textWrap = "balance"; nd.n.style.textAlign = "left"; nd.n.classList.remove("j");
      nd.dy = g.y + g.h - nd.n.offsetHeight - g.y;
    });
    if (name === "home" && mode === "m") nodes.forEach(function (nd) { nd.dy = HOME_SENT !== null && nd.e.k === "text" ? HOME_SENT - nd.e.f[0].g.y : HOMEDY; });
    if (LAND[name]) landing(name); else restack();
    if (false) { bal.forEach(function (nd) { nd.wfix = nd.e.botw; nd.n.style.width = nd.e.botw + "px"; });
      bal.sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; });
      var yy = null, bot = 0;                       // restack at the new width, one blank line apart
      bal.forEach(function (nd) { var y0 = nd.e.f[0].g.y; if (yy === null) yy = y0; nd.dy = yy - y0; yy += nd.n.offsetHeight + 0.6 * (nd.e.lh || 20); if (y0 < 860) bot = yy - 0.6 * (nd.e.lh || 20); });
      var top0 = bal[0].e.f[0].g.y + bal[0].dy, sh = 655 - top0;   // every landing page: main text starts at the same line, the rest is read by scrolling
      bal.forEach(function (nd) { nd.dy += sh; }); }
    nodes.forEach(function (nd) { if (nd.e.capbot) { nd.n.style.width = nd.e.f[0].g.w + "px"; nd.dy = nd.e.capbot - (nd.e.f[0].g.y + nd.n.offsetHeight); } });   // hero captions end just above the photo
    bind(name, opts || {});
    if (mode === "m") phoneFooter();
    relabelPush();
    // whatever the screen height, the page scrolls until its last element (footer) is fully in view
    var last = 0;
    nodes.forEach(function (nd) { var f = nd.e.f[nd.e.f.length - 1]; if (f.o > 0.5 && !nd.hidden && nd.e.k !== "marquee") last = Math.max(last, rectOf(nd.e, f.g)[3] + (nd.dy || 0) + (nd.e.k === "text" ? 6 : 0)); });
    EXTRA = name === "home" ? 0 : Math.max(0, last + 24 - window.innerHeight / scale);
    if (mode === "d" && COLEND && (name === "collection" || name === "partner")) EXTRA = COLEND;   // desktop collection: ends with the last row on the bottom line
    COLEND = 0;
    window.__cum = cum; window.__scale = scale; window.__extra = EXTRA;
    $("#spacer").style.height = (window.innerHeight + (cum[cum.length - 1] + EXTRA) * scale) + "px";
    fixEnd();
    decideNative();
    window.scrollTo(0, opts && opts.scrollEnd ? document.body.scrollHeight : 0);
    render();
    if (opts && opts.toCases) toCases(opts.caseIdx || 0);
  }
  /* phone: the page scrolls exactly until the footer sits 24 above the bottom edge (phone pages scroll uniformly) */
  function fixEnd() {
    var built = /^pdp/.test(scName);
    if ((mode !== "m" && !built) || scName === "home") return;
    var bot = 0;
    nodes.forEach(function (nd) { if (nd.hidden || nd.pin || nd.e.k === "marquee" || nd.e.f[0].o < 0.5) return; bot = Math.max(bot, botOf(nd)); });
    var travel = mode === "d" ? Math.max(0, bot - SYS.d.heroBot) : Math.max(0, bot + 24 - viewH() / scale);   // desktop: text never rests under the footer fade
    $("#spacer").style.height = (window.innerHeight + travel * scale) + "px";
    syncStage();
  }
  /* native unless some visible element moves differently from a plain scroll between its Figma frames */
  function decideNative() {
    var ok = true;
    nodes.forEach(function (nd) {
      if (!ok || nd.hidden || nd.pin) return;
      if (nd.e.lockLast || (nd.oneLine && mode === "d")) { ok = false; return; }
      var f = nd.e.f, r0 = rectOf(nd.e, f[0].g);
      for (var k = 1; k < cum.length; k++) {
        var fk = f[Math.min(k, f.length - 1)], r = rectOf(nd.e, fk.g), d = -cum[k];
        if (Math.abs(r[0] - r0[0]) > .5 || Math.abs(r[2] - r0[2]) > .5 || Math.abs(r[1] - r0[1] - d) > .5 || Math.abs(r[3] - r0[3] - d) > .5 || Math.abs(fk.o - f[0].o) > .02) { ok = false; return; }
      }
    });
    NATIVE = ok; window.__native = ok;
    stage.classList.toggle("native", NATIVE);
    nodes.forEach(function (nd) { if (nd.pin && NATIVE) stagefix.appendChild(nd.n); });   // pinned pieces (desktop product photo) stay fixed on screen
    crumbs = nodes.filter(function (nd) { return nd.crumbM; });
    syncStage();
  }
  function syncStage() {
    if (!stage.classList.contains("native")) {
      var vo = window.visualViewport && !zoomed() ? window.visualViewport.offsetTop : 0;
      stage.style.transform = "translate(0," + vo + "px) scale(" + scale + ")"; stage.style.height = (viewH() / scale) + "px"; return;
    }
    var sp = $("#spacer"); stage.style.transform = "scale(" + scale + ")";
    stage.style.height = Math.max(viewH(), parseFloat(sp.style.height) || 0) / scale + "px";
  }
  function onScrollNative() {
    var y = window.scrollY / scale;
    exploreCheck();
    crumbs.forEach(function (nd) { var o = (nd._o0 || 0) * Math.max(0, 1 - Math.max(y / 40, stateT * 2)); nd.n.style.opacity = o; nd.n.style.visibility = o < 0.02 ? "hidden" : "visible"; });
    onScrollChrome(null, true);
  }
  function scrollPose() {
    var p = window.scrollY / scale, n = sc.n, k = 0;
    while (k < n - 2 && p > cum[k + 1]) k++;
    var t = n > 1 ? Math.max(0, Math.min(1, (p - cum[k]) / (cum[k + 1] - cum[k] || 1))) : 0;
    return { k: k, t: t };
  }
  function render(fromScroll) {
    if (!sc) return;
    var ps = NATIVE ? { k: 0, t: 0 } : scrollPose();
    SHIFT = NATIVE ? 0 : Math.max(0, window.scrollY / scale - cum[cum.length - 1]);
    nodes.forEach(function (nd) {
      var f = nd.e.f, a = f[ps.k], b = f[Math.min(ps.k + 1, f.length - 1)];
      var g = lerpG(a.g, b.g, ps.t), o = lerp(a.o, b.o, ps.t);
      var st = stateName && (nd.st || nd.e.st)[stateName];
      if (st) { g = lerpG(g, st.g, stateT); o = lerp(o, st.o, stateT); }
      if (nd.hidden) o = 0;
      nd._o0 = o;
      if (nd.crumbM) o *= Math.max(0, 1 - Math.max(window.scrollY / scale / 40, stateT * 2));   // phone breadcrumb clears away as the photo rises
      nd._g = g; nd._o = o;
      if (!nd.anchor) nd.dx = !EX || nd.e.k === "marquee" ? 0 : nd.e.ralign ? RDX() : spread(cxOf(g));
    });
    nodes.forEach(function (nd) {        // About: the last paragraph follows the others at an even gap, then stays put at the top
      if (!nd.e.lockLast || !nd.prevNode) return; var p = nd.prevNode;
      if (p._hg !== HGEN) { p._hg = HGEN; p._h = p.n.offsetHeight; }   // measured once, not every frame
      var fy = p._g.y + (p.dy || 0) + p._h + (nd.e.lh || 20);
      nd._g = Object.assign({}, nd._g, { y: Math.max(fy, SYS.d.menuBot + SYS.d.m) - (nd.dy || 0) }); nd._o = 1;   // settles on the body line
    });
    nodes.forEach(function (nd) { if (nd.anchor) nd.dx = nd.anchor.dx; apply(nd, nd._g, nd._o); });
    onScrollChrome(ps, fromScroll === true);
    if (EXPLORE.node) { EXPLORE.node._gone = undefined; exploreCheck(); }
  }
  var scrRaf = 0;
  window.addEventListener("scroll", function () {
    if (scrRaf) return;
    scrRaf = requestAnimationFrame(function () { scrRaf = 0; if (NATIVE) onScrollNative(); else render(true); });
  }, { passive: true });

  function animateState(name) {
    var from = stateT, to, t0 = performance.now(), dur = 650;
    if (name === stateName && stateT > 0.5) { to = 0; }
    else if (stateName && name !== stateName && stateT > 0) { // switch state: drop old first
      var old = stateName; stateName = old; return tween(stateT, 0, 380, function () { stateName = name; stateHook(name); tween(0, 1, dur); });
    } else { if (stateName !== name) stateHook(name); stateName = name; to = 1; }
    tween(from, to, dur);
  }
  var stateHook = function () {};
  function tween(a, b, dur, done) {
    var t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      stateT = a + (b - a) * e; render();
      if (p < 1) requestAnimationFrame(step); else { if (b === 0) stateName = null; if (done) done(); }
    })(t0);
  }

  /* ---------------- helpers for binding ---------------- */
  function els(pred) { return nodes.filter(function (nd) { return pred(nd.e); }); }
  function byText(re) { return els(function (e) { return (e.k === "text" || e.k === "vtext") && re.test(e.txt || ""); }); }
  function byOid(o) { return els(function (e) { return e.k === "img" && e.oid === o; }); }
  function go(nd, fn) { if (!nd) return; nd.n.classList.add("go"); nd.n.addEventListener("click", function (ev) { ev.stopPropagation(); fn(ev); });
    if (nd.n.tagName !== "A" && nd.n.tagName !== "BUTTON") { nd.n.setAttribute("role", "button"); nd.n.tabIndex = 0;
      if (!nd.n.getAttribute("aria-label")) { var lab = (nd.n.textContent || "").trim() || (nd.e && nd.e.alt) || ""; if (lab) nd.n.setAttribute("aria-label", lab.replace(/\s+/g, " ").slice(0, 80)); }
      nd.n.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); nd.n.click(); } }); } }
  /* links written into text (SPECS / CARE / data-to) without an href still take keyboard focus */
  document.addEventListener("keydown", function (ev) { var t = ev.target; if ((ev.key === "Enter" || ev.key === " ") && t && t.tagName === "A" && !t.hasAttribute("href")) { ev.preventDefault(); t.click(); } });
  new MutationObserver(function () { $$("a:not([href]):not([tabindex])").forEach(function (a) { a.tabIndex = 0; a.setAttribute("role", "button"); }); }).observe(document.body, { childList: true, subtree: true });
  function linkLines(nd, map) {
    var parts = nd.n.innerHTML.split("<br>");
    nd.n.innerHTML = parts.map(function (h) {
      var plain = h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
      for (var k in map) if (plain.toUpperCase() === k.toUpperCase()) return '<a class="go" data-to="' + map[k] + '">' + h + "</a>";
      return h;
    }).join("<br>");
    $$("[data-to]", nd.n).forEach(function (a) { a.addEventListener("click", function (ev) { ev.stopPropagation(); nav(a.dataset.to); }); });
    markCurrent(nd.n);
  }
  /* clean URLs (jcvd.com.br/products) on the real site; #products inside the claude.ai preview, where paths can't be served */
  var PATHS = document.documentElement.getAttribute("data-routing") === "path";
  /* short public addresses: /outono26, /eie, /020-tattooed-carta, /necklace-001 (the old /c-…, /p-…, /product-… ones still work and are rewritten) */
  var PUB = {}, INT = {};
  (function () {
    var sl = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); };
    var add = function (k, v) { if (INT[v]) v = v + "-" + sl(k); PUB[k] = v; INT[v] = k; };
    C.collections.forEach(function (c) { add((c.partner ? "p-" : "c-") + c.handle, c.partner ? sl(c.handle) : sl(c.label).replace(/-/g, "")); });
    Object.keys(C.products).forEach(function (k) { add("product-" + k, sl(pTitle(C.products[k]))); });
  })();
  function here_() {
    if (!PATHS) return location.hash.replace(/^#/, "");
    var raw = location.pathname.replace(/^\/+|\/+$/g, ""); return INT[raw.toLowerCase()] || raw || "home";
  }
  if (PATHS) { var raw0 = location.pathname.replace(/^\/+|\/+$/g, ""), int0 = here_(); if (PUB[int0] && raw0 !== PUB[int0]) history.replaceState(null, "", "/" + PUB[int0] + location.search); }
  if (PATHS && location.pathname.length > 1 && /\/$/.test(location.pathname)) history.replaceState(null, "", location.pathname.replace(/\/+$/, "") + location.search);
  if (PATHS && location.hash.length > 1) history.replaceState(null, "", "/" + (location.hash.slice(1) === "home" ? "" : location.hash.slice(1)));   // old #links keep working
  function markCurrent(root) {
    var h = here_(), here = h;
    if (/^product-/.test(h)) { var p = C.products[h.slice(8)]; if (p) here = collOf(p).to; }
    $$("[data-to]", root).forEach(function (a) { a.style.fontWeight = a.dataset.to === here ? 400 : 300; a.style.color = a.dataset.to === here ? "#111" : ""; });
  }
  function nav(to) {
    if (to.indexOf("http") === 0 || to.indexOf("mailto") === 0) { window.open(to, "_blank", "noopener"); return; }
    if (to.indexOf("state:") === 0) { animateState(to.slice(6)); return; }
    if (to === "policies" && here_() !== "policies") { RET = { to: here_(), y: window.scrollY, cart: !!nav.fromCart }; }
    nav.fromCart = false;
    if (PATHS) { var u = "/" + (to === "home" ? "" : PUB[to] || to); if (u !== location.pathname) { history.pushState(null, "", u); go_(true); } return; }
    location.hash = to;
  }
  var COLL_LINKS = { "INVERNO 26": "c-inverno-2026", "OCA": "c-oca", "OUTONO 26": "c-outono-2026", "PRIMAVERA 26": "c-primavera-2026", "003 - INVERNO ‘26": "c-inverno-2026", "002 - OUTONO ‘26": "c-outono-2026", "001 - PRIMAVERA ‘26": "c-primavera-2026", "Arewà Basit": "p-arewa", "002 - OUTONO 2026": "c-outono-2026", "001 - PRIMAVERA 2026": "c-primavera-2026", "001 PRIMAVERA 2026": "c-primavera-2026", "PARTNER PRODUCTS": "partners", "JCVD x AREWÀ": "p-arewa", "eie.": "p-eie", "JCVD PRODUCTS": "products", "POLICIES": "policies", "PRODUCTS": "products", "INSTAGRAM - EMAIL": "", "EXPLORE PROJECTS": "projects" };
  function linkAllMenus() {
    els(function (e) { return e.k === "text"; }).forEach(function (nd) {
      var t = nd.e.txt;
      if (/OUTONO|PRIMAVERA|INVERNO|PARTNER PRODUCTS|AREWÀ|Arewà Basit|eie\.|JCVD PRODUCTS/.test(t) && !/drop built|copy|Exclusive|bag in|Autumn 2026|Artistic/.test(t)) linkLines(nd, COLL_LINKS);
      if (/^INSTAGRAM/.test(t)) {
        nd.n.innerHTML = '<a class="go" href="' + C.links.instagram + '" target="_blank" rel="noopener">INSTAGRAM</a> <span>' + (/ - /.test(t) ? "-" : "") + '</span> <a class="go" href="mailto:' + C.links.email + '">EMAIL</a>';
        nd.n.style.whiteSpace = "pre";
      }
      if (/^explore projects$/i.test(t)) go(nd, function () { nav("projects"); });
      if (/^explore products$/i.test(t)) go(nd, function () { nav("products"); });
    });
    els(function (e) { return e.k === "flogo"; }).forEach(function (nd) { go(nd, function () { nav("contact"); }); });
  }

  /* ---------------- per-scene behaviour ---------------- */
  function bind(name, o) {
    if (name === "projects" || name === "case" || name === "case2") paperCards();
    linkAllMenus();
    if (name === "about") {
      byText(/^(explore )?(products|projects)$/i).forEach(function (nd) { if (!nd.n.classList.contains("go")) go(nd, function () { nav(/products/i.test(nd.e.txt) ? "products" : "projects"); }); });
      els(function (e) { return e.k === "img"; }).forEach(function (nd) {
        if (nd.e.oid === 180) return;
        var src = nd.e.src; go(nd, function () { nav(nd.e.oid === 358 || nd.e.oid === 266 || nd.e.oid === 260 || nd.e.oid === 280 ? "products" : "projects"); });
      });
      byText(/Bora nessa juntos/).forEach(function (nd) {
        nd.n.innerHTML = nd.n.innerHTML.replace(/Bora nessa juntos\?/, '<a class="go vj" data-to="contact"><u>Bora nessa juntos?</u></a>');
        var a = $(".vj", nd.n); if (a) a.addEventListener("click", function (ev) { ev.stopPropagation(); nav("contact"); });
      });
      byText(/vem junto/).forEach(function (nd) {
        nd.n.innerHTML = nd.n.innerHTML.replace(/então vem junto\.?/, '<a class="go vj" data-to="contact"><u>então vem junto.</u></a>');
        var a = $(".vj", nd.n); if (a) a.addEventListener("click", function (ev) { ev.stopPropagation(); nav("contact"); });
      });
      marquee();
      if (mode === "d") { byOid(384).forEach(function (nd) { nd.n.firstChild.src = IMG + "hero-projects-2.jpg"; nd.n.firstChild.style.objectFit = "cover"; });
        byOid(358).forEach(function (nd) { nd.n.firstChild.src = IMG + "hero-products-2.jpg"; nd.n.firstChild.style.objectFit = "cover"; });
        byText(/^explore (projects|products)$/i).forEach(function (nd) { nd.n.innerHTML = nd.n.textContent; }); }
    }
    if (name === "projects") {
      byText(/Request access/).forEach(function (nd) { nd.n.innerHTML = nd.n.innerHTML.replace(/(<b>)?Request access(<\/b>)?/, '<a class="go req"><u>Request access</u></a>'); $(".req", nd.n).addEventListener("click", catalogForm); });
      byText(/Bora conversar/i).forEach(function (nd) { nd.n.innerHTML = nd.n.innerHTML.replace(/(<b>)?Bora conversar\.?(<\/b>)?/i, '<a class="go" data-to="contact"><u>Bora conversar.</u></a>'); $("[data-to]", nd.n).addEventListener("click", function () { nav("contact"); }); });
      reachCard();
      if (mode === "m") catalogBigM(); else catalogSmallD();
      carousel(byOid(54)[0]);
      var covers = mode === "d" ? [44, 204, 36] : [44, 256];
      if (mode === "d") covers.forEach(function (oid, i) { byOid(oid).forEach(function (nd) { if (C.cases[i]) { nd.n.firstChild.src = IMG + C.cases[i].cover; nd.n.firstChild.style.objectFit = "cover"; } }); });
      covers.forEach(function (oid, i) { byOid(oid).forEach(function (nd) { go(nd, function () { nav("case-" + i); }); }); });
      byText(/CASE STUDY|CFDA|Connecting top/).forEach(function (nd) { go(nd, function () { var m = /CASE STUDY (\d)/.exec(nd.e.txt); nav("case-" + (m ? m[1] - 1 : 0)); }); });
      caseStrip();
    }
    if (name === "case" || name === "case2") { if (mode === "m") { lastCase = o.i || 0; caseDetailM(o.i || 0); } else bindCase(o.i || 0); }
    if (name === "products") {
      byText(/explore (past )?collections/i).forEach(function (nd) { if (!nd.n.classList.contains("go")) go(nd, function () { window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }); }); });

    }
    if (name === "collection" || name === "partner") {
      var map = { 342: "carta-chocolate", 364: "volta-black", 324: "volta-black", 244: "carta-olive", 208: "archive-beanie", 316: "archive-drive" };
      els(function (e) { return e.k === "img"; }).forEach(function (nd) { if (map[nd.e.oid]) go(nd, function () { nav("product-" + map[nd.e.oid]); }); });
      byText(/^the (carta|volta)/).forEach(function (nd) {
        var near = nearestImg(nd); if (near && map[near.e.oid]) go(nd, function () { nav("product-" + map[near.e.oid]); });
      });
      if (o.collection) {
        var col = C.collections.filter(function (c) { return c.handle === o.collection; })[0];
        byText(/This drop built/).forEach(function (nd) { if (col) nd.n.textContent = col.desc; });
        byText(/OUTONO|PRIMAVERA/).forEach(function (nd) { $$("a", nd.n).forEach(function (a) { markCurrent(nd.n); }); });
      }
      if (o.partner) {
        var p = C.partners.filter(function (x) { return x.handle === o.partner; })[0];
        document.documentElement.style.setProperty("--pc", p.color);
        $$(".pframe").forEach(function (f) { f.style.borderColor = p.color; });
        byText(/^X$/).concat(byText(/Arewà Basit/)).forEach(function (nd) { nd.hidden = true; });
        var tag = $("#partnertag"); tag.innerHTML = "<i>x</i>" + (p.logo ? '<img src="' + IMG + p.logo + '" alt="' + p.name + '" style="height:1.15em;width:auto;vertical-align:-0.2em">' : p.name);
        byText(/Exclusive brand|This drop built/).forEach(function (nd) { nd.n.textContent = p.desc; });
        if (!p.pieces.length) els(function (e) { return e.k === "img" || (e.k === "text" && /^the (carta|volta)/.test(e.txt)); }).forEach(function (nd) { nd.hidden = true; });
        if (p.layout && p.layout[mode] && mode === "d") p.layout[mode].forEach(function (it) {
          var ra = mode === "d"; addImg(it, { ralign: ra });
          if (it.label) addText(it.label, it.lx, it.ly, 110, { s: mode === "d" ? 15 : 10, lh: mode === "d" ? 23 : 15, ralign: ra });
        });
      }
    }
    if (name === "collection" || (name === "partner" && mode === "m")) collectionM(o);
    if (name === "pdp" || name === "pdp_sold") pdpM(o.product);
    if (name === "policies") policiesM();
    if (name === "e404" && o && o.soon) {   // shop pages before Shopify is connected
      var tx = nodes.filter(function (nd) { return nd.e.k === "text"; }).sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; });
      if (tx[0]) tx[0].n.innerHTML = "GOOD THINGS TAKE TIME";
      if (tx[1]) { tx[1].n.innerHTML = 'Our e-commerce is getting built.<br>Meanwhile, see my products on <a href="' + C.links.instagram + '" target="_blank" rel="noopener"><u>Instagram</u></a>.<br><br><a class="go" data-to="products"><u>Back to products</u></a>'; tx[1].n.style.whiteSpace = "nowrap"; wireLinks(tx[1].n); }
    }
    if (name === "contact") {
      byText(/jcvd\.com\.br/).forEach(function (nd) { nd.n.style.userSelect = "text"; });
      byText(/pode vir de zap/).forEach(function (nd) { go(nd, function () { nav(C.links.whatsapp); }); });
      byText(/Impactado/).forEach(function (nd) { nd.n.innerHTML = nd.n.innerHTML.replace(/(<b>)?Impactado\.?(<\/b>)?/, '<a class="go" href="' + C.links.blog + '" target="_blank" rel="noopener"><u>Impactado.</u></a>'); });
      var icons = els(function (e) { return e.k === "icon"; }).sort(function (a, b) { return a.e.f[0].g.x - b.e.f[0].g.x; });
      var dest = [C.links.instagram, C.links.linkedin, C.links.whatsapp];
      icons.forEach(function (nd, i) { go(nd, function () { nav(dest[i]); }); });
      contactM();
    }
  }
  function nearestImg(nd) {
    var g = nd.e.f[0].g, best = null, bd = 1e9;
    els(function (e) { return e.k === "img"; }).forEach(function (m) { var h = m.e.f[0].g, d = Math.hypot(h.cx - (g.x + g.w / 2), h.cy - (g.y + g.h / 2)); if (d < bd) { bd = d; best = m; } });
    return best;
  }

  /* callout cards (catalog, reach out): one sheet of paper lifted off the wall; the coloured offset layers go */
  function paperCards() {
    var bx = els(function (e) { return e.k === "box"; }), white = [];
    bx.forEach(function (nd) {
      if (/232,65,70|144,188,230/.test(nd.e.col)) { nd.hidden = true; return; }
      if (/249,248,246|255,255,255/.test(nd.e.col)) { nd.n.classList.add("paper"); nd.n.style.background = ""; white.push(nd); }
    });
    white.forEach(function (a) { var ra = rectOf(a.e, a.e.f[0].g);     // a sheet drawn inside a bigger sheet: keep only the outer one
      white.forEach(function (b) { if (a === b) return; var rb = rectOf(b.e, b.e.f[0].g);
        if (rb[0] <= ra[0] + 1 && rb[1] <= ra[1] + 1 && rb[2] >= ra[2] - 1 && rb[3] >= ra[3] - 1 && (rb[2] - rb[0]) * (rb[3] - rb[1]) > (ra[2] - ra[0]) * (ra[3] - ra[1])) a.hidden = true; }); });
  }
  /* the reach-out card: desktop sends people to the products; the phone keeps "reach out" and adds an "explore products" card under it (in caseStrip) */
  function reachCard() {
    var t = byText(/REACH OUT NOW|TO EXPLORE A CUSTOM/);
    if (mode !== "d") { t.forEach(function (nd) { go(nd, function () { nav("contact"); }); }); return; }
    t.forEach(function (nd) {
      if (/^REACH/.test(nd.e.txt)) { nd.n.textContent = "EXPLORE PRODUCTS"; nd.dy = (nd.dy || 0) + 9; go(nd, function () { nav("products"); });
        var bx = els(function (e) { return e.k === "box" && /249,248,246/.test(e.col) && e.f[0].g.w < 300; })[0], X = bx ? bx.e.f[0].g.x : 72, W = bx ? bx.e.f[0].g.w : 223;
        nd.e = Object.assign({}, nd.e, { noanchor: 1, f: nd.e.f.map(function (f) { return { o: f.o, g: Object.assign({}, f.g, { x: X, w: W }) }; }) }); nd.anchor = null;
        nd.wfix = W; nd.n.style.width = W + "px"; nd.n.style.textAlign = "center"; }
      else nd.hidden = true;
    });
    els(function (e) { return e.k === "box" && /249,248,246/.test(e.col) && e.f[0].g.w < 300; }).forEach(function (nd) { go(nd, function () { nav("products"); }); });
  }
  /* phone: the catalog card grows (pinned at its top-right corner) so its text reads at 13 instead of 11 */
  function catalogBigM() {
    var texts = byText(/^(Innovative biomaterials|fashion and interiors|Request access|Produz algo legal)/);
    var boxes = els(function (e) { return e.k === "box" && /249,248,246|255,255,255/.test(e.col); });
    if (!texts.length || !boxes.length) return;
    var K = 13 / 11, R = -1e9, T = 1e9;
    boxes.forEach(function (nd) { var r = rectOf(nd.e, nd.e.f[0].g); if (r[2] > R) R = r[2]; if (r[1] < T) T = r[1]; });
    boxes.concat(texts).forEach(function (nd) {
      var r = rectOf(nd.e, nd.e.f[0].g), w = (r[2] - r[0]) * K, h = (r[3] - r[1]) * K;
      setGeo(nd, R - (R - r[0]) * K, T + (r[1] - T) * K + (nd.dy || 0), w, nd.e.k === "box" ? h : undefined);
      if (nd.e.k === "text") { nd.n.classList.add("cardt"); nd.wfix = w; nd.n.style.width = w + "px"; nd.n.style.fontSize = parseFloat(nd.n.style.fontSize) * K + "px"; nd.n.style.lineHeight = parseFloat(nd.n.style.lineHeight) * K + "px"; }
    });
  }
  /* desktop: the catalog card shrinks (held at its right edge) so it clears the wider text column; every scroll frame keeps its own position */
  function catalogSmallD() {
    var grp = byText(/^(Innovative biomaterials|fashion and interiors|Request access|Produz algo legal)/)
      .concat(els(function (e) { return e.k === "box" && e.f[0].g.w >= 300; }), byOid(54), byOid(122))
      .filter(function (nd, i, a) { return nd && !nd.hidden && a.indexOf(nd) === i; });
    if (!grp.length) return;
    var L0 = 1e9, R = -1e9;
    grp.forEach(function (nd) { var r = rectOf(nd.e, nd.e.f[0].g); L0 = Math.min(L0, r[0]); R = Math.max(R, r[2]); });
    var minX = SYS.d.bodyX + SYS.d.bodyW + SYS.d.m, K = Math.min(1, (R - minX) / (R - L0));
    if (K >= 0.999) return;
    var nf = Math.max.apply(null, grp.map(function (nd) { return nd.e.f.length; }));
    var T = []; for (var k = 0; k < nf; k++) T.push(Math.min.apply(null, grp.map(function (nd) { return rectOf(nd.e, nd.e.f[Math.min(k, nd.e.f.length - 1)].g)[1]; })));
    grp.forEach(function (nd) {
      nd.e = Object.assign({}, nd.e, { noanchor: 1, f: nd.e.f.map(function (f, k) { var g = Object.assign({}, f.g), t = T[k];
        if (nd.e.k === "img") { var r = rectOf(nd.e, g), x0 = R - (R - r[0]) * K, y0 = t + (r[1] - t) * K, w = (r[2] - r[0]) * K, h = (r[3] - r[1]) * K, iw = g.w * K, ih = g.h * K, cx = R - (R - g.cx) * K, cy = t + (g.cy - t) * K;
          g = { c0: x0, c1: y0, c2: x0 + w, c3: y0 + h, cx: cx, cy: cy, w: iw, h: ih, r: g.r || 0 }; }
        else { g.x = R - (R - g.x) * K; g.y = t + (g.y - t) * K; g.w = g.w * K; if (g.h !== undefined) g.h = g.h * K; }
        return { o: f.o, g: g }; }) });
      nd.anchor = null;
      if (nd.e.k === "text") {   // card text one point larger than the scaled card; its box widens around its centre so the lines wrap as before
        var fs = parseFloat(nd.n.style.fontSize) || 13, lh = parseFloat(nd.n.style.lineHeight) || fs * 1.5, q = (fs * K + 1) / (fs * K);
        nd.n.style.fontSize = (fs * K + 1) + "px"; nd.n.style.lineHeight = (lh * K + 1.5) + "px";
        nd.e.f.forEach(function (f) { var w2 = f.g.w * q; f.g.x -= (w2 - f.g.w) / 2; f.g.w = w2; });
        if (nd.wfix) nd.wfix *= K * q; nd.n.style.width = nd.e.f[0].g.w + "px"; }
    });
  }
  /* catalog request form */
  function catalogForm() {
    var box = els(function (e) { return e.k === "box" && /249,248,246|255,255,255/.test(e.col); }).sort(function (a, b) { return b.e.f[0].g.w * b.e.f[0].g.h - a.e.f[0].g.w * a.e.f[0].g.h; })[0]; if (!box) return;
    var texts = byText(/Innovative biomaterials|fashion and interiors|Request access|Produz algo legal/);
    texts.forEach(function (nd) { nd.hidden = true; });
    var g = currentG(box);
    var f = document.createElement("form"); f.className = "catform"; f.noValidate = true;
    f.style.cssText = "left:18px;top:0;right:18px;bottom:0;font-size:" + (mode === "d" ? 14 : 13) + "px;gap:" + (mode === "d" ? 14 : 10) + "px";
    f.t0 = performance.now(); f.innerHTML = '<label for="f-name">Name <input id="f-name" autocomplete="name"></label><label for="f-company">Company <input id="f-company" autocomplete="organization"></label><label for="f-email">Email <input id="f-email" type="email" autocomplete="email"></label><input class="hp" tabindex="-1" aria-hidden="true" name="jcvd_x9" autocomplete="off" data-lpignore="true" data-1p-ignore><button class="send" type="submit">SEND ME THE CATALOG →</button><p class="err" hidden></p>';
    var cx = document.createElement("button"); cx.type = "button"; cx.className = "catx"; cx.setAttribute("aria-label", "Close"); cx.textContent = "×";
    cx.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); f.remove(); texts.forEach(function (nd) { nd.hidden = false; }); render(); });
    f.appendChild(cx);
    box.n.appendChild(f); render(); $("#f-name").focus({ preventScroll: true });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var n = $("#f-name").value.trim(), m = $("#f-email").value.trim();
      if (!n || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { var er = $(".err", f); er.hidden = false; er.textContent = "Add your name and a valid email."; return; }
      if ($(".hp", f).value && performance.now() - f.t0 < 1500) return;   // only a bot fills the hidden field within a second (browser autofill can touch it too, so it alone never blocks a person)
      var btn = $(".send", f); btn.disabled = true; btn.textContent = "sending…";
      var done = function () { f.outerHTML = '<div class="catdone" style="inset:0">Catalog sent! Check your inbox :)</div>'; };
      var url = C.links.catalogEndpoint;
      if (!url) { done(); return; }     // preview: no endpoint yet
      /* Google Apps Script web app (JCVD catalog requests sheet): logs the row, emails the catalog, notifies João */
      fetch(url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ name: n, company: $("#f-company").value.trim(), email: m }) })
        .then(done, function () { btn.disabled = false; btn.textContent = "SEND ME THE CATALOG →"; var er = $(".err", f); er.hidden = false; er.textContent = "Couldn’t send. Try again, or write to " + C.links.email + "."; });
    });
  }
  function currentG(nd) {
    var ps = scrollPose(), f = nd.e.f, g = Object.assign({}, lerpG(f[ps.k].g, f[Math.min(ps.k + 1, f.length - 1)].g, ps.t)); if (g.x !== undefined) g.x += (nd.dx || 0) + (nd.hx || 0); if (g.y !== undefined) g.y += OY - SHIFT + (nd.dy || 0); return g;
  }
  /* catalog carousel (3 s) + lightbox */
  var carTimer;
  function carousel(nd) {
    clearInterval(carTimer); if (!nd) return;
    var list = C.catalogImages, i = 0, im = nd.n.firstChild;
    im.src = IMG + list[0]; im.style.objectFit = "cover";
    list.slice(1).forEach(function (src) { var q = new Image(); q.src = IMG + src; if (q.decode) q.decode().catch(function () {}); });   // ready before the first slide
    /* each photo is trimmed to the card's window while it moves, so the outgoing one's hidden overhang never covers the incoming one */
    var trim = function (el, W) { var m = /translate\(([-\d.]+)px/.exec(el.style.transform || ""), ox = m ? +m[1] : 0, iw = parseFloat(el.style.width) || el.offsetWidth;
      el.style.clipPath = "inset(0 " + Math.max(0, iw - W + ox) + "px 0 " + Math.max(0, -ox) + "px)"; };
    var untrim = function (el) { el.style.clipPath = ""; };
    /* the next photo slides in from the side while the current one slides out (no fade) */
    var busy = false, swap = function (n) {
      if (busy) return; var dir = n > i || (i === list.length - 1 && n === list.length) ? 1 : -1; i = (n + list.length) % list.length;
      var cur = nd.n.querySelector("img.im"), W = parseFloat(nd.n.style.width) || cur.offsetWidth, nx = cur.cloneNode(false);
      busy = true; nx.style.objectFit = "cover"; nx.style.transition = "none"; nx.style.translate = (dir * W) + "px 0";
      nx.style.willChange = "translate"; cur.style.willChange = "translate";
      var go2 = function () {   // only start once the next photo is fully decoded, so nothing stalls mid-slide
        nd.n.insertBefore(nx, nd.n.firstChild);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var tr = "translate .6s cubic-bezier(.4,0,.2,1)";
          trim(nx, W); trim(cur, W);
          nx.style.transition = tr; cur.style.transition = tr; nx.style.translate = "0px 0"; cur.style.translate = (-dir * W) + "px 0";
          var done = false, fin = function () { if (done) return; done = true; cur.remove(); nx.style.transition = ""; untrim(nx); busy = false; };
          nx.addEventListener("transitionend", fin, { once: true }); setTimeout(fin, 700);
        }); });
      };
      nx.src = IMG + list[i];
      var dec = nx.decode ? nx.decode() : null;
      if (dec) dec.then(go2, go2); else if (nx.complete) go2(); else { nx.onload = go2; nx.onerror = go2; }
    };
    // stays on the orange fish until the whole photo is on screen, then turns every 3 s
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.intersectionRatio > 0.97 && !carTimer) { carTimer = setInterval(function () { if (!document.body.contains(nd.n)) { clearInterval(carTimer); carTimer = null; return; } swap(i + 1); }, 3000); io.disconnect(); } }); }, { threshold: [0, 0.5, 0.98, 1] });
    carTimer = null; io.observe(nd.n);
    nd.n.classList.add("carouselimg");
    go(nd, function () { lightbox(list.map(function (s) { return IMG + s; }), i); });
    /* swipe: the photo follows the finger 1:1 with the next one attached at its edge, then glides the rest of the way */
    var tx = null, ty = 0, t0 = 0, dragging = false, cur = null, sides = null, W0 = 0, lastX = 0, lastT = 0, vx = 0;
    var restart = function () { clearInterval(carTimer); carTimer = setInterval(function () { if (!document.body.contains(nd.n)) { clearInterval(carTimer); carTimer = null; return; } swap(i + 1); }, 3000); };
    var mk = function (k) { var c = cur.cloneNode(false); c.src = IMG + list[(k + list.length) % list.length]; c.style.transition = "none"; c.style.willChange = "translate"; nd.n.insertBefore(c, cur.nextSibling); return c; };
    var place = function (dx) { cur.style.translate = dx + "px 0"; sides[0].style.translate = (dx - W0) + "px 0"; sides[1].style.translate = (dx + W0) + "px 0"; };
    nd.n.addEventListener("touchstart", function (e) {
      if (busy || e.touches.length > 1) { tx = null; return; }
      tx = lastX = e.touches[0].clientX; ty = e.touches[0].clientY; t0 = lastT = performance.now(); vx = 0; dragging = false;
    }, { passive: true });
    nd.n.addEventListener("touchmove", function (e) {
      if (tx === null) return;
      var x = e.touches[0].clientX, dx = x - tx, dy = e.touches[0].clientY - ty;
      if (!dragging) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) { tx = null; return; }   // vertical: let the page scroll
        dragging = true; clearInterval(carTimer); carTimer = null;
        cur = nd.n.querySelector("img.im"); W0 = parseFloat(nd.n.style.width) || cur.offsetWidth;
        cur.style.transition = "none"; cur.style.willChange = "translate"; sides = [mk(i - 1), mk(i + 1)]; [cur, sides[0], sides[1]].forEach(function (el) { trim(el, W0); });
      }
      e.preventDefault();
      var now = performance.now(); if (now > lastT) vx = 0.7 * vx + 0.3 * (x - lastX) / (now - lastT); lastX = x; lastT = now;
      place(Math.max(-W0, Math.min(W0, dx)));
    }, { passive: false });
    var endDrag = function (e) {
      if (tx === null) return; var was = dragging; dragging = false;
      if (!was) { tx = null; return; }
      e.preventDefault(); e.stopPropagation();
      var dx = Math.max(-W0, Math.min(W0, (e.changedTouches ? e.changedTouches[0].clientX : lastX) - tx)); tx = null;
      var dir = dx < -W0 * 0.18 || vx < -0.35 ? 1 : dx > W0 * 0.18 || vx > 0.35 ? -1 : 0;   // a flick or a fifth of the way commits
      var target = -dir * W0, rem = Math.abs(target - dx), ms = Math.max(160, Math.min(420, rem / Math.max(0.9, Math.abs(vx)) ));
      var tr = "translate " + ms + "ms cubic-bezier(.2,.8,.25,1)";
      busy = true; [cur, sides[0], sides[1]].forEach(function (el) { el.style.transition = tr; });
      requestAnimationFrame(function () { place(target); });
      setTimeout(function () {
        var keep = dir === 1 ? sides[1] : dir === -1 ? sides[0] : cur;
        [cur, sides[0], sides[1]].forEach(function (el) { if (el !== keep) el.remove(); });
        keep.style.transition = ""; keep.style.translate = ""; keep.style.willChange = ""; untrim(keep);
        if (dir && nd.n.firstChild !== keep) nd.n.insertBefore(keep, nd.n.firstChild);
        i = (i + dir + list.length) % list.length; busy = false; restart();
      }, ms + 30);
    };
    nd.n.addEventListener("touchend", endDrag); nd.n.addEventListener("touchcancel", endDrag);
    nd.n.addEventListener("click", function (e) { if (busy) { e.stopPropagation(); e.preventDefault(); } }, true);   // a swipe never opens the lightbox
    var arrow = document.createElement("span"); arrow.className = "carr"; arrow.textContent = "→";
    nd.n.appendChild(arrow); nd.n.classList.add("carouselwrap");
    arrow.style.right = "14px"; arrow.style.top = "calc(50% - 17px)";
    arrow.addEventListener("click", function (e) { e.stopPropagation(); swap(i + 1); });
  }
  function lightbox(list, i) {
    var lb = document.createElement("div"); lb.id = "lightbox";
    var draw = function () { lb.innerHTML = '<img src="' + list[i] + '" alt=""><div class="ctl"><button type="button" data-a="-1">←</button><button type="button" data-a="x">×</button><button type="button" data-a="1">→</button></div>'; };
    draw(); document.body.appendChild(lb);
    lb.onclick = function (e) { var a = e.target.dataset.a; if (a === "x" || e.target === lb) lb.remove(); else if (a) { i = (i + +a + list.length) % list.length; draw(); } };
  }
  /* past-work logos: sized by area, not height, so wide wordmarks and tall stacked marks read the same; heavy marks a touch smaller */
  var LOGO = { "logo-shahi.webp": [3.39, .72], "logo-carhartt.webp": [5.44, .85], "logo-patagonia.webp": [5.06, .85], "logo-lii.webp": [1.52, .8],
    "logo-edl.webp": [1.14, 1], "logo-cfda.webp": [2.7, 1], "logo-novakaeru.webp": [7.0, 1.1], "logo-blab.webp": [0.585, 1.1], "logo-amadeu.webp": [1.24, 1.15] };
  function logoH(src) { var L = LOGO[src] || [2.6, 1]; return Math.min(62, 34 * Math.sqrt(2.6 / L[0]) * L[1]).toFixed(1); }
  /* past-work marquee */
  function marquee() {
    var m = $(".marq"); if (!m) return; var tr = $(".track", m), x = null, base = 0.45, v = base, drag = null, moved = 0;
    var pw = byText(/^past work$/)[0], started = false, visT = 0, phase = 1, L = 0, Rr = null, t2 = 0;
    m.style.touchAction = "pan-y";
    m.addEventListener("pointerdown", function (e) { drag = { lx: e.clientX, t: performance.now() }; moved = 0; v = 0; started = true; try { m.setPointerCapture(e.pointerId); } catch (er) {} });
    m.addEventListener("pointermove", function (e) {
      if (!drag) return; var now = performance.now(), dx = (e.clientX - drag.lx) / scale;
      x += dx; moved += Math.abs(dx); v = dx / Math.max(1, (now - drag.t) / 16.7); drag.lx = e.clientX; drag.t = now;
    });
    var end = function () { drag = null; v = Math.max(-40, Math.min(40, v)); };
    m.addEventListener("pointerup", end); m.addEventListener("pointercancel", end);
    var wheelT = 0;
    m.addEventListener("wheel", function (e) {      // trackpad: two-finger swipe sideways moves through the logos
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); started = true; if (phase === 1) { L = 0; phase = 2; }
      x -= e.deltaX / scale; v = 0; wheelT = performance.now();
    }, { passive: false });
    m.addEventListener("click", function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
    $$("img", m).forEach(function (i) { i.draggable = false; i.addEventListener("load", function () { third = 0; gapDone = false; }); });
    /* runs only while the strip is on screen; sizes are measured once, not every frame */
    var vis = false, near = false, running = false, third = 0, lastClip = "";
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { vis = en.isIntersecting; }); if (vis && !running) { running = true; requestAnimationFrame(tick); } }, { rootMargin: "0px 0px 0px 0px" });
    var io2 = new IntersectionObserver(function (es) { es.forEach(function (en) { near = en.isIntersecting; }); }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(m); io2.observe(m);
    window.addEventListener("resize", function () { third = 0; gapDone = false; });
    var gapDone = false;
    function tick(now) {
      if (!document.body.contains(m)) { io.disconnect(); io2.disconnect(); running = false; return; }
      if (!vis) { running = false; return; }
      if (!third) third = tr.scrollWidth / 3;
      var W = parseFloat(m.style.width) || 1440, r = { width: third };
      if (mode === "d" && !gapDone && third > 0) {   // desktop: spread the logos so one full set is wider than the screen (no logo shows twice)
        gapDone = true; var nL = C.pastWork.length, g0 = parseFloat(getComputedStyle(tr).columnGap) || 64, sum = third - nL * g0, g = Math.max(64, Math.ceil((W + 160 - sum) / nL));
        if (Math.abs(g - g0) > 1) { tr.style.gap = g + "px"; third = tr.scrollWidth / 3; }
      }
      if (x === null && third > 0 && r.width) {
        x = -third; L = null; phase = 1;        // nothing shown yet; the strip builds up under "past work"
      }
      Rr = W;                                   // the strip runs the full width of the screen
      if (x === null) { m.style.clipPath = "inset(0 100% 0 0)"; requestAnimationFrame(tick); return; }
      if (!started) {
        var on = near && parseFloat(m.style.opacity || 1) > 0.6;
        if (on) { visT = visT || now; if (now - visT > 80) started = true; } else visT = 0;
      } else if (!drag && performance.now() - wheelT > 900) { v += (base - v) * 0.03; x += v; }   // rolls left → right
      if (started && phase === 1) {             // 1. builds up from the left edge, ending at the right limit
        if (L === null) L = 0;
        L = Math.min(Rr, L + 5); if (L >= Rr) { phase = 2; t2 = now; }
      }
      if (third > 0) { while (x < -2 * third) x += third; while (x > -third) x -= third; }
      var clip = phase === 3 ? "none" : L === null ? "inset(0 100% 0 0)" : "inset(0 " + Math.max(0, W - (phase === 1 ? L : Rr)) + "px 0 0)";
      if (clip !== lastClip) { m.style.clipPath = clip; lastClip = clip; }
      tr.style.transform = "translate3d(" + x + "px,0,0)"; requestAnimationFrame(tick);
    }
  }
  /* case studies */
  var lastCase = 0, stripCtl = null;
  function bindCase(i) {
    var c = C.cases[i]; lastCase = i;
    var icons = els(function (e) { return e.k === "icon"; }).sort(function (a, b) { return a.e.f[0].g.x - b.e.f[0].g.x; });
    if (icons.length === 2) { // desktop frame has only ‹ › drawn; add the ×
      var g = icons[1].e.f[0].g, x = document.createElement("button"); x.type = "button"; x.className = "el go"; x.textContent = "×";
      x.style.cssText = "font-size:30px;line-height:23px;transform:translate(" + (g.x + 31 + spread(g.x)) + "px," + g.y + "px)"; stage.appendChild(x); icons.push({ n: x, e: {} });
      x.addEventListener("click", function () { nav("projects"); });
    } else if (icons[2]) go(icons[2], function () { nav("projects"); });
    go(icons[0], function () { nav("case-" + ((i + C.cases.length - 1) % C.cases.length)); });
    go(icons[1], function () { nav("case-" + ((i + 1) % C.cases.length)); });
    // text always comes from the case data
    byText(/CASE STUDY/).forEach(function (nd) { nd.n.innerHTML = nd.e.k === "vtext" ? "<span>" + c.label.toUpperCase() + "</span>" : c.label.toUpperCase(); });
    byText(/CFDA x|^eie\.$/).forEach(function (nd) { nd.n.textContent = c.title; });
    byText(/JUNE/).forEach(function (nd) { nd.n.textContent = c.when.toUpperCase(); });
    byText(/^Connected|^Brought/).forEach(function (nd) { nd.n.innerHTML = c.body; wireLinks(nd.n); });
    var imgs = els(function (e) { return e.k === "img"; });
    if (mode === "d" && c.layout) {                 // desktop: photos placed as in the Figma frame, right edge on the margin
      imgs.forEach(function (nd) { nd.hidden = true; });
      // photos as large as the space allows: from one step right of the (landing-width) text column to the right margin, bottom on the 790 line
      var D = SYS.d, L0 = Math.min.apply(null, c.layout.map(function (it) { return it.x; })), T0 = Math.min.apply(null, c.layout.map(function (it) { return it.y; })),
        B0 = Math.max.apply(null, c.layout.map(function (it) { return it.y + it.h; })), RR = D.right, minX = D.bodyX + D.bodyW + D.m - RDX();
      var K = Math.min((RR - minX) / (RR - L0), (D.heroBot - D.menuTop) / (B0 - T0));
      c.layout.forEach(function (it) { addImg(Object.assign({}, it, { x: RR - (RR - it.x) * K, y: D.heroBot - (B0 - it.y) * K, w: it.w * K, h: it.h * K }), { ralign: 1 }); });
      // text column as wide as on the landing pages
      nodes.forEach(function (nd) { if (nd.e.k !== "text" || nd.hidden) return; var g = nd.e.f[0].g; if (Math.abs(g.x - 79) > 2 || g.y > 700) return;
        nd.e = Object.assign({}, nd.e, { f: nd.e.f.map(function (f) { return { o: f.o, g: Object.assign({}, f.g, { x: D.bodyX, w: D.bodyW }) }; }) });
        nd.wfix = D.bodyW; nd.n.style.width = D.bodyW + "px"; nd.n.style.whiteSpace = "normal"; });
    } else if (mode === "m" && c.mobile) {
      imgs.slice().sort(function (a, b) { return rectOf(a.e, a.e.f[0].g)[1] - rectOf(b.e, b.e.f[0].g)[1]; }).forEach(function (nd, k) {
        var it = c.mobile[k]; if (!it) { nd.hidden = true; return; } if (typeof it === "string") it = { src: it };
        var im = nd.n.firstChild; im.src = IMG + it.src; im.style.objectFit = it.contain ? "contain" : "cover";
        if (it.contain) {        // a wide card (Vogue article): slot takes the card's own proportions
          var w0 = rectOf(nd.e, nd.e.f[0].g); var wd = w0[2] - w0[0], ht = wd * 122 / 486;
          nd.e = Object.assign({}, nd.e, { f: nd.e.f.map(function (f) { var g = Object.assign({}, f.g); var top = g.c0 !== undefined ? g.c1 : g.cy - g.h / 2;
            g.c0 = w0[0]; g.c2 = w0[2]; g.c1 = top; g.c3 = top + ht; g.cx = (w0[0] + w0[2]) / 2; g.cy = top + ht / 2; g.w = wd; g.h = ht; return { g: g, o: f.o }; }) });
          nd.n.classList.add("clip");
        }
        if (it.href) go(nd, function () { window.open(it.href, "_blank", "noopener"); });
      });
    } else if (!((mode === "d" && i === 0) || (mode === "m" && i < 2))) {
      imgs.forEach(function (nd, k) { nd.n.firstChild.src = IMG + c.images[k % c.images.length]; nd.n.firstChild.style.objectFit = "cover"; });
    }
    reachCard();
    if (mode === "m") {
      els(function (e) { return e.k === "vtext"; }).forEach(function (nd) { nd.hidden = true; });
      var ttl = els(function (e) { return e.k === "text" && !/^(Connected|Brought|REACH|TO EXPLORE|INSTAGRAM|JCVD)/.test(e.txt) && e.f[0].g.y > 300; }).sort(function (a, b) { return a.e.f[0].g.y - b.e.f[0].g.y; })[0];
      if (ttl) {
        var h1 = ttl.n.offsetHeight || ttl.e.lh, tg = ttl.e.f[0].g;
        ttl.n.innerHTML = c.label.toUpperCase() + "<br>" + ttl.n.innerHTML + '<br><span class="cdate">' + c.when.toUpperCase() + "</span>";
        ttl.wfix = 215; ttl.n.style.whiteSpace = "normal";
        var under = nodes.filter(function (nd) { return nd !== ttl && rectOf(nd.e, nd.e.f[0].g)[1] > tg.y + 4; });
        requestAnimationFrame(function () {
          var d = Math.max(0, ttl.n.offsetHeight - h1) + 6; under.forEach(function (nd) { nd.push = d; });
          var sp = $("#spacer"); sp.style.height = (parseFloat(sp.style.height) + d * scale) + "px"; render();
        });
      }
    }
    // images arrive one by one
    els(function (e) { return e.k === "img"; }).forEach(function (nd, k) { nd.n.style.animation = "fin .6s " + (0.2 + k * 0.22) + "s both"; });
  }
  /* case studies: a sideways swipe anywhere on the page moves to the next / previous case (as the ‹ › arrows do) */
  (function () {
    var sx = null, sy = 0, st = 0;
    document.addEventListener("touchstart", function (e) { if (!/^case/.test(scName || "") || e.touches.length > 1) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (sx === null || !/^case/.test(scName || "")) return; var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy) || Date.now() - st > 800) return;
      var i = lastCase; nav("case-" + ((i + (dx < 0 ? 1 : -1) + C.cases.length) % C.cases.length));
    }, { passive: true });
  })();
  /* product page */
  function bindPdp(id) {
    var p = C.products[id];
    byText(/^the CARTA/).forEach(function (nd) { nd.n.innerHTML = mode === "d" ? "the <b>" + p.name + "</b> " + p.variant + "." : "the " + p.name; });
    if (mode === "m") byText(/^the CARTA/).forEach(function (nd) { var g = nd.e.f[0].g; nd.wfix = 300; nd.hx = g.w + 1 - 300; nd.n.style.textAlign = "right"; });
    byText(/^\$\d/).forEach(function (nd) { nd.n.textContent = "$" + p.price; });
    byText(/^in white LaVeg/).forEach(function (nd) { nd.n.textContent = p.desc; });
    byText(/^dimension/).forEach(function (nd) { nd.n.innerHTML = p.specs.slice(0, 2).join("<br>"); });
    byText(/^exterior/).forEach(function (nd) { nd.n.innerHTML = p.specs.slice(3, 5).join("<br>") || ""; });
    byText(/^one of one/).forEach(function (nd) { nd.n.textContent = p.specs[6] || ""; });
    byText(/ADD TO CART/).forEach(function (nd) { go(nd, function () { cartAdd(id); }); });
    els(function (e) { return e.k === "box" && /249,249,249/.test(e.col); }).forEach(function (nd) { go(nd, function () { cartAdd(id); }); });
    els(function (e) { return e.k === "text" && /SPECS|CARE|POLICIES/.test(e.txt) && !/dimension/.test(e.txt); }).forEach(function (nd) {
      linkLines(nd, { SPECS: "state:specs", CARE: "state:care", POLICIES: "policies" });
    });
    byText(/^PRODUCTS/).forEach(function (nd) { var cl = collOf(p); linkLines(nd, { PRODUCTS: "products", "001 PRIMAVERA 2026": cl.to }); var parts = nd.n.innerHTML.split("<br>"); if (parts[1]) { nd.n.innerHTML = parts[0] + "<br>" + parts[1].replace(/>[^<]*PRIMAVERA 2026</, ">" + cl.label + "<"); } $$("[data-to]", nd.n).forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); nav(a.dataset.to); }; }); markCurrent(nd.n); });
    byText(/reach out to inquire/).forEach(function (nd) { go(nd, function () { nav("contact"); }); });
    var big = els(function (e) { return e.k === "img" && e.f[0].g.w > 200; });
    var thumbs = els(function (e) { return e.k === "img" && e.f[0].g.w <= 200; });
    var imgs = p.images.map(function (s) { return IMG + s; });
    var main = big.filter(function (nd) { return nd.e.oid === 358 || nd.e.oid === 376 || nd.e.oid === 352; });
    var hero = main[main.length - 1] || big[big.length - 1];
    if (hero) { var hi = hero.n.firstChild; hi.src = imgs[0]; hi.style.objectFit = "cover"; big.forEach(function (nd) { if (nd !== hero && nd.e.oid !== 284 && nd.e.oid !== 26 && nd.e.oid !== 22) nd.hidden = true; }); }
    thumbs.forEach(function (nd, k) { var t = nd.n.firstChild; t.src = imgs[k % imgs.length]; t.style.objectFit = "cover"; go(nd, function () { if (hero) hero.n.firstChild.src = imgs[k % imgs.length]; }); });
    if (mode === "m" && hero) mobileSwipe(hero, imgs);
    if (p.collection.indexOf("partner:") === 0) {
      var pt = C.partners.filter(function (x) { return "partner:" + x.handle === p.collection; })[0];
      if (pt) { document.documentElement.style.setProperty("--pc", pt.color); document.body.classList.add("pborder"); }
    }
    if (p.soldOut) { byText(/ADD TO CART/).forEach(function (nd) { nd.hidden = true; }); els(function (e) { return e.k === "box" && e.f[0].g.w < 220 && e.f[0].g.h < 70; }).forEach(function (nd) { nd.hidden = true; }); }
    var cl = collOf(p); var cr = $("#crumb"); cr.textContent = cl.label; cr.onclick = function () { nav(cl.to); };
    accordion(p);
    if (mode === "m") byText(/^PRODUCTS/).forEach(function (nd) { nd.crumbM = true; });
  }
  function accordion(p) {
    var lab = els(function (e) { return e.k === "text" && /^SPECS\s*CARE\s*POLICIES$/.test((e.txt || "").trim()) && e.f.some(function (f) { return f.o > 0.5; }); })[0];
    if (!lab) return;
    nodes.forEach(function (nd) {                 // Figma's opened-state frames are replaced by the accordion
      nd.st = {};
      if (nd.e.f.every(function (f) { return f.o < 0.5; })) nd.hidden = true;
    });
    var specs = p.specs.map(function (l) { return l || "&nbsp;"; }).join("<br>");
    lab.n.innerHTML = '<div class="acc"><a class="go" data-acc="0">SPECS</a><div class="accb"><div><p>' + specs + '</p></div></div><a class="go" data-acc="1">CARE</a><div class="accb"><div><p>' + p.care + '</p></div></div><a class="go" data-to="policies">POLICIES</a></div>';
    lab.wfix = mode === "d" ? 330 : 300; lab.n.style.whiteSpace = "normal";
    var lg = lab.e.f[0].g, top0 = lg.y, x0 = lg.x - 10, x1 = lg.x + lab.wfix + 10;
    var below = nodes.filter(function (nd) { if (nd === lab) return false; var r = rectOf(nd.e, nd.e.f[0].g); return r[1] > top0 + 4 && r[2] > x0 && r[0] < x1; });
    var bodies = $$(".accb", lab.n), h0 = null;
    $$("[data-acc]", lab.n).forEach(function (a) {
      a.addEventListener("click", function (ev) {
        ev.stopPropagation(); var i = +a.dataset.acc, open = !bodies[i].classList.contains("open");
        bodies.forEach(function (b, k) { b.classList.toggle("open", k === i && open); });
        if (open) setTimeout(function () {         // bring the opened text into view
          var b = lab.n.getBoundingClientRect().bottom, lim = window.innerHeight - (mode === "d" ? 100 : 40);
          if (b > lim) window.scrollBy({ top: b - lim, behavior: "smooth" });
        }, 600);
      });
    });
    $("[data-to]", lab.n).addEventListener("click", function (ev) { ev.stopPropagation(); nav("policies"); });
    var base = null;
    var ro = new ResizeObserver(function () {
      if (!document.body.contains(lab.n)) { ro.disconnect(); return; }
      var h = lab.n.offsetHeight; if (h0 === null) { h0 = h; base = parseFloat($("#spacer").style.height); } var push = Math.max(0, h - h0);
      below.forEach(function (nd) { nd.push = push; });
      $("#spacer").style.height = (base + push * scale) + "px"; render();
    });
    ro.observe(lab.n);
  }
  /* product page: Care opens under the CARE label (desktop Figma only drew Specs) */
  function careState(p) {
    if (mode === "m") {
      els(function (e) { return e.st && e.st.care && e.st.care.o === 1 && e.f[0].o === 0 && /LaVeg/.test(e.txt || ""); }).forEach(function (nd) { nd.n.textContent = p.care; });
      return;
    }
    var lab = byText(/^SPECS$/)[0], dim = byText(/^dimension/)[0], ext = byText(/^exterior/)[0], one = byText(/^one of one/)[0], cp = byText(/^CARE\s*POLICIES$/)[0];
    if (!lab || !dim || !cp) return;
    var specsHtml = { lab: lab.n.innerHTML, dim: dim.n.innerHTML, cp: cp.n.innerHTML };
    nodes.forEach(function (nd) { nd.st = Object.assign({}, nd.e.st); if (nd.e.st.specs) nd.st.care = nd.e.st.specs; });
    var lh = lab.e.lh, ls = lab.e.st.specs.g, ds = dim.e.st.specs.g, cs = cp.e.st.specs.g, os = one ? one.e.st.specs.g : ds;
    var gap = cs.y - (os.y + (one ? one.e.f[0].g.h || lh : lh));
    stateHook = function (name) {
      var care = name === "care";
      lab.n.innerHTML = care ? "SPECS<br>CARE" : specsHtml.lab;
      dim.n.innerHTML = care ? p.care : specsHtml.dim;
      cp.n.innerHTML = care ? "POLICIES" : specsHtml.cp;
      [lab, cp].forEach(function (nd) { $$("[data-to]", nd.n).forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); nav(a.dataset.to); }; }); });
      if (care) {
        var cy = ds.y + lh, ch = dim.n.offsetHeight || lh * 2;
        dim.st.care = { g: Object.assign({}, ds, { y: cy }), o: 1 };
        cp.st.care = { g: Object.assign({}, cs, { y: cy + ch + gap }), o: 1 };
        [ext, one].forEach(function (nd) { if (nd) nd.st.care = { g: nd.e.st.specs.g, o: 0 }; });
        lab.st.care = { g: ls, o: 1 };
        cp.n.innerHTML = '<a class="go" data-to="policies">POLICIES</a>';
        $$("[data-to]", cp.n).forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); nav(a.dataset.to); }; });
        lab.n.innerHTML = '<a class="go" data-to="state:specs">SPECS</a><br><a class="go" data-to="state:care">CARE</a>';
        $$("[data-to]", lab.n).forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); nav(a.dataset.to); }; });
      }
    };
  }
  /* phone: swipe sideways through the case studies */
  function caseStrip() {
    if (mode !== "m") return;
    var v1 = byText(/CASE STUDY 1/)[0], v2 = byText(/CASE STUDY 2/)[0];
    var ims = byOid(44).sort(function (a, b) { return a.e.f[0].g.cx - b.e.f[0].g.cx; });
    var title = byText(/^CFDA/)[0], cap = byText(/^Connecting top/)[0];
    if (!v1 || !ims[0]) return;
    var STEP = 285, IW = 207, IH = 385;
    [v2, ims[1], title].concat(byOid(86)).forEach(function (nd) { if (nd) nd.hidden = true; });
    // the slot: label | photo, text under the photo, all starting on the photo's top line
    var T = topOf(ims[0]), dyS = ims[0].dy || 0;
    setGeo(ims[0], 97, T, IW, IH); ims[0].dy = dyS;
    v1.e.vtop = 1; v1.n.classList.add("vtop"); setGeo(v1, 73, T, 14, IH); v1.dy = dyS; v1.n.style.fontSize = mode === "m" ? "15px" : "13px";
    if (cap) { cap.e = Object.assign({}, cap.e, { s: 13, lh: 19.5, wrap: 1, align: "justify" }); setGeo(cap, 97, T + IH + 16, IW); cap.dy = dyS;
      cap.n.style.fontSize = mode === "m" ? "15px" : "13px"; cap.n.style.lineHeight = mode === "m" ? "22px" : "19.5px"; cap.n.style.whiteSpace = "normal"; cap.n.classList.add("j"); cap.wfix = IW; }
    var base = [v1, ims[0], cap].filter(Boolean), group = base.slice(), c0 = C.cases[0];
    ims[0].n.firstChild.src = IMG + c0.cover; ims[0].n.firstChild.style.objectFit = "cover";
    if (cap) cap.n.textContent = c0.short;
    // reach-out button and footer follow the slot at the standard gaps
    var capB = cap ? T + IH + 16 + cap.n.offsetHeight : T + IH, M2 = SYS.m;
    var boxes = els(function (e) { return e.k === "box"; }).filter(function (nd) { return topOf(nd) > T + 100; });
    boxes.forEach(function (nd) { if (!/249,248,246/.test(nd.e.col)) nd.hidden = true; else { setGeo(nd, 90, capB + 96, 222, 56); nd.dy = dyS; nd.n.classList.add("paper"); nd.n.style.background = ""; } });
    byText(/REACH OUT NOW|TO EXPLORE A CUSTOM/).forEach(function (nd) { var k = /REACH/.test(nd.e.txt) ? 0 : 1; setGeo(nd, 90, capB + 96 + 10 + k * 18, 222); nd.dy = dyS; nd.wfix = 222; nd.n.style.textAlign = "center"; });
    var rb = boxes.filter(function (nd) { return !nd.hidden; })[0], rt = byText(/^REACH OUT NOW/)[0], DY = 56 + M2.m, ey = capB + 96 + DY;
    function cloneDown(nd, txt) {   // second card: a copy of the reach-out card, one small step under it
      var e2 = JSON.parse(JSON.stringify(nd.e)); e2.key += ":expl"; e2.f.forEach(function (f) { f.g.y += DY; });
      var n = build(e2); stage.appendChild(n); var c = { e: e2, n: n, dy: nd.dy || 0, push: nd.push || 0, anchor: null, wfix: nd.wfix }; nodes.push(c);
      if (nd.n.classList.contains("paper")) { n.classList.add("paper"); n.style.background = ""; }
      if (txt) { n.textContent = txt; n.style.width = nd.n.style.width; n.style.textAlign = "center"; e2.f.forEach(function (f) { f.g.y += 9; }); }
      go(c, function () { nav("products"); }); return c;
    }
    if (rb) cloneDown(rb); if (rt) cloneDown(rt, "EXPLORE PRODUCTS");
    if (rb) go(rb, function () { nav("contact"); });   // the whole card is the button
    var fl = els(function (e) { return e.k === "flogo"; })[0]; if (fl) { setGeo(fl, 154, ey + 56 + M2.l, 94, 30.13); fl.dy = dyS; }
    for (var i = 1; i < C.cases.length; i++) (function (i) {
      var c = C.cases[i];
      base.forEach(function (nd) {
        var e2 = JSON.parse(JSON.stringify(nd.e));
        e2.f.forEach(function (f) { var g = f.g; if (g.cx !== undefined) { g.cx += STEP * i; if (g.c0 !== undefined) { g.c0 += STEP * i; g.c2 += STEP * i; } } else g.x += STEP * i; });
        var n = build(e2); stage.appendChild(n); var c2 = { e: e2, n: n, anchor: null, dy: nd.dy || 0, push: nd.push || 0 }; nodes.push(c2); group.push(c2);
        if (e2.k === "vtext") n.innerHTML = "<span>" + c.label.toUpperCase() + "</span>";
        else if (e2.k === "img") { n.firstChild.src = IMG + c.cover; n.firstChild.style.objectFit = "cover"; }
        else { n.textContent = c.short; n.style.fontSize = mode === "m" ? "15px" : "13px"; n.style.lineHeight = mode === "m" ? "22px" : "19.5px"; }
        go(c2, function () { nav("case-" + i); });
      });
    })(i);
    var idx = 0, hx = 0;
    var set = function (j, anim) {
      idx = Math.max(0, Math.min(C.cases.length - 1, j)); var from = hx, to = -idx * STEP, t0 = performance.now();
      if (!anim) { hx = to; group.forEach(function (nd) { nd.hx = hx; }); render(); return; }
      (function step(now) { var q = Math.min(1, (now - t0) / 420), e = 1 - Math.pow(1 - q, 3); hx = from + (to - from) * e; group.forEach(function (nd) { nd.hx = hx; }); render(); if (q < 1) requestAnimationFrame(step); })(t0);
    };
    stripCtl = { set: set, band: function () { var r = ims[0].n.getBoundingClientRect(); return [r.top - 60, r.bottom + 140]; }, idx: function () { return idx; } };
    stripCtl.nav = { prev: function () { set(idx - 1, true); }, next: function () { set(idx + 1, true); } };
  }
  var sx0 = null, sy0 = null;
  stage.addEventListener("touchstart", function (e) { if (!stripCtl) return; var t = e.touches[0], b = stripCtl.band(); sx0 = t.clientY >= b[0] && t.clientY <= b[1] ? t.clientX : null; sy0 = t.clientY; }, { passive: true });
  stage.addEventListener("touchend", function (e) { if (!stripCtl || sx0 === null) return; var t = e.changedTouches[0], dx = t.clientX - sx0, dy = t.clientY - sy0; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) stripCtl.set(stripCtl.idx() + (dx < 0 ? 1 : -1), true); sx0 = null; });
  function toCases(i) {
    if (mode === "d") { window.scrollTo(0, cum[cum.length - 1] * scale); render(); return; }
    var im = byOid(44)[0]; if (!im) return;
    window.scrollTo(0, Math.max(0, (rectOf(im.e, im.e.f[0].g)[1] - 150) * scale)); render();
    if (stripCtl) stripCtl.set(i, false);
  }
  function collOf(p) {
    if (p.collection.indexOf("partner:") === 0) { var pt = C.partners.filter(function (x) { return "partner:" + x.handle === p.collection; })[0]; return { label: pt.label, to: "p-" + pt.handle }; }
    var c = C.collections.filter(function (x) { return x.handle === p.collection; })[0]; return { label: c.label, to: "c-" + c.handle };
  }
  function mobileSwipe(hero, imgs) {
    var i = 0, im = hero.n.firstChild, x0 = null;
    var dots = document.createElement("div"); dots.style.cssText = "position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:5px;filter:drop-shadow(0 0 2px rgba(255,255,255,.8))";
    dots.innerHTML = imgs.slice(0, 3).map(function (s, k) { return '<i style="width:4px;height:4px;border-radius:50%;background:#111;opacity:' + (k ? .3 : 1) + '"></i>'; }).join("");
    hero.n.appendChild(dots);
    var dotOf = function (n) { return imgs.length <= 3 ? n : n === 0 ? 0 : n === imgs.length - 1 ? 2 : 1; };
    var set = function (n) { i = (n + imgs.length) % imgs.length; im.src = imgs[i]; $$("i", dots).forEach(function (d, k) { d.style.opacity = k === dotOf(i) ? 1 : .3; }); };
    hero.n.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    hero.n.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 30) set(i + (dx < 0 ? 1 : -1)); x0 = null; });
    hero.n.addEventListener("click", function () { set(i + 1); });
  }

  /* ---------------- chrome: logo tiles, menu, cart, footer ---------------- */
  var tilesBox = $("#tiles");
  tilesBox.setAttribute("role", "button"); tilesBox.tabIndex = 0; tilesBox.setAttribute("aria-label", "JCVD: menu and home");
  tilesBox.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); var t = $(".tile", tilesBox); if (t) t.click(); } });
  KEYS.forEach(function (k) {
    var w = document.createElement("span"); w.className = "tile"; w.dataset.k = k;
    w.style.width = TILES[k].w + "px"; w.style.height = TILES[k].h + "px";
    w.innerHTML = '<img src="assets/logo/' + k + '.webp" alt=""><img class="s" src="assets/logo/' + k + '-s.webp" alt="">';
    w.addEventListener("click", function () { if (mode === "m" && current !== "home" && !document.body.classList.contains("menu-open")) { document.body.classList.add("menu-open"); onScrollChrome(); } else nav("home"); });
    tilesBox.appendChild(w);
  });
  function logoPose(home, animate) {
    var c = CH[mode], p = {};
    if (home) {
      var hdx = spread(711), hs = c.hero.s, hox = c.hero.ox, hoy = c.hero.oy;
      if (mode === "m") {     // phone: logo, sentence and menu always fit one screen; sentence sits 2/3 of the way from logo to menu
        var topMin = 52, menuTop = c.homeMenu.base + HOMEDY - 16, sentH = 40;
        var avail = menuTop - topMin, H0 = 949 * hs, logoH = Math.max(160, Math.min(H0, (avail - sentH) * 0.74));
        var g = (avail - sentH - logoH) / 3;
        var cxl = hox + (REF.x + 271.5) * hs; hs = hs * logoH / H0; hox = cxl - (REF.x + 271.5) * hs;
        hoy = topMin - REF.y * hs; HOME_SENT = topMin + logoH + 2 * g;
      }
      KEYS.forEach(function (k) { p[k] = { x: hdx + hox + (REF.x + TILES[k].vx) * hs, y: hoy + (REF.y + TILES[k].vy) * hs, s: hs }; });
    }
    else {
      var total = KEYS.reduce(function (a, k) { return a + TILES[k].w - 2 * M; }, 0) + 3 * c.tileGap;
      var s = c.hdrLogo.w / total, x = c.hdrLogo.x - M * s;
      KEYS.forEach(function (k) { p[k] = { x: x, y: c.hdrLogo.y + ST() - M * s + (333 - TILES[k].h) * s, s: s }; x += (TILES[k].w - 2 * M + c.tileGap) * s; });
    }
    $$(".tile", tilesBox).forEach(function (t, i) {
      var q = p[t.dataset.k];
      t.style.transition = animate ? "" : "none";
      t.style.transitionDelay = animate ? ((home ? 3 - i : i) * 70) + "ms" : "0ms";
      t.style.transform = "translate(" + q.x + "px," + q.y + "px) scale(" + q.s + ")";
      if (!animate) { void t.offsetWidth; t.style.transition = ""; }
    });
    tilesBox.classList.toggle("small", !home);
  }
  var menuLinks = $$("#menu a");
  function menuPose(home, active) {
    var c = CH[mode];
    menuLinks.forEach(function (a, i) {
      var size, x, base;
      if (home) { size = c.homeMenu.size; x = mode === "d" ? c.homeMenu.x : c.homeMenu.xs[i]; base = mode === "d" ? c.homeMenu.base[i] : c.homeMenu.base + HOMEDY; }
      else { size = c.menu.size; x = c.menu.x; base = c.menu.base[i] + ST() + (mode === "d" && document.body.classList.contains("partner") ? 22 : 0); }
      var lh = size * 1.3, top = base - (lh / 2 + 0.375 * size);
      a.style.fontSize = size + "px"; a.style.lineHeight = lh + "px";
      a._pose = "translate(" + x + "px," + top + "px)"; a._hid = undefined; a.style.transitionDelay = "0ms";
      if (mode === "m" && !home && !document.body.classList.contains("menu-open")) {
        a._hid = true; a.style.transitionDelay = (3 - i) * 45 + "ms";
        a.style.transform = "translate(" + (c.hdrLogo.x + 4) + "px," + (c.hdrLogo.y + ST() + 4) + "px) scale(.28)";
        a.style.opacity = 0; a.style.pointerEvents = "none";
      } else a.style.transform = a._pose;
      a.classList.toggle("grey", !home && mode === "d" && a.dataset.k !== active);
    });
    var cr = $("#crumb"); if (mode === "d") { cr.style.transform = "translate(" + c.crumb.x + "px," + (c.crumb.base - (13 * 1.3 / 2 + 0.375 * 13)) + "px)"; cr.style.lineHeight = 13 * 1.3 + "px"; }
    var cb = $("#cartbtn"); cb.style.transform = "translate(" + (mode === "d" ? 1362 + spread(1104.5) - c.cart.w : c.cart.x + EX) + "px," + (c.cart.y + ST()) + "px)"; cb.style.width = c.cart.w + "px"; cb.style.height = c.cart.h + "px";
    var ft = $("#footer");
    if (mode === "d") { ft.style.display = "flex"; ft.style.transform = "translate(" + (1362 + RDX() - (ft.offsetWidth || 80)) + "px," + (c.footer.base + FB - 12) + "px)"; }   // same spot on every page
    else ft.style.display = "none";
    var HRX = 1362 + spread(1104.5);     // right edge of the landing-page hero photo
    var pt = $("#partnertag"); pt.style.transform = "translate(" + c.partnertag.x + "px," + (c.partnertag.y + ST()) + "px)"; pt.style.fontSize = c.partnertag.size + "px"; pt.style.setProperty("--ix", c.partnertag.ix + "px"); pt.style.setProperty("--iy", c.partnertag.iy + "px");
    var mlh = c.menu.size * 1.3, mtop = c.menu.base[0] + ST() - (mlh / 2 + 0.375 * c.menu.size), mpad = 14;
    var mp = $("#menupanel"); mp.style.transform = "translate(" + (c.menu.x - mpad) + "px," + (mtop - mpad) + "px)"; mp.style.width = "130px"; mp.style.height = (c.menu.base[3] - c.menu.base[0] + mlh + 2 * mpad) + "px";
  }
  var veilKey = null;
  function onScrollChrome(ps, fromScroll) {
    var y = window.scrollY;
    if (mode === "m" && stripCtl && stripCtl.nav) { var b = stripCtl.band(), on = b[0] + 60 < window.innerHeight * 0.55 && b[1] - 140 > 120;
      if (on !== !!cnav._on) { cnav._on = on; caseNav(on ? stripCtl.nav : null); } }
    document.body.classList.toggle("collapsed", y > 30);
    // mobile: the Figma frames only show the menu list at the top of About, Projects and Products;
    // everywhere else it stays folded into the logo until the logo is tapped.
    var topMenu = false;   // phone: the menu lives in the logo on every page except Home
    if (y < 10 && topMenu) document.body.classList.remove("menu-open");
    var open = document.body.classList.contains("menu-open");
    var hideMenu = mode === "m" && scName !== "home" && !open && (y > 30 || !topMenu);
    menuLinks.forEach(function (a, i) {
      var hid = !!hideMenu; if (a._hid === hid) return; a._hid = hid;
      if (mode === "m" && scName !== "home") {
        var c = CH.m;
        a.style.transitionDelay = (hid ? 3 - i : i) * 45 + "ms";
        a.style.transform = hid ? "translate(" + (c.hdrLogo.x + 4) + "px," + (c.hdrLogo.y + ST() + 4) + "px) scale(.28)" : a._pose;
      }
      a.style.opacity = hid ? 0 : 1; a.style.pointerEvents = hid ? "none" : "";
    });
    var key = String(hideMenu) + open;
    if (!fromScroll || key !== veilKey) { veilKey = key; veils(hideMenu); clearTimeout(onScrollChrome.t); onScrollChrome.t = setTimeout(function () { veils(hideMenu); }, 900); }   // re-measure once the menu has settled
  }
  /* stone veils over the stage: text scrolls under the menu / header / footer and disappears */
  var vT = $("#veilTop"), vC = $("#veilCol"), vB = $("#veilBot");
  function setV(v, on, vars) { v.classList.toggle("on", on); if (on) for (var k in vars) v.style.setProperty("--" + k, vars[k] + "px"); }
  function veils(hideMenu) {
    var s = scale, home = scName === "home";
    if (home) { [vT, vC, vB].forEach(function (v) { v.classList.remove("on"); }); return; }
    // mobile: full-width band under the logo + cart
    setV(vT, mode === "m", { a: (60 + ST()) * s, b: (82 + ST()) * s });
    // menu column (logo + menu + breadcrumb), fading out below the last menu item
    var menuOn = mode === "d" || !hideMenu, bot = 0, right = 0;
    if (menuOn) {
      menuLinks.concat($("#crumb").style.display === "block" ? [$("#crumb")] : []).forEach(function (a) { var r = a.getBoundingClientRect(); bot = Math.max(bot, r.bottom); right = Math.max(right, r.right); });
      if (document.body.classList.contains("partner")) right = Math.max(right, $("#partnertag").getBoundingClientRect().right);
    }
    var cR = mode === "d" ? Math.max(right + 26 * s, 344 * s) : right + 26 * s;   // desktop: covers the whole 260 body column
    setV(vC, menuOn, { a: bot + 12 * s, b: bot + (mode === "d" ? 42 : 46) * s, c: cR, d: cR + (mode === "d" ? 84 : 34) * s });
    // desktop: footer band — nothing rests below 826 in the frame
    setV(vB, mode === "d", { a: (800 + FB) * s, b: (856 + FB) * s, c: 520 * s, d: 600 * s });   // footer fade covers the text column, not the photos
  }
  $("#menu").addEventListener("click", function () { document.body.classList.remove("menu-open"); });
  document.addEventListener("click", function (e) {   // phone dropdown: a tap anywhere outside the menu or logo closes it (and does nothing else)
    if (!document.body.classList.contains("menu-open")) return;
    if (e.target.closest && e.target.closest("#menu, .tile")) return;
    document.body.classList.remove("menu-open"); onScrollChrome(); e.preventDefault(); e.stopPropagation();
  }, true);
  $("#footer").innerHTML = '<span>JCVD, LLC 2026</span>';

  /* ---------------- cart ---------------- */
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem("jcvd-cart") || "[]"); } catch (e) { cart = []; }
  cart = cart.filter(function (x) { return C.products[x.id] && !C.products[x.id].soldOut; });   // drop items from older versions of the site
  function collLabel(p) { var c = C.collections.filter(function (x) { return x.handle === p.collection; })[0]; return c ? c.label.replace(/ 26$/, " 2026") : (p.variant || ""); }
  function saveCart() { try { localStorage.setItem("jcvd-cart", JSON.stringify(cart)); } catch (e) {} drawCart(); }
  function cartAdd(id, opt) { opt = opt || ""; var it = cart.filter(function (x) { return x.id === id && (x.opt || "") === opt; })[0]; if (it) it.q++; else cart.push({ id: id, q: 1, opt: opt }); saveCart(); document.body.classList.add("cart-open"); }
  function drawCart() {
    var n = cart.reduce(function (a, x) { return a + x.q; }, 0), tot = 0;
    $("#cartbtn .n").textContent = n ? n : "";
    $("#cart .items").innerHTML = cart.length ? cart.map(function (x, i) { var p = C.products[x.id]; tot += p.price * x.q;
      return '<div class="item"><img src="' + IMG + ((x.opt && p.options && p.options.images && p.options.images[x.opt]) || p.images)[0] + '" alt=""><div><b>' + pTitle(p) + (x.opt ? " (" + x.opt + ")" : "") + "</b><br>" + collLabel(p) + "<br>$" + p.price + " × " + x.q + '</div><button type="button" data-rm="' + i + '"><u>remove</u></button></div>'; }).join("") : "<p>Your cart is empty.</p>";
    $("#cart .tot b").textContent = "$" + tot;
    $$("[data-rm]").forEach(function (b) { b.onclick = function () { cart.splice(+b.dataset.rm, 1); saveCart(); }; });
  }
  $("#cartbtn").onclick = function () { document.body.classList.add("cart-open"); };
  $("#scrim").onclick = $("#cart .close").onclick = function () { document.body.classList.remove("cart-open"); };
  $("#cart .checkout").onclick = function () {   // hand the cart to Shopify checkout (cart permalink: /cart/variant:qty,...)
    var S = C.shop || {}, V = S.variants || {}, missing = false;
    var lines = cart.map(function (x) { var v = V[x.id]; if (v && typeof v === "object") v = v[x.opt]; if (!v) missing = true; return v + ":" + x.q; });
    var n = $("#cart .note");
    if (!cart.length) { n.innerHTML = "Your cart is empty."; return; }
    if (missing || !S.domain) { n.innerHTML = 'Something in your cart can’t be checked out online yet. Message me on <a href="' + C.links.whatsapp + '" target="_blank" rel="noopener"><u>WhatsApp</u></a> or <a href="mailto:' + C.links.email + '"><u>email</u></a> with what is in your cart.'; return; }
    window.location.href = "https://" + S.domain + "/cart/" + lines.join(",");
  };
  (function () {   // cart: the essentials before checkout
    var sp = $("#cart footer > span"); if (!sp) return;
    sp.innerHTML = 'U.S. shipping: free on orders of $150+, otherwise $10. Express $30.<br>All sales are final. Outside the U.S.? <a href="' + C.links.whatsapp + '" target="_blank" rel="noopener"><u>Message me for a quote</u></a>.<br>Sales tax is calculated at checkout. <button type="button" class="pol"><u>Policies</u></button>';
  })();
  $("#cart .pol").onclick = function () { nav.fromCart = true; document.body.classList.remove("cart-open"); nav("policies"); };

  /* ---------------- router ---------------- */
  var SHOP_LIVE = true;        // collections and product pages are open (checkout itself waits for Shopify)
  var PARTNERS_LIVE = true;    // partner pages use the collection template
  function parse(h) {
    h = h || "home";
    if (!SHOP_LIVE && (h === "collections" || h === "partners" || /^(c|p|product)-/.test(h))) return { scene: "e404", soon: true, nav: "products" };
    if (!PARTNERS_LIVE && (h === "partners" || /^p-/.test(h) || /^product-archive/.test(h))) return { scene: "e404", soon: true, nav: "products" };
    if (h === "home") return { scene: "home" };
    if (h === "about" || h === "contact" || h === "policies" || h === "projects" || h === "products") return { scene: h, shop: SHOP_LIVE && h === "products" };
    if (h === "collections") return { scene: "products", shop: true, scrollEnd: true };
    var m;
    if ((m = /^case-(\d)$/.exec(h))) { var i = +m[1]; return { scene: mode === "m" && i === 1 ? "case2" : "case", i: i, nav: "projects" }; }
    if ((m = /^c-(.+)$/.exec(h)) && C.collections.some(function (c) { return c.handle === m[1]; })) return { scene: "collection", collection: m[1], shop: true, nav: "products" };
    if (h === "partners") return { scene: "partners", shop: true, nav: "products" };
    if ((m = /^p-(.+)$/.exec(h)) && C.collections.some(function (c) { return c.handle === m[1] && c.partner; })) return { scene: "collection", collection: m[1], shop: true, nav: "products", partnerOn: true };
    if ((m = /^product-(.+)$/.exec(h)) && C.products[m[1]]) return { scene: C.products[m[1]].soldOut ? "pdp_sold" : "pdp", product: m[1], shop: true, nav: "products", pdp: true };
    return { scene: "e404" };
  }
  function go_(animate) {
    var h = here_(), r = parse(h), prev = current;
    var back = prev === "policies" && RET && h === RET.to ? RET : null; if (prev === "policies" && r.scene !== "policies") RET = null;
    var restore = function () { if (!back) return; window.scrollTo(0, back.y); render(); if (back.cart) document.body.classList.add("cart-open"); };
    if (r.scene === "projects" && /^case/.test(current || "")) { r.toCases = true; r.caseIdx = lastCase; }   // closing a case study lands back on the case studies
    var wasHome = current === "home", isHome = r.scene === "home";
    document.body.className = [isHome ? "home" : "", r.shop ? "shop" : "", r.partnerOn ? "partner" : "", r.pdp ? "pdp" : "", mode === "m" ? "is-m" : ""].join(" ");
    var active = r.nav || r.scene;
    menuPose(isHome, active);
    $("#crumb").style.display = r.pdp && mode === "d" ? "block" : "none";
    var flying = animate && wasHome !== isHome;
    logoPose(isHome, animate);
    clearInterval(carTimer);
    if (animate) {
      stage.classList.add("out");
      clearTimeout(go_.t); go_.t = setTimeout(function () { mount(r.scene, r); restore(); stage.classList.remove("out"); }, flying ? 520 : 260);   // a newer click always wins
    } else { clearTimeout(go_.t); mount(r.scene, r); restore(); }
    current = r.scene;
    var TT = { home: "", about: "About", projects: "Projects", products: "Products", contact: "Contact", policies: "Policies", partners: "Partner products" };
    var colT = r.collection && C.collections.filter(function (c) { return c.handle === r.collection; })[0];
    var t = r.soon ? "Shop coming soon" : r.product && C.products[r.product] ? pTitle(C.products[r.product]) : colT ? colT.label : r.scene === "case" || r.scene === "case2" ? C.cases[r.i] && C.cases[r.i].title : TT[r.scene] !== undefined ? TT[r.scene] : r.scene === "e404" ? "Page not found" : "";
    document.title = t ? t + " · JCVD" : "JCVD · design natural";
    var h1 = $("#pageh1"); if (!h1) { h1 = document.createElement("h1"); h1.id = "pageh1"; h1.className = "sr"; document.body.insertBefore(h1, document.body.firstChild); }
    h1.textContent = t || "JCVD is a design studio and showroom connecting Brazil with the world.";
    setTimeout(render, 950);   // re-measure the veils once the menu has settled
  }
  window.addEventListener("hashchange", function () { if (!PATHS) go_(true); });
  window.addEventListener("popstate", function () { if (PATHS) go_(true); });
  if (PATHS) $$("#menu a").forEach(function (a) { var k = a.getAttribute("href").replace(/^#/, ""); a.setAttribute("href", "/" + k);
    a.addEventListener("click", function (ev) { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); nav(k); }); });
  /* back / forward with a two-finger sideways swipe (the preview frame swallows the browser's own gesture),
     plus the Backspace key outside form fields */
  (function () {
    var acc = 0, lastT = 0, fired = false, hint = document.createElement("div");
    hint.id = "swipehint"; document.body.appendChild(hint);
    function show(v) {
      var p = Math.min(1, Math.abs(v) / 140); hint.style.opacity = p * 0.9;
      hint.className = v > 0 ? "fwd" : "back"; hint.style.setProperty("--p", p);
    }
    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5) return;
      if (e.target.closest && e.target.closest(".marq")) return;           // the logo strip uses sideways swipes itself
      if (stripCtl) { var b = stripCtl.band(); if (e.clientY >= b[0] && e.clientY <= b[1]) return; }
      var now = performance.now(); if (now - lastT > 260) { acc = 0; fired = false; } lastT = now;
      if (fired) return;
      acc += e.deltaX; show(acc);
      if (Math.abs(acc) > 140) {
        fired = true; hint.style.opacity = 0;
        var cm = /^case-(\d)$/.exec(here_());
        if (cm && mode === "d") nav("case-" + ((+cm[1] + (acc < 0 ? -1 : 1) + C.cases.length) % C.cases.length));
        else if (window.top !== window.self) { if (acc < 0) history.back(); else history.forward(); }
      }
      clearTimeout(show.t); show.t = setTimeout(function () { hint.style.opacity = 0; }, 280);
    }, { passive: true });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { document.body.classList.remove("cart-open", "menu-open"); return; }
      if (e.key !== "Backspace" || e.metaKey || e.ctrlKey || window.top === window.self) return;
      var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault(); history.back();
    });
  })();
  var rt;
  function onResize() { clearTimeout(rt); rt = setTimeout(function () { if (zoomed()) return;   // pinch-zoom is the visitor magnifying: leave the layout locked
    var m0 = mode; layout(); if (m0 !== mode) go_(false); else {
    menuPose(current === "home", (parse(here_()).nav || current)); logoPose(current === "home", false);
    if (current === "home" && mode === "m") { window.scrollTo(0, 0); nodes.forEach(function (nd) { nd.dy = HOME_SENT !== null && nd.e.k === "text" ? HOME_SENT - nd.e.f[0].g.y : HOMEDY; }); }
    render(); } }, 120); }
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);   // (no work on visualViewport scroll: it fires on every iOS scroll frame)
  setTimeout(onResize, 600); setTimeout(onResize, 1500);   // in-app browsers settle their toolbars after load
  layout(); drawCart(); go_(false);
  /* first load of Home: background, then J, C, V, D, then the sentence, then the menu, each after the previous has loaded */
  (function intro() {
    var boot = function () { document.documentElement.classList.remove("boot"); };
    if (current !== "home") { boot(); return; }
    var b = document.body, tiles = $$(".tile", tilesBox);
    b.classList.add("intro"); requestAnimationFrame(boot);   // nothing of the logo shows before its intro starts
    var wait = function (src) { return new Promise(function (r) { var i = new Image(); i.onload = i.onerror = function () { r(); }; i.src = src; if (i.complete) r(); }); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var BEAT = 400;   // one steady beat between every element
    var chain = wait("assets/img/stone.jpg").then(function () { $("#ground").style.opacity = 1; return sleep(BEAT + 200); });
    // each letter arrives as just its letter shape (the flat logo), drifting up into place on the beat; then the carved tiles settle in around them
    tiles.forEach(function (t) { var lm = new Image(); lm.className = "lm"; lm.alt = ""; lm.src = $("img", t).src;
      lm.style.webkitMaskImage = lm.style.maskImage = "url(assets/logo/" + t.dataset.k + "-m.png)"; t.appendChild(lm); });
    tiles.forEach(function (t) { chain = chain.then(function () { return Promise.all([wait($("img", t).src), wait("assets/logo/" + t.dataset.k + "-m.png")]); }).then(function () { t.classList.add("in"); return sleep(BEAT); }); });
    chain = chain.then(function () { return sleep(BEAT * 0.4); }).then(function () { b.classList.add("intro-full"); return sleep(BEAT * 1.2); });
    chain.then(function () { stage.classList.add("in"); return sleep(BEAT * 1.1); })
      .then(function () { $("#menu").classList.add("in"); return sleep(1000); })
      .then(function () { b.classList.remove("intro", "intro-full"); $("#ground").style.opacity = ""; $$(".tile .lm", tilesBox).forEach(function (n) { n.remove(); }); });
  })();
})();
