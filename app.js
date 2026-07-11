(() => {
  "use strict";

  const IMG_BASE = "https://images.nypl.org/index.php?t=w&id=";
  const NYPL_ITEM_BASE = "https://digitalcollections.nypl.org/items/";

  const YEAR_MIN = 1850;
  const YEAR_MAX = 1990;

  const SERIES_COLOR = {
    coffee: { light: "#2a78d6", dark: "#3987e5" },
    steak: { light: "#e34948", dark: "#e66767" },
    lobster: { light: "#eb6834", dark: "#d95926" },
  };

  const el = {
    tabs: document.querySelectorAll(".tab"),
    slider: document.getElementById("slider"),
    ticks: document.getElementById("ticks"),
    scanImg: document.getElementById("scan-img"),
    scanLoading: document.getElementById("scan-loading"),
    marker: document.getElementById("marker"),
    markerTag: document.getElementById("marker-tag"),
    citationVenue: document.getElementById("citation-venue"),
    citationLink: document.getElementById("citation-link"),
    decadeLabel: document.getElementById("decade-label"),
    heroPrice: document.getElementById("hero-price"),
    dishLabel: document.getElementById("dish-label"),
    deltaLabel: document.getElementById("delta-label"),
    sparseNote: document.getElementById("sparse-note"),
    chart: document.getElementById("chart"),
  };

  let DATA = null;
  let state = { category: "coffee", year: 1850 };
  let lastImageId = null;

  fetch("data/timeline_data.json")
    .then((r) => r.json())
    .then((json) => {
      DATA = json;
      init();
    });

  function init() {
    buildTicks();
    el.slider.min = YEAR_MIN;
    el.slider.max = YEAR_MAX;
    el.slider.value = YEAR_MIN;

    el.slider.addEventListener("input", () => {
      state.year = Number(el.slider.value);
      render();
    });

    el.tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        el.tabs.forEach((b) => b.setAttribute("aria-selected", "false"));
        btn.setAttribute("aria-selected", "true");
        state.category = btn.dataset.cat;
        applySeriesColor();
        render();
      });
    });

    applySeriesColor();
    render();
  }

  function buildTicks() {
    el.ticks.innerHTML = "";
    for (let y = YEAR_MIN; y <= YEAR_MAX; y += 20) {
      const span = document.createElement("span");
      span.textContent = decadeName(y);
      span.addEventListener("click", () => {
        state.year = y;
        el.slider.value = y;
        render();
      });
      el.ticks.appendChild(span);
    }
  }

  function decadeName(year) {
    const d = Math.round(year / 10) * 10;
    return d + "s";
  }

  function prefersDark() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applySeriesColor() {
    const c = SERIES_COLOR[state.category][prefersDark() ? "dark" : "light"];
    document.documentElement.style.setProperty("--series-current", c);
  }

  function nonEmptyPoints(cat) {
    return DATA[cat].points.filter((p) => p.count > 0);
  }

  function interpolatedPrice(cat, year) {
    const pts = nonEmptyPoints(cat);
    if (year <= pts[0].decade) return pts[0].median;
    if (year >= pts[pts.length - 1].decade) return pts[pts.length - 1].median;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (year >= a.decade && year <= b.decade) {
        const t = (year - a.decade) / (b.decade - a.decade);
        return a.median + t * (b.median - a.median);
      }
    }
    return pts[pts.length - 1].median;
  }

  function nearestBucket(cat, year) {
    const target = Math.round(year / 10) * 10;
    return DATA[cat].points.find((p) => p.decade === target);
  }

  function nearestExample(cat, year) {
    const bucket = nearestBucket(cat, year);
    if (bucket && bucket.count > 0) return bucket;
    // empty decade (e.g. 1870s) — fall back to nearest non-empty neighbor
    const pts = nonEmptyPoints(cat);
    let best = pts[0];
    let bestDist = Infinity;
    for (const p of pts) {
      const dist = Math.abs(p.decade - year);
      if (dist < bestDist) { bestDist = dist; best = p; }
    }
    return best;
  }

  function fmtPrice(v) {
    return "$" + v.toFixed(2);
  }

  function render() {
    if (!DATA) return;
    const cat = state.category;
    const year = state.year;
    const bucket = nearestBucket(cat, year);
    const example = nearestExample(cat, year);
    const price = interpolatedPrice(cat, year);

    el.decadeLabel.textContent = decadeName(year);
    el.heroPrice.textContent = fmtPrice(price);
    el.dishLabel.textContent = DATA[cat].label;

    const pts = nonEmptyPoints(cat);
    const base = pts[0];
    if (base.median > 0) {
      const mult = price / base.median;
      el.deltaLabel.textContent =
        mult >= 1.05
          ? `${mult.toFixed(1)}× the ${base.decade}s price of ${fmtPrice(base.median)}`
          : `about the same as the ${base.decade}s`;
    }

    if (!bucket || bucket.count === 0) {
      el.sparseNote.hidden = false;
      el.sparseNote.textContent = "No menus from this decade have been digitized in this collection — showing the nearest year on record.";
    } else if (bucket.count < 10) {
      el.sparseNote.hidden = false;
      el.sparseNote.textContent = `Only ${bucket.count} menu${bucket.count === 1 ? "" : "s"} from this decade recorded this dish — a thin sample.`;
    } else {
      el.sparseNote.hidden = true;
    }

    renderScan(example);
    renderChart(cat, year, price);
  }

  function renderScan(example) {
    if (!example || !example.example) return;
    const ex = example.example;

    if (ex.image_id !== lastImageId) {
      lastImageId = ex.image_id;
      el.scanImg.classList.remove("loaded");
      el.scanLoading.hidden = false;
      const img = new Image();
      img.onload = () => {
        el.scanImg.src = IMG_BASE + ex.image_id;
        el.scanImg.classList.add("loaded");
        el.scanLoading.hidden = true;
      };
      img.src = IMG_BASE + ex.image_id;
    }

    if (ex.xpos != null && ex.ypos != null && ex.full_width && ex.full_height) {
      positionMarker(ex);
      el.marker.classList.add("visible");
      el.markerTag.classList.add("visible");
      el.markerTag.textContent = fmtPrice(ex.price) + " on this menu";
    } else {
      el.marker.classList.remove("visible");
      el.markerTag.classList.remove("visible");
    }

    const venueBits = [ex.sponsor, ex.place].filter(Boolean).join(" · ");
    el.citationVenue.textContent = (venueBits || "Unidentified venue") + " — " + ex.date;
    el.citationLink.href = ex.page_uuid ? NYPL_ITEM_BASE + ex.page_uuid : "#";
  }

  const scanFrame = document.querySelector(".scan-frame");
  let lastPositionedExample = null;

  // object-fit:contain letterboxes any scan whose aspect ratio doesn't match
  // the frame, so xpos/ypos (fractions of the full page image) must be mapped
  // through the rendered image rect, not the frame box, or the marker drifts
  // off the real price for tall/narrow menus.
  function positionMarker(ex) {
    lastPositionedExample = ex;
    const frameW = scanFrame.clientWidth;
    const frameH = scanFrame.clientHeight;
    const imgAspect = ex.full_width / ex.full_height;
    const frameAspect = frameW / frameH;

    let renderW, renderH, offsetX, offsetY;
    if (imgAspect > frameAspect) {
      renderW = frameW;
      renderH = frameW / imgAspect;
      offsetX = 0;
      offsetY = (frameH - renderH) / 2;
    } else {
      renderH = frameH;
      renderW = frameH * imgAspect;
      offsetY = 0;
      offsetX = (frameW - renderW) / 2;
    }

    const px = offsetX + ex.xpos * renderW;
    const py = offsetY + ex.ypos * renderH;
    el.marker.style.left = px + "px";
    el.marker.style.top = py + "px";
    el.markerTag.style.left = px + "px";
    el.markerTag.style.top = py + "px";
  }

  window.addEventListener("resize", () => {
    if (lastPositionedExample) positionMarker(lastPositionedExample);
  });

  // ---- chart ----

  const CHART_W = 480, CHART_H = 160;
  const PAD_L = 38, PAD_R = 10, PAD_T = 14, PAD_B = 22;

  function renderChart(cat, year, currentPrice) {
    const pts = DATA[cat].points;
    const nonEmpty = pts.filter((p) => p.count > 0);
    const prices = nonEmpty.map((p) => p.median);
    const domainMin = Math.min(...prices) * 0.85;
    const domainMax = Math.max(...prices) * 1.15;

    const x = (yr) => PAD_L + ((yr - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * (CHART_W - PAD_L - PAD_R);
    const y = (price) => {
      const t = (Math.log(price) - Math.log(domainMin)) / (Math.log(domainMax) - Math.log(domainMin));
      return PAD_T + (1 - t) * (CHART_H - PAD_T - PAD_B);
    };

    const color = SERIES_COLOR[cat][prefersDark() ? "dark" : "light"];
    const gridline = prefersDark() ? "#2c2c2a" : "#e1e0d9";
    const muted = "#898781";
    const surface = prefersDark() ? "#1a1a19" : "#fcfcfb";

    let svg = "";

    // gridlines at nice-ish price ticks (min / geometric mid / max of domain)
    const gridPrices = [nonEmpty[0].median, nonEmpty[Math.floor(nonEmpty.length / 2)].median, nonEmpty[nonEmpty.length - 1].median];
    const seen = new Set();
    for (const gp of gridPrices) {
      const key = gp.toFixed(2);
      if (seen.has(key)) continue;
      seen.add(key);
      const gy = y(gp);
      svg += `<line x1="${PAD_L}" y1="${gy}" x2="${CHART_W - PAD_R}" y2="${gy}" stroke="${gridline}" stroke-width="1"/>`;
      svg += `<text x="2" y="${gy + 3.5}" font-size="9" fill="${muted}" font-family="system-ui,sans-serif">${fmtPrice(gp)}</text>`;
    }

    // x-axis decade labels
    for (let yr = YEAR_MIN; yr <= YEAR_MAX; yr += 40) {
      svg += `<text x="${x(yr)}" y="${CHART_H - 6}" font-size="9" fill="${muted}" font-family="system-ui,sans-serif" text-anchor="middle">${decadeName(yr)}</text>`;
    }

    // line segments — dashed across any gap where an intervening decade has 0 count
    for (let i = 0; i < nonEmpty.length - 1; i++) {
      const a = nonEmpty[i], b = nonEmpty[i + 1];
      const gapHasHole = b.decade - a.decade > 10;
      svg += `<line x1="${x(a.decade)}" y1="${y(a.median)}" x2="${x(b.decade)}" y2="${y(b.median)}" stroke="${color}" stroke-width="2" stroke-linecap="round" ${gapHasHole ? 'stroke-dasharray="4 4"' : ""}/>`;
    }

    // point dots
    nonEmpty.forEach((p, i) => {
      const r = 3;
      svg += `<circle cx="${x(p.decade)}" cy="${y(p.median)}" r="${r}" fill="${color}" stroke="${surface}" stroke-width="2"/>`;
    });

    // start/end direct labels
    const first = nonEmpty[0], last = nonEmpty[nonEmpty.length - 1];
    svg += `<text x="${x(first.decade)}" y="${y(first.median) - 8}" font-size="10" font-weight="600" fill="${prefersDark() ? '#ffffff' : '#0b0b0b'}" font-family="system-ui,sans-serif" text-anchor="start">${fmtPrice(first.median)}</text>`;
    svg += `<text x="${x(last.decade)}" y="${y(last.median) - 8}" font-size="10" font-weight="600" fill="${prefersDark() ? '#ffffff' : '#0b0b0b'}" font-family="system-ui,sans-serif" text-anchor="end">${fmtPrice(last.median)}</text>`;

    // current position crosshair + marker (clamped into domain)
    const clampedPrice = Math.min(Math.max(currentPrice, domainMin), domainMax);
    const cx = x(year), cy = y(clampedPrice);
    svg += `<line x1="${cx}" y1="${PAD_T}" x2="${cx}" y2="${CHART_H - PAD_B}" stroke="${muted}" stroke-width="1" stroke-dasharray="2 3" opacity="0.6"/>`;
    svg += `<circle cx="${cx}" cy="${cy}" r="5" fill="${color}" stroke="${surface}" stroke-width="2"/>`;

    el.chart.setAttribute("viewBox", `0 0 ${CHART_W} ${CHART_H}`);
    el.chart.innerHTML = svg;
  }

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    applySeriesColor();
    if (DATA) render();
  });
})();
