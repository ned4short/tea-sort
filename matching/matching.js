(function () {
  "use strict";

  var TEAS = [
    { name: "Mint Green", benefit: "A gentle energy boost" },
    { name: "Christmas Cranberry", benefit: "May support heart health" },
    { name: "Rooibos Herbal", benefit: "May help support healthy skin" },
    { name: "Peppermint Herbal", benefit: "May help ease headaches" },
    { name: "Hibiscus Herbal", benefit: "May support healthy blood pressure" },
    { name: "Rose Garden Herbal", benefit: "Helps you relax" },
    { name: "Classic Chai Black", benefit: "May help with digestion" },
    { name: "Grandma's Candy", benefit: "Cozy comfort with antioxidants" }
  ];
  var MODES = {
    types: { label: "Types of Tea", tagline: "Match each pair of tea types" },
    benefits: { label: "Benefits of Tea", tagline: "Match each type of tea to one of its benefits" }
  };
  var PAIRS = TEAS.length;
  var MISMATCH_MS = 900, HINT_MS = 1200, HINT_COST = 3, SHOW_MS = 1100;

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    board: $("cardBoard"), timer: $("timer"), moves: $("moves"), pairs: $("pairs"),
    hint: $("hintBtn"), hintToast: $("hintToast"), newGame: $("newGameBtn"), status: $("statusText"),
    tagline: $("modeTagline"), scoreList: $("scoreList"), scoresSub: $("scoresSub"),
    win: $("winOverlay"), winSummary: $("winSummary"), winBest: $("winBest"),
    nameForm: $("nameForm"), nameInput: $("nameInput"), playAgain: $("playAgainBtn"),
    share: $("shareBtn"), replay: $("replayPairsBtn"), benefitList: $("benefitList"), confetti: $("confetti")
  };

  var mode = store.get("tpm-mode", "types");
  var diff = store.get("tpm-diff", "regular");
  if (!MODES[mode]) mode = "types";
  if (diff !== "regular" && diff !== "easier") diff = "regular";

  var cards, states, open, moves, matched, seconds, tick, locked, hintUsedLock, lastResult;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function fmt(s) { return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

  function buildDeck() {
    var deck = [];
    TEAS.forEach(function (t, i) {
      deck.push({ pair: i, text: t.name, kind: "tea" });
      deck.push({ pair: i, text: mode === "benefits" ? t.benefit : t.name, kind: mode === "benefits" ? "benefit" : "tea" });
    });
    return shuffle(deck);
  }

  function newGame() {
    stopTimer();
    cancelShowcase();
    cards = buildDeck();
    states = cards.map(function () { return "hidden"; });
    open = []; moves = 0; matched = 0; seconds = 0; locked = false; hintUsedLock = false; lastResult = null;
    closeWin();
    el.tagline.textContent = MODES[mode].tagline;
    el.status.textContent = diff === "easier" ? "All cards are face up. Tap two cards that go together." : "Tap two cards to find a pair.";
    renderBoard(); updateStats(); renderScores(); syncButtons();
  }

  function renderBoard() {
    el.board.innerHTML = "";
    el.board.classList.toggle("easier", diff === "easier");
    cards.forEach(function (c, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mcard " + c.kind;
      b.dataset.i = i;
      b.innerHTML = '<span class="mcard-inner"><span class="mcard-back" aria-hidden="true">?</span><span class="mcard-front"></span></span>';
      b.querySelector(".mcard-front").textContent = c.text;
      b.addEventListener("click", function () { flip(i); });
      el.board.appendChild(b);
    });
    paint();
  }

  function paint() {
    var btns = el.board.children;
    for (var i = 0; i < btns.length; i++) {
      var s = states[i], b = btns[i];
      var faceUp = diff === "easier" || s !== "hidden";
      b.className = "mcard " + cards[i].kind + " " + s + (faceUp ? " up" : "");
      b.disabled = s === "matched";
      b.setAttribute("aria-label", faceUp ? cards[i].text + (s === "matched" ? " (matched)" : "") : "Hidden card");
      b.setAttribute("aria-pressed", s === "flipped" ? "true" : "false");
    }
  }

  function updateStats() {
    el.timer.textContent = fmt(seconds);
    el.moves.textContent = moves;
    el.pairs.textContent = matched + "/" + PAIRS;
    el.hint.disabled = locked || matched >= PAIRS - 1 || matched === PAIRS;
    el.hint.title = matched >= PAIRS - 1 ? "No hints, almost done!" : "Show a matching pair for a moment (+" + HINT_COST + " moves)";
  }

  function startTimer() {
    if (tick) return;
    tick = setInterval(function () { seconds++; el.timer.textContent = fmt(seconds); }, 1000);
  }
  function stopTimer() { if (tick) { clearInterval(tick); tick = null; } }

  function flip(i) {
    if (locked || states[i] === "matched" || states[i] === "flipped") return;
    startTimer();
    states[i] = "flipped";
    open.push(i);
    if (open.length === 2) {
      moves++;
      var a = open[0], b = open[1];
      if (cards[a].pair === cards[b].pair) {
        states[a] = states[b] = "matched";
        matched++; open = [];
        el.status.textContent = matchMessage(cards[a].pair);
        paint(); updateStats();
        celebrate(a, b);
        if (matched === PAIRS) finish();
      } else {
        states[a] = states[b] = "mismatch";
        locked = true;
        el.status.textContent = "Not a match. Try again!";
        paint(); updateStats();
        setTimeout(function () {
          states[a] = states[b] = "hidden"; open = []; locked = false;
          paint(); updateStats();
        }, MISMATCH_MS);
      }
    } else {
      paint();
    }
  }

  function matchMessage(p) {
    var t = TEAS[p];
    return mode === "benefits" ? "Match! " + t.name + ": " + t.benefit.toLowerCase() + "." : "Match! " + t.name + ".";
  }

  function celebrate(a, b) {
    [a, b].forEach(function (i) {
      var n = el.board.children[i];
      n.classList.add("celebrate");
      setTimeout(function () { n.classList.remove("celebrate"); }, 700);
    });
  }

  function hint() {
    if (locked || matched >= PAIRS - 1) return;
    // turn any single open card back over first
    open.forEach(function (i) { if (states[i] === "flipped") states[i] = "hidden"; });
    open = [];
    var byPair = {};
    states.forEach(function (s, i) { if (s === "hidden") (byPair[cards[i].pair] = byPair[cards[i].pair] || []).push(i); });
    var pick = null;
    var keys = shuffle(Object.keys(byPair));
    for (var k = 0; k < keys.length; k++) { if (byPair[keys[k]].length === 2) { pick = byPair[keys[k]]; break; } }
    if (!pick) return;
    startTimer();
    moves += HINT_COST;
    locked = true;
    states[pick[0]] = states[pick[1]] = "hint";
    el.hintToast.hidden = false;
    el.status.textContent = "Here's a pair. Remember where they are!";
    paint(); updateStats();
    setTimeout(function () {
      el.hintToast.hidden = true;
      states[pick[0]] = states[pick[1]] = "hidden";
      locked = false;
      paint(); updateStats();
    }, HINT_MS);
  }

  // ---- Best scores (this device only) ----
  function scoreKey() { return "tpm-scores-" + mode + "-" + diff; }
  function getScores() { return store.get(scoreKey(), []); }
  function rank(a, b) { return a.moves - b.moves || a.time - b.time; }

  function renderScores(highlight) {
    el.scoresSub.textContent = MODES[mode].label + " · " + (diff === "easier" ? "Easier" : "Regular");
    var list = getScores();
    el.scoreList.innerHTML = "";
    if (!list.length) {
      var li = document.createElement("li");
      li.className = "empty";
      li.textContent = "No games yet. Finish a game to see it here.";
      el.scoreList.appendChild(li);
      return;
    }
    var medals = ["🥇", "🥈", "🥉"];
    list.forEach(function (s, i) {
      var li = document.createElement("li");
      if (highlight && s.id === highlight) li.className = "mine";
      var m = document.createElement("span"); m.className = "medal"; m.textContent = medals[i] || (i + 1) + ".";
      var n = document.createElement("span"); n.className = "sname"; n.textContent = s.name || "Anonymous";
      var d = document.createElement("span"); d.className = "sdetail"; d.textContent = s.moves + " moves · " + fmt(s.time);
      li.appendChild(m); li.appendChild(n); li.appendChild(d);
      el.scoreList.appendChild(li);
    });
  }

  function saveScore(name) {
    var list = getScores();
    var entry = { id: Date.now() + "-" + Math.random().toString(36).slice(2, 6), name: (name || "").trim() || "Anonymous", moves: moves, time: seconds, date: new Date().toLocaleDateString() };
    list.push(entry);
    list.sort(rank);
    list = list.slice(0, 5);
    store.set(scoreKey(), list);
    var kept = list.some(function (s) { return s.id === entry.id; });
    return kept ? entry.id : null;
  }

  // ---- After a win: light up each pair in turn so players can memorize them ----
  var showToken = 0;
  function cancelShowcase() {
    showToken++;
    el.board.querySelectorAll(".showcase").forEach(function (n) { n.classList.remove("showcase"); });
  }
  function showcase(done) {
    var token = ++showToken;
    var order = [];
    cards.forEach(function (c, i) { if (order.indexOf(c.pair) < 0) order.push(c.pair); });
    var step = 0;
    (function next() {
      if (token !== showToken) return;
      el.board.querySelectorAll(".showcase").forEach(function (n) { n.classList.remove("showcase"); });
      if (step >= order.length) {
        el.status.textContent = "Remember where they were for next time!";
        if (done) done();
        return;
      }
      var p = order[step++], t = TEAS[p];
      cards.forEach(function (c, i) { if (c.pair === p) el.board.children[i].classList.add("showcase"); });
      el.status.textContent = "Pair " + step + " of " + PAIRS + ": " + t.name + (mode === "benefits" ? " + " + t.benefit : "");
      setTimeout(next, SHOW_MS);
    })();
  }

  function finish() {
    stopTimer();
    var list = getScores();
    var wouldPlace = list.length < 5 || rank({ moves: moves, time: seconds }, list[list.length - 1]) < 0;
    var isBest = !list.length || rank({ moves: moves, time: seconds }, list[0]) < 0;
    lastResult = { saved: false };
    el.hint.disabled = true;
    setTimeout(function () {
      el.status.textContent = "You did it! Here are all " + PAIRS + " pairs.";
      setTimeout(function () {
        showcase(function () {
          el.winSummary.textContent = "You found all " + PAIRS + " pairs in " + moves + " moves and " + fmt(seconds) + ".";
          el.winBest.hidden = !wouldPlace;
          el.winBest.textContent = isBest ? "🏆 That's your best game yet!" : "That's one of your top 5 games!";
          el.nameForm.hidden = !wouldPlace;
          el.nameInput.value = store.get("tpm-name", "");
          el.win.classList.add("open");
          confetti();
          if (wouldPlace) setTimeout(function () { el.nameInput.focus(); }, 50);
          else el.playAgain.focus();
        });
      }, 700);
    }, 400);
  }

  function closeWin() {
    if (lastResult && !lastResult.saved && el.win.classList.contains("open") && !el.nameForm.hidden) {
      lastResult.saved = true;
      renderScores(saveScore(store.get("tpm-name", "")));
    }
    el.win.classList.remove("open");
  }

  el.nameForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = el.nameInput.value.trim();
    store.set("tpm-name", name);
    lastResult.saved = true;
    var id = saveScore(name);
    el.nameForm.hidden = true;
    el.winBest.textContent = "Saved! " + el.winBest.textContent;
    renderScores(id);
    el.playAgain.focus();
  });

  // ---- Confetti ----
  function confetti() {
    var c = el.confetti, ctx = c.getContext && c.getContext("2d");
    if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    c.width = window.innerWidth; c.height = window.innerHeight; c.style.display = "block";
    var colors = ["#c5a028", "#e9c85a", "#2f6b4f", "#7cc49b", "#d81b60", "#f4a3c0", "#d08a4a", "#9c7ad6"];
    var parts = [];
    for (var i = 0; i < 140; i++) {
      parts.push({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3.5,
        r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, color: colors[i % colors.length] });
    }
    var start = performance.now();
    (function frame(now) {
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.rot += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
      });
      if (now - start < 3500) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, c.width, c.height); c.style.display = "none"; }
    })(start);
  }

  // ---- Controls ----
  function syncButtons() {
    document.querySelectorAll(".mode-btn").forEach(function (b) {
      var on = b.dataset.mode === mode; b.setAttribute("aria-pressed", on); b.classList.toggle("primary", on);
    });
    document.querySelectorAll(".diff-btn").forEach(function (b) {
      var on = b.dataset.diff === diff; b.setAttribute("aria-pressed", on); b.classList.toggle("primary", on);
    });
  }
  document.querySelectorAll(".mode-btn").forEach(function (b) {
    b.addEventListener("click", function () { if (b.dataset.mode !== mode) { mode = b.dataset.mode; store.set("tpm-mode", mode); newGame(); } });
  });
  document.querySelectorAll(".diff-btn").forEach(function (b) {
    b.addEventListener("click", function () { if (b.dataset.diff !== diff) { diff = b.dataset.diff; store.set("tpm-diff", diff); newGame(); } });
  });
  el.hint.addEventListener("click", hint);
  el.newGame.addEventListener("click", newGame);
  el.playAgain.addEventListener("click", newGame);
  el.replay.addEventListener("click", function () { closeWin(); showcase(); });
  el.win.addEventListener("click", function (e) { if (e.target === el.win) closeWin(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && el.win.classList.contains("open")) closeWin(); });

  if (el.share) {
    el.share.addEventListener("click", function (e) {
      e.preventDefault();
      var data = { title: "Tea Matching Game", text: "Try this free tea memory game!", url: "https://teasort.nedwebservices.com/matching/" };
      if (navigator.share) { navigator.share(data).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(data.url).then(function () { el.share.textContent = "Link copied!"; setTimeout(function () { el.share.textContent = "Share"; }, 2000); }); }
    });
  }

  newGame();
})();
