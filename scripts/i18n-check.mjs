#!/usr/bin/env node
/**
 * Lists the English texts the client shows (every t('…'), tr('…') and tn(n, '…', '…')) that have
 * no Greek translation in client/src/i18n/el.ts, and Greek entries no longer used.
 *
 *   npm run i18n:check            summary; exits 1 when translations are missing
 *   node scripts/i18n-check.mjs --json [--unused]   missing (or unused) keys as JSON
 *   npm run i18n:check -- --json  the missing texts as JSON (for translating)
 *   npm run i18n:check -- --files the missing count per file
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'client', 'src');
const dictFile = path.join(srcDir, 'i18n', 'el.ts');
const args = new Set(process.argv.slice(2));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(entry.name) && (!full.startsWith(path.join(srcDir, 'i18n')) || entry.name === 'dynamic.ts')) out.push(full);
  }
  return out;
}

function stringValue(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

/** text → files that use it */
const used = new Map();
for (const file of walk(srcDir)) {
  const text = fs.readFileSync(file, 'utf8');
  if (!/\b(t|tr|tn|tx)\(/.test(text)) continue;
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      const keys = [];
      if (name === 't' || name === 'tr' || name === 'tx') keys.push(node.arguments[0]);
      if (name === 'tn') keys.push(node.arguments[1], node.arguments[2]);
      for (const arg of keys) {
        const value = arg && stringValue(arg);
        if (value) {
          const rel = path.relative(root, file);
          if (!used.has(value)) used.set(value, new Set());
          used.get(value).add(rel);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
}

const dictSrc = ts.createSourceFile(dictFile, fs.readFileSync(dictFile, 'utf8'), ts.ScriptTarget.Latest, true);
const translated = new Set();
const visitDict = (node) => {
  if (ts.isPropertyAssignment(node)) {
    const name = ts.isStringLiteral(node.name) || ts.isNoSubstitutionTemplateLiteral(node.name) ? node.name.text : node.name.getText(dictSrc);
    translated.add(name);
  }
  ts.forEachChild(node, visitDict);
};
visitDict(dictSrc);

const missing = [...used.keys()].filter((k) => !translated.has(k) && /[A-Za-z]/.test(k));
const unused = [...translated].filter((k) => !used.has(k));

if (args.has('--json')) {
  process.stdout.write(JSON.stringify(args.has('--unused') ? unused : missing, null, 1) + '\n');
  process.exit(0);
}
if (args.has('--files')) {
  const perFile = new Map();
  for (const k of missing) for (const f of used.get(k)) perFile.set(f, (perFile.get(f) || 0) + 1);
  for (const [f, n] of [...perFile].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(5), f);
}

const total = [...used.keys()].filter((k) => /[A-Za-z]/.test(k)).length;
console.log(`Greek: ${total - missing.length}/${total} texts translated (${missing.length} missing, ${unused.length} unused entries).`);
if (missing.length && !args.has('--files')) {
  for (const k of missing.slice(0, 20)) console.log('  missing:', JSON.stringify(k));
  if (missing.length > 20) console.log(`  … and ${missing.length - 20} more (--json lists them all)`);
}
process.exit(missing.length ? 1 : 0);
