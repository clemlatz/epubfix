"use strict";

function visualizeSpaces(str) {
  return str.replace(/ /g, "‿").replace(/ /g, "‸");
}

// Assembles the visualized (space-marker) text pieces for a "part" object
// ({ prefix, changed, suffix, leadingEllipsis, trailingEllipsis }, as
// produced by extractSnippet() in src/typo-formatter.js and by
// analyzeParagraphIndentConversion() in src/css-spacing-fixer.js), leaving
// how "changed" gets highlighted (ANSI color, CSS class, ...) to the caller.
function visualizeSnippetPart(part) {
  return {
    prefix: visualizeSpaces(part.prefix),
    changed: visualizeSpaces(part.changed),
    suffix: visualizeSpaces(part.suffix),
    leadingEllipsis: part.leadingEllipsis,
    trailingEllipsis: part.trailingEllipsis,
  };
}

module.exports = { visualizeSpaces, visualizeSnippetPart };
