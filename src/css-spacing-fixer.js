"use strict";

const { extractSnippet } = require("./typo-formatter.js");

const CSS_MEDIA_TYPE = "text/css";

// Resolves the CSS `margin` shorthand's 1-4 space-separated tokens into
// explicit top/right/bottom/left values, per the CSS spec's shorthand
// expansion rules.
function resolveMarginShorthand(tokens) {
  const [top, right = top, bottom = top, left = right] = tokens;
  return { top, right, bottom, left };
}

// Whether a CSS length value is functionally zero (e.g. "0", "0em", "0%").
function isZeroLength(value) {
  return /^0(\.0+)?[a-zA-Z%]*$/.test(value.trim());
}

// Trims trailing whitespace from a [start, end) span within `text` by
// moving `end` backward, so a value replacement doesn't swallow the
// formatting whitespace that precedes the next token or closing brace.
function trimSpanEnd(text, start, end) {
  let trimmed = end;
  while (trimmed > start && /\s/.test(text[trimmed - 1])) trimmed--;
  return trimmed;
}

// Splits `cssText` into its top-level rules (selector + brace-delimited
// body), tracking brace depth so nested content - e.g. the rule blocks
// inside an @media block - doesn't get mistaken for a new top-level rule.
// At-rules (selector starting with `@`) are still yielded, marked
// `isAtRule: true`, so callers can skip them: this pipeline does not look
// inside media queries (see the design doc's accepted limitations).
function scanTopLevelRules(cssText) {
  const rules = [];
  let depth = 0;
  let ruleStart = 0;
  let bodyStart = -1;

  for (let i = 0; i < cssText.length; i++) {
    const char = cssText[i];
    if (char === "{") {
      if (depth === 0) bodyStart = i + 1;
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        const selector = cssText.slice(ruleStart, bodyStart - 1).trim();
        rules.push({
          selector,
          isAtRule: selector.startsWith("@"),
          ruleStart,
          bodyStart,
          bodyEnd: i,
          ruleEnd: i + 1,
        });
        ruleStart = i + 1;
      }
    }
  }

  return rules;
}

// Scans a rule body's declarations in source order and tracks which
// declaration currently determines the effective margin-top and
// margin-bottom: later declarations override earlier ones for the sides
// they touch, matching CSS's own cascade behaviour within a single rule.
function computeEffectiveMargins(body) {
  const declRe = /([a-zA-Z-]+)\s*:\s*([^;]+)/gd;
  let top = null;
  let bottom = null;

  for (const match of body.matchAll(declRe)) {
    const property = match[1].trim().toLowerCase();
    const value = match[2].trim();
    const [declStart] = match.indices[0];
    const [valueStart, valueRawEnd] = match.indices[2];
    const valueEnd = trimSpanEnd(body, valueStart, valueRawEnd);

    if (property === "margin-top") {
      top = { value, owner: "longhand", spanStart: valueStart, spanEnd: valueEnd };
    } else if (property === "margin-bottom") {
      bottom = { value, owner: "longhand", spanStart: valueStart, spanEnd: valueEnd };
    } else if (property === "margin") {
      const resolved = resolveMarginShorthand(value.split(/\s+/));
      const span = { spanStart: declStart, spanEnd: valueEnd };
      top = { value: resolved.top, owner: "shorthand", resolved, ...span };
      bottom = { value: resolved.bottom, owner: "shorthand", resolved, ...span };
    }
  }

  return { top, bottom };
}

// Given a rule body, returns the patch needed to zero out margin-top when
// both margin-top and margin-bottom are non-zero, or null if the rule
// isn't a doubled-spacing candidate.
function computeBodyPatch(body) {
  const { top, bottom } = computeEffectiveMargins(body);
  if (!top || !bottom) return null;
  if (isZeroLength(top.value) || isZeroLength(bottom.value)) return null;

  if (top.owner === "longhand") {
    return { spanStart: top.spanStart, spanEnd: top.spanEnd, replacement: "0" };
  }

  const { right, bottom: shorthandBottom, left } = top.resolved;
  const replacement =
    `margin-top: 0; margin-right: ${right}; ` +
    `margin-bottom: ${shorthandBottom}; margin-left: ${left}`;
  return { spanStart: top.spanStart, spanEnd: top.spanEnd, replacement };
}

// Analyzes one CSS file's text for paragraph-spacing fixes. `isSelectorEligible`
// is called with a rule's selector text and must return true only when every
// element that selector matches, across the whole book, is a <p> (see
// css-selector-scope.js). Returns the patched text (identical to the input
// when nothing was fixed), a count of rules fixed, and a before/after
// example of the first fixed rule for the CLI's dry-run report.
function analyzeCssText(cssText, isSelectorEligible) {
  const fixes = [];

  for (const rule of scanTopLevelRules(cssText)) {
    if (rule.isAtRule) continue;

    const body = cssText.slice(rule.bodyStart, rule.bodyEnd);
    const patch = computeBodyPatch(body);
    if (!patch) continue;
    if (!isSelectorEligible(rule.selector)) continue;

    fixes.push({
      ruleStart: rule.ruleStart,
      ruleEnd: rule.ruleEnd,
      spanStart: rule.bodyStart + patch.spanStart,
      spanEnd: rule.bodyStart + patch.spanEnd,
      replacement: patch.replacement,
    });
  }

  if (fixes.length === 0) {
    return { patchedText: cssText, count: 0, example: null };
  }

  const first = fixes[0];
  const before = cssText.slice(first.ruleStart, first.ruleEnd).trim();
  const delta = first.replacement.length - (first.spanEnd - first.spanStart);

  let patchedText = cssText;
  for (let i = fixes.length - 1; i >= 0; i--) {
    const fix = fixes[i];
    patchedText =
      patchedText.slice(0, fix.spanStart) + fix.replacement + patchedText.slice(fix.spanEnd);
  }

  const after = patchedText.slice(first.ruleStart, first.ruleEnd + delta).trim();

  return { patchedText, count: fixes.length, example: extractSnippet(before, after) };
}

// Reads every text/css manifest item from `epub`, fixes doubled-spacing
// rules in each, and returns the replacements to write back plus the
// aggregate count/example for the CLI's dry-run report.
async function analyzeCssSpacing(epub, isSelectorEligible) {
  const manifest = await epub.getManifest();
  const cssItems = Object.values(manifest).filter(
    (item) => item.mediaType === CSS_MEDIA_TYPE,
  );

  const replacements = [];
  let count = 0;
  let example = null;

  for (const item of cssItems) {
    const cssText = await epub.readItemContents(item.id, "utf-8");
    const result = analyzeCssText(cssText, isSelectorEligible);
    if (result.count === 0) continue;

    replacements.push({ id: item.id, text: result.patchedText });
    count += result.count;
    if (!example) example = result.example;
  }

  return { replacements, count, example };
}

module.exports = { analyzeCssText, analyzeCssSpacing };
