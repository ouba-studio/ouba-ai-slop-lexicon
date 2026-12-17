import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  loadLexicon,
  countWords,
  scanText,
  generateBanlist,
  getLexiconStats,
} from '../src/index.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SAMPLE_SLOP = readFileSync(join(ROOT, 'fixtures/sample-slop.txt'), 'utf8');

test('bundled lexicon contains 400+ unique valid entries with complete metadata', () => {
  const lexicon = loadLexicon();
  assert.ok(lexicon.entries.length >= 400, `Expected >= 400 entries, found ${lexicon.entries.length}`);
  assert.equal(lexicon.totalEntries, lexicon.entries.length);

  const seenPatterns = new Set();
  const seenIds = new Set();

  for (const entry of lexicon.entries) {
    assert.ok(entry.id && !seenIds.has(entry.id), `Duplicate or missing id: ${entry.id}`);
    seenIds.add(entry.id);

    const norm = entry.pattern.trim().toLowerCase();
    assert.ok(norm.length > 0 && !seenPatterns.has(norm), `Duplicate or empty pattern: ${entry.pattern}`);
    seenPatterns.add(norm);

    assert.ok(entry.category in lexicon.categories, `Unknown category: ${entry.category}`);
    assert.ok([1, 2, 3].includes(entry.severity), `Invalid severity on ${entry.id}`);
    assert.ok(typeof entry.replacement === 'string' && entry.replacement.length > 5);
  }

  // Verify iconic tells from community benchmark are present
  for (const iconic of ['elara', 'vance', 'ozone', 'shiver down her spine', 'knuckles turned white', 'breath hitched']) {
    assert.ok(seenPatterns.has(iconic), `Missing iconic entry: ${iconic}`);
  }
});

test('scanText scores heavy AI slop prose high and grounded human prose near zero', () => {
  const slopResult = scanText(SAMPLE_SLOP);
  assert.ok(slopResult.wordCount > 90);
  assert.ok(slopResult.totalHits >= 15, `Expected >= 15 slop hits, got ${slopResult.totalHits}`);
  assert.ok(slopResult.slopScore >= 80, `Expected slopScore >= 80, got ${slopResult.slopScore}`);
  assert.equal(slopResult.grade, 'Peak Slop');
  assert.ok(slopResult.hitsPer1000Words > 100);

  const cleanProse = 'Mina set the chipped blue mug next to the sewing machine and checked the bus timetable taped to the fridge. The 6:15 driver always skipped the corner stop when the rain pooled near the pharmacy drain, so she laced her boots two minutes early and pocketed the spare house key.';
  const cleanResult = scanText(cleanProse);
  assert.equal(cleanResult.totalHits, 0);
  assert.equal(cleanResult.slopScore, 0);
  assert.equal(cleanResult.grade, 'Clean');
});

test('caseSensitive proper-name entries avoid false matches on lowercase common words', () => {
  const lower = scanText('A raven landed near the frost on the crossroad by the ember pile.');
  assert.equal(lower.matches.some((m) => m.pattern === 'Raven'), false);
  assert.equal(lower.matches.some((m) => m.pattern === 'Frost'), false);
  assert.equal(lower.matches.some((m) => m.pattern === 'Ember'), false);

  const capitalized = scanText('Raven Frost met Ember Vance at the station.');
  assert.equal(capitalized.matches.some((m) => m.pattern === 'Raven'), true);
  assert.equal(capitalized.matches.some((m) => m.pattern === 'Frost'), true);
  assert.equal(capitalized.matches.some((m) => m.pattern === 'Vance'), true);
});

test('generateBanlist exports sillytavern, system-prompt, and valid json formats', () => {
  const scanned = scanText(SAMPLE_SLOP);

  const stBlock = generateBanlist(scanned, { format: 'sillytavern', top: 15 });
  assert.ok(stBlock.includes('[System Note - Anti-Slop Prose Guardrails]'));
  assert.ok(stBlock.includes('Elara') || stBlock.includes('Vance'));

  const sysPrompt = generateBanlist(null, { format: 'system-prompt', top: 25, minSeverity: 3 });
  assert.ok(sysPrompt.includes('Style Constraints (Anti-Slop):'));

  const jsonOut = JSON.parse(generateBanlist(scanned, { format: 'json', top: 20 }));
  assert.equal(jsonOut.schema, 'ouba_anti_slop_banlist_v1');
  assert.ok(jsonOut.bannedPhrases.length > 0);
  assert.ok(jsonOut.bannedNames.length > 0);
  assert.ok(jsonOut.logitBiasSuggestions.length > 0);
});

test('CLI stats, scan, and banlist commands work end-to-end', () => {
  const cli = join(ROOT, 'bin/ouba-ai-slop-lexicon.mjs');
  const fixture = join(ROOT, 'fixtures/sample-slop.txt');

  const stats = JSON.parse(execFileSync(process.execPath, [cli, 'stats', '--json'], { encoding: 'utf8' }));
  assert.ok(stats.totalEntries >= 400);
  assert.equal(stats.totalEntries, getLexiconStats().totalEntries);

  const scanned = JSON.parse(execFileSync(process.execPath, [cli, 'scan', fixture, '--json'], { encoding: 'utf8' }));
  assert.equal(scanned.grade, 'Peak Slop');
  assert.equal(countWords('one two three'), 3);

  const banlist = JSON.parse(execFileSync(process.execPath, [cli, 'banlist', '--format', 'json', '--top', '20'], { encoding: 'utf8' }));
  assert.equal(banlist.count, 20);
});
