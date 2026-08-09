const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Epub } = require("@smoores/epub");
const { DOMParser } = require("linkedom");
const { analyzeEpub, applyAndSave } = require("../src/epub-processor.js");

const CHAPTER_XHTML = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Fixture</title></head>
  <body>
    <p>Il a dit "bonjour" hier !</p>
  </body>
</html>`;

async function createFixtureEpub(dir, xhtml = CHAPTER_XHTML) {
  const epub = await Epub.create({
    title: "Fixture",
    language: new Intl.Locale("fr-FR"),
    identifier: randomUUID(),
  });
  const manifestItem = {
    id: "chapter-1",
    href: "XHTML/chapter-1.xhtml",
    mediaType: "application/xhtml+xml",
  };
  await epub.addManifestItem(manifestItem, xhtml, "utf-8");
  await epub.addSpineItem(manifestItem.id);
  const fixturePath = path.join(dir, "fixture.epub");
  await epub.writeToFile(fixturePath);
  await epub.close();
  return fixturePath;
}

test("analyzeEpub reports typographic corrections found in spine content", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createFixtureEpub(dir);
  const analysis = await analyzeEpub(fixturePath);
  t.after(() => analysis.epub.close());

  assert.equal(analysis.totalCounts.ts_quotation_marks, 1);
  assert.equal(analysis.totalCounts.nbsp_before_punctuation, 1);
  assert.equal(analysis.perItem.length, 1);
  assert.equal(analysis.perItem[0].replacements.length, 1);
});

test("applyAndSave writes an epub whose spine content is corrected", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createFixtureEpub(dir);
  const analysis = await analyzeEpub(fixturePath);
  const outputPath = path.join(dir, "fixture_fixed.epub");

  await applyAndSave(analysis, outputPath);
  await analysis.epub.close();

  const reopened = await Epub.from(outputPath);
  const [item] = await reopened.getSpineItems();
  const xhtml = await reopened.readItemContents(item.id, "utf-8");
  await reopened.close();

  const document = new DOMParser().parseFromString(xhtml, "application/xhtml+xml");
  const paragraphText = document.querySelector("p").textContent;

  assert.equal(paragraphText, "Il a dit “bonjour” hier !");
});

const INLINE_MARKUP_XHTML = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Fixture</title></head>
  <body>
    <p>Il a dit <em>bonjour</em> hier, non ?</p>
  </body>
</html>`;

test("applyAndSave does not merge words across inline markup boundaries (start_of_paragraph/end_of_paragraph regression)", async (t) => {
  // Regression test: the pipeline runs formatWithCounts() per DOM text node,
  // not per whole paragraph. A <p> containing an <em> is split by the DOM
  // into three text nodes: "Il a dit ", "bonjour", " hier, non ?". If the
  // vendored start_of_paragraph/end_of_paragraph rules were applied to each
  // node, they would strip the trailing/leading space of "Il a dit " and
  // " hier, non ?", corrupting the reassembled text into
  // "Il a ditbonjourhier, non ?".
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const fixturePath = await createFixtureEpub(dir, INLINE_MARKUP_XHTML);
  const analysis = await analyzeEpub(fixturePath);
  const outputPath = path.join(dir, "fixture_fixed.epub");

  await applyAndSave(analysis, outputPath);
  await analysis.epub.close();

  const reopened = await Epub.from(outputPath);
  const [item] = await reopened.getSpineItems();
  const xhtml = await reopened.readItemContents(item.id, "utf-8");
  await reopened.close();

  const document = new DOMParser().parseFromString(xhtml, "application/xhtml+xml");
  const paragraphText = document.querySelector("p").textContent;

  assert.equal(paragraphText, "Il a dit bonjour hier, non ?");
  assert.ok(paragraphText.includes("dit bonjour"));
  assert.ok(paragraphText.includes("bonjour hier"));
});

test("analyzeEpub also reports and fixes doubled paragraph-spacing CSS rules", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "epubfix-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const epub = await Epub.create({
    title: "Fixture",
    language: new Intl.Locale("fr-FR"),
    identifier: randomUUID(),
  });
  await epub.addManifestItem(
    { id: "style", href: "Styles/style.css", mediaType: "text/css" },
    ".calibre1 { margin-top: 1em; margin-bottom: 1em; }",
    "utf-8",
  );
  const manifestItem = {
    id: "chapter-1",
    href: "XHTML/chapter-1.xhtml",
    mediaType: "application/xhtml+xml",
  };
  await epub.addManifestItem(
    manifestItem,
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p class="calibre1">Un paragraphe.</p>
  </body>
</html>`,
    "utf-8",
  );
  await epub.addSpineItem(manifestItem.id);
  const fixturePath = path.join(dir, "fixture.epub");
  await epub.writeToFile(fixturePath);
  await epub.close();

  const analysis = await analyzeEpub(fixturePath);
  t.after(() => analysis.epub.close());

  assert.equal(analysis.totalCounts.paragraph_spacing, 1);
  assert.ok(analysis.examples.paragraph_spacing);

  const outputPath = path.join(dir, "fixture_fixed.epub");
  await applyAndSave(analysis, outputPath);

  const reopened = await Epub.from(outputPath);
  const css = await reopened.readItemContents("style", "utf-8");
  await reopened.close();

  assert.match(css, /margin-top: 0/);
  assert.match(css, /margin-bottom: 0/);
  assert.match(css, /text-indent: 1\.5em/);
});

