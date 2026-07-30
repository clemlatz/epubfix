const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveOutputPath } = require("../cli.js");

test("resolveOutputPath uses the explicit output argument when given", () => {
  assert.equal(
    resolveOutputPath("mon-livre.epub", "sortie.epub"),
    "sortie.epub",
  );
});

test("resolveOutputPath suffixes with _fixed before the extension when no output argument is given", () => {
  assert.equal(
    resolveOutputPath("mon-livre.epub"),
    "mon-livre_fixed.epub",
  );
});

test("resolveOutputPath handles paths with directories", () => {
  assert.equal(
    resolveOutputPath("./livres/mon-livre.epub"),
    "livres/mon-livre_fixed.epub",
  );
});
