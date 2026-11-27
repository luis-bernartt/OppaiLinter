import { Token } from './lexer';
import { STATEMENT_KEYWORDS } from './names';
import { Node } from './tree';

export function touching(a: Token, b: Token): boolean {
  return a.endLine === b.line && a.endCol === b.col;
}

export function endsWithColon(n: Node): boolean {
  const last = n.tokens[n.tokens.length - 1];
  return !!last && last.type === 'op' && last.value === ':';
}

/**
 * '$' for python one-liners, '"' for lines starting with a string, the keyword itself for
 * Ren'Py statements, 'name' for anything else starting with an identifier.
 */
export function keywordOf(n: Node): string {
  const t0 = n.tokens[0];
  if (!t0) return 'other';
  if (t0.type === 'op' && t0.value === '$') return '$';
  if (t0.type === 'string') return '"';
  if (t0.type === 'name') return STATEMENT_KEYWORDS.has(t0.value) ? t0.value : 'name';
  return 'other';
}

export function isPythonBlock(n: Node): boolean {
  const k = keywordOf(n);
  return (k === 'python' || k === 'init') && n.tokens.some(t => t.type === 'name' && t.value === 'python') && endsWithColon(n);
}

export interface DottedRef {
  name: string;
  start: Token;
  end: Token;
  next: number;
}

/** Reads `a`, `.b`, `a.b` starting at tokens[i] (tokens must be glued together). */
export function readDotted(t: Token[], i: number): DottedRef | null {
  let name = '';
  const start = t[i];
  let end = t[i];
  let j = i;
  while (j < t.length && (t[j].type === 'name' || (t[j].type === 'op' && t[j].value === '.')) && (j === i || touching(t[j - 1], t[j]))) {
    name += t[j].value;
    end = t[j];
    j++;
  }
  if (!name || name === '.') return null;
  return { name, start, end, next: j };
}

/** Splits tokens on a top-level operator (e.g. ';' or ','). */
export function splitTopLevel(t: Token[], sep: string): Token[][] {
  const out: Token[][] = [];
  let cur: Token[] = [];
  let depth = 0;
  for (const tok of t) {
    if (tok.type === 'op') {
      if ('([{'.includes(tok.value)) depth++;
      else if (')]}'.includes(tok.value)) depth = Math.max(0, depth - 1);
      else if (depth === 0 && tok.value === sep) { out.push(cur); cur = []; continue; }
    }
    cur.push(tok);
  }
  out.push(cur);
  return out;
}

/** `name [attr ...] "text"` — the say-statement shape. */
export function isSayShape(t: Token[]): boolean {
  if (t[0]?.type !== 'name') return false;
  let i = 1;
  while (i < t.length && (t[i].type === 'name' || (t[i].type === 'op' && (t[i].value === '-' || t[i].value === '@')))) i++;
  return t[i]?.type === 'string';
}
