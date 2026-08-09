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

function confirm(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(`${question} (y/N) `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === "y");
    });
  });
}

async function main(argv) {
  const { positionals, values } = parseArgs({
    args: argv,
    options: { output: { type: "string", short: "o" } },
    allowPositionals: true,
  });

  const [inputPath] = positionals;
  if (!inputPath) {
    console.error("Usage: epubfix <file.epub> [-o <output-file.epub>]");
    process.exitCode = 1;
    return;
  }

  const outputPath = resolveOutputPath(inputPath, values.output);

  let analysis;
  try {
    analysis = await analyzeEpub(inputPath);
  } catch (err) {
    console.error(`Error opening the epub file: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  try {
    const ruleEntries = Object.entries(analysis.totalCounts);
    if (ruleEntries.length === 0) {
      console.log("No typographic corrections to apply.");
      return;
    }

    console.log("Corrections found:");
    for (const [rule, count] of ruleEntries) {
      console.log(`  ${labelForRule(rule)}: ${count}`);
      const example = analysis.examples[rule];
      if (example) {
        console.log(`    avant : ${visualizeSpaces(example.before)}`);
        console.log(`    après : ${visualizeSpaces(example.after)}`);
      }
    }

    const confirmed = await confirm(
      `Apply these corrections and write ${outputPath}?`,
    );
    if (!confirmed) {
      console.log("Cancelled.");
      return;
    }

    await applyAndSave(analysis, outputPath);
    console.log(`Corrected file written: ${outputPath}`);
  } finally {
    await analysis.epub.close();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { resolveOutputPath, main };
