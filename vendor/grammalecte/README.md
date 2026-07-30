# Origin of this vendored file

- **Source**: Firefox extension ["Grammalecte by algoo [fr]"](https://addons.mozilla.org/en-US/firefox/addon/grammalecte-by-algoo-fr/), version 2.3.1.
- **Upstream repository**: https://github.com/algoo/grammalecte
- **Extracted file**: `fr/textformatter.js` (renamed here to `textformatter.js`, content unmodified).
- **License**: GNU GPL v3.0 only (`GPL-3.0-only`). This is why the entire epubfix repository is distributed under GPLv3 (see `LICENSE` at the repo root).

## Why this file and not `text.js`

The Grammalecte repository also has a `text.js` file at its root, whose name is misleading: it only handles sentence/paragraph splitting (`getSentence`, `getParagraph`, `wrap`), not typography formatting. The actual typography correction module is `fr/textformatter.js`, which exposes the `TextFormatter` class.

`textformatter.js` does not depend on `cregex.js`: a single file is enough to vendor.

## Updating

Use `scripts/update-grammalecte.sh` to resynchronize this file with the upstream repository.
