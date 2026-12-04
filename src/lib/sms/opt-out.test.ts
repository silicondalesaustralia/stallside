import test from "node:test";
import assert from "node:assert/strict";
import { isStartKeyword, isStopKeyword, resolveOptOutType } from "./opt-out";

test("STOP/START keywords", () => {
  assert.equal(isStopKeyword("STOP"), true);
  assert.equal(isStopKeyword("stop please"), true);
  assert.equal(isStopKeyword("please stop"), false);
  assert.equal(isStartKeyword("START"), true);
  assert.equal(isStartKeyword("YES"), true);
});

test("OptOutType prefers provider field", () => {
  assert.equal(resolveOptOutType({ optOutType: "STOP", body: "hello" }), "STOP");
  assert.equal(resolveOptOutType({ optOutType: "START", body: "STOP" }), "START");
  assert.equal(resolveOptOutType({ body: "UNSUBSCRIBE now" }), "STOP");
  assert.equal(resolveOptOutType({ body: "hello" }), null);
});
