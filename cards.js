/* Card corners: every card and callout button gets one curved corner with the exact slope of the JCVD logo's curve
   (a cubic from a vertical start to a horizontal end, handles 0.42·h down and 0.72·cw across, cw = 0.84·h),
   sized to the card. The other corners keep a small 4px round. A card sitting right under another card has its
   curve at the top right instead (flipped), so it lines up under the curve above. */
(function () {
  var SEL = ".atc.atc2, #cart .checkout, .el.paper.go, #menupanel, .dropmenu, .el.catbox";
  var r = 4;
  function n(v) { return Math.round(v * 100) / 100; }
  function pathFor(W, H, flip) {
    var h = Math.min(H * 0.55, 56), cw = 0.84 * h;
    if (!flip) return "M" + r + " 0H" + n(W - r) + "Q" + W + " 0 " + W + " " + r + "V" + n(H - h) +
      "C" + W + " " + n(H - h + 0.42 * h) + " " + n(W - 0.28 * cw) + " " + H + " " + n(W - cw) + " " + H +
      "H" + r + "Q0 " + H + " 0 " + n(H - r) + "V" + r + "Q0 0 " + r + " 0Z";
    return "M" + r + " 0H" + n(W - cw) + "C" + n(W - 0.28 * cw) + " 0 " + W + " " + n(0.58 * h) + " " + W + " " + n(h) +
      "V" + n(H - r) + "Q" + W + " " + H + " " + n(W - r) + " " + H + "H" + r + "Q0 " + H + " 0 " + n(H - r) + "V" + r + "Q0 0 " + r + " 0Z";
  }
  function shape(el) {
    var W = el.offsetWidth, H = el.offsetHeight; if (!W || !H) return;
    var flip = el.classList.contains("cc-flip"), key = W + "x" + H + (flip ? "f" : "");
    if (el._cck === key) return; el._cck = key;
    el.style.setProperty("--cc", "path('" + pathFor(W, H, flip) + "')");
  }
  var ro = new ResizeObserver(function (es) { es.forEach(function (e) { shape(e.target); }); });
  function flips() {   // a callout card with another one just above it (stacked, overlapping columns) takes the flipped curve
    var cards = Array.prototype.slice.call(document.querySelectorAll(".el.paper.go")).filter(function (el) { return el.offsetWidth && el.style.visibility !== "hidden"; });
    var rs = cards.map(function (el) { return el.getBoundingClientRect(); });
    cards.forEach(function (el, i) {
      var below = rs.some(function (o, j) { if (j === i) return false; var gap = rs[i].top - o.bottom; return gap >= -2 && gap < Math.max(40, rs[i].height) && o.left < rs[i].right && o.right > rs[i].left; });
      if (below !== el.classList.contains("cc-flip")) { el.classList.toggle("cc-flip", below); el._cck = null; shape(el); }
    });
  }
  function scan() {
    document.querySelectorAll(SEL).forEach(function (el) { if (!el._cco) { el._cco = 1; el.classList.add("cc"); ro.observe(el); } shape(el); });
    flips();
  }
  var t = 0;
  new MutationObserver(function () { if (!t) t = requestAnimationFrame(function () { t = 0; scan(); }); }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", function () { if (window.visualViewport && visualViewport.scale > 1.01) return; setTimeout(scan, 200); });   // pinch-zoom: nothing changed
  window.addEventListener("scroll", function () { if (!t) t = requestAnimationFrame(function () { t = 0; flips(); }); }, { passive: true });
  scan();
})();
