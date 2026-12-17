#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { scanText, generateBanlist, getLexiconStats } from '../src/index.mjs';

const VERSION = '1.0.0';

function printHelp() {
  console.log(`ouba-ai-slop-lexicon v${VERSION}
Community MIT lexicon (400+ entries) & CLI scanner for LLM fiction cliches, purple-prose tells, and overused RP names.
Online 100%-local browser checker: https://www.ouba.art/tools/ai-slop-checker

Usage:
  ouba-ai-slop-lexicon scan <file.txt> [--genre romance|fantasy|dark|cozy] [--min-severity 1|2|3] [--json]
  ouba-ai-slop-lexicon scan --text "<prose>" [--json]
  ouba-ai-slop-lexicon banlist [--format sillytavern|system-prompt|json] [--top 40] [--category <cat>] [-o out]
  ouba-ai-slop-lexicon stats [--json]
  ouba-ai-slop-lexicon --help | --version
`);
}

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (['--text', '--genre', '--format', '--category', '-o', '--out'].includes(a)) {
      flags[a.replace(/^-+/, '')] = args[++i];
    } else if (['--min-severity', '--top'].includes(a)) {
      flags[a.replace(/^-+/, '')] = Number(args[++i]);
    } else if (a.startsWith('--')) {
      flags[a.slice(2)] = true;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0 || rawArgs.includes('--help') || rawArgs.includes('-h')) {
    printHelp();
    process.exit(0);
  }
  if (rawArgs.includes('--version') || rawArgs.includes('-v')) {
    console.log(VERSION);
    process.exit(0);
  }

  const [cmd, ...rest] = rawArgs;
  const { positional, flags } = parseFlags(rest);

  try {
    if (cmd === 'stats') {
      const stats = getLexiconStats();
      if (flags.json) {
        console.log(JSON.stringify(stats, null, 2));
      } else {
        console.log(`Ouba AI Slop Lexicon v${stats.version} (updated ${stats.updatedAt})`);
        console.log(`Total Curated Entries: ${stats.totalEntries}`);
        for (const [cat, count] of Object.entries(stats.byCategory)) {
          console.log(`  ${cat}: ${count}`);
        }
      }
      process.exit(0);
    }

    if (cmd === 'scan') {
      let text = flags.text;
      if (!text && positional[0]) {
        text = readFileSync(positional[0], 'utf8');
      }
      if (!text) throw new Error('Provide a file path or --text "<prose>" to scan.');

      const result = scanText(text, {
        genre: flags.genre,
        minSeverity: flags['min-severity'] ?? 1,
        categories: flags.category ? flags.category.split(',').map((s) => s.trim()) : undefined,
      });

      if (flags.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`Slop Score: ${result.slopScore}/100 (${result.grade}) | Words: ${result.wordCount} | Hits: ${result.totalHits} (${result.hitsPer1000Words} / 1k words)`);
        if (result.topMatches.length > 0) {
          console.log('\nTop Flagged Tells:');
          for (const hit of result.topMatches.slice(0, 12)) {
            console.log(`  [sev ${hit.severity}] "${hit.pattern}" x${hit.count} (${hit.category}) -> try: ${hit.replacement}`);
          }
        }
      }
      process.exit(0);
    }

    if (cmd === 'banlist') {
      const out = generateBanlist(null, {
        format: flags.format || 'system-prompt',
        top: flags.top ?? 40,
        categories: flags.category ? flags.category.split(',').map((s) => s.trim()) : undefined,
        minSeverity: flags['min-severity'] ?? 2,
      });
      const outPath = flags.o || flags.out;
      if (outPath) {
        writeFileSync(outPath, out + '\n', 'utf8');
        console.log(`Banlist written to ${outPath}`);
      } else {
        console.log(out);
      }
      process.exit(0);
    }

    throw new Error(`Unknown command "${cmd}". Run with --help to see usage.`);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();
