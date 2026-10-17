const test = require("node:test");
const assert = require("node:assert/strict");
const { formatTypography, formatWithCounts } = require("../src/typo-formatter.js");
const { TextFormatter } = require("../vendor/grammalecte/textformatter.js");

test("formatTypography converts a straight apostrophe to a typographic one", () => {
  assert.equal(formatTypography("l'arbre est grand"), "l’arbre est grand");
});

test("formatTypography converts three dots to an ellipsis character", () => {
  assert.equal(formatTypography("Attends..."), "Attends…");
});

test("formatTypography inserts a non-breaking space before a closing exclamation mark", () => {
  const result = formatTypography("Il fait beau !");
  assert.equal(result, "Il fait beau !");
});

test("formatTypography converts straight double quotes to curly quotes", () => {
  assert.equal(
    formatTypography('Il a dit "bonjour" hier'),
    "Il a dit “bonjour” hier",
  );
});

test("formatWithCounts returns the corrected text and a per-rule breakdown", () => {
  const { text, counts } = formatWithCounts('Il a dit "bonjour" hier !');
  assert.equal(text, "Il a dit “bonjour” hier !");
  assert.deepEqual(counts, {
    ts_quotation_marks: 1,
    nbsp_before_punctuation: 1,
  });
});

test("formatWithCounts repairs punctuation glued to a closing guillemet with no space anywhere", () => {
  // Grammalecte's nbsp_before_punctuation only fires when a space already
  // follows the mark, or when the mark is at the end of the string. It
  // misses `moustache?»` (no space before OR after "?"): only the closing
  // guillemet gets its non-breaking space, and "moustache?" stays glued.
  const { text, counts } = formatWithCounts("« Que dirais-tu si je me rasais la moustache?»");
  assert.equal(text, "« Que dirais-tu si je me rasais la moustache ? »");
  assert.equal(counts.nbsp_glued_punctuation, 1);
});

test("formatWithCounts does not insert a non-breaking space in a URL scheme separator", () => {
  // "://" in a URL like https://example.com looks like glued punctuation
  // (letter directly followed by ":") but must not be touched.
  const { text, counts } = formatWithCounts("Voir https://www.albin-michel.fr/livre pour plus.");
  assert.equal(text, "Voir https://www.albin-michel.fr/livre pour plus.");
  assert.equal(counts.nbsp_glued_punctuation, undefined);
});

test("formatWithCounts returns an empty counts object when nothing needs correction", () => {
  const { text, counts } = formatWithCounts("Rien à corriger ici.");
  assert.equal(text, "Rien à corriger ici.");
  assert.deepEqual(counts, {});
});

test("formatWithCounts does not strip leading/trailing whitespace (start_of_paragraph / end_of_paragraph disabled)", () => {
  // The vendored formatter alone WOULD strip this whitespace, because
  // start_of_paragraph/end_of_paragraph assume they see a whole paragraph.
  const formatter = new TextFormatter();
  const [rawText] = formatter.formatTextRuleCount(" leading and trailing ", "start_of_paragraph");
  const [rawText2] = formatter.formatTextRuleCount(rawText, "end_of_paragraph");
  assert.equal(rawText2, "leading and trailing");

  // Our per-node pipeline must NOT apply these rules: whitespace at the
  // boundary of a text node may be significant (e.g. the node is one of
  // several siblings split by inline markup like <em>), so stripping it
  // would corrupt the reassembled paragraph.
  const { text, counts } = formatWithCounts(" leading and trailing ");
  assert.equal(text, " leading and trailing ");
  assert.equal(counts.start_of_paragraph, undefined);
  assert.equal(counts.end_of_paragraph, undefined);
  assert.ok(!Object.prototype.hasOwnProperty.call(counts, "start_of_paragraph"));
  assert.ok(!Object.prototype.hasOwnProperty.call(counts, "end_of_paragraph"));
});

test("formatTypography keeps the accent of words starting with a Roman-numeral letter followed by è", () => {
  assert.equal(formatTypography("Lève-toi, dit Avery"), "Lève-toi, dit Avery");
  assert.equal(formatTypography("Les Cèdres et les Vèpres"), "Les Cèdres et les Vèpres");
});

test("formatTypography still strips the superscript from ordinals", () => {
  assert.equal(formatTypography("le 5ème étage"), "le 5e étage");
});
