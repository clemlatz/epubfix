const test = require("node:test");
const assert = require("node:assert/strict");
const { DOMParser } = require("linkedom");
const { selectorMatchesOnlyP, selectorMatchesAnyP } = require("../src/css-selector-scope.js");

function parse(xhtml) {
  return new DOMParser().parseFromString(xhtml, "application/xhtml+xml");
}

const DOC_A = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p class="calibre1">Un paragraphe.</p>
    <h1 class="calibre6">Titre</h1>
  </body>
</html>`);

const DOC_B = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p class="calibre1">Un autre paragraphe.</p>
  </body>
</html>`);

test("selectorMatchesOnlyP is true when every match, across every document, is a <p>", () => {
  assert.equal(selectorMatchesOnlyP(".calibre1", [DOC_A, DOC_B]), true);
});

test("selectorMatchesOnlyP is false when the selector also matches a non-<p> element", () => {
  assert.equal(selectorMatchesOnlyP(".calibre6", [DOC_A, DOC_B]), false);
});

test("selectorMatchesOnlyP is false when the selector matches nothing at all", () => {
  assert.equal(selectorMatchesOnlyP(".missing", [DOC_A, DOC_B]), false);
});

test("selectorMatchesOnlyP is false for an unsupported/invalid selector", () => {
  assert.equal(selectorMatchesOnlyP(":::broken", [DOC_A, DOC_B]), false);
});

test("selectorMatchesAnyP is true when the selector matches at least one <p>, even if it also matches other elements", () => {
  assert.equal(selectorMatchesAnyP(".calibre6", [DOC_A, DOC_B]), false);
  assert.equal(selectorMatchesAnyP(".calibre1", [DOC_A, DOC_B]), true);
});

test("selectorMatchesAnyP is true when the selector matches a <p> in only one document", () => {
  const DOC_ONLY_HEADING = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <h1 class="shared">Titre</h1>
  </body>
</html>`);
  const DOC_HAS_P = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p class="shared">Un paragraphe.</p>
  </body>
</html>`);
  assert.equal(
    selectorMatchesAnyP(".shared", [DOC_ONLY_HEADING, DOC_HAS_P]),
    true,
  );
});

test("selectorMatchesAnyP is false when the selector matches nothing at all", () => {
  assert.equal(selectorMatchesAnyP(".missing", [DOC_A, DOC_B]), false);
});

test("selectorMatchesAnyP is false for an unsupported/invalid selector", () => {
  assert.equal(selectorMatchesAnyP(":::broken", [DOC_A, DOC_B]), false);
});
