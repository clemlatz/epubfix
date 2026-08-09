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

## Règles de correction

Chaque règle ci-dessous est illustrée par un exemple avant/après au format diff. Sauf mention contraire (« exemple fictif »), l'exemple est un cas réel rencontré en passant *Les Trois Mousquetaires* d'Alexandre Dumas (édition ebooksgratuits.org) dans l'outil. Les espaces insécables et fines insécables, invisibles à l'écran, sont rendues visibles par les marqueurs `‿` (espace insécable) et `‸` (espace fine insécable) — comme dans la sortie du CLI.

### `ts_units` — Espacement des unités

insère un point médian (`·`) entre une grandeur composée et son unité (N·m, W·h, Pa·s…). *(exemple fictif)*

```diff
- …it un couple de 10 N.m sur la charnière.
+ …it un couple de 10 N·m sur la charnière.
```

### `between_words` — Espaces multiples entre les mots

réduit toute séquence de plusieurs espaces (normales ou insécables) à une seule espace.

```diff
- ↵  LES TROIS PRÉSENTS D…
+ ↵ LES TROIS PRÉSENTS D…
```

### `before_punctuation` — Espace avant la ponctuation

supprime l'espace indûment placée avant une virgule ou des points de suspension. *(exemple fictif)*

```diff
- Vous avez raison , mon ami.
+ Vous avez raison, mon ami.
```

### `within_parenthesis` — Espaces à l'intérieur des parenthèses

supprime les espaces juste après « ( » et juste avant « ) ». *(exemple fictif)*

```diff
- Il partit ( sans un mot ) pour L…
+ Il partit (sans un mot) pour Lo…
```

### `within_square_brackets` — Espaces à l'intérieur des crochets

idem, pour « [ » et « ] ». *(exemple fictif)*

```diff
- Le mousquetaire [ d'Artagnan ] dégaina…
+ Le mousquetaire [d'Artagnan] dégaina.
```

### `within_quotation_marks` — Espaces à l'intérieur des guillemets anglais

supprime les espaces juste après « “ » et juste avant « ” ». *(exemple fictif)*

```diff
- “ Touchez du bois ” mu…
+ “Touchez du bois” mur…
```

### `nbsp_before_punctuation` — Espace insécable avant : ; ? !

remplace l'espace normale précédant ces signes par une espace insécable.

```diff
- …née un seul instant…?
+ …née un seul instant…‿?
```

### `nbsp_within_quotation_marks` — Espace insécable après « et avant »

normalise en espace insécable l'espace de part et d'autre des guillemets français.

```diff
- …est-ce pas, Aramis‿? » dit Porthos se tou…
+ …est-ce pas, Aramis‿?‿» dit Porthos se tou…
```

### `nbsp_within_numbers` — Espace insécable dans les nombres

normalise en espace insécable classique l'espace fine insécable séparant les groupes de chiffres d'un nombre. *(exemple fictif)*

```diff
- …cardinal comptait 20‸000 hommes.
+ …cardinal comptait 20‿000 hommes.
```

### `nbsp_before_symbol` — Espace insécable avant un symbole

insère une espace insécable avant `% ‰ € $ £ ¥ ° Ω ℃`. *(exemple fictif)*

```diff
- Il perdit 50% de sa fortune au j…
+ Il perdit 50‿% de sa fortune au j…
```

### `nbsp_before_units` — Espace insécable avant une unité

insère une espace insécable entre une valeur numérique et son unité (km, kg, Hz, dB…).

```diff
- …coups‿! Le nombre 13 m’a toujours été fat…
+ …coups‿! Le nombre 13‿m’a toujours été fat…
```

### `nbsp_repair` — Réparation des espaces insécables

supprime l'espace parasite entre une parenthèse/un crochet ouvrant et une ponctuation collée juste derrière. Exemple isolé : dans le pipeline complet cette règle ne se déclenche pratiquement jamais, car `within_parenthesis`/`within_square_brackets` ont déjà nettoyé cette espace avant qu'elle n'intervienne. *(exemple fictif)*

```diff
- Quelle audace ( !) s'écria Porthos.
+ Quelle audace (!) s'écria Porthos.
```

### `add_space_after_punctuation` — Espace manquante après la ponctuation

