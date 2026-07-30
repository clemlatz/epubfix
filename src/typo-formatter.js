"use strict";

const { TextFormatter } = require("../vendor/grammalecte/textformatter.js");

const formatter = new TextFormatter();

function formatWithCounts(text) {
  let current = text;
  const counts = {};
  for (const [ruleName, enabled] of formatter.getDefaultOptions()) {
    if (!enabled) continue;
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
