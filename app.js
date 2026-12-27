(function () {
  var params = new URLSearchParams(location.search);
  var reduced = params.has("reducedMotion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var screenshot = params.has("screenshot");
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var CHAPTERS = 5;

  var scenes = Array.prototype.slice.call(document.querySelectorAll(".scene"));
  var chrome = document.getElementById("chrome");
  var bar = document.getElementById("progressBar");
  var dots = Array.prototype.slice.call(document.querySelectorAll("#chapterDots span"));
  var loader = document.getElementById("loader");

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* Chapter local progress: p in [0,1] across whole scroll; each chapter owns 1/5 */
  function chapterLocal(p, i) {
    var start = i / CHAPTERS, end = (i + 1) / CHAPTERS;
    return clamp((p - start) / (end - start), 0, 1);
  }

  var pointer = { x: 0, y: 0 };
  if (!reduced && !coarse && !screenshot) {
    window.addEventListener("pointermove", function (e) {
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  function applyScene(scene, local, pGlobal) {
    var sceneEl = scene.querySelector(".z-scene");
    var mid = scene.querySelector(".z-mid");
    var near = scene.querySelector(".z-near");
    var copy = scene.querySelector(".z-copy");
    var isCover = scene.dataset.chapter === "0";

    /* Dolly zoom: scene 1.06->1.14, mid 1.0->1.26, near 1.0->1.52 */
    var sScale = lerp(1.06, 1.14, local);
    var mScale = lerp(1.0, 1.26, local);
    var nScale = lerp(1.0, 1.52, local);
    var px = reduced || screenshot ? 0 : pointer.x;
    var py = reduced || screenshot ? 0 : pointer.y;

    if (sceneEl) sceneEl.style.transform =
      "scale(" + sScale + ") translate3d(" + (-0.5 * px) + "%, " + (-0.5 * py) + "%, 0)";
    if (mid) mid.style.transform =
      "scale(" + mScale + ") translate3d(" + (1.2 * px) + "%, " + (1.2 * py) + "%, 0)";
    if (near) near.style.transform =
      "scale(" + nScale + ") translate3d(" + (3 * px) + "%, " + (3 * py) + "%, 0)";

    /* Copy: rises and settles in first 35%, holds, exits last 20% (except finale) */
    var isLast = scene.dataset.chapter === String(CHAPTERS - 1);
    var enter = scene.dataset.chapter === "0" ? 1 : clamp(local / 0.35, 0, 1);
    var exit = isLast ? 0 : clamp((local - 0.8) / 0.2, 0, 1);
    var copyOpacity = enter * (1 - exit);
    var copyY = (1 - enter) * 46 - exit * 60;
    if (copy) {
      copy.style.opacity = copyOpacity.toFixed(3);
      copy.style.transform = "translate3d(0," + copyY + "px,0)";
      copy.style.pointerEvents = copyOpacity > 0.55 ? "auto" : "none";
    }
    if (isCover) {
      var title = scene.querySelector(".cover-title");
      if (title) title.style.transform = "scale(" + lerp(1, 0.94, local) + ")";
    }
  }

  function render() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    if (params.has("p")) p = clamp(parseFloat(params.get("p")) || 0, 0, 1);

    bar.style.width = (p * 100).toFixed(2) + "%";
    chrome.classList.toggle("on", p > 0.015);

    var activeIdx = Math.min(CHAPTERS - 1, Math.floor(p * CHAPTERS + 0.0001));
    scenes.forEach(function (scene, i) {
      var local = chapterLocal(p, i);
      /* Feathered cross-dissolve: fade in during entry window, out during exit */
      var fadeIn = i === 0 ? 1 : clamp(local / 0.12, 0, 1);
      var fadeOut = i === CHAPTERS - 1 ? 1 : clamp((1 - local) / 0.12, 0, 1);
      var op = clamp(Math.min(fadeIn, fadeOut), 0, 1);
      /* Incoming scene (next chapter) also visible while it fades in over the outgoing one */
      var incoming = (i === activeIdx + 1) && local > 0 && local < 1;
      var visible = op > 0.01 || incoming;
      scene.classList.toggle("active", visible);
      scene.style.opacity = (incoming && i !== activeIdx ? fadeIn : op).toFixed(3);
      scene.style.zIndex = i === activeIdx ? 2 : 1;
      if (visible) applyScene(scene, local, p);
    });

    dots.forEach(function (d, i) { d.classList.toggle("on", i === activeIdx); });
  }

  var ticking = false;
  function requestRender() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; render(); });
  }
  window.addEventListener("scroll", requestRender, { passive: true });
  window.addEventListener("resize", requestRender);
  window.addEventListener("pointermove", requestRender, { passive: true });

  /* Chapter jumps */
  function jumpTo(i) {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var target = (i / CHAPTERS) * max + 2;
    if (reduced) { window.scrollTo(0, target); }
    else { window.scrollTo({ top: target, behavior: "smooth" }); }
  }
  document.querySelectorAll("[data-jump]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      jumpTo(parseInt(el.dataset.jump, 10) || 0);
    });
  });

  /* Project dialog */
  var dialog = document.getElementById("projectDialog");
  document.querySelectorAll(".proj").forEach(function (card) {
    card.addEventListener("click", function () {
      var title = card.querySelector("h3");
      var body = card.querySelector("p:not(.tags):not(.links)");
      var tags = card.querySelector(".tags");
      var links = card.querySelector(".links");
      document.getElementById("dialogTitle").textContent = title ? title.textContent : "";
      document.getElementById("dialogEyebrow").textContent = "Harini Rajendiran — Project";
      document.getElementById("dialogBody").textContent = body ? body.textContent : "";
      document.getElementById("dialogTags").textContent = tags ? tags.textContent : "";
      var dl = document.getElementById("dialogLinks");
      dl.innerHTML = "";
      if (links) {
        links.querySelectorAll("a").forEach(function (a) {
          var clone = a.cloneNode(true);
          clone.addEventListener("click", function (e) { e.stopPropagation(); });
          dl.appendChild(clone);
        });
      }
      if (typeof dialog.showModal === "function") dialog.showModal();
    });
  });
  var closeBtn = dialog.querySelector(".dialog-close");
  if (closeBtn) closeBtn.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) {
    var r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });

  /* Loader: gate on cover image readiness with timeout fallback */
  function hideLoader() { loader.classList.add("done"); }
  var coverImg = document.querySelector("#ch-cover .z-scene");
  var done = false;
  function maybeHide() { if (!done) { done = true; hideLoader(); } }
  if (coverImg && coverImg.complete && coverImg.naturalWidth > 0) maybeHide();
  else if (coverImg) {
    coverImg.addEventListener("load", maybeHide);
    coverImg.addEventListener("error", maybeHide);
    if (coverImg.decode) coverImg.decode().then(maybeHide).catch(maybeHide);
  } else maybeHide();
  setTimeout(maybeHide, 3500);

  /* Warm-decode offscreen layers */
  scenes.forEach(function (s) {
    var img = s.querySelector("img.z-scene");
    if (img && img.decode) img.decode().catch(function () {});
  });

  render();
})();
