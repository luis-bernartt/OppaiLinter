import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { lintText, ProjectIndex, setLocale, getLocale } from '../src/linter';

const SRC = 'label start:\n    jmup fim\n    l "Oi\n';

function lint(locale: string | undefined) {
  setLocale(locale);
  try {
    return lintText(SRC, 'main.rpy', new ProjectIndex());
  } finally {
    setLocale('en');
  }
}

test('English is the default and the fallback', () => {
  setLocale(undefined);
  assert.equal(getLocale(), 'en');
  setLocale('ja');
  assert.equal(getLocale(), 'en');
  setLocale('en');
});

test('messages follow the locale; the quick-fix suggestion does not depend on it', () => {
  const en = lint('en');
  const pt = lint('pt-br');
  assert.deepEqual(en.map(d => d.rule), pt.map(d => d.rule));
  const unknownEn = en.find(d => d.rule === 'unknown-statement')!;
  const unknownPt = pt.find(d => d.rule === 'unknown-statement')!;
  assert.match(unknownEn.message, /Unknown statement 'jmup'\. Did you mean 'jump'\?/);
  assert.match(unknownPt.message, /Instrução desconhecida 'jmup'\. Você quis dizer 'jump'\?/);
  assert.deepEqual(unknownEn.fix, { from: 'jmup', to: 'jump' });
  assert.deepEqual(unknownPt.fix, unknownEn.fix);
  assert.match(en.find(d => d.rule === 'unclosed-string')!.message, /Unclosed quote/);
  assert.match(pt.find(d => d.rule === 'unclosed-string')!.message, /Aspas não fechadas/);
});
