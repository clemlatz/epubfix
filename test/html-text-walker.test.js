const test = require("node:test");
const assert = require("node:assert/strict");
const { DOMParser } = require("linkedom");
const { walkTextNodes } = require("../src/html-text-walker.js");

function parse(xhtml) {
  return new DOMParser().parseFromString(xhtml, "application/xhtml+xml");
}

test("walkTextNodes visits every text node in document order", () => {
  const document = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><body>
<p>Bonjour <em>le monde</em> !</p>
</body></html>`);

  const seen = [];
  walkTextNodes(document.documentElement, (node) => seen.push(node.data));

  assert.deepEqual(
    seen.map((s) => s.trim()).filter((s) => s.length > 0),
    ["Bonjour", "le monde", "!"],
  );
});

test("walkTextNodes skips the contents of <script> and <style>", () => {
  const document = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head>
<style>body { color: red; }</style>
<script>var x = "not touched";</script>
</head><body><p>Texte visible</p></body></html>`);

  const seen = [];
  walkTextNodes(document.documentElement, (node) => seen.push(node.data));

  const joined = seen.join(" ");
  assert.ok(!joined.includes("color: red"));
  assert.ok(!joined.includes("not touched"));
  assert.ok(joined.includes("Texte visible"));
});

test("walkTextNodes skips the contents of <pre>, <code>, <kbd>, <samp> and <tt>", () => {
  const document = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><body>
<p>Texte visible</p>
<pre><code>if (a) { b(); }</code></pre>
<p>Appuyez sur <kbd>Entrée</kbd> puis tapez <samp>OK</samp> ou <tt>ancien style</tt>.</p>
</body></html>`);

  const seen = [];
  walkTextNodes(document.documentElement, (node) => seen.push(node.data));

  const joined = seen.join(" ");
  assert.ok(joined.includes("Texte visible"));
  assert.ok(!joined.includes("if (a)"));
  assert.ok(!joined.includes("b();"));
  assert.ok(!joined.includes("Entrée"));
  assert.ok(!joined.includes("OK"));
  assert.ok(!joined.includes("ancien style"));
});

test("walkTextNodes lets the visitor mutate text node data in place", () => {
  const document = parse(`<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><body><p>avant</p></body></html>`);

  walkTextNodes(document.documentElement, (node) => {
    node.data = node.data.toUpperCase();
  });

  assert.ok(document.toString().includes("AVANT"));
});
