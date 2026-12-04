import test from "node:test";
import assert from "node:assert/strict";
import { isStartKeyword, isStopKeyword } from "./opt-out";

test("STOP keywords", () => {
  assert.equal(isStopKeyword("STOP"), true);
  assert.equal(isStopKeyword("stop please"), true);
  assert.equal(isStopKeyword("UNSUBSCRIBE"), true);
  assert.equal(isStopKeyword("hello"), false);
});

test("START keywords", () => {
  assert.equal(isStartKeyword("START"), true);
  assert.equal(isStartKeyword("YES"), true);
  assert.equal(isStartKeyword("nope"), false);
});
