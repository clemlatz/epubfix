"use strict";

const { extractSnippet } = require("./typo-formatter.js");

const CSS_MEDIA_TYPE = "text/css";

// Splits a trailing case-insensitive "!important" flag off a declaration
// value, so zero/shorthand-token parsing operates on the bare value while
// the flag can still be reattached to whatever replacement is generated.
function stripImportant(value) {
  const match = value.match(/^(.*?)\s*!\s*important\s*$/i);
  if (!match) return { value: value.trim(), important: false };
  return { value: match[1].trim(), important: true };
}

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
// margin-bottom, plus the value span of a local text-indent declaration if
// one exists: later declarations override earlier ones for the sides they
// touch, matching CSS's own cascade behaviour within a single rule. A
// `margin` shorthand whose value contains a function call (e.g.
// `calc(...)`, `var(...)`) can't be safely split on whitespace - the
// resulting record is marked `unsafe: true` instead of being tokenized, so
// computeBodyPatch can refuse to touch the rule rather than emit corrupted
// CSS. A trailing `!important` flag is split off and tracked separately so
// it can be reattached to whatever replacement text is generated.
function computeEffectiveMargins(body) {
  const declRe = /([a-zA-Z-]+)\s*:\s*([^;]+)/gd;
  let top = null;
  let bottom = null;
  let textIndent = null;

  for (const match of body.matchAll(declRe)) {
    const property = match[1].trim().toLowerCase();
    const rawValue = match[2].trim();
    const [declStart] = match.indices[0];
    const [valueStart, valueRawEnd] = match.indices[2];
    const valueEnd = trimSpanEnd(body, valueStart, valueRawEnd);
    const { value, important } = stripImportant(rawValue);

    if (property === "margin-top") {
      top = { value, important, owner: "longhand", spanStart: valueStart, spanEnd: valueEnd };
    } else if (property === "margin-bottom") {
      bottom = { value, important, owner: "longhand", spanStart: valueStart, spanEnd: valueEnd };
    } else if (property === "margin") {
      const unsafe = value.includes("(");
      const resolved = unsafe ? null : resolveMarginShorthand(value.split(/\s+/));
      const span = { spanStart: declStart, spanEnd: valueEnd };
      const shared = { owner: "shorthand", resolved, unsafe, important, ...span };
      top = { value: unsafe ? null : resolved.top, ...shared };
      bottom = { value: unsafe ? null : resolved.bottom, ...shared };
    } else if (property === "text-indent") {
      textIndent = { spanStart: valueStart, spanEnd: valueEnd };
    }
  }

  return { top, bottom, textIndent };
}

// Given a rule body, returns the list of value-span patches needed to
// convert it to the "classic indent" paragraph style: margin-top and
// margin-bottom both zeroed, text-indent set to INDENT_VALUE. Returns null
// when there's nothing to convert (both margins already zero, or a
// `margin` shorthand involved is unsafe to tokenize - see
// computeEffectiveMargins).
//
// For a `margin` shorthand, one patch replaces the whole declaration with
// four expanded longhands plus text-indent (unless text-indent already
// has a local declaration, in which case a second patch overwrites just
// its value instead of adding a duplicate).
//
// For longhand declarations, each existing declaration (margin-top and/or
// margin-bottom) gets its value patched to "0"; whichever of the two comes
// LAST in source order also gets the missing side (if any) and text-indent
// appended right after its own value, inline in the same patch - so no
// patch ever spans past its own declaration's boundaries. A local
// text-indent declaration, if present, gets its own separate patch instead
// of being duplicated inline.
const INDENT_VALUE = "1.5em";

function computeBodyPatch(body) {
  const { top, bottom, textIndent } = computeEffectiveMargins(body);
  if (!top && !bottom) return null;

  const unsafe =
    (top && top.owner === "shorthand" && top.unsafe) ||
    (bottom && bottom.owner === "shorthand" && bottom.unsafe);
  if (unsafe) return null;

  const topIsZero = !top || isZeroLength(top.value);
  const bottomIsZero = !bottom || isZeroLength(bottom.value);
  if (topIsZero && bottomIsZero) return null;

  if (top && bottom && top.owner === "shorthand") {
    const flag = top.important ? " !important" : "";
    const { right, left } = top.resolved;
    const indentDecl = textIndent ? "" : `; text-indent: ${INDENT_VALUE}`;
    const replacement =
      `margin-top: 0${flag}; margin-right: ${right}${flag}; ` +
      `margin-bottom: 0${flag}; margin-left: ${left}${flag}${indentDecl};`;
    // Fold an already-present trailing ";" into the replaced span too, so
    // appending our own ";" above never produces a double ";;".
    const spanEnd = body[top.spanEnd] === ";" ? top.spanEnd + 1 : top.spanEnd;
    const patches = [{ spanStart: top.spanStart, spanEnd, replacement }];
    if (textIndent) {
      patches.push({ spanStart: textIndent.spanStart, spanEnd: textIndent.spanEnd, replacement: INDENT_VALUE });
    }
    return patches;
  }

  const patches = [];
  if (top) patches.push({ side: "top", spanStart: top.spanStart, spanEnd: top.spanEnd, important: top.important });
  if (bottom) patches.push({ side: "bottom", spanStart: bottom.spanStart, spanEnd: bottom.spanEnd, important: bottom.important });
  patches.sort((a, b) => a.spanStart - b.spanStart);
  for (const patch of patches) patch.replacement = `0${patch.important ? " !important" : ""}`;

  const last = patches[patches.length - 1];
  const missingSide = top && bottom ? null : top ? "bottom" : "top";
  // The missing side has no declaration of its own to draw an !important
  // flag from, so it borrows the flag of the one side that does exist.
  const missingFlag = last.important ? " !important" : "";
  if (missingSide) last.replacement += `; margin-${missingSide}: 0${missingFlag}`;
  if (!textIndent) last.replacement += `; text-indent: ${INDENT_VALUE}`;
  last.replacement += ";";
  // If the original declaration already had a trailing ";" right after its
  // value, fold it into the patched span too, so appending our own ";"
  // above never produces a double ";;".
  last.spanEnd = body[last.spanEnd] === ";" ? last.spanEnd + 1 : last.spanEnd;

  if (textIndent) {
    patches.push({ spanStart: textIndent.spanStart, spanEnd: textIndent.spanEnd, replacement: INDENT_VALUE });
  }

  return patches.map(({ spanStart, spanEnd, replacement }) => ({ spanStart, spanEnd, replacement }));
}

