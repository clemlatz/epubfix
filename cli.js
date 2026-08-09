#!/usr/bin/env node
"use strict";

const { parseArgs } = require("node:util");
const readline = require("node:readline");
const path = require("node:path");
const { analyzeEpub, applyAndSave } = require("./src/epub-processor.js");
const { labelForRule } = require("./src/typo-formatter.js");

function resolveOutputPath(inputPath, outputArg) {
  if (outputArg) return outputArg;
  const normalized = path.normalize(inputPath);
  const ext = path.extname(normalized);
  const base = normalized.slice(0, normalized.length - ext.length);
  return `${base}_fixed${ext}`;
}

// Non-breaking spaces are invisible in a terminal, which would make
// before/after examples for nbsp-related rules look identical. Render them
// with a visible marker instead.
function visualizeSpaces(str) {
  return str.replace(/ /g, "‿").replace(/ /g, "‸");
}

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;

function paint(str, colorCode) {
  if (!useColor || str === "") return str;
  return `\x1b[${colorCode}m${str}\x1b[0m`;
}

function formatSnippet(part, colorCode) {
  const prefix = visualizeSpaces(part.prefix);
  const changed = paint(visualizeSpaces(part.changed), colorCode);
  const suffix = visualizeSpaces(part.suffix);
  const leading = part.leadingEllipsis ? "…" : "";
  const trailing = part.trailingEllipsis ? "…" : "";
  return `${leading}${prefix}${changed}${suffix}${trailing}`;
}

// A single readline interface (and a single async iterator over its lines)
// is reused across every confirm() call in a run. Two independent problems
// rule out calling `readline.createInterface(...).question(...)` fresh per
// call, which is otherwise the obvious approach:
//   1. When stdin is piped (e.g. `echo "y\ny" | epubfix ...`), a fresh
//      interface's internal buffering can swallow input meant for the next
//      question if a new interface is created after the first one closes.
//   2. Piped input delivers all buffered lines synchronously in the same
//      tick. `rl.question()`'s one-shot 'line' listener for the *next*
//      question is only registered after an `await` (a later microtask), so
//      it can miss a 'line' event that already fired. Consuming lines via
//      the interface's async iterator avoids this, since `.next()` just
//      pulls the next already-queued line.
let sharedReadline;
let sharedLines;
function getReadlineLines() {
  if (!sharedReadline) {
    sharedReadline = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    sharedLines = sharedReadline[Symbol.asyncIterator]();
  }
  return sharedLines;
}

async function confirm(question) {
  const lines = getReadlineLines();
  process.stdout.write(`${question} (y/N) `);
  const { value: answer, done } = await lines.next();
  if (done) return false;
  return answer.trim().toLowerCase() === "y";
}

async function main(argv) {
  const { positionals, values } = parseArgs({
    args: argv,
    options: { output: { type: "string", short: "o" } },
    allowPositionals: true,
  });

  const [inputPath] = positionals;
  if (!inputPath) {
    console.error("Usage : epubfix <fichier.epub> [-o <fichier-sortie.epub>]");
    process.exitCode = 1;
    return;
  }

  const outputPath = resolveOutputPath(inputPath, values.output);

  let analysis;
  try {
    analysis = await analyzeEpub(inputPath);
  } catch (err) {
    console.error(`Erreur à l'ouverture du fichier epub : ${err.message}`);
    process.exitCode = 1;
    return;
  }

  try {
    const ruleEntries = Object.entries(analysis.totalCounts);
    const { paragraphIndentConversion } = analysis;

    if (ruleEntries.length === 0 && !paragraphIndentConversion.eligible) {
      console.log("Aucune correction typographique à appliquer.");
      return;
    }

    if (ruleEntries.length > 0) {
      console.log("Corrections trouvées :");
      for (const [rule, count] of ruleEntries) {
        console.log(`\n  ${labelForRule(rule)}: ${count}`);
        const example = analysis.examples[rule];
        if (example) {
          console.log(`    avant : ${formatSnippet(example.before, "31")}`);
          console.log(`    après : ${formatSnippet(example.after, "32")}`);
        }
      }
      console.log();
    }

    if (paragraphIndentConversion.eligible) {
      console.log(
        "Ce livre espace ses paragraphes avec une marge, sans retrait de première ligne.",
      );
      console.log(
        `${paragraphIndentConversion.count} règle(s) CSS pourraient être converties vers le style retrait classique (indentation 1,5 em, sans marge).`,
      );
      const { example } = paragraphIndentConversion;
      if (example) {
        console.log(`  avant : ${formatSnippet(example.before, "31")}`);
        console.log(`  après : ${formatSnippet(example.after, "32")}`);
      }
      console.log();
      const convert = await confirm(
        `Convertir ${paragraphIndentConversion.count} règle(s) de paragraphe vers le style retrait classique ?`,
      );
      if (convert) {
        analysis.cssReplacements.push(...paragraphIndentConversion.replacements);
      }
      console.log();
    }

    if (ruleEntries.length === 0 && analysis.cssReplacements.length === 0) {
      console.log("Aucune correction à appliquer.");
      return;
    }

    const confirmed = await confirm(
      `Appliquer ces corrections et écrire ${outputPath} ?`,
    );
    if (!confirmed) {
      console.log("Annulé.");
      return;
    }

    await applyAndSave(analysis, outputPath);
    console.log(`Fichier corrigé écrit : ${outputPath}`);
  } finally {
    await analysis.epub.close();
  }
}

if (require.main === module) {
  main(process.argv.slice(2))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => {
      sharedReadline?.close();
    });
}

module.exports = { resolveOutputPath, main };
