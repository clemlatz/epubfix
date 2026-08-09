"use strict";

const { Epub } = require("@smoores/epub");
const { DOMParser } = require("linkedom");
const { walkTextNodes } = require("./html-text-walker.js");
const { formatWithCounts } = require("./typo-formatter.js");
const { analyzeCssSpacing } = require("./css-spacing-fixer.js");
const { selectorMatchesOnlyP, selectorMatchesAnyP } = require("./css-selector-scope.js");

const XHTML_MEDIA_TYPE = "application/xhtml+xml";

async function analyzeEpub(inputPath) {
  const epub = await Epub.from(inputPath);
  const spineItems = await epub.getSpineItems();
  const totalCounts = {};
  const examples = {};
  const perItem = [];

  for (const item of spineItems) {
    if (item.mediaType !== XHTML_MEDIA_TYPE) continue;

    const xhtml = await epub.readItemContents(item.id, "utf-8");
    const document = new DOMParser().parseFromString(xhtml, XHTML_MEDIA_TYPE);
    const replacements = [];

    walkTextNodes(document.documentElement, (textNode) => {
      if (textNode.data.trim().length === 0) return;

      const {
        text,
        counts,
        examples: nodeExamples,
      } = formatWithCounts(textNode.data);
      if (text === textNode.data) return;

      replacements.push({ node: textNode, text });
      for (const [rule, count] of Object.entries(counts)) {
        totalCounts[rule] = (totalCounts[rule] || 0) + count;
        if (!examples[rule]) {
          examples[rule] = nodeExamples[rule];
        }
      }
    });

    perItem.push({ id: item.id, document, replacements });
  }

  const documents = perItem.map(({ document }) => document);
  const cssResult = await analyzeCssSpacing(
    epub,
    (selector) => selectorMatchesOnlyP(selector, documents),
    (selector) => selectorMatchesAnyP(selector, documents),
  );
  if (cssResult.count > 0) {
    totalCounts.paragraph_spacing = cssResult.count;
    examples.paragraph_spacing = cssResult.example;
  }

  return {
    epub,
    perItem,
    totalCounts,
    examples,
    cssReplacements: cssResult.replacements,
  };
}

async function applyAndSave(analysis, outputPath) {
  for (const { id, document, replacements } of analysis.perItem) {
    if (replacements.length === 0) continue;

    for (const { node, text } of replacements) {
      node.data = text;
    }
    await analysis.epub.writeItemContents(id, document.toString(), "utf-8");
  }

  for (const { id, text } of analysis.cssReplacements) {
    await analysis.epub.writeItemContents(id, text, "utf-8");
  }

  await analysis.epub.writeToFile(outputPath);
}

module.exports = { analyzeEpub, applyAndSave };
