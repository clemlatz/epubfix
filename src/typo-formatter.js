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
// The trailing `(?!\/\/)` excludes URL scheme separators (e.g. `https://`):
// that `:` isn't glued punctuation, it's part of the URL syntax.
const GLUED_PUNCTUATION_RE =
  /([a-zA-Zà-ö0-9À-Öø-ÿØ-ßĀ-ʯ…\)»}\]])([:;?!])(?!\/\/)/g;

function repairGluedPunctuation(text) {
  let count = 0;
  const next = text.replace(GLUED_PUNCTUATION_RE, (_match, before, mark) => {
    count += 1;
    return `${before} ${mark}`;
  });
  return [next, count];
}

// Grammalecte's ordinal rules match Roman numerals followed by "è" with a
// trailing `\b`, but JS word boundaries don't treat accented letters as word
// characters: in "Lève-toi" the `\b` falls between "è" and "v", so "Lè" is
// read as the ordinal "Ve/Le" and the accent is dropped ("Leve-toi"). The
// accent is masked while the ordinal rules run whenever a letter follows it.
const ORDINAL_RULES = new Set(["ordinals_exponant", "ordinals_no_exponant"]);
const ROMAN_ACCENT_PREFIX_RE = /\b([XVICL]+)è(?=[a-zA-Zà-ÿ])/g;
const ACCENT_MASK = "\uE000";

function applyRule(text, ruleName) {
  if (!ORDINAL_RULES.has(ruleName)) return formatter.formatTextRuleCount(text, ruleName);
  const masked = text.replace(ROMAN_ACCENT_PREFIX_RE, `$1${ACCENT_MASK}`);
  const [next, count] = formatter.formatTextRuleCount(masked, ruleName);
  return [next.replaceAll(ACCENT_MASK, "è"), count];
}

// Builds a short "before / after" snippet around the first spot where
// oldText and newText diverge, so a rule's effect can be shown to the user
// without dumping the whole (possibly paragraph-long) text node. A rule can
// fire many times across one text node (e.g. thousands of apostrophes in a
// paragraph); we only want a snippet around the FIRST occurrence, so the
// end of the edit is found by resynchronizing the two strings shortly after
// the divergence, rather than by trimming the common suffix of the whole
// text (which would span from the first to the very last occurrence).
const SNIPPET_CONTEXT = 20;
const MAX_EDIT_WINDOW = 60;
const RESYNC_LEN = 5;

function findResync(oldText, newText, start) {
  const oldLen = oldText.length;
  const newLen = newText.length;
  for (let total = 0; total <= MAX_EDIT_WINDOW * 2; total++) {
    for (let di = 0; di <= total; di++) {
      const dj = total - di;
      const i = start + di;
      const j = start + dj;
      if (i > oldLen || j > newLen) continue;

      const remOld = oldLen - i;
      const remNew = newLen - j;
      if (remOld < RESYNC_LEN || remNew < RESYNC_LEN) {
        if (oldText.slice(i) === newText.slice(j)) return { endOld: i, endNew: j };
        continue;
      }
      if (oldText.slice(i, i + RESYNC_LEN) === newText.slice(j, j + RESYNC_LEN)) {
        return { endOld: i, endNew: j };
      }
    }
  }
  return {
    endOld: Math.min(oldLen, start + MAX_EDIT_WINDOW),
    endNew: Math.min(newLen, start + MAX_EDIT_WINDOW),
  };
}

function extractSnippet(oldText, newText) {
  const minLen = Math.min(oldText.length, newText.length);
  let start = 0;
  while (start < minLen && oldText[start] === newText[start]) start++;

  const { endOld, endNew } = findResync(oldText, newText, start);

  const from = Math.max(0, start - SNIPPET_CONTEXT);
  const toOld = Math.min(oldText.length, endOld + SNIPPET_CONTEXT);
  const toNew = Math.min(newText.length, endNew + SNIPPET_CONTEXT);
  const leadingEllipsis = from > 0;

  return {
    before: {
      prefix: oldText.slice(from, start),
      changed: oldText.slice(start, endOld),
      suffix: oldText.slice(endOld, toOld),
      leadingEllipsis,
      trailingEllipsis: toOld < oldText.length,
    },
    after: {
      prefix: newText.slice(from, start),
      changed: newText.slice(start, endNew),
      suffix: newText.slice(endNew, toNew),
      leadingEllipsis,
      trailingEllipsis: toNew < newText.length,
    },
  };
}