// Analyzes one CSS file's text for paragraph-indent-style conversion
// candidates. `isSelectorEligible` is called with a rule's selector text
// and must return true only when every element that selector matches,
// across the whole book, is a <p> (see css-selector-scope.js). Returns the
// patched text (identical to the input when nothing was fixed), a count of
// rules converted, and a before/after example of the first converted rule
// for the CLI's dry-run report.
function analyzeParagraphIndentCandidates(cssText, isSelectorEligible) {
  const ruleFixes = [];

  for (const rule of scanTopLevelRules(cssText)) {
    if (rule.isAtRule) continue;

    const body = cssText.slice(rule.bodyStart, rule.bodyEnd);
    const patches = computeBodyPatch(body);
    if (!patches) continue;
    if (!isSelectorEligible(rule.selector)) continue;

    ruleFixes.push({
      ruleStart: rule.ruleStart,
      ruleEnd: rule.ruleEnd,
      patches: patches.map((p) => ({
        spanStart: rule.bodyStart + p.spanStart,
        spanEnd: rule.bodyStart + p.spanEnd,
        replacement: p.replacement,
      })),
    });
  }

  if (ruleFixes.length === 0) {
    return { patchedText: cssText, count: 0, example: null };
  }

  const first = ruleFixes[0];
  const before = cssText.slice(first.ruleStart, first.ruleEnd).trim();

  const allPatches = ruleFixes
    .flatMap((fix) => fix.patches)
    .sort((a, b) => b.spanStart - a.spanStart);

  let patchedText = cssText;
  for (const patch of allPatches) {
    patchedText =
      patchedText.slice(0, patch.spanStart) + patch.replacement + patchedText.slice(patch.spanEnd);
  }

  const firstRuleDelta = first.patches.reduce(
    (sum, p) => sum + (p.replacement.length - (p.spanEnd - p.spanStart)),
    0,
  );
  const after = patchedText.slice(first.ruleStart, first.ruleEnd + firstRuleDelta).trim();

  return {
    patchedText,
    count: ruleFixes.length,
    example: extractSnippet(before, after),
  };
}

// Whether `cssText` declares a non-zero text-indent on any rule whose
// selector matches at least one <p> in the book (per `isSelectorAnyP`).
// Used book-wide, across every CSS file, to decide whether the book
// already uses the "classic indent" paragraph style - if it does anywhere,
// no conversion is proposed at all (see design doc's accepted limitations).
function hasNonZeroTextIndentForP(cssText, isSelectorAnyP) {
  for (const rule of scanTopLevelRules(cssText)) {
    if (rule.isAtRule) continue;
    if (!isSelectorAnyP(rule.selector)) continue;

    const body = cssText.slice(rule.bodyStart, rule.bodyEnd);
    // Match only the exact `text-indent` property, not a suffix of a
    // prefixed property like `-epub-text-indent`, and keep the LAST
    // occurrence in source order - within a single rule, CSS cascade rules
    // mean a later declaration of the same property wins over an earlier
    // one (e.g. `text-indent: 0; text-indent: 1em;` is non-zero).
    let lastValue = null;
    for (const match of body.matchAll(/(?<![\w-])text-indent\s*:\s*([^;]+)/g)) {
      lastValue = match[1].trim();
    }
    if (lastValue === null) continue;

    const { value } = stripImportant(lastValue);
    if (!isZeroLength(value)) return true;
  }

  return false;
}

// Reads every text/css manifest item from `epub`. First checks, across all
// of them, whether the book already uses a non-zero text-indent anywhere
// on a <p> - if so, the book is not eligible for conversion and nothing is
// computed further. Otherwise, converts every eligible paragraph-indent
// candidate rule in every file and returns the replacements to write back
// plus the aggregate count/example for the CLI's interactive prompt.
async function analyzeParagraphIndentConversion(epub, isSelectorEligible, isSelectorAnyP) {
  const manifest = await epub.getManifest();
  const cssItems = Object.values(manifest).filter(
    (item) => item.mediaType === CSS_MEDIA_TYPE,
  );

  const cssTexts = new Map();
  for (const item of cssItems) {
    cssTexts.set(item.id, await epub.readItemContents(item.id, "utf-8"));
  }

  for (const cssText of cssTexts.values()) {
    if (hasNonZeroTextIndentForP(cssText, isSelectorAnyP)) {
      return { eligible: false, replacements: [], count: 0, example: null };
    }
  }

  const replacements = [];
  let count = 0;
  let example = null;

  for (const item of cssItems) {
    const cssText = cssTexts.get(item.id);
    const result = analyzeParagraphIndentCandidates(cssText, isSelectorEligible);
    if (result.count === 0) continue;

    replacements.push({ id: item.id, text: result.patchedText });
    count += result.count;
    if (!example) example = result.example;
  }

  return { eligible: count > 0, replacements, count, example };
}

module.exports = { analyzeParagraphIndentCandidates, analyzeParagraphIndentConversion };
