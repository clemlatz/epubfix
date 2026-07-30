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

Because typographic rules are applied to each DOM text node independently (not to a whole paragraph at once), a small number of rules that assume they see a complete paragraph — for example converting a leading dash into an em-dash for dialogue, or matching an opening/closing quotation mark — can occasionally misfire if the relevant character lands exactly at the boundary of an inline element (e.g. `<em>`, `<a>`, `<strong>`) inside a paragraph. This is rare in practice. Two rules with a more common failure mode (`start_of_paragraph`, `end_of_paragraph`, which strip leading/trailing whitespace) are disabled for this reason. This is a known v1 limitation, not a bug to report.

## Development

```bash
npm test
```

The typography formatting module (`vendor/grammalecte/textformatter.js`) is vendored from the [algoo/grammalecte](https://github.com/algoo/grammalecte) repository — see `vendor/grammalecte/README.md` for the update procedure (`scripts/update-grammalecte.sh`).

## License

GPL-3.0-only (see `LICENSE`), due to the inclusion of code under that license.
