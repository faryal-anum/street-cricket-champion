// Street Cricket Champion — pure game logic. No DOM, so it is unit tested directly.
// Works in the browser (window.CricketGame) and in Node (module.exports).
(function (global) {
  "use strict";

  // Deterministic RNG so a match seed always produces the same deliveries.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var SHOTS = ["drive", "pull", "cut", "defend"];

  // Each delivery has a natural answer. Playing it with good timing scores big;
  // improvising still scores, but mistiming the wrong shot is how wickets fall.
  var DELIVERIES = [
    { type: "yorker",   label: "Yorker",        bestShot: "drive",  speed: 1.18, line: 0.0,  length: 0.96 },
    { type: "length",   label: "Good length",   bestShot: "drive",  speed: 1.0,  line: 0.12, length: 0.78 },
    { type: "bouncer",  label: "Bouncer",       bestShot: "pull",   speed: 1.08, line: -0.08, length: 0.42 },
    { type: "short",    label: "Short and wide", bestShot: "cut",   speed: 0.96, line: 0.62, length: 0.5 },
    { type: "slower",   label: "Slower ball",   bestShot: "drive",  speed: 0.72, line: -0.18, length: 0.82 },
    { type: "inswing",  label: "Inswinger",     bestShot: "drive",  speed: 1.05, line: -0.42, length: 0.86 },
    { type: "outswing", label: "Outswinger",    bestShot: "cut",    speed: 1.02, line: 0.48, length: 0.8 },
    { type: "legside",  label: "Down leg side", bestShot: "pull",   speed: 0.94, line: -0.58, length: 0.7 }
  ];

  var DIFFICULTIES = {
    street:  { label: "Street",  travelMs: 1250, targetMin: 26, targetMax: 34 },
    club:    { label: "Club",    travelMs: 1020, targetMin: 32, targetMax: 42 },
    stadium: { label: "Stadium", travelMs: 820,  targetMin: 38, targetMax: 50 }
  };

  function pickDelivery(rng, difficultyKey) {
    var d = DELIVERIES[Math.floor(rng() * DELIVERIES.length)];
    var diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.club;
    return {
      type: d.type, label: d.label, bestShot: d.bestShot,
      line: d.line, length: d.length,
      travelMs: Math.round(diff.travelMs / d.speed)
    };
  }

  // Timing zones in milliseconds either side of the ball reaching the bat.
  function timingZone(errorMs) {
    var a = Math.abs(errorMs);
    if (a <= 45) return "perfect";
    if (a <= 115) return "good";
    if (a <= 200) return "okay";
    if (a <= 320) return "poor";
    return "missed";
  }

  var COMMENTARY = {
    six: ["Launched into the night sky — that is huge!", "Clean strike, the crowd is on its feet!", "Picked the length early and sent it all the way!"],
    four: ["Threaded through the gap, races to the rope!", "Beautiful timing, no need to run for that!", "Cracked away — the fielders just watch it go!"],
    runs: ["Worked into the gap, sharp running.", "Placed it well and they scamper through.", "Soft hands, quick feet, runs added."],
    dot: ["Beaten! No run, pressure builds.", "Solid defence, nothing doing.", "Dot ball — the bowler wins that one."],
    wicket: ["Gone! The stumps are shattered!", "Edged and taken — big wicket!", "That is the breakthrough, the crowd roars!"],
    leave: ["Left alone, well judged.", "Ducked under it, no risk taken."]
  };

  function commentaryFor(kind, rng) {
    var lines = COMMENTARY[kind] || COMMENTARY.dot;
    return lines[Math.floor((rng || Math.random)() * lines.length)];
  }

  // Resolve one ball. timingErrorMs: negative = swung early, positive = late.
  // shot === null means the batter offered no shot.
  function resolveShot(delivery, shot, timingErrorMs, rng) {
    rng = rng || Math.random;
    if (!shot) {
      if (delivery.type === "bouncer" || delivery.type === "short") {
        return { runs: 0, wicket: false, kind: "leave", label: "Left alone", commentary: commentaryFor("leave", rng) };
      }
      return { runs: 0, wicket: true, kind: "wicket", label: "Bowled, no shot offered", commentary: commentaryFor("wicket", rng) };
    }
    if (SHOTS.indexOf(shot) === -1) throw new Error("Unknown shot: " + shot);

    var zone = timingZone(timingErrorMs);
    var rightShot = shot === delivery.bestShot;

    if (shot === "defend") {
      if (zone === "perfect" || zone === "good") {
        return { runs: 0, wicket: false, kind: "dot", label: "Dead bat defence", commentary: commentaryFor("dot", rng) };
      }
      if (zone === "okay") {
        return { runs: 1, wicket: false, kind: "runs", label: "Nudged away for one", commentary: commentaryFor("runs", rng) };
      }
      return { runs: 0, wicket: true, kind: "wicket", label: "Through the gate!", commentary: commentaryFor("wicket", rng) };
    }

    if (zone === "missed") {
      // A wild swing at a straight ball is fatal; at a wide/short ball it is just a miss.
      var straight = Math.abs(delivery.line) < 0.45 && delivery.type !== "bouncer";
      if (straight) {
        return { runs: 0, wicket: true, kind: "wicket", label: "Swing and a miss — bowled!", commentary: commentaryFor("wicket", rng) };
      }
      return { runs: 0, wicket: false, kind: "dot", label: "Swing and a miss", commentary: commentaryFor("dot", rng) };
    }
    if (zone === "poor") {
      if (!rightShot && rng() < 0.55) {
        return { runs: 0, wicket: true, kind: "wicket", label: "Mistimed, straight to a fielder!", commentary: commentaryFor("wicket", rng) };
      }
      return { runs: 0, wicket: false, kind: "dot", label: "Mistimed, no run", commentary: commentaryFor("dot", rng) };
    }
    if (rightShot) {
      if (zone === "perfect") return { runs: 6, wicket: false, kind: "six", label: "SIX!", commentary: commentaryFor("six", rng) };
      if (zone === "good") return { runs: 4, wicket: false, kind: "four", label: "FOUR!", commentary: commentaryFor("four", rng) };
      return { runs: 2, wicket: false, kind: "runs", label: "Two runs", commentary: commentaryFor("runs", rng) };
    }
    // Improvised shot: still scores with good timing, never a boundary off "okay".
    if (zone === "perfect") return { runs: 4, wicket: false, kind: "four", label: "Improvised FOUR!", commentary: commentaryFor("four", rng) };
    if (zone === "good") return { runs: 2, wicket: false, kind: "runs", label: "Two runs", commentary: commentaryFor("runs", rng) };
    return { runs: 1, wicket: false, kind: "runs", label: "Single", commentary: commentaryFor("runs", rng) };
  }

  function createMatch(options) {
    options = options || {};
    var difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : "club";
    var rng = mulberry32(options.seed != null ? options.seed : 1);
    var diff = DIFFICULTIES[difficulty];
    var target = options.target != null
      ? options.target
      : diff.targetMin + Math.floor(rng() * (diff.targetMax - diff.targetMin + 1));
    return {
      difficulty: difficulty,
      target: target,
      ballsTotal: options.balls != null ? options.balls : 12,
      wicketsTotal: options.wickets != null ? options.wickets : 3,
      score: 0, wicketsLost: 0, ballsBowled: 0,
      history: [], status: "playing" // playing | won | lost | tied
    };
  }

  function applyOutcome(state, outcome) {
    if (state.status !== "playing") return state;
    state.ballsBowled += 1;
    state.score += outcome.runs;
    if (outcome.wicket) state.wicketsLost += 1;
    state.history.push(outcome.wicket ? "W" : String(outcome.runs));
    if (state.score >= state.target) state.status = "won";
    else if (state.wicketsLost >= state.wicketsTotal || state.ballsBowled >= state.ballsTotal) {
      state.status = state.score === state.target - 1 ? "tied" : "lost";
    }
    return state;
  }

  function ballsLeft(state) { return state.ballsTotal - state.ballsBowled; }
  function runsNeeded(state) { return Math.max(0, state.target - state.score); }
  function requiredRate(state) {
    var left = ballsLeft(state);
    if (left <= 0) return 0;
    return Math.round((runsNeeded(state) / left) * 60) / 10; // runs per over
  }

  function scorecardLine(state) {
    return state.score + "/" + state.wicketsLost +
      " (" + state.ballsBowled + " of " + state.ballsTotal + " balls), target " + state.target;
  }

  // Ball position along the pitch for the renderer. t: 0 at release, 1 at the bat.
  // Returns perspective scale (ball grows as it approaches) and bounce height 0..1.
  function ballFlight(delivery, t) {
    var clamped = Math.max(0, Math.min(1, t));
    var bounceAt = delivery.length; // fraction of the journey where it pitches
    var height;
    if (clamped < bounceAt) {
      height = 1 - clamped / bounceAt; // falling from the hand
    } else {
      var after = (clamped - bounceAt) / Math.max(0.0001, 1 - bounceAt);
      height = Math.sin(after * Math.PI * 0.5) * (delivery.type === "bouncer" ? 1 : 0.45);
    }
    return {
      progress: clamped,
      scale: 0.35 + clamped * clamped * 1.5,
      height: height,
      lateral: delivery.line * clamped
    };
  }

  var api = {
    mulberry32: mulberry32, SHOTS: SHOTS, DELIVERIES: DELIVERIES,
    DIFFICULTIES: DIFFICULTIES, pickDelivery: pickDelivery,
    timingZone: timingZone, resolveShot: resolveShot,
    createMatch: createMatch, applyOutcome: applyOutcome,
    ballsLeft: ballsLeft, runsNeeded: runsNeeded, requiredRate: requiredRate,
    scorecardLine: scorecardLine, ballFlight: ballFlight,
    commentaryFor: commentaryFor
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.CricketGame = api;
})(typeof window !== "undefined" ? window : globalThis);