ajoute l'espace absente après `; ! …` lorsqu'un mot suit immédiatement.

```diff
- –‿Oh‿!elle avait beau dire…
+ –‿Oh‿! elle avait beau dire…
```

### `add_space_around_hyphens` — Espace autour des tirets

ajoute l'espace manquante après un tiret isolé utilisé en incise.

```diff
- «‿P. -S. – Selon les désir…
+ «‿P. - S. – Selon les désir…
```

### `add_space_repair` — Réparation des espaces manquantes

corrige un artefact d'espacement très spécifique hérité du moteur Grammalecte (motif `DnT,` suivi d'un mot collé) ; ce motif ne se rencontre pas dans une prose ordinaire. *(exemple fictif)*

```diff
- DnT, w tomba en désuétude…
+ DnT,w tomba en désuétude…
```

### `ts_apostrophe` — Apostrophe typographique

remplace l'apostrophe droite (`'`) par l'apostrophe courbe (`’`) après `d l n j m t s c ç` ou des mots comme `qu`, `jusqu`, `aujourd`. *(exemple fictif)*

```diff
- D'Artagnan n'aime pas …
+ D’Artagnan n’aime pas …
```

### `ts_ellipsis` — Points de suspension

remplace `...` par le caractère unique `…`. *(exemple fictif)*

```diff
- Attendez... dit Athos.
+ Attendez… dit Athos.
```

### `ts_n_dash_middle` — Tiret demi-cadratin en milieu de phrase

remplace un tiret simple entouré d'espaces par un tiret demi-cadratin (`–`).

```diff
- «‿P. - S. – Selon les dési…
+ «‿P. – S. – Selon les dési…
```

### `ts_m_dash_start` — Tiret cadratin en début de phrase

remplace le tiret de dialogue en début de ligne par un tiret cadratin (`—`).

```diff
- –‿Mais je vous parle,…
+ —‿Mais je vous parle,…
```

### `ts_quotation_marks` — Guillemets typographiques

remplace les guillemets droits (`"..."`) par des guillemets français (`« ... »`). Cette règle fait partie des limitations connues (voir plus bas). *(exemple fictif)*

```diff
- "Touchez du bois" mur…
+ «‿Touchez du bois‿» mu…
```

### `ts_spell` — Corrections orthotypographiques

corrige des graphies figées comme `coeur` → `cœur`, `Etat` → `État`, `etre` → `être`, etc. *(exemple fictif)*

```diff
- Il sentait son coeur battre plus vite.
+ Il sentait son cœur battre plus vite.
```

### `ordinals_no_exponant` — Ordinaux sans exposant

normalise `2ème` en `2e` (sans mise en exposant).

```diff
- …. Théâtre moderne. 2ème série.
+ …. Théâtre moderne. 2e série.
```

### `etc` — Abréviation « etc. »

normalise `etc...` en `etc.`. *(exemple fictif)*

```diff
- …n, viande, pain, etc…
+ …n, viande, pain, etc.
```

### `missing_hyphens` — Trait d'union manquant

ajoute le trait d'union dans des tournures figées (`quatre-vingt`, `dit-il`, `ci-joint`, `vis-à-vis`, `week-end`…). *(exemple fictif)*

```diff
- Viendra t’il affronter Rochefo…
+ Viendra-t-il affronter Rochefo…
```

### `ma_word` — Correction de mot composé

remplace l'espace par une apostrophe typographique dans des mots comme `quoiqu`, `lorsqu`, `puisqu`, `aujourd`, `quelqu`, `entr`… *(exemple fictif)*

```diff
- Quoiqu il fût blessé, Athos…
+ Quoiqu’il fût blessé, Athos…
```

### `nbsp_glued_punctuation` — Espace insécable avant une ponctuation collée

répare un trou de la règle `nbsp_before_punctuation` de Grammalecte, qui n'insère une espace insécable avant `: ; ? !` que lorsqu'une espace suit déjà ou que le signe est en fin de chaîne ; ici l'espace est ajoutée même quand le signe est collé des deux côtés (voir `src/typo-formatter.js`).

```diff
- http://fr. groups. yahoo…
+ http‿://fr. groups. yahoo…
```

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
