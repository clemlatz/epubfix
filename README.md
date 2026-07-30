# epubfix

Command-line tool that automatically corrects French typography in an EPUB file (non-breaking spaces, typographic quotes, curly apostrophes, dashes, etc.), using the typography formatting engine from [Grammalecte](https://www.grammalecte.net/). No data ever leaves your machine: all processing happens locally.

## Installation

```bash
npm install
npm link
```

## Usage

```bash
epubfix my-book.epub -o my-book_fixed.epub
```

- `-o, --output`: path of the corrected file (defaults to `<input-file-name>_fixed.epub`).
- The tool prints the number of corrections found per rule type, then asks for confirmation before writing the corrected file.

## How it works

Only the text nodes of each spine document's XHTML content are modified — HTML structure, attributes, stylesheets, and EPUB metadata are left untouched.

## Known limitations

Typographic rules are applied to each DOM text node independently, not to a whole paragraph at once. Several default-enabled rules rely on `^`/`$` regex anchors (with the multiline flag), so they match at the start/end of a text node rather than the start/end of the actual paragraph. This can misfire in two situations:

- **Inline element boundaries**: any inline markup (`<em>`, `<a>`, `<strong>`, etc.) inside a paragraph splits it into multiple text nodes, exposing a new "start"/"end" at each boundary.
- **Line breaks inside a single text node**: publisher XHTML is frequently hard-wrapped at a fixed column, so a literal newline in the source can produce the same `^`/`$` match in the middle of a paragraph, with no inline markup involved at all. In practice this is arguably the more common of the two triggers.

Four rules are affected: `ts_m_dash_start`, `ts_quotation_marks`, `ma_word`, and the `^Ci (joint|dessous|contre|devant|avant|après|incluse|gît|gisent)` sub-rule of `missing_hyphens`. `start_of_paragraph` and `end_of_paragraph` are disabled entirely, since they hit this same root cause in a more severe way (merging or dropping whitespace across an entire paragraph rather than misfiring on an isolated word). The remaining four rules are a known, accepted v1 limitation, not a bug to report.

## Development

```bash
npm test
```

The typography formatting module (`vendor/grammalecte/textformatter.js`) is vendored from the [algoo/grammalecte](https://github.com/algoo/grammalecte) repository — see `vendor/grammalecte/README.md` for the update procedure (`scripts/update-grammalecte.sh`).

## License

GPL-3.0-only (see `LICENSE`), due to the inclusion of code under that license.
