// Street Cricket Champion — canvas renderer and input. Logic lives in game.js.
(function () {
  "use strict";
  var G = window.CricketGame;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var W = canvas.width, H = canvas.height;

  var els = {
    score: document.getElementById("score"),
    need: document.getElementById("need"),
    balls: document.getElementById("balls"),
    commentary: document.getElementById("commentary"),
    delivery: document.getElementById("delivery"),
    result: document.getElementById("result"),
    bowlBtn: document.getElementById("bowl"),
    restartBtn: document.getElementById("restart"),
    shareBtn: document.getElementById("share"),
    difficulty: document.getElementById("difficulty"),
    best: document.getElementById("best"),
    shotBtns: Array.prototype.slice.call(document.querySelectorAll("[data-shot]"))
  };

  var seed = Math.floor(Math.random() * 1e9);
  var rng = G.mulberry32(seed);
  var match = G.createMatch({ difficulty: els.difficulty.value, seed: seed });
  var phase = "ready"; // ready | runup | bowling | result | over
  var delivery = null;
  var phaseStart = 0;
  var arrivalAt = 0;
  var lastOutcome = null;
  var swingAt = -1e9;
  var swingShot = null;
  var crowd = [];
  var audioCtx = null;
  var best = 0;
  try { best = Number(localStorage.getItem("scc-best") || 0); } catch (e) { best = 0; }

  (function makeCrowd() {
    var r = G.mulberry32(42);
    var palette = ["#f4c542", "#e8e3d9", "#2e9e6b", "#d96c4f", "#7fb3d5", "#f2f2f2", "#c0392b"];
    for (var i = 0; i < 900; i++) {
      crowd.push({
        x: r() * W, y: 58 + r() * 92,
        c: palette[Math.floor(r() * palette.length)],
        s: 1.6 + r() * 2.2, bob: r() * Math.PI * 2
      });
    }
  })();

  function now() { return performance.now(); }

  function beep(freq, dur, type, gain) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* sound is optional */ }
  }

  function batCrack() { beep(180, 0.09, "square", 0.12); beep(920, 0.05, "triangle", 0.05); }
  function cheer(big) {
    beep(big ? 660 : 520, 0.35, "triangle", 0.07);
    setTimeout(function () { beep(big ? 880 : 640, 0.4, "triangle", 0.06); }, 130);
  }
  function groan() { beep(220, 0.4, "sawtooth", 0.04); }

  function updateHud() {
    els.score.textContent = match.score + "/" + match.wicketsLost;
    if (match.status === "playing") {
      els.need.textContent = "Need " + G.runsNeeded(match) + " off " + G.ballsLeft(match) +
        " balls · target " + match.target + " · req " + G.requiredRate(match) + "/over";
    } else {
      els.need.textContent = "Target " + match.target;
    }
    els.balls.innerHTML = match.history.map(function (h) {
      var cls = h === "W" ? "wicket" : (h === "4" || h === "6") ? "boundary" : "";
      return '<span class="ball-dot ' + cls + '">' + h + "</span>";
    }).join("");
    els.best.textContent = best > 0 ? "Best chase score: " + best : "";
    els.bowlBtn.disabled = phase !== "ready" || match.status !== "playing";
    els.bowlBtn.textContent = match.ballsBowled === 0 ? "Bowl the first ball" : "Bowl next ball";
    els.shotBtns.forEach(function (b) { b.disabled = phase !== "bowling"; });
  }

  function newMatch() {
    seed = Math.floor(Math.random() * 1e9);
    rng = G.mulberry32(seed);
    match = G.createMatch({ difficulty: els.difficulty.value, seed: seed });
    phase = "ready"; delivery = null; lastOutcome = null;
    els.result.textContent = "";
    els.delivery.textContent = "12 balls, 3 wickets. Read the delivery, time your shot.";
    els.commentary.textContent = "Welcome to the street final under lights!";
    updateHud();
  }

  function bowl() {
    if (phase !== "ready" || match.status !== "playing") return;
    delivery = G.pickDelivery(rng, match.difficulty);
    phase = "runup"; phaseStart = now();
    els.result.textContent = "";
    els.delivery.textContent = "Bowler is charging in…";
    updateHud();
  }

  function playShot(shot) {
    if (phase !== "bowling") return;
    swingShot = shot; swingAt = now();
    var error = now() - arrivalAt;
    finishBall(G.resolveShot(delivery, shot, error, rng));
  }

  function finishBall(outcome) {
    lastOutcome = outcome;
    phase = "result"; phaseStart = now();
    G.applyOutcome(match, outcome);
    els.delivery.textContent = delivery.label + " — " + outcome.label;
    els.commentary.textContent = outcome.commentary;
    els.result.textContent = outcome.wicket ? "WICKET!" :
      outcome.runs === 6 ? "SIX!" : outcome.runs === 4 ? "FOUR!" :
      outcome.runs > 0 ? outcome.runs + (outcome.runs === 1 ? " run" : " runs") : "Dot ball";
    els.result.className = "result " + outcome.kind;
    if (outcome.wicket) groan();
    else if (outcome.runs >= 4) { batCrack(); cheer(outcome.runs === 6); }
    else if (outcome.runs > 0) batCrack();
    if (match.score > best) {
      best = match.score;
      try { localStorage.setItem("scc-best", String(best)); } catch (e) { /* ignore */ }
    }
    updateHud();
  }

  function endOfBall() {
    if (match.status !== "playing") {
      phase = "over";
      els.result.textContent = match.status === "won" ? "YOU WIN THE CHASE!" :
        match.status === "tied" ? "Scores level — a tie!" : "Chase falls short";
      els.commentary.textContent = "Final: " + G.scorecardLine(match) + ". Play again and beat it.";
      els.delivery.textContent = "Match over";
    } else {
      phase = "ready";
      els.delivery.textContent = "Ready for the next ball.";
    }
    updateHud();
  }

  // ---------- drawing ----------
  function drawStadium(t) {
    var sky = ctx.createLinearGradient(0, 0, 0, 190);
    sky.addColorStop(0, "#0b1026"); sky.addColorStop(1, "#1d2b53");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 190);
    // floodlights
    [90, W - 90].forEach(function (x) {
      ctx.strokeStyle = "#3a4666"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, 170); ctx.lineTo(x, 46); ctx.stroke();
      var glow = ctx.createRadialGradient(x, 38, 4, x, 38, 90);
      glow.addColorStop(0, "rgba(255,244,200,0.85)"); glow.addColorStop(1, "rgba(255,244,200,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, 38, 90, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff6d8";
      for (var r = 0; r < 2; r++) for (var c = 0; c < 4; c++) {
        ctx.fillRect(x - 24 + c * 13, 26 + r * 13, 9, 9);
      }
    });
    // crowd
    var excited = lastOutcome && (lastOutcome.runs >= 4 || lastOutcome.wicket) && phase === "result";
    crowd.forEach(function (p) {
      var bob = excited ? Math.abs(Math.sin(t / 90 + p.bob)) * 4 : Math.sin(t / 700 + p.bob) * 0.7;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y - bob, p.s, 0, 7); ctx.fill();
    });
    // ad boards (original words only)
    var boards = ["STREET CHAMPION", "CHAI TIME", "CRICKET", "PLAY BOLD", "STREET CHAMPION", "CHAI TIME"];
    boards.forEach(function (text, i) {
      var x = i * (W / boards.length);
      ctx.fillStyle = i % 2 ? "#14532d" : "#7c2d12";
      ctx.fillRect(x, 152, W / boards.length - 3, 30);
      ctx.fillStyle = "#f8f3e3"; ctx.font = "bold 15px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.fillText(text, x + W / boards.length / 2, 172);
    });
  }

  function drawField() {
    var g = ctx.createLinearGradient(0, 182, 0, H);
    g.addColorStop(0, "#1e7a3c"); g.addColorStop(1, "#14532d");
    ctx.fillStyle = g; ctx.fillRect(0, 182, W, H - 182);
    // mowing stripes in perspective
    for (var i = 0; i < 8; i++) {
      if (i % 2) continue;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.moveTo(i * W / 8, 182); ctx.lineTo((i + 1) * W / 8, 182);
      ctx.lineTo((i + 1) * W / 8 + (i - 3.5) * 26, H); ctx.lineTo(i * W / 8 + (i - 3.5) * 26, H);
      ctx.closePath(); ctx.fill();
    }
    // boundary rope
    ctx.strokeStyle = "#f4c542"; ctx.lineWidth = 3; ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.ellipse(W / 2, 430, W * 0.52, 150, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    // pitch trapezoid
    ctx.fillStyle = "#d9b878";
    ctx.beginPath();
    ctx.moveTo(W / 2 - 46, 196); ctx.lineTo(W / 2 + 46, 196);
    ctx.lineTo(W / 2 + 150, H - 18); ctx.lineTo(W / 2 - 150, H - 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(120,85,40,0.25)";
    ctx.fillRect(W / 2 - 8, 210, 16, H - 240);
    // creases
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(W / 2 - 70, 216); ctx.lineTo(W / 2 + 70, 216); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(W / 2 - 185, H - 62); ctx.lineTo(W / 2 + 185, H - 62); ctx.stroke();
  }

  function drawStumps(x, y, s, broken) {
    ctx.fillStyle = "#f4c542";
    [-1, 0, 1].forEach(function (i) {
      ctx.save();
      ctx.translate(x + i * 11 * s, y);
      if (broken && i === 0) ctx.rotate(-0.7);
      if (broken && i === 1) ctx.rotate(0.25);
      ctx.fillRect(-2.5 * s, -34 * s, 5 * s, 34 * s);
      ctx.restore();
    });
    if (!broken) {
      ctx.fillRect(x - 13 * s, y - 38 * s, 10 * s, 3.5 * s);
      ctx.fillRect(x + 3 * s, y - 38 * s, 10 * s, 3.5 * s);
    }
  }

  function drawPlayer(x, y, s, kit, opts) {
    opts = opts || {};
    ctx.lineCap = "round";
    // legs
    ctx.strokeStyle = "#f8f3e3"; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(x, y - 44 * s); ctx.lineTo(x - 13 * s, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 44 * s); ctx.lineTo(x + (opts.stride || 13) * s, y); ctx.stroke();
    // torso
    ctx.strokeStyle = kit; ctx.lineWidth = 13 * s;
    ctx.beginPath(); ctx.moveTo(x, y - 44 * s); ctx.lineTo(x + (opts.lean || 0) * s, y - 78 * s); ctx.stroke();
    // head + cap
    ctx.fillStyle = "#c98a5e";
    ctx.beginPath(); ctx.arc(x + (opts.lean || 0) * s, y - 92 * s, 11 * s, 0, 7); ctx.fill();
    ctx.fillStyle = kit;
    ctx.beginPath(); ctx.arc(x + (opts.lean || 0) * s, y - 96 * s, 11.5 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(x + (opts.lean || 0) * s + (opts.capDir || 1) * 4 * s, y - 98 * s, (opts.capDir || 1) * 14 * s, 3.5 * s);
    return { shoulderX: x + (opts.lean || 0) * s, shoulderY: y - 74 * s };
  }

  function drawBowler(t) {
    var x = W / 2 - 30, y = 252, s = 0.62, armAngle = 0.6, stride = 13;
    if (phase === "runup") {
      var p = Math.min(1, (t - phaseStart) / 750);
      x = W / 2 - 150 + p * 120; y = 238 + p * 16;
      stride = Math.sin(t / 55) * 22;
      armAngle = Math.sin(t / 55) * 0.9;
    } else if (phase === "bowling") {
      var bp = Math.min(1, (t - phaseStart) / 260);
      armAngle = -2.6 + bp * 3.4; // overarm delivery
      stride = 20;
    }
    var sh = drawPlayer(x, y, s, "#b91c1c", { stride: stride, capDir: 1 });
    ctx.strokeStyle = "#c98a5e"; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.moveTo(sh.shoulderX, sh.shoulderY);
    ctx.lineTo(sh.shoulderX + Math.sin(armAngle) * 34 * s, sh.shoulderY + Math.cos(armAngle) * 34 * s);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sh.shoulderX, sh.shoulderY);
    ctx.lineTo(sh.shoulderX - 26 * s, sh.shoulderY + 22 * s); ctx.stroke();
  }

  function drawBatsman(t) {
    var x = W / 2 + 92, y = H - 34, s = 1.35;
    var swingP = Math.min(1, Math.max(0, (t - swingAt) / 320));
    var swinging = t - swingAt < 700;
    var batAngle = 0.5; // resting tap
    if (!swinging && phase === "bowling") batAngle = 0.5 + Math.sin(t / 180) * 0.08;
    if (swinging) {
      var lift = swingP < 0.35 ? swingP / 0.35 : 1;
      var follow = swingP > 0.35 ? (swingP - 0.35) / 0.65 : 0;
      if (swingShot === "pull") batAngle = 0.5 - lift * 1.6 + follow * 2.6;
      else if (swingShot === "cut") batAngle = 0.5 - lift * 2.2 + follow * 1.4;
      else if (swingShot === "defend") batAngle = 0.5 - lift * 0.5 + follow * 0.35;
      else batAngle = 0.5 - lift * 1.9 + follow * 2.2; // drive
    }
    var sh = drawPlayer(x, y, s, "#166534", { stride: 16, lean: swinging ? 6 : 2, capDir: 1 });
    var handX = sh.shoulderX + 20 * s, handY = sh.shoulderY + 30 * s;
    ctx.strokeStyle = "#c98a5e"; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(sh.shoulderX, sh.shoulderY); ctx.lineTo(handX, handY); ctx.stroke();
    // bat
    ctx.save(); ctx.translate(handX, handY); ctx.rotate(batAngle);
    ctx.fillStyle = "#8a5a2b"; ctx.fillRect(-3 * s, 0, 6 * s, 22 * s);
    ctx.fillStyle = "#e8cf9f";
    ctx.beginPath();
    ctx.moveTo(-8 * s, 20 * s); ctx.lineTo(8 * s, 20 * s);
    ctx.lineTo(10 * s, 78 * s); ctx.quadraticCurveTo(0, 88 * s, -10 * s, 78 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#166534"; ctx.fillRect(-8 * s, 34 * s, 16 * s, 7 * s);
    ctx.restore();
  }

  function drawFielders() {
    [[150, 300], [W - 150, 300], [W / 2 - 300, 380], [W / 2 + 310, 385]].forEach(function (pos) {
      var sh = drawPlayer(pos[0], pos[1], 0.72, "#1d4ed8", { stride: 15 });
      ctx.strokeStyle = "#c98a5e"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sh.shoulderX, sh.shoulderY);
      ctx.lineTo(sh.shoulderX - 20, sh.shoulderY + 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sh.shoulderX, sh.shoulderY);
      ctx.lineTo(sh.shoulderX + 20, sh.shoulderY + 18); ctx.stroke();
    });
  }

  function drawBall(t) {
    var x, y, r;
    if (phase === "bowling" && delivery) {
      var p = Math.min(1, (t - phaseStart) / delivery.travelMs);
      var f = G.ballFlight(delivery, p);
      x = W / 2 + f.lateral * 150 + p * 55;
      y = 222 + p * (H - 150) - f.height * 60 * (0.4 + p);
      r = 4 + f.scale * 7;
    } else if (phase === "result" && lastOutcome) {
      var rp = Math.min(1, (t - phaseStart) / 1250);
      var startX = W / 2 + 70, startY = H - 130;
      if (lastOutcome.runs === 6) { x = startX - rp * 330; y = startY - Math.sin(rp * Math.PI) * 330 - rp * 60; }
      else if (lastOutcome.runs === 4) { x = startX + rp * 360; y = startY - Math.sin(rp * Math.PI) * 90 - rp * 190; }
      else if (lastOutcome.runs > 0) { x = startX - rp * 210; y = startY - rp * 130; }
      else if (lastOutcome.wicket) { x = W / 2 + 40; y = H - 92; }
      else { x = startX - 30; y = startY + 34; }
      r = 13 - rp * 6;
    } else {
      return;
    }
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(x, Math.min(H - 24, y + r + 26), r * 0.9, r * 0.3, 0, 0, 7); ctx.fill();
    var grad = ctx.createRadialGradient(x - r / 3, y - r / 3, r / 4, x, y, r);
    grad.addColorStop(0, "#f87171"); grad.addColorStop(1, "#991b1b");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = "#f8f3e3"; ctx.lineWidth = Math.max(1, r / 6); ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0.4, 2.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.72, Math.PI + 0.4, Math.PI + 2.7); ctx.stroke();
    ctx.setLineDash([]);
  }

  function frame(t) {
    // phase transitions
    if (phase === "runup" && t - phaseStart >= 750) {
      phase = "bowling"; phaseStart = t; arrivalAt = t + delivery.travelMs;
      els.delivery.textContent = delivery.label + " coming in — pick your shot!";
      updateHud();
    } else if (phase === "bowling" && t - arrivalAt > 340) {
      finishBall(G.resolveShot(delivery, null, 999, rng));
    } else if (phase === "result" && t - phaseStart >= 1500) {
      endOfBall();
    }

    drawStadium(t);
    drawField();
    drawFielders();
    drawStumps(W / 2, 224, 0.55, false);
    drawBowler(t);
    drawStumps(W / 2 + 40, H - 40, 1.25, phase === "result" && lastOutcome && lastOutcome.wicket);
    drawBatsman(t);
    drawBall(t);

    // timing hint ring around the crease while the ball travels
    if (phase === "bowling") {
      var remain = arrivalAt - t;
      ctx.strokeStyle = Math.abs(remain) <= 115 ? "#4ade80" : "rgba(255,255,255,0.5)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(W / 2 + 70, H - 78, 58, 16, 0, 0, 7);
      ctx.stroke();
    }
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  els.bowlBtn.addEventListener("click", bowl);
  els.restartBtn.addEventListener("click", newMatch);
  els.difficulty.addEventListener("change", newMatch);
  els.shotBtns.forEach(function (b) {
    b.addEventListener("click", function () { playShot(b.getAttribute("data-shot")); });
  });
  document.addEventListener("keydown", function (e) {
    var key = e.key.toLowerCase();
    if (key === " " || key === "enter") {
      e.preventDefault();
      if (phase === "ready") bowl();
    }
    var map = { a: "drive", s: "pull", d: "cut", f: "defend" };
    if (map[key]) playShot(map[key]);
  });
  els.shareBtn.addEventListener("click", function () {
    var text = "Street Cricket Champion: I scored " + G.scorecardLine(match) +
      ". Play the chase: https://faryal-anum.github.io/street-cricket-champion/";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        els.shareBtn.textContent = "Score copied!";
        setTimeout(function () { els.shareBtn.textContent = "Copy my score"; }, 1800);
      });
    }
  });

  newMatch();
  requestAnimationFrame(frame);
})();
