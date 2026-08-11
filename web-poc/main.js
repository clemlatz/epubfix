import { createApp } from "petite-vue";
import epubProcessorModule from "../src/epub-processor.js";
import typoFormatterModule from "../src/typo-formatter.js";
import snippetFormatterModule from "../src/snippet-formatter.js";

const { analyzeEpub } = epubProcessorModule;
const { labelForRule } = typoFormatterModule;
const { visualizeSnippetPart } = snippetFormatterModule;

// Kept OUTSIDE the petite-vue reactive state on purpose: `analysis.epub`
// wraps zip.js readers/writers and internal mutexes. Vue's reactivity
// recursively wraps state in a Proxy, which can silently break third-party
// class instances that weren't designed to be proxied.
let analysis = null;
let currentFileName = "";

function buildRuleViews(totalCounts, examples) {
  return Object.entries(totalCounts).map(([rule, count]) => {
    const example = examples[rule];
    return {
      key: rule,
      label: labelForRule(rule),
      count,
      before: example ? visualizeSnippetPart(example.before) : null,
      after: example ? visualizeSnippetPart(example.after) : null,
    };
  });
}

function buildParagraphView(paragraphIndentConversion) {
  if (!paragraphIndentConversion.eligible) return null;
  return {
    count: paragraphIndentConversion.count,
    before: paragraphIndentConversion.example
      ? visualizeSnippetPart(paragraphIndentConversion.example.before)
      : null,
    after: paragraphIndentConversion.example
      ? visualizeSnippetPart(paragraphIndentConversion.example.after)
      : null,
  };
}

async function applyAndDownload() {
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

  const bytes = await analysis.epub.writeToArray();
  const blob = new Blob([bytes], { type: "application/epub+zip" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = currentFileName.replace(/\.epub$/i, "_fixed.epub");
  document.body.appendChild(link);
  link.click();
  link.remove();
  return link.download;
}

createApp({
  screen: "idle",
  rules: [],
  paragraph: null,
  convertParagraphs: false,
  noCorrections: false,
  resultMessage: "",
  errorMessage: "",

  async onFileChange(event) {
    const file = event.target.files[0];
    if (!file) return;

    currentFileName = file.name;
    this.screen = "analyzing";

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    try {
      analysis = await analyzeEpub(bytes);
    } catch (err) {
      this.errorMessage = `Erreur à l'ouverture du fichier epub : ${err.message}`;
      this.screen = "error";
      return;
    }

    const ruleEntries = Object.entries(analysis.totalCounts);
    const paragraph = buildParagraphView(analysis.paragraphIndentConversion);

    if (ruleEntries.length === 0 && !paragraph) {
      this.noCorrections = true;
      this.resultMessage = "Aucune correction à appliquer.";
      this.screen = "result";
      return;
    }

    this.rules = buildRuleViews(analysis.totalCounts, analysis.examples);
    this.paragraph = paragraph;
    this.convertParagraphs = false;
    this.screen = "summary";
  },

  async onApply() {
    if (this.convertParagraphs && this.paragraph) {
      analysis.cssReplacements.push(
        ...analysis.paragraphIndentConversion.replacements,
      );
    }
    const downloadedName = await applyAndDownload();
    this.noCorrections = false;
    this.resultMessage = `Fichier corrigé téléchargé : ${downloadedName}`;
    this.screen = "result";
  },

  onRestart() {
    this.screen = "idle";
    this.rules = [];
    this.paragraph = null;
    this.convertParagraphs = false;
    this.noCorrections = false;
    this.resultMessage = "";
    this.errorMessage = "";
    analysis = null;
    currentFileName = "";
  },
}).mount();