function formatWithCounts(text) {
  let current = text;
  const counts = {};
  const examples = {};
  for (const [ruleName, enabled] of formatter.getDefaultOptions()) {
    if (!enabled || EXCLUDED_RULES.has(ruleName)) continue;
    const [next, count] = applyRule(current, ruleName);
    if (count > 0) {
      counts[ruleName] = count;
      examples[ruleName] = extractSnippet(current, next);
    }
    current = next;
  }
  const [repaired, repairCount] = repairGluedPunctuation(current);
  if (repairCount > 0) {
    counts.nbsp_glued_punctuation = repairCount;
    examples.nbsp_glued_punctuation = extractSnippet(current, repaired);
  }
  current = repaired;
  return { text: current, counts, examples };
}

// Human-readable French labels for each rule name, shown in the CLI's
// dry-run summary instead of the raw Grammalecte/internal identifiers.
const RULE_LABELS = {
  ts_units: "Espacement des unités",
  between_words: "Espaces multiples entre les mots",
  before_punctuation: "Espace avant la ponctuation",
  within_parenthesis: "Espaces à l'intérieur des parenthèses",
  within_square_brackets: "Espaces à l'intérieur des crochets",
  within_quotation_marks: "Espaces à l'intérieur des guillemets",
  nbsp_before_punctuation: "Espace insécable avant : ; ? !",
  nbsp_within_quotation_marks: "Espace insécable après « et avant »",
  nbsp_within_numbers: "Espace insécable dans les nombres",
  nnbsp_before_punctuation: "Espace fine insécable avant : ; ? !",
  nnbsp_within_quotation_marks: "Espace fine insécable dans les guillemets",
  nnbsp_within_numbers: "Espace fine insécable dans les nombres",
  nbsp_titles: "Espace insécable dans les titres de civilité",
  nbsp_before_symbol: "Espace insécable avant un symbole",
  nbsp_before_units: "Espace insécable avant une unité",
  nbsp_repair: "Réparation des espaces insécables",
  add_space_after_punctuation: "Espace manquant après la ponctuation",
  add_space_around_hyphens: "Espace autour des tirets",
  add_space_repair: "Réparation des espaces manquants",
  erase_non_breaking_hyphens: "Suppression des tirets insécables",
  ts_apostrophe: "Apostrophe typographique",
  ts_ellipsis: "Points de suspension",
  ts_n_dash_middle: "Tiret demi-cadratin en milieu de phrase",
  ts_m_dash_middle: "Tiret cadratin en milieu de phrase",
  ts_n_dash_start: "Tiret demi-cadratin en début de phrase",
  ts_m_dash_start: "Tiret cadratin en début de phrase",
  ts_quotation_marks: "Guillemets typographiques",
  ts_spell: "Corrections orthotypographiques",
  ts_ligature_ffi_do: "Ligature ffi",
  ts_ligature_ffl_do: "Ligature ffl",
  ts_ligature_fi_do: "Ligature fi",
  ts_ligature_fl_do: "Ligature fl",
  ts_ligature_ff_do: "Ligature ff",
  ts_ligature_ft_do: "Ligature ft",
  ts_ligature_st_do: "Ligature st",
  ts_ligature_fi_undo: "Suppression de la ligature fi",
  ts_ligature_fl_undo: "Suppression de la ligature fl",
  ts_ligature_ff_undo: "Suppression de la ligature ff",
  ts_ligature_ffi_undo: "Suppression de la ligature ffi",
  ts_ligature_ffl_undo: "Suppression de la ligature ffl",
  ts_ligature_ft_undo: "Suppression de la ligature ft",
  ts_ligature_st_undo: "Suppression de la ligature st",
  ordinals_exponant: "Ordinaux en exposant",
  ordinals_no_exponant: "Ordinaux sans exposant",
  etc: "Abréviation « etc. »",
  missing_hyphens: "Trait d'union manquant",
  ma_word: "Correction de mot composé",
  ma_1letter_lowercase: "Lettre isolée en minuscule",
  ma_1letter_uppercase: "Lettre isolée en majuscule",
  nbsp_glued_punctuation: "Espace insécable avant une ponctuation collée",
};

function labelForRule(ruleName) {
  return RULE_LABELS[ruleName] || ruleName;
}

function formatTypography(text) {
  return formatWithCounts(text).text;
}

module.exports = {
  formatTypography,
  formatWithCounts,
  labelForRule,
  RULE_LABELS,
  extractSnippet,
};
