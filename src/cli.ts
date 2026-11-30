#!/usr/bin/env node
/**
 * Command-line runner (for CI / pre-commit):
 *   node out/src/cli.js [--lang=en|pt] [folder-or-file ...]
 * Exits with code 1 when any error is found.
 */
import * as fs from 'fs';
import * as path from 'path';
import { GameAssets, gameRootOf, scanGameFolder } from './assets';
import { msg, setLocale } from './i18n';
import { parse, Parsed } from './parse';
import { ProjectIndex } from './projectIndex';
import { lintParsed } from './rules';

const SKIP_DIRS = new Set(['node_modules', '.git', 'renpy', 'cache']);

function collect(p: string, out: string[]): void {
  const st = fs.statSync(p);
  if (st.isFile()) { if (p.toLowerCase().endsWith('.rpy')) out.push(p); return; }
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (e.isDirectory() && SKIP_DIRS.has(e.name)) continue;
    collect(path.join(p, e.name), out);
  }
}

async function main(): Promise<void> {
  let args = process.argv.slice(2);
  const langArg = args.find(a => a.startsWith('--lang='));
  setLocale(langArg ? langArg.slice(7) : process.env.LC_ALL || process.env.LANG);
  args = args.filter(a => a !== langArg);
  const targets = args.length ? args : ['.'];
  const filesList: string[] = [];
  for (const t of targets) collect(path.resolve(t), filesList);

  const assetsByRoot = new Map<string, GameAssets>();
  for (const f of filesList) {
    const root = gameRootOf(f);
    if (root && !assetsByRoot.has(root)) assetsByRoot.set(root, await scanGameFolder(root));
  }

  const index = new ProjectIndex();
  const parsed = new Map<string, Parsed>();
  for (const f of filesList) {
    const p = parse(fs.readFileSync(f, 'utf8'));
    parsed.set(f, p);
    index.set(f, p.symbols);
  }

  let errors = 0;
  let warnings = 0;
  const rel = (f: string) => path.relative(process.cwd(), f) || f;
  for (const [f, p] of parsed) {
    const root = gameRootOf(f);
    const assets = root ? assetsByRoot.get(root) : undefined;
    for (const d of lintParsed(p, f, index, { displayFile: rel, assets })) {
      if (d.severity === 'error') errors++; else warnings++;
      console.log(`${rel(f)}:${d.line + 1}:${d.col + 1}: ${d.severity} [${d.rule}] ${d.message}`);
    }
  }
  console.log('\n' + msg('cliSummary', filesList.length, errors, warnings));
  process.exitCode = errors > 0 ? 1 : 0;
}

void main();
