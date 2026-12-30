// Headless smoke test: load game.js + app.js with a stub DOM/canvas and
// drive a full ball (bowl -> shot) to prove the real drawing code runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function makeEl() {
  return {
    textContent: "", innerHTML: "", className: "", disabled: false,
    value: "club", style: {},
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    getAttribute(name) { return this["data-" + name] || "drive"; }
  };
}

test("app boots, bowls a ball and resolves a shot without errors", () => {
  const drawCalls = { count: 0 };
  const gradient = { addColorStop() {} };
  const ctxStub = new Proxy({}, {
    get(target, prop) {
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => gradient;
      if (typeof prop === "string") {
        return (...args) => { drawCalls.count++; };
      }
      return undefined;
    },
    set() { return true; }
  });

  const elements = {};
  const shotBtns = ["drive", "pull", "cut", "defend"].map((shot) => {
    const el = makeEl();
    el["data-shot"] = shot;
    return el;
  });
  const canvas = makeEl();
  canvas.width = 960; canvas.height = 540;
  canvas.getContext = () => ctxStub;
  elements.game = canvas;

  let rafCallback = null;
  let clock = 0;
  const sandbox = {
    console,
    performance: { now: () => clock },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {},
    requestAnimationFrame(fn) { rafCallback = fn; },
    setTimeout(fn) { fn(); return 0; },
    document: {
      getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
      querySelectorAll(sel) { return sel === "[data-shot]" ? shotBtns : []; },
      addEventListener() {}
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const root = path.join(__dirname, "..");
  vm.runInContext(fs.readFileSync(path.join(root, "src/game.js"), "utf8"), sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "src/app.js"), "utf8"), sandbox);

  const frame = (t) => { clock = t; const fn = rafCallback; rafCallback = null; fn(t); };
  frame(0);
  assert.ok(drawCalls.count > 100, `expected a full scene, got ${drawCalls.count} draw calls`);

  // Bowl, let the run-up finish, then drive the ball near arrival.
  elements.bowl.listeners.click();
  frame(100);
  frame(900);            // run-up done -> bowling, arrival ~900+travel
  frame(1500);
  shotBtns[0].listeners.click(); // drive
  frame(1600);
  assert.match(elements.result.textContent, /SIX|FOUR|run|Dot|WICKET/);
  frame(3400);           // result phase ends -> ready again
  assert.equal(elements.bowl.disabled, false);
});
