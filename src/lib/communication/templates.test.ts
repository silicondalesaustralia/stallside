import assert from "node:assert/strict";
import { test } from "node:test";
import { compileEmailDocument } from "./email-compile";
import { parseEmailDocument } from "./email-document";
import {
  COMMUNICATION_TEMPLATES,
  findCommunicationTemplate,
  templateToDocument,
} from "./templates";

test("every template is a valid EmailDocument that compiles", () => {
  for (const t of COMMUNICATION_TEMPLATES) {
    const doc = templateToDocument(t.key, "https://shop.test");
    assert.equal(parseEmailDocument(doc)?.version, 1);
    const html = compileEmailDocument(doc, { businessName: "Test Farm" });
    assert.match(html, /max-width:600px/);
    assert.ok(doc.blocks.length > 0, t.key);
  }
});

test("templateToDocument fills empty button urls with shopUrl", () => {
  const doc = templateToDocument("restock", "https://shop.test/stand");
  const button = doc.blocks.find((b) => b.type === "button");
  assert.ok(button && button.type === "button");
  assert.equal(button.url, "https://shop.test/stand");
});

test("findCommunicationTemplate returns null for unknown keys", () => {
  assert.equal(findCommunicationTemplate("nope"), null);
  assert.ok(findCommunicationTemplate("sale"));
});
