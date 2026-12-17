import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_LEXICON_PATH = join(__dirname, '..', 'data', 'lexicon.json');

let cachedLexicon = null;

/**
 * Load the bundled MIT AI Slop Lexicon JSON (400+ entries).
 * @returns {{ version: string, updatedAt: string, license: string, categories: Record<string, string>, entries: Array<object> }}
 */
export function loadLexicon() {
  if (!cachedLexicon) {
    cachedLexicon = JSON.parse(readFileSync(DEFAULT_LEXICON_PATH, 'utf8'));
  }
  return cachedLexicon;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildEntryRegex(entry) {
  const escaped = escapeRegExp(entry.pattern).replace(/\s+/g, '\\s+');
  const flags = entry.caseSensitive ? 'g' : 'gi';
  // Allow possessive "'s" after a matched name while preventing partial-word substring matches
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, flags);
}

/**
 * Count words in a prose sample.
 * @param {string} text
 * @returns {number}
 */
export function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const tokens = text.trim().match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)*/g);
  return tokens ? tokens.length : 0;
}

/**
 * Scan prose or roleplay transcript text against the AI slop lexicon.
 * Computes hits per 1,000 words, weighted 0-100 Slop Score, category breakdown, and match spans.
 * @param {string} text
 * @param {{
 *   categories?: string[],
 *   minSeverity?: number,
 *   genre?: string,
 *   lexicon?: object,
 * }} [options]
 */
export function scanText(text, options = {}) {
  const input = String(text || '');
  const lexicon = options.lexicon || loadLexicon();
  const minSeverity = Number(options.minSeverity ?? 1);
  const allowedCategories = Array.isArray(options.categories) && options.categories.length > 0
    ? new Set(options.categories)
    : null;
  const genreFilter = options.genre ? String(options.genre).toLowerCase() : null;

  const wordCount = countWords(input);
  const matches = [];
  const hitCounts = new Map();
  const byCategory = {};

  for (const cat of Object.keys(lexicon.categories || {})) {
    byCategory[cat] = { hits: 0, unique: 0, weightedScore: 0 };
  }

  for (const entry of lexicon.entries) {
    if (entry.severity < minSeverity) continue;
    if (allowedCategories && !allowedCategories.has(entry.category)) continue;
    if (genreFilter && Array.isArray(entry.genres) && entry.genres.length > 0 && !entry.genres.includes('all') && !entry.genres.includes(genreFilter)) {
      continue;
    }

    const re = buildEntryRegex(entry);
    let m;
    let entryHits = 0;
    while ((m = re.exec(input)) !== null) {
      entryHits += 1;
      matches.push({
        id: entry.id,
        pattern: entry.pattern,
        matchedText: m[0],
        category: entry.category,
        severity: entry.severity,
        replacement: entry.replacement,
        start: m.index,
        end: m.index + m[0].length,
      });
    }

    if (entryHits > 0) {
      hitCounts.set(entry.id, { entry, count: entryHits });
      if (!byCategory[entry.category]) {
        byCategory[entry.category] = { hits: 0, unique: 0, weightedScore: 0 };
      }
      byCategory[entry.category].hits += entryHits;
      byCategory[entry.category].unique += 1;
      byCategory[entry.category].weightedScore += entryHits * entry.severity;
    }
  }

  matches.sort((a, b) => a.start - b.start);

  const totalHits = matches.length;
  const uniqueHits = hitCounts.size;
  const weightedSum = matches.reduce((sum, m) => sum + m.severity, 0);
  const denomWords = Math.max(wordCount, 1);
  const hitsPer1000Words = Number(((totalHits / denomWords) * 1000).toFixed(1));
  const weightedPer1000 = (weightedSum / denomWords) * 1000;

  // Calibrated 0-100 Slop Score: ~45 weighted slop pts per 1,000 words maps near 100
  const slopScore = wordCount === 0
    ? 0
    : Math.min(100, Math.round((weightedPer1000 / 45) * 100));

  let grade = 'Clean';
  if (slopScore >= 75) grade = 'Peak Slop';
  else if (slopScore >= 50) grade = 'Heavy';
  else if (slopScore >= 25) grade = 'Moderate';
  else if (slopScore >= 10) grade = 'Light';

  const topMatches = Array.from(hitCounts.values())
    .sort((a, b) => (b.count * b.entry.severity) - (a.count * a.entry.severity))
    .slice(0, 50)
    .map(({ entry, count }) => ({
      id: entry.id,
      pattern: entry.pattern,
      category: entry.category,
      severity: entry.severity,
      count,
      replacement: entry.replacement,
    }));

  return {
    wordCount,
    totalHits,
    uniqueHits,
    hitsPer1000Words,
    slopScore,
    grade,
    byCategory,
    topMatches,
    matches,
  };
}

