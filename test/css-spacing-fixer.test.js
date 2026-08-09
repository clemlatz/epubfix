const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Epub } = require("@smoores/epub");
const { analyzeCssText, analyzeCssSpacing } = require("../src/css-spacing-fixer.js");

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

test("analyzeCssText preserves !important when expanding the margin shorthand", () => {
  const css = ".p { margin: 1em !important; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0 !important;/);
  assert.match(patchedText, /margin-right: 1em !important;/);
  assert.match(patchedText, /margin-bottom: 1em !important;/);
  assert.match(patchedText, /margin-left: 1em !important;/);
});

test("analyzeCssText preserves !important on the longhand margin-top replacement", () => {
  const css = ".p { margin-top: 1em !important; margin-bottom: 1em !important; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0 !important;/);
  assert.match(patchedText, /margin-bottom: 1em !important;/);
});

test("analyzeCssText treats an already-zero !important margin as nothing to fix", () => {
  const css = ".p { margin-top: 0 !important; margin-bottom: 1em; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeCssText refuses to touch a margin shorthand containing a function call", () => {
  const css = ".p { margin: calc(1em + 2px) 0 1em 0; }";
  const { patchedText, count } = analyzeCssText(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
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

async function createCssFixtureEpub(dir, cssText) {
  const epub = await Epub.create({
    title: "Fixture",
    language: new Intl.Locale("fr-FR"),
    identifier: randomUUID(),
  });
  await epub.addManifestItem(
    { id: "style", href: "Styles/style.css", mediaType: "text/css" },
    cssText,
    "utf-8",
  );
  const xhtml = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p class="calibre1">Un paragraphe.</p>
  </body>
</html>`;
  await epub.addManifestItem(
    { id: "chapter-1", href: "XHTML/chapter-1.xhtml", mediaType: "application/xhtml+xml" },
    xhtml,
    "utf-8",
  );
  await epub.addSpineItem("chapter-1");
  const fixturePath = path.join(dir, "fixture.epub");
  await epub.writeToFile(fixturePath);
  await epub.close();
  return fixturePath;
}

test("analyzeCssSpacing fixes eligible CSS rules read from the epub manifest", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-top: 1em; margin-bottom: 1em; }",
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeCssSpacing(epub, () => true);

  assert.equal(result.count, 1);
  assert.equal(result.replacements.length, 1);
  assert.equal(result.replacements[0].id, "style");
  assert.match(result.replacements[0].text, /margin-top: 0/);
  assert.ok(result.example);
});

test("analyzeCssSpacing reports no fixes when the CSS has no doubled-spacing rule", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-top: 0; margin-bottom: 1em; }",
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeCssSpacing(epub, () => true);

  assert.equal(result.count, 0);
  assert.deepEqual(result.replacements, []);
  assert.equal(result.example, null);
});

test("analyzeCssSpacing skips rules the eligibility callback rejects", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-top: 1em; margin-bottom: 1em; }",
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeCssSpacing(epub, () => false);

  assert.equal(result.count, 0);
  assert.deepEqual(result.replacements, []);
});
