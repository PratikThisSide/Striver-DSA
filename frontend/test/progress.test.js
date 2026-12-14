import test from "node:test";
import assert from "node:assert/strict";
import { progressService } from "../src/services/progress.js";

const storedValues = new Map();
globalThis.localStorage = {
  getItem(key) {
    return storedValues.has(key) ? storedValues.get(key) : null;
  },
  setItem(key, value) {
    storedValues.set(key, String(value));
  },
};

test("session id is stored and reused across page loads", () => {
  const firstSessionId = progressService.getSessionId();
  const storedSessionId = storedValues.get("striver-session-id");

  assert.match(firstSessionId, /^striver-/);
  assert.equal(storedSessionId, firstSessionId);
  assert.equal(progressService.getSessionId(), firstSessionId);
});
