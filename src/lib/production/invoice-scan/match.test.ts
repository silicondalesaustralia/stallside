import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchMaterial } from "./match";

const materials = [
  { id: "flour", name: "Bread flour", supplier: "Bakers Supply" },
  { id: "choc", name: "Dark chocolate chips", supplier: null },
  { id: "butter", name: "Butter", supplier: null },
  { id: "alexa-butter", name: "Butter (Alexa)", supplier: "Hills Wholesale" },
  { id: "alexa-flour", name: "Bread flour (Alexa)", supplier: "Hills Wholesale" },
];

describe("matchMaterial", () => {
  it("matches on the material's words appearing in the line", () => {
    assert.equal(matchMaterial("Laucke Bread Flour 12.5kg", null, materials), "flour");
    assert.equal(matchMaterial("Callebaut dark choc chips 2.5KG", null, materials), "choc");
    assert.equal(matchMaterial("Dark Chocolate Chips 1kg x2", null, materials), "choc");
    assert.equal(matchMaterial("Unsalted butter 500g", null, materials), "butter");
  });

  it("ignores parenthetical tags like (Alexa) when scoring", () => {
    assert.equal(
      matchMaterial("Butter 2kg", "Hills Wholesale Foods", [
        { id: "alexa-butter", name: "Butter (Alexa)", supplier: "Hills Wholesale" },
      ]),
      "alexa-butter",
    );
    assert.equal(
      matchMaterial("Bread flour 12.5kg", "Hills Wholesale Foods", [
        { id: "alexa-flour", name: "Bread flour (Alexa)", supplier: "Hills Wholesale" },
      ]),
      "alexa-flour",
    );
  });

  it("returns null for unrelated lines so the review can create a new material", () => {
    assert.equal(matchMaterial("Delivery fee", null, materials), null);
    assert.equal(matchMaterial("Honey 500g", null, materials), null);
    assert.equal(matchMaterial("Rolled oats 1kg", null, materials), null);
  });
});
