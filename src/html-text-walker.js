"use strict";

const SKIPPED_TAGS = new Set([
  "script",
  "style",
  "pre",
  "code",
  "kbd",
  "samp",
  "tt",
]);

function walkTextNodes(root, visit) {
  for (const child of [...root.childNodes]) {
    if (child.nodeType === child.TEXT_NODE) {
      visit(child);
    } else if (
      child.nodeType === child.ELEMENT_NODE &&
      !SKIPPED_TAGS.has(child.tagName.toLowerCase())
    ) {
      walkTextNodes(child, visit);
    }
  }
}

module.exports = { walkTextNodes };
