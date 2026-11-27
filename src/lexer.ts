import { Diag, diag } from './diagnostics';

export type TokType = 'name' | 'string' | 'number' | 'op';

export interface Token {
  type: TokType;
  value: string;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Strings only: raw text between the quotes (lines joined with \n). */
  content?: string;
  /** Strings only: column where the content starts on `line`. */
  contentCol?: number;
  multiline?: boolean;
  unclosed?: boolean;
}

/** One Ren'Py statement: physical lines joined by brackets, backslashes or multi-line strings. */
export interface LogicalLine {
  tokens: Token[];
  indent: number;
  line: number;
  endLine: number;
}

export interface LexResult {
  lines: LogicalLine[];
  /** physical line -> comment text (starting at '#'). */
  comments: Map<number, string>;
  diagnostics: Diag[];
}

const NAME_RE = /[\p{L}_][\p{L}\p{N}_]*/uy;
const NUM_RE = /0[xXoObB][0-9a-fA-F_]+|(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[jJ]?/y;
const OP_RE = /\*\*=|\/\/=|>>=|<<=|==|!=|<=|>=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|@=|\*\*|\/\/|->|:=|<<|>>|\S/y;
const QUOTES = '"\'`';
const STRING_PREFIX_RE = /^[rRbBuUfF]{1,2}$/;
const OPENERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
/** A line that clearly starts a new statement (used to stop runaway bracket continuations). */
const STATEMENT_START_RE =
  /^[ \t]*(?:\$|(?:label|menu|jump|call|return|if|elif|else|while|show|scene|hide|with|play|stop|queue|voice|pause|window|define|default|init|python|screen|transform|style|image|nvl|camera|pass)\b|[\p{L}_][\p{L}\p{N}_]*[ \t]+["'`]|["'`])/u;

export function indentWidth(ws: string): number {
  let w = 0;
  for (const ch of ws) w = ch === '\t' ? w + 8 - (w % 8) : w + 1;
  return w;
}

function leading(s: string): string {
  return /^[ \t]*/.exec(s)![0];
}

function isBlankOrComment(s: string): boolean {
  const lead = leading(s);
  return lead.length >= s.length || s[lead.length] === '#';
}

/**
 * Ren'Py lets a string span several lines. Decide whether a string that reaches the end
 * of a line is a deliberate multi-line string or a forgotten closing quote.
 * Deliberate: continuation lines are indented deeper than the statement, and the closing
 * quote is the last meaningful thing on its line.
 */
function stringContinues(phys: string[], ln: number, q: string, stmtIndent: number): boolean {
  for (let j = ln + 1; j < phys.length && j <= ln + 10; j++) {
    const s = phys[j];
    if (s.trim() === '') return false;
    if (indentWidth(leading(s)) <= stmtIndent) return false;
    let k = 0;
    let found = -1;
    while (k < s.length) {
      if (s[k] === '\\') { k += 2; continue; }
      if (s[k] === q) { found = k; break; }
      k++;
    }
    if (found < 0) continue;
    const rest = s.slice(found + 1);
    return /^\s*(#.*)?$/.test(rest)
      || /^\s*with\s+[\w.]+\s*(#.*)?$/.test(rest)
      || /^\s*(if\b.*)?:\s*(#.*)?$/.test(rest)
      || /^\s*[),]/.test(rest);
  }
  return false;
}

/** Should an unclosed bracket swallow the next physical line? */
function bracketContinues(phys: string[], j: number, stmtIndent: number): boolean {
  for (; j < phys.length; j++) {
    const s = phys[j];
    if (isBlankOrComment(s)) continue;
    const lead = leading(s);
    if (CLOSERS[s[lead.length]]) return true;
    const w = indentWidth(lead);
    if (w > stmtIndent) return true;
    if (w < stmtIndent) return false;
    if (/,\s*(#.*)?$/.test(s)) return true;
    return !STATEMENT_START_RE.test(s);
  }
  return false;
}

function touching(a: Token, b: Token): boolean {
  return a.endLine === b.line && a.endCol === b.col;
}

/** Words that may legally follow a string with no space (`"Oi!"nointeract`, `"a"if x`). */
const GLUE_OK = new Set(['nointeract', 'id', 'with', 'if', 'else', 'and', 'or', 'not', 'in', 'is', 'for', 'as', 'from', 'pass']);

/**
 * `"Ele disse "oi" pra mim"` -> string glued to a word. (`julia"..."`, a speaker glued to its
 * text, is valid Ren'Py, so a word glued *before* a string only counts as part of such a chain.)
 */
function checkGluedQuotes(ll: LogicalLine, diags: Diag[]): void {
  const t = ll.tokens;
  for (let i = 0; i + 1 < t.length; i++) {
    const a = t[i];
    const b = t[i + 1];
    if (!touching(a, b)) continue;
    const word = (x: Token) => x.type === 'name' || x.type === 'number';
    if (!(a.type === 'string' && word(b) && !GLUE_OK.has(b.value))) continue;
    let j = i + 1;
    while (j + 1 < t.length && touching(t[j], t[j + 1])
      && ((t[j].type === 'string' && word(t[j + 1])) || (word(t[j]) && t[j + 1].type === 'string'))) j++;
    diags.push(diag('inner-quote',
      'Aspas dentro do texto parecem não estar escapadas — use \\" (ou aspas simples) dentro da fala.',
      a.line, a.col, t[j].endLine, t[j].endCol));
    i = j;
  }
}

export function lex(text: string): LexResult {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const phys = text.split(/\r\n|\r|\n/);
  const lines: LogicalLine[] = [];
  const comments = new Map<number, string>();
  const diags: Diag[] = [];

  let ln = 0;
  while (ln < phys.length) {
    const first = phys[ln];
    const lead = leading(first);
    if (lead.length >= first.length) { ln++; continue; }
    if (first[lead.length] === '#') { comments.set(ln, first.slice(lead.length)); ln++; continue; }
    if (lead.includes('\t')) {
      diags.push(diag('tab-indent', 'Tab usado na indentação — o Ren\'Py só aceita espaços.', ln, 0, ln, lead.length));
    }

    const indent = indentWidth(lead);
    const ll: LogicalLine = { tokens: [], indent, line: ln, endLine: ln };
    const stack: { ch: string; line: number; col: number }[] = [];
    let c = lead.length;
    let backslash = false;

    const reportUnclosedBrackets = () => {
      for (const b of stack) {
        diags.push(diag('unclosed-bracket', `'${b.ch}' aberto aqui nunca foi fechado (faltou '${OPENERS[b.ch]}').`,
          b.line, b.col, b.line, b.col + 1));
      }
      stack.length = 0;
    };

    const lexString = (start: number, qpos: number) => {
      const sLine = ln;
      const q = phys[ln][qpos];
      const triple = phys[ln].startsWith(q + q + q, qpos);
      const openLen = triple ? 3 : 1;
      let p = qpos + openLen;
      const contentCol = p;
      const parts: string[] = [];
      let segStart = p;
      let unclosed = false;
      let multiline = false;
      for (;;) {
        const line = phys[ln];
        if (p >= line.length) {
          parts.push(line.slice(segStart));
          const more = ln + 1 < phys.length && (triple || stringContinues(phys, ln, q, indent));
          if (!more) { unclosed = true; break; }
          ln++; p = 0; segStart = 0; multiline = true;
          continue;
        }
        const ch = line[p];
        if (ch === '\\') {
          if (p === line.length - 1 && ln + 1 < phys.length) {
            parts.push(line.slice(segStart, p));
            ln++; p = 0; segStart = 0; multiline = true;
            continue;
          }
          p += 2;
          continue;
        }
        if (triple ? line.startsWith(q + q + q, p) : ch === q) {
          parts.push(line.slice(segStart, p));
          p += openLen;
          break;
        }
        p++;
      }
      const endCol = unclosed ? phys[ln].length : p;
      const content = parts.join('\n');
      ll.tokens.push({
        type: 'string', value: q + content + q, content, contentCol, multiline, unclosed,
        line: sLine, col: start, endLine: ln, endCol,
      });
      if (unclosed) {
        diags.push(diag('unclosed-string',
          triple ? `String aberta com ${q + q + q} nunca foi fechada.` : `Aspas não fechadas — falta o ${q} de fechamento nesta linha.`,
          sLine, start, sLine, phys[sLine].length));
      }
      c = endCol;
    };

    for (;;) {
      const cur = phys[ln];
      if (c >= cur.length) {
        if (backslash || stack.length > 0) {
          const viaBackslash = backslash;
          backslash = false;
          if (ln + 1 >= phys.length || (!viaBackslash && !bracketContinues(phys, ln + 1, indent))) {
            reportUnclosedBrackets();
            break;
          }
          ln++; c = 0;
          continue;
        }
        break;
      }
      const ch = cur[c];
      if (ch === ' ' || ch === '\t') { c++; continue; }
      if (ch === '#') { comments.set(ln, cur.slice(c)); c = cur.length; continue; }
      if (ch === '\\' && c === cur.length - 1) { backslash = true; c++; continue; }
      if (QUOTES.includes(ch)) { lexString(c, c); continue; }

      NAME_RE.lastIndex = c;
      const nm = NAME_RE.exec(cur);
      if (nm) {
        const end = c + nm[0].length;
        if (STRING_PREFIX_RE.test(nm[0]) && end < cur.length && QUOTES.includes(cur[end])) { lexString(c, end); continue; }
        ll.tokens.push({ type: 'name', value: nm[0], line: ln, col: c, endLine: ln, endCol: end });
        c = end;
        continue;
      }

      if (/\d/.test(ch) || (ch === '.' && /\d/.test(cur[c + 1] ?? ''))) {
        NUM_RE.lastIndex = c;
        const m = NUM_RE.exec(cur)!;
        ll.tokens.push({ type: 'number', value: m[0], line: ln, col: c, endLine: ln, endCol: c + m[0].length });
        c += m[0].length;
        continue;
      }

      OP_RE.lastIndex = c;
      const op = OP_RE.exec(cur)![0];
      if (OPENERS[op]) {
        stack.push({ ch: op, line: ln, col: c });
      } else if (CLOSERS[op]) {
        const top = stack[stack.length - 1];
        if (!top) {
          diags.push(diag('unmatched-bracket', `'${op}' fecha algo que não foi aberto.`, ln, c, ln, c + 1));
        } else {
          if (top.ch !== CLOSERS[op]) {
            diags.push(diag('unmatched-bracket',
              `'${op}' não combina com o '${top.ch}' aberto na linha ${top.line + 1} (esperado '${OPENERS[top.ch]}').`,
              ln, c, ln, c + 1));
          }
          stack.pop();
        }
      }
      ll.tokens.push({ type: 'op', value: op, line: ln, col: c, endLine: ln, endCol: c + op.length });
      c += op.length;
    }

    ll.endLine = ln;
    checkGluedQuotes(ll, diags);
    if (ll.tokens.length > 0) lines.push(ll);
    ln++;
  }

  return { lines, comments, diagnostics: diags };
}
