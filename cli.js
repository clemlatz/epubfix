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
      console.log(`\n  ${labelForRule(rule)}: ${count}`);
      const example = analysis.examples[rule];
      if (example) {
        console.log(`    avant : ${formatSnippet(example.before, "31")}`);
        console.log(`    après : ${formatSnippet(example.after, "32")}`);
      }
    }

    console.log();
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
