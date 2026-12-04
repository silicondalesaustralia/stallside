import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSmsBody, smsSegmentCount, ucs2CodeUnitLength } from "./segments";

test("gsm single segment under 160", () => {
  assert.equal(smsSegmentCount("Hello world"), 1);
  assert.equal(smsSegmentCount("a".repeat(160)), 1);
});

test("gsm boundary 161 → 2 segments", () => {
  assert.equal(smsSegmentCount("a".repeat(161)), 2);
});

test("gsm extended chars count as 2 units (€)", () => {
  // 159 basic + one € (2) = 161 gsm units → 2 segments
  const body = `${"a".repeat(159)}€`;
  assert.equal(smsSegmentCount(body), 2);
});

test("gsm multipart uses 153 per segment", () => {
  assert.equal(smsSegmentCount("a".repeat(153 * 2)), 2);
  assert.equal(smsSegmentCount("a".repeat(153 * 2 + 1)), 3);
});

test("unicode BMP single segment", () => {
  assert.equal(smsSegmentCount("你好"), 1);
  assert.equal(smsSegmentCount("你".repeat(70)), 1);
  assert.equal(smsSegmentCount("你".repeat(71)), 2);
});

test("emoji uses UTF-16 code units (not code points)", () => {
  // 😀 is 1 code point, 2 UTF-16 units
  assert.equal(ucs2CodeUnitLength("😀"), 2);
  assert.equal(smsSegmentCount("😀"), 1);
  // 35 emoji = 70 units → 1 segment; 36 = 72 → 2
  assert.equal(smsSegmentCount("😀".repeat(35)), 1);
  assert.equal(smsSegmentCount("😀".repeat(36)), 2);
  // 71 code points of emoji = 142 units → ceil(142/67)=3 (old bug counted 71 → 2)
  assert.equal(smsSegmentCount("😀".repeat(71)), 3);
});

test("multipart unicode 67 units per segment", () => {
  // 70 units = 1; 71 = 2; 67*2=134 → 2; 135 → 3
  assert.equal(smsSegmentCount("你".repeat(70)), 1);
  assert.equal(smsSegmentCount("你".repeat(71)), 2);
  assert.equal(smsSegmentCount("你".repeat(134)), 2);
  assert.equal(smsSegmentCount("你".repeat(135)), 3);
});

test("analyzeSmsBody reports GSM vs Unicode and remaining capacity", () => {
  const gsm = analyzeSmsBody("Hello");
  assert.equal(gsm.encoding, "GSM-7");
  assert.equal(gsm.segmentCount, 1);
  assert.equal(gsm.remainingInSegment, 160 - gsm.unitCount);

  const uni = analyzeSmsBody("你好");
  assert.equal(uni.encoding, "Unicode");
  assert.equal(uni.segmentCount, 1);
});
