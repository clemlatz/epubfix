const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Epub } = require("@smoores/epub");
const {
  analyzeParagraphIndentCandidates,
  analyzeParagraphIndentConversion,
} = require("../src/css-spacing-fixer.js");

const alwaysEligible = () => true;
const neverEligible = () => false;

test("analyzeParagraphIndentCandidates converts when only margin-bottom is non-zero", () => {
  const css = ".p { margin-bottom: 1em; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-bottom: 0;/);
  assert.match(patchedText, /text-indent: 1\.5em;/);
});

test("analyzeParagraphIndentCandidates converts when only margin-top is non-zero", () => {
  const css = ".p { margin-top: 1em; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-bottom: 0;/);
  assert.match(patchedText, /text-indent: 1\.5em;/);
});

test("analyzeParagraphIndentCandidates converts when both margins are non-zero", () => {
  const css =
    ".calibre1 {\n    display: block;\n    margin-bottom: 1em;\n    margin-top: 1em\n    }\n";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-bottom: 0;/);
  assert.match(patchedText, /text-indent: 1\.5em;/);
});

test("analyzeParagraphIndentCandidates leaves a rule untouched when both margins are already zero", () => {
  const css = ".p { margin-top: 0; margin-bottom: 0; }";
  const { patchedText, count, example } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
  assert.equal(example, null);
});

test("analyzeParagraphIndentCandidates expands the margin shorthand, zeroing top and bottom", () => {
  const css = ".p { margin: 1em 2em; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0;/);
  assert.match(patchedText, /margin-right: 2em;/);
  assert.match(patchedText, /margin-bottom: 0;/);
  assert.match(patchedText, /margin-left: 2em;/);
  assert.match(patchedText, /text-indent: 1\.5em;/);
});

test("analyzeParagraphIndentCandidates preserves !important when expanding the margin shorthand", () => {
  const css = ".p { margin: 1em !important; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0 !important;/);
  assert.match(patchedText, /margin-right: 1em !important;/);
  assert.match(patchedText, /margin-bottom: 0 !important;/);
  assert.match(patchedText, /margin-left: 1em !important;/);
});

test("analyzeParagraphIndentCandidates preserves !important on longhand margin replacements", () => {
  const css = ".p { margin-top: 1em !important; margin-bottom: 1em !important; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0 !important;/);
  assert.match(patchedText, /margin-bottom: 0 !important;/);
});

test("analyzeParagraphIndentCandidates keeps !important independent per longhand margin declaration", () => {
  const css = ".p { margin-top: 1em !important; margin-bottom: 2em; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /margin-top: 0 !important;/);
  assert.match(patchedText, /margin-bottom: 0;/);
  assert.doesNotMatch(patchedText, /margin-bottom: 0 !important/);
});

test("analyzeParagraphIndentCandidates overwrites an existing local text-indent: 0", () => {
  const css = ".p { margin-bottom: 1em; text-indent: 0; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 1);
  assert.match(patchedText, /text-indent: 1\.5em;/);
  assert.doesNotMatch(patchedText, /text-indent: 0;/);
});

test("analyzeParagraphIndentCandidates refuses to touch a margin shorthand containing a function call", () => {
  const css = ".p { margin: calc(1em + 2px) 0 1em 0; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeParagraphIndentCandidates skips rules inside @media blocks", () => {
  const css = "@media (min-width: 1px) { .p { margin-bottom: 1em; } }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeParagraphIndentCandidates skips rules the caller rejects (e.g. class shared with a non-paragraph)", () => {
  const css = ".p { margin-bottom: 1em; }";
  const { patchedText, count } = analyzeParagraphIndentCandidates(css, neverEligible);
  assert.equal(count, 0);
  assert.equal(patchedText, css);
});

test("analyzeParagraphIndentCandidates fixes every eligible rule and reports the first one as the example", () => {
  const css = ".a { margin-bottom: 1em; }\n.b { margin-bottom: 1em; }";
  const { patchedText, count, example } = analyzeParagraphIndentCandidates(css, alwaysEligible);
  assert.equal(count, 2);
  // margin-bottom already existed in source, so its declaration is patched
  // in place; margin-top (missing) and text-indent are synthesized and
  // appended right after it, in that order.
  assert.match(patchedText, /\.a \{ margin-bottom: 0; margin-top: 0; text-indent: 1\.5em; \}/);
  assert.match(patchedText, /\.b \{ margin-bottom: 0; margin-top: 0; text-indent: 1\.5em; \}/);
  assert.equal(example.before.prefix.includes(".a"), true);
  assert.equal(example.after.prefix.includes(".a"), true);
});

async function createCssFixtureEpub(dir, cssText, xhtmlBody) {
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
    ${xhtmlBody}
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

test("analyzeParagraphIndentConversion is eligible and fixes candidate rules when the book has no text-indent anywhere", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-bottom: 1em; }",
    '<p class="calibre1">Un paragraphe.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => true, () => false);

  assert.equal(result.eligible, true);
  assert.equal(result.count, 1);
  assert.equal(result.replacements.length, 1);
  assert.equal(result.replacements[0].id, "style");
  assert.match(result.replacements[0].text, /text-indent: 1\.5em/);
  assert.ok(result.example);
});

test("analyzeParagraphIndentConversion is not eligible when the book already has a text-indent somewhere", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-bottom: 1em; }\n.calibre2 { text-indent: 1em; }",
    '<p class="calibre1">Un paragraphe.</p><p class="calibre2">Un autre.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => true, (selector) => selector === ".calibre2");

  assert.equal(result.eligible, false);
  assert.equal(result.count, 0);
  assert.deepEqual(result.replacements, []);
  assert.equal(result.example, null);
});

test("analyzeParagraphIndentConversion respects intra-rule cascade: a later text-indent overrides an earlier one", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-bottom: 1em; }\n.calibre2 { text-indent: 0; text-indent: 1em; }",
    '<p class="calibre1">Un paragraphe.</p><p class="calibre2">Un autre.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => true, (selector) => selector === ".calibre2");

  // The LAST text-indent declaration (1em, non-zero) is the one that
  // actually applies per CSS cascade, so the book must not be eligible even
  // though a naive first-match regex would have seen "0" first.
  assert.equal(result.eligible, false);
});

test("analyzeParagraphIndentConversion does not mistake a prefixed -epub-text-indent for text-indent", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-bottom: 1em; }\n.calibre2 { -epub-text-indent: 2em; }",
    '<p class="calibre1">Un paragraphe.</p><p class="calibre2">Un autre.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => true, (selector) => selector === ".calibre2");

  // A prefixed property is not the real `text-indent`, so it must not
  // disqualify the book from conversion.
  assert.equal(result.eligible, true);
  assert.equal(result.count, 1);
});

test("analyzeParagraphIndentConversion is not eligible when there are no candidate rules at all", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-top: 0; margin-bottom: 0; }",
    '<p class="calibre1">Un paragraphe.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => true, () => false);

  assert.equal(result.eligible, false);
  assert.equal(result.count, 0);
  assert.deepEqual(result.replacements, []);
});

test("analyzeParagraphIndentConversion skips candidate rules the eligibility callback rejects", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-css-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createCssFixtureEpub(
    dir,
    ".calibre1 { margin-bottom: 1em; }",
    '<p class="calibre1">Un paragraphe.</p>',
  );
  const epub = await Epub.from(fixturePath);
  t.after(() => epub.close());

  const result = await analyzeParagraphIndentConversion(epub, () => false, () => false);

  assert.equal(result.eligible, false);
  assert.equal(result.count, 0);
  assert.deepEqual(result.replacements, []);
});
