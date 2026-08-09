"use strict";

const { TextFormatter } = require("../vendor/grammalecte/textformatter.js");

const formatter = new TextFormatter();

// These two rules are designed to trim leading/trailing whitespace from a
// WHOLE paragraph. Our pipeline runs formatWithCounts() on individual DOM
// text nodes, not whole paragraphs: a <p> with inline markup (e.g. <em>)
// is split by the DOM into multiple text nodes, each processed separately.
// Applied per-node, these rules strip the space at the boundary of every
// fragment, corrupting text on reassembly (e.g. "dit " + "bonjour" + " hier"
// becomes "ditbonjourhier"). Since we never see a whole paragraph at once in
// this architecture, these rules can never fire correctly here - only
// destructively - so they are excluded entirely.
const EXCLUDED_RULES = new Set(["start_of_paragraph", "end_of_paragraph"]);

// Grammalecte's nbsp_before_punctuation only inserts a non-breaking space
// before :;?! when a space already follows the punctuation (turned into
// nbsp) or when the punctuation is at the very end of the string. It misses
// the case where the punctuation is glued on BOTH sides, e.g. `moustache?»`
// (no space anywhere): nothing there matches either of its sub-rules, so the
// mark stays stuck to the preceding word. This repair pass covers that gap
// by inserting a non-breaking space before :;?! whenever it directly
// follows a word/closing-mark character, regardless of what comes after.
const GLUED_PUNCTUATION_RE =
  /([a-zA-Zà-ö0-9À-Öø-ÿØ-ßĀ-ʯ…\)»}\]])([:;?!])/g;

function repairGluedPunctuation(text) {
  let count = 0;
  const next = text.replace(GLUED_PUNCTUATION_RE, (_match, before, mark) => {
    count += 1;
    return `${before} ${mark}`;
  });
  return [next, count];
}

function formatWithCounts(text) {
  let current = text;
  const counts = {};
  for (const [ruleName, enabled] of formatter.getDefaultOptions()) {
    if (!enabled || EXCLUDED_RULES.has(ruleName)) continue;
    const [next, count] = formatter.formatTextRuleCount(current, ruleName);
    current = next;
    if (count > 0) {
      counts[ruleName] = count;
    }
  }
  const [repaired, repairCount] = repairGluedPunctuation(current);
  current = repaired;
  if (repairCount > 0) {
    counts.nbsp_glued_punctuation = repairCount;
  }
  return { text: current, counts };
}

function formatTypography(text) {
  return formatWithCounts(text).text;
}

module.exports = { formatTypography, formatWithCounts };
