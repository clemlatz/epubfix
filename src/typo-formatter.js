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
  return { text: current, counts };
}

function formatTypography(text) {
  return formatWithCounts(text).text;
}

module.exports = { formatTypography, formatWithCounts };
