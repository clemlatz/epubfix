const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeCssText } = require("../src/css-spacing-fixer.js");

const alwaysEligible = () => true;
const neverEligible = () => false;

test("analyzeCssText zeroes margin-top when both margins are equal and non-zero", () => {
  const css =
    ".calibre1 {\n    display: block;\n    margin-bottom: 1em;\n    margin-top: 1em\n    }\n";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0/);
  assert.match(patchedText, /margin-bottom: 1em/);
});

test("analyzeCssText zeroes margin-top when the two margins differ", () => {
  const css = ".p { margin-top: 0.5em; margin-bottom: 1em; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-bottom: 1em;/);
});

test("analyzeCssText leaves a rule untouched when margin-top is already zero", () => {
  const css = ".p { margin-top: 0; margin-bottom: 1em; }";
  const { patchedText, count, example } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
  assert.equal(example, null);
});

test("analyzeCssText expands the margin shorthand, zeroing only the top", () => {
  const css = ".p { margin: 1em 2em; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-right: 2em;/);
  assert.match(patchedText, /margin-bottom: 1em;/);
  assert.match(patchedText, /margin-left: 2em;/);
});

test("analyzeCssText skips rules inside @media blocks", () => {
  const css =
    "@media (min-width: 1px) { .p { margin-top: 1em; margin-bottom: 1em; } }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeCssText skips rules the caller rejects (e.g. class shared with a non-paragraph)", () => {
  const css = ".p { margin-top: 1em; margin-bottom: 1em; }";
  const { patchedText, count } = analyzeCssText(css, neverEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeCssText fixes every eligible rule and reports the first one as the example", () => {
  const css =
    ".a { margin-top: 1em; margin-bottom: 1em; }\n.b { margin-top: 1em; margin-bottom: 1em; }";
  const { patchedText, count, example } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 2);
  assert.match(patchedText, /\.a \{ margin-top: 0; margin-bottom: 1em; \}/);
  assert.match(patchedText, /\.b \{ margin-top: 0; margin-bottom: 1em; \}/);
  assert.equal(example.before.prefix.includes(".a"), true);
  assert.equal(example.after.prefix.includes(".a"), true);
});
