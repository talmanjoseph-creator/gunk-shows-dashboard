/* Behavior for the generated show and venue pages. The pages work without
   this script; it adds save, calendar, share and "already happened". */
(function () {
  "use strict";
  var body = document.body;
  function $(id) { return document.getElementById(id); }

  /* Today's date in New York as YYYY-MM-DD; the night runs until 4 AM. */
  function nyToday() {
    var d;
    try {
      var o = {};
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York", year: "numeric", month: "numeric",
        day: "numeric", hour: "numeric", hourCycle: "h23"
      }).formatToParts(new Date()).forEach(function (p) { o[p.type] = parseInt(p.value, 10); });
      d = new Date(Date.UTC(o.year, o.month - 1, o.day, o.hour % 24));
    } catch (e) {
      var n = new Date();
      d = new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours()));
    }
    d.setUTCHours(d.getUTCHours() - 4);
    return d.toISOString().slice(0, 10);
  }
  var today = nyToday();

  // Dim rows for shows that have already happened.
  var rows = document.querySelectorAll("li[data-date]");
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].getAttribute("data-date") < today) rows[i].classList.add("past");
  }

  /* ---------- venue page: fold earlier shows ---------- */
  if (body.getAttribute("data-kind") === "venue") {
    var past = document.querySelectorAll("#venueRows li.past");
    var btn = $("earlierBtn");
    if (past.length && past.length < rows.length && btn) {
      var open = false;
      var paint = function () {
        for (var j = 0; j < past.length; j++) past[j].hidden = !open;
        btn.textContent = open ? "Hide earlier shows" : "Show " + past.length + " earlier " + (past.length === 1 ? "show" : "shows");
      };
      btn.hidden = false;
      btn.addEventListener("click", function () { open = !open; paint(); });
      paint();
      var pre = $("prefold"); if (pre) pre.parentNode.removeChild(pre);
      $("venueHead").textContent = "Coming up";
    }
    return;
  }

  /* ---------- show page ---------- */
  // Missed connections make sense once the night has started.
  if (body.getAttribute("data-date") <= today && $("mcLink")) $("mcLink").hidden = false;
  if (body.getAttribute("data-date") < today) {
    $("pastNote").hidden = false;
    // The list may have dropped that date by now; don't jump to a day there.
    var back = document.querySelector(".back");
    if (back) back.setAttribute("href", "../");
  }

  // Save: shares its list with the main page (same browser storage key).
  var saveKey = body.getAttribute("data-save-key"), showKey = body.getAttribute("data-show-key");
  /* Saves from before the rolling window lived under one key per month
     ("smn-saved-2026-10") with the day number first; move them over. */
  (function migrateSaved() {
    try {
      var have = JSON.parse(localStorage.getItem(saveKey)) || [], old = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), m = /^smn-saved-(\d{4})-(\d{1,2})$/.exec(k || "");
        if (!m) continue;
        old.push(k);
        (JSON.parse(localStorage.getItem(k)) || []).forEach(function (v) {
          var p = String(v).split("|"), d = parseInt(p[0], 10);
          if (!(d >= 1 && d <= 31)) return;
          p[0] = m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + d).slice(-2);
          if (have.indexOf(p.join("|")) === -1) have.push(p.join("|"));
        });
      }
      if (!old.length) return;
      localStorage.setItem(saveKey, JSON.stringify(have));
      old.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  })();
  function readSaved() {
    try { return JSON.parse(localStorage.getItem(saveKey)) || []; } catch (e) { return []; }
  }
  var saveBtn = $("saveBtn");
  function paintSave() {
    var on = readSaved().indexOf(showKey) !== -1;
    saveBtn.setAttribute("aria-pressed", on ? "true" : "false");
    saveBtn.textContent = on ? "★ Saved" : "☆ Save";
  }
  saveBtn.addEventListener("click", function () {
    var list = readSaved(), at = list.indexOf(showKey);
    if (at === -1) list.push(showKey); else list.splice(at, 1);
    try { localStorage.setItem(saveKey, JSON.stringify(list)); } catch (e) {}
    paintSave();
  });
  paintSave();

  /* ---------- share as an Instagram Story ----------
     Share hands the phone's share sheet a 9:16 picture of this show (pick
     Instagram, then Story). The picture is drawn as the page loads, because
     iPhone Safari only opens the share sheet if share() runs straight from the
     tap. Only the file is shared: with text or a link alongside it, Instagram
     can drop the picture. Where files can't be shared (most desktops), or before
     the picture is ready, Share sends the link as it did before. */
  function text(sel) { var el = document.querySelector(sel); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }
  function storyPicture() {
    var when = text(".when"), acts = text("h1"), venue = text(".where .venue");
    var extra = [].map.call(document.querySelectorAll(".tags .badge, .tags .note"), function (el) {
      return el.textContent.replace(/\s+/g, " ").trim();
    }).filter(Boolean).join(" · ");
    if (!acts || !venue) return null;
    // Kept clear of Instagram's top bar (first 250px) and reply bar (last 300px).
    var W = 1080, H = 1920, pad = 84, T = 290, B = H - 330;
    var c = document.createElement("canvas");
    c.width = W; c.height = H;
    var g = c.getContext("2d");
    if (!g) return null;
    var RED = "#ff4d4d", INK = "#f2f2f2", MUTED = "#9a9a9a", maxW = W - pad * 2;
    g.fillStyle = "#0d0d0d"; g.fillRect(0, 0, W, H);
    g.textBaseline = "alphabetic";
    function spaced(t, x, y, gap) { // canvas has no letter-spacing everywhere, so space by hand
      for (var i = 0; i < t.length; i++) { g.fillText(t[i], x, y); x += g.measureText(t[i]).width + gap; }
    }
    function fit(t) { // shorten with an ellipsis instead of squashing the letters
      if (g.measureText(t).width <= maxW) return t;
      while (t.length > 1 && g.measureText(t + "…").width > maxW) t = t.slice(0, -1);
      return t.replace(/[\s·,]+$/, "") + "…";
    }
    // name
    g.font = "900 44px Archivo, Arial, sans-serif";
    g.fillStyle = INK; g.fillText("SHOW ME ", pad, T + 40);
    g.fillStyle = RED; g.fillText("NYC", pad + g.measureText("SHOW ME ").width, T + 40);
    g.fillStyle = INK; g.fillRect(pad, T + 64, maxW, 8);
    // when
    g.font = "600 40px 'IBM Plex Mono', monospace";
    g.fillStyle = RED; spaced(fit(when.toUpperCase()), pad, T + 170, 2);
    // acts, as large as the space above the skyline allows
    var skyTop = B - 148 - 200, top = T + 216, room = skyTop - 36 - top - (extra ? 150 : 96);
    var names = acts.split(/\s*,\s*/).filter(Boolean);
    function wrap(size) {
      g.font = "900 " + size + "px Archivo, Arial, sans-serif";
      var lines = [];
      names.forEach(function (name, i) {
        var words = (name.toUpperCase() + (i < names.length - 1 ? "," : "")).split(/\s+/), line = "";
        words.forEach(function (w) {
          var t = line ? line + " " + w : w;
          if (line && g.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t;
        });
        if (line) lines.push(line);
      });
      return lines;
    }
    var size = 132, lines = wrap(size);
    while (size > 44 && (lines.length * size * 1.02 > room || lines.some(function (l) { return g.measureText(l).width > maxW; }))) {
      size -= 4; lines = wrap(size);
    }
    var maxLines = Math.max(1, Math.floor(room / (size * 1.02)));
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/,?$/, "…"); }
    g.fillStyle = INK;
    var y = top + size * 0.86;
    lines.forEach(function (l) { g.fillText(l, pad, y, maxW); y += size * 1.02; });
    // where
    y = y - size * 0.86 + 72;
    g.font = "700 54px Archivo, Arial, sans-serif";
    g.fillStyle = INK; g.fillText(fit(venue), pad, y);
    if (extra) {
      g.font = "500 32px 'IBM Plex Mono', monospace";
      g.fillStyle = MUTED; g.fillText(fit(extra), pad, y + 54);
    }
    // skyline (same shapes as the masthead), sitting on a rule
    var sx = W - pad - 480, sy = skyTop;
    g.fillStyle = INK;
    [[0,130,40,70],[82,140,30,60],[88,114,18,18],[89,132,2.5,8],[102.5,132,2.5,8],[118,100,64,100],[128,62,44,40],[138,38,24,26],[144,26,12,14],[148.5,2,3,26],
     [188,116,36,84],[230,74,40,126],[249,6,2,22],[276,144,44,56],[324,70,30,130],[338,42,2,30],[358,110,46,90],[366,94,30,18],[408,136,32,64],[444,100,36,100]]
      .forEach(function (q) { g.fillRect(sx + q[0], sy + q[1], q[2], q[3]); });
    [[[44,200],[44,100],[78,80],[78,200]], [[85,114],[97,101],[109,114]], [[230,74],[250,24],[270,74]]].forEach(function (poly) {
      g.beginPath();
      poly.forEach(function (pt, i) { g[i ? "lineTo" : "moveTo"](sx + pt[0], sy + pt[1]); });
      g.closePath(); g.fill();
    });
    g.fillRect(pad, sy + 200, maxW, 8);
    g.font = "500 30px 'IBM Plex Mono', monospace";
    g.fillStyle = MUTED; g.fillText("The city never sleeps. Why should you?", pad, B - 74, maxW);
    g.font = "600 40px 'IBM Plex Mono', monospace";
    g.fillStyle = RED; spaced("SHOWMENYC.NYC", pad, B - 14, 4);
    return c;
  }
  var storyFile = null;
  function makeStory() {
    var c;
    try { c = storyPicture(); } catch (e) { c = null; }
    if (!c || !c.toBlob) return;
    c.toBlob(function (blob) {
      if (!blob) return;
      try {
        var f = new File([blob], "showmenyc-story.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) storyFile = f;
      } catch (e) {}
    }, "image/png");
  }
  var fontsIn = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load("900 100px Archivo"), document.fonts.load("700 54px Archivo"), document.fonts.load("600 40px 'IBM Plex Mono'"), document.fonts.load("500 32px 'IBM Plex Mono'")])
    : Promise.resolve();
  var drawn = false;
  function drawOnce() { if (!drawn) { drawn = true; makeStory(); } }
  fontsIn.then(drawOnce, drawOnce);
  setTimeout(drawOnce, 2500); // slow fonts: draw with what is there

  var shareBtn = $("shareBtn");
  shareBtn.addEventListener("click", function () {
    if (storyFile) { navigator.share({ files: [storyFile] }).catch(function () {}); return; } // closing the sheet is fine
    var data = { title: document.title, url: location.href };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    var done = function (t) {
      shareBtn.textContent = t;
      setTimeout(function () { shareBtn.textContent = "Share"; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(location.href).then(function () { done("Link copied"); }, function () { done("Copy the address bar"); });
    } else done("Copy the address bar");
  });

  // Calendar file for this one show (assumes a 3-hour show).
  function icsText(t) {
    return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  function fold(line) {
    var out = [];
    while (line.length > 73) { out.push(line.slice(0, 73)); line = " " + line.slice(73); }
    out.push(line);
    return out.join("\r\n");
  }
  $("calBtn").addEventListener("click", function () {
    var start = body.getAttribute("data-cal-start");
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Show Me NYC//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:" + body.getAttribute("data-cal-file") + "@show-me-nyc",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")];
    if (start.indexOf("T") === -1) {
      var y = +start.slice(0, 4), m = +start.slice(4, 6), d = +start.slice(6, 8);
      var next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
      L.push("DTSTART;VALUE=DATE:" + start, "DTEND;VALUE=DATE:" + next);
    } else {
      L.push("DTSTART;TZID=America/New_York:" + start, "DURATION:PT3H");
    }
    L.push("SUMMARY:" + icsText(body.getAttribute("data-cal-title")),
      "LOCATION:" + icsText(body.getAttribute("data-cal-venue")),
      "DESCRIPTION:" + icsText(body.getAttribute("data-cal-desc")),
      "URL:" + location.href, "END:VEVENT", "END:VCALENDAR");
    var url = URL.createObjectURL(new Blob([L.map(fold).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url;
    a.download = body.getAttribute("data-cal-file");
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
})();
