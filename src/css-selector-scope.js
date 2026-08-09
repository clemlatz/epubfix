"use strict";

// Whether `selector` matches at least one element across `documents`, and
// every element it matches (in every document) is a <p>. Used to avoid
// rewriting a CSS rule whose class is shared with a non-paragraph element
// (e.g. a <blockquote> reusing the same class), which would change
// spacing somewhere the paragraph-indent conversion isn't meant to touch.
function selectorMatchesOnlyP(selector, documents) {
  let matchedAny = false;

  for (const document of documents) {
    let matches;
    try {
      matches = document.querySelectorAll(selector);
    } catch {
      return false;
    }

    for (const element of matches) {
      matchedAny = true;
      if (element.localName !== "p") return false;
    }
  }

  return matchedAny;
}

// Whether `selector` matches at least one <p> element across `documents`.
// Unlike selectorMatchesOnlyP, a match against a non-<p> element elsewhere
// doesn't disqualify it - this is used to detect whether a book uses
// text-indent ANYWHERE on its paragraphs, not to scope a single rule to
// paragraphs exclusively.
function selectorMatchesAnyP(selector, documents) {
  for (const document of documents) {
    let matches;
    try {
      matches = document.querySelectorAll(selector);
    } catch {
      continue;
    }

    for (const element of matches) {
      if (element.localName === "p") return true;
    }
  }

  return false;
}

module.exports = { selectorMatchesOnlyP, selectorMatchesAnyP };
