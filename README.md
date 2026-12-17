# `ouba-ai-slop-lexicon`

Community-extensible MIT JSON lexicon (**433 curated entries**) and zero-dependency CLI scanner for overused LLM fiction cliches, purple-prose tells, repetitive RP dialogue tics, and default AI character names (`Elara`, `Vance`, `Thorne`, `ozone`, `shiver down spine`, `knuckles turned white`).

- **100%-Local Browser AI Fiction Slop Checker:** [ouba.art/tools/ai-slop-checker](https://www.ouba.art/tools/ai-slop-checker)
- **Sister Ouba Tool - Tavern V2/V3 Character Card Token Validator:** [ouba.art/tools/character-card-token-validator](https://www.ouba.art/tools/character-card-token-validator)

[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](./LICENSE)
[![dependencies: 0](https://img.shields.io/badge/dependencies-0-22c55e?style=flat-square)](./package.json)
[![Lexicon: 433 entries](https://img.shields.io/badge/lexicon-433%20entries-c084fc?style=flat-square)](./data/lexicon.json)
[![Ouba Tools](https://img.shields.io/badge/Ouba-Free%20Browser%20Tools-c084fc?style=flat-square)](https://www.ouba.art/tools/ai-slop-checker)

---

## Lexicon Breakdown (`data/lexicon.json`)

| Category | Entries | Examples |
| :--- | :---: | :--- |
| `sensory_cliches` | 74 | `smell of ozone`, `shiver down her spine`, `breath hitched`, `knuckles turned white`, `mint and cedar` |
| `purple_prose_phrases` | 100 | `testament to`, `tapestry of`, `palpable tension`, `unspoken promise`, `carefully constructed mask`, `steely resolve` |
| `structural_tells` | 75 | `maybe, just maybe`, `without missing a beat`, `the air between them`, `almost imperceptibly`, `seamlessly` |
| `rp_dialogue_tics` | 54 | `well, well, well`, `little bird`, `closed the distance`, `cupped her chin`, `smirked darkly`, `dry, sarcastic` |
| `overused_first_names` | 70 | `Elara`, `Lyra`, `Kael`, `Alaric`, `Dorian`, `Lucien`, `Silas`, `Elias`, `Vesper`, `Seraphina` |
| `overused_surnames_and_places` | 60 | `Vance`, `Thorne`, `Blackwood`, `Mercer`, `Sinclair`, `Oakhaven`, `Eldoria`, `Whispering Woods`, `Obsidian Spire` |

Every entry includes a `severity` weight (`1` low, `2` medium, `3` high), `genres` tags, `caseSensitive` flag (to prevent false hits on ordinary lowercase nouns like `frost` or `raven`), and a concrete editorial `replacement` note.

---

## Quick Start (CLI)

```bash
git clone https://github.com/ouba-studio/ouba-ai-slop-lexicon.git
cd ouba-ai-slop-lexicon

# Run built-in test suite
npm test

# Show lexicon entry counts by category
node bin/ouba-ai-slop-lexicon.mjs stats

# Scan a fiction draft or RP transcript for AI slop density per 1,000 words
node bin/ouba-ai-slop-lexicon.mjs scan ./fixtures/sample-slop.txt

# Scan inline prose with JSON output
node bin/ouba-ai-slop-lexicon.mjs scan --text "Elara Vance smelled ozone as a shiver down her spine warned her." --json

# Export a ready-to-paste SillyTavern Author's Note / System Prompt banlist
node bin/ouba-ai-slop-lexicon.mjs banlist --format sillytavern --top 40

# Export machine-readable JSON banlist + logit bias suggestions
node bin/ouba-ai-slop-lexicon.mjs banlist --format json --top 50 -o ./anti-slop-preset.json
```

---

## Programmatic ESM API

```js
import { scanText, generateBanlist, loadLexicon } from './src/index.mjs';

const lexicon = loadLexicon();
console.log(`Loaded ${lexicon.totalEntries} curated entries`);

const result = scanText('Elara Vance smelled ozone. Her breath hitched and knuckles turned white.');
console.log(result.slopScore, result.grade, result.hitsPer1000Words);

const stBanlist = generateBanlist(result, { format: 'sillytavern' });
console.log(stBanlist);
```

---

## Contributing New Entries (PRs Welcome)

Open a PR adding entries to `data/lexicon.json` following the schema `{ id, pattern, category, severity, caseSensitive, genres, replacement }` and run `npm test` to verify zero duplicate patterns and valid schema metadata.

## License

[MIT](./LICENSE) Copyright (c) 2026 Ouba Studio.

## Ouba Open Tools

- **AI Fiction Slop & Overused RP Name Checker (Browser):** https://www.ouba.art/tools/ai-slop-checker
- **Tavern V2/V3 Character Card Token Validator:** https://www.ouba.art/tools/character-card-token-validator
- **AO3 Search Within Results Query Builder:** https://www.ouba.art/tools/ao3-search-filter-builder
- **Play interactive stories on Ouba:** https://www.ouba.art/
- **Contact:** team@ouba.art
