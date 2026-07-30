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

async function createFixtureEpub(dir) {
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
  await epub.addManifestItem(manifestItem, CHAPTER_XHTML, "utf-8");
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
