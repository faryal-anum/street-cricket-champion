const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../src/game.js");

function delivery(type) {
  const base = G.DELIVERIES.find((d) => d.type === type);
  return { ...base, travelMs: 1000 };
}

test("seeded RNG is deterministic", () => {
  const a = G.mulberry32(7), b = G.mulberry32(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test("every delivery has a valid best shot", () => {
  for (const d of G.DELIVERIES) assert.ok(G.SHOTS.includes(d.bestShot), d.type);
});

test("higher difficulty bowls faster and sets a bigger target range", () => {
  const rng = () => 0.5;
  const street = G.pickDelivery(rng, "street");
  const stadium = G.pickDelivery(rng, "stadium");
  assert.ok(stadium.travelMs < street.travelMs);
  assert.ok(G.DIFFICULTIES.stadium.targetMin > G.DIFFICULTIES.street.targetMin);
});

test("target always lands inside the difficulty range", () => {
  for (let seed = 0; seed < 60; seed++) {
    const m = G.createMatch({ difficulty: "club", seed });
    assert.ok(m.target >= 32 && m.target <= 42, `seed ${seed}: ${m.target}`);
  }
});

test("timing zones split at the documented boundaries", () => {
  assert.equal(G.timingZone(0), "perfect");
  assert.equal(G.timingZone(-45), "perfect");
  assert.equal(G.timingZone(46), "good");
  assert.equal(G.timingZone(115), "good");
  assert.equal(G.timingZone(200), "okay");
  assert.equal(G.timingZone(320), "poor");
  assert.equal(G.timingZone(321), "missed");
});

test("perfect timing on the right shot is a six, good timing a four", () => {
  assert.equal(G.resolveShot(delivery("yorker"), "drive", 10).runs, 6);
  assert.equal(G.resolveShot(delivery("bouncer"), "pull", -80).runs, 4);
  assert.equal(G.resolveShot(delivery("short"), "cut", 150).runs, 2);
});

test("improvised shots score less than the natural shot", () => {
  assert.equal(G.resolveShot(delivery("yorker"), "pull", 0).runs, 4);
  assert.equal(G.resolveShot(delivery("yorker"), "pull", 90).runs, 2);
  assert.equal(G.resolveShot(delivery("yorker"), "pull", 180).runs, 1);
});

test("defence is safe with decent timing and fatal when very late", () => {
  const safe = G.resolveShot(delivery("inswing"), "defend", 30);
  assert.deepEqual([safe.runs, safe.wicket], [0, false]);
  assert.equal(G.resolveShot(delivery("inswing"), "defend", 150).runs, 1);
  assert.equal(G.resolveShot(delivery("inswing"), "defend", 400).wicket, true);
});

test("offering no shot to a straight ball is bowled; a bouncer can be left", () => {
  assert.equal(G.resolveShot(delivery("length"), null, 999).wicket, true);
  const left = G.resolveShot(delivery("bouncer"), null, 999);
  assert.deepEqual([left.runs, left.wicket, left.kind], [0, false, "leave"]);
});

test("a wild swing at a straight ball loses the wicket, at a wide ball it does not", () => {
  assert.equal(G.resolveShot(delivery("length"), "drive", -500).wicket, true);
  assert.equal(G.resolveShot(delivery("short"), "cut", -500).wicket, false);
});

test("unknown shots are rejected", () => {
  assert.throws(() => G.resolveShot(delivery("length"), "scoop", 0), /Unknown shot/);
});

test("match is won the moment the target is reached", () => {
  const m = G.createMatch({ seed: 3, target: 10 });
  G.applyOutcome(m, { runs: 6, wicket: false });
  assert.equal(m.status, "playing");
  G.applyOutcome(m, { runs: 4, wicket: false });
  assert.equal(m.status, "won");
  assert.equal(G.runsNeeded(m), 0);
});

test("losing all wickets ends the chase; finishing one short is a tie", () => {
  const m = G.createMatch({ seed: 3, target: 30 });
  for (let i = 0; i < 3; i++) G.applyOutcome(m, { runs: 0, wicket: true });
  assert.equal(m.status, "lost");

  const t = G.createMatch({ seed: 3, target: 7, balls: 2 });
  G.applyOutcome(t, { runs: 6, wicket: false });
  G.applyOutcome(t, { runs: 0, wicket: false });
  assert.equal(t.status, "tied");
});

test("required rate reflects runs needed per over", () => {
  const m = G.createMatch({ seed: 3, target: 36, balls: 12 });
  assert.equal(G.requiredRate(m), 18);
  G.applyOutcome(m, { runs: 6, wicket: false });
  assert.ok(Math.abs(G.requiredRate(m) - 16.4) < 0.05);
});

test("ball flight grows toward the bat and bounces at its length", () => {
  const d = delivery("length");
  const early = G.ballFlight(d, 0.1), late = G.ballFlight(d, 0.95);
  assert.ok(late.scale > early.scale);
  assert.ok(G.ballFlight(d, d.length).height < 0.05);
  assert.ok(G.ballFlight(d, 1).height > G.ballFlight(d, d.length).height);
  const bouncer = delivery("bouncer");
  assert.ok(G.ballFlight(bouncer, 1).height > G.ballFlight(d, 1).height);
});

test("every outcome kind has commentary and a scorecard line reads cleanly", () => {
  for (const kind of ["six", "four", "runs", "dot", "wicket", "leave"]) {
    assert.ok(G.commentaryFor(kind, () => 0).length > 8, kind);
  }
  const m = G.createMatch({ seed: 3, target: 36 });
  G.applyOutcome(m, { runs: 4, wicket: false });
  assert.match(G.scorecardLine(m), /^4\/0 \(1 of 12 balls\), target 36$/);
});