/**
 * Generate a ready-to-paste anti-slop banlist for SillyTavern, system prompts (Claude/DeepSeek/Gemini), or JSON.
 * Can be seeded from either a scanText() result or the full lexicon.
 * @param {object} [source] Optional scanText() output (falls back to highest-severity lexicon items)
 * @param {{ format?: 'sillytavern'|'system-prompt'|'json', top?: number, categories?: string[], minSeverity?: number }} [options]
 */
export function generateBanlist(source = null, options = {}) {
  const format = options.format || 'system-prompt';
  const top = Number(options.top ?? 40);
  const minSeverity = Number(options.minSeverity ?? 2);
  const allowedCategories = Array.isArray(options.categories) && options.categories.length > 0
    ? new Set(options.categories)
    : null;

  let selected = [];
  if (source && Array.isArray(source.topMatches) && source.topMatches.length > 0) {
    selected = source.topMatches.slice(0, top);
  } else {
    const lexicon = loadLexicon();
    selected = lexicon.entries
      .filter((e) => e.severity >= minSeverity && (!allowedCategories || allowedCategories.has(e.category)))
      .sort((a, b) => b.severity - a.severity || a.pattern.localeCompare(b.pattern))
      .slice(0, top);
  }

  const phrases = selected
    .filter((e) => !String(e.category).startsWith('overused_'))
    .map((e) => e.pattern);
  const names = selected
    .filter((e) => String(e.category).startsWith('overused_'))
    .map((e) => e.pattern);

  if (format === 'json') {
    return JSON.stringify(
      {
        schema: 'ouba_anti_slop_banlist_v1',
        count: selected.length,
        bannedPhrases: phrases,
        bannedNames: names,
        logitBiasSuggestions: selected.slice(0, 30).map((e) => ({
          text: e.pattern,
          bias: e.severity === 3 ? -3.0 : -1.8,
        })),
      },
      null,
      2,
    );
  }

  if (format === 'sillytavern') {
    const lines = [
      '[System Note - Anti-Slop Prose Guardrails]',
      'Avoid stock AI fiction cliches, purple prose, and overused default character names.',
    ];
    if (phrases.length > 0) {
      lines.push(`Banned phrases/tells: ${phrases.map((p) => `"${p}"`).join(', ')}.`);
    }
    if (names.length > 0) {
      lines.push(`Do not invent NPCs or places named: ${names.join(', ')}.`);
    }
    lines.push('Prefer concrete physical actions, ordinary varied names, and character-specific voice.');
    return lines.join('\n');
  }

  // Default: system-prompt
  const lines = [
    'Style Constraints (Anti-Slop):',
    '- Write grounded, specific scenes instead of generic melodrama.',
  ];
  if (phrases.length > 0) {
    lines.push(`- Do not use these overused phrases: ${phrases.join('; ')}.`);
  }
  if (names.length > 0) {
    lines.push(`- Avoid default LLM names/places: ${names.join(', ')}.`);
  }
  lines.push('- Replace vague emotional summaries with observable dialogue, posture, and setting details.');
  return lines.join('\n');
}

/**
 * Return summary counts for the bundled lexicon.
 */
export function getLexiconStats() {
  const lexicon = loadLexicon();
  const counts = {};
  for (const e of lexicon.entries) {
    counts[e.category] = (counts[e.category] || 0) + 1;
  }
  return {
    version: lexicon.version,
    updatedAt: lexicon.updatedAt,
    totalEntries: lexicon.entries.length,
    byCategory: counts,
  };
}
