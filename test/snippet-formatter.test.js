const test = require("node:test");
const assert = require("node:assert/strict");
const {
  visualizeSpaces,
  visualizeSnippetPart,
} = require("../src/snippet-formatter.js");

test("visualizeSpaces replaces a non-breaking space with the undertie marker", () => {
  assert.equal(visualizeSpaces("mot mot"), "mot‿mot");
});

test("visualizeSpaces leaves non-space characters untouched", () => {
  assert.equal(visualizeSpaces("mot-mot"), "mot-mot");
});

test("visualizeSnippetPart visualizes spaces in prefix, changed, and suffix", () => {
  const result = visualizeSnippetPart({
    prefix: "un ",
    changed: "test ",
    suffix: "ici",
    leadingEllipsis: true,
    trailingEllipsis: false,
  });
  assert.equal(result.prefix, "un‿");
  assert.equal(result.changed, "test‿");
  assert.equal(result.suffix, "ici");
});

test("visualizeSnippetPart preserves leadingEllipsis and trailingEllipsis unchanged", () => {
  const result = visualizeSnippetPart({
    prefix: "",
    changed: "x",
    suffix: "",
    leadingEllipsis: true,
    trailingEllipsis: true,
  });
  assert.equal(result.leadingEllipsis, true);
  assert.equal(result.trailingEllipsis, true);
});
