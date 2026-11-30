import { Diag, diag, RuleId, RULES, Severity } from './diagnostics';
import { Token } from './lexer';
import { BUILTIN_NAMES, PY_KEYWORDS, STATEMENT_KEYWORDS } from './names';
import { Parsed } from './parse';
import { ProjectIndex } from './projectIndex';
import { suggest } from './suggest';
import { GameAssets } from './assets';
import { AUG_OPS, imageStatementName, labelHeaderRef } from './symbols';
import { endsWithColon, isPythonBlock, isSayShape, keywordOf, readDotted, splitTopLevel } from './syntax';
import { Node } from './tree';

export interface LintOptions {
  /** Extra variable/character names to treat as defined. */
  knownNames?: string[];
  /** Creator-defined statements that must not be reported as unknown. */
  knownStatements?: string[];
  /** Per-rule severity override, or 'off'. */
  rules?: Record<string, string>;
  /** How to print other files in messages (duplicate labels). */
  displayFile?: (file: string) => string;
  /** Media files of the game this file belongs to. Without it, image/audio checks are skipped. */
  assets?: GameAssets;
}

const SHOW_STOP = new Set(['at', 'as', 'behind', 'onlayer', 'zorder', 'with']);
const SHOW_SKIP = new Set(['expression', 'screen', 'text', 'layer', 'onlayer', 'with', 'at']);
const PLAY_STOP = new Set(['fadein', 'fadeout', 'loop', 'noloop', 'if_changed', 'volume', 'sync']);
const BUILTIN_IMAGES = new Set(['black']);
const PY_AUDIO_RE = /^renpy\.(?:music|sound)\.(?:play|queue)$|^renpy\.play$/;

const TERMINAL_PY = /^\$\s*(?:renpy\s*\.\s*(?:jump|quit|full_restart|utter_restart|return_statement|reload_script|jump_out_of_context)|MainMenu)\s*\(/;
/** Top-level statements that run at init time and are not part of any label's flow. */
const INIT_TIME = new Set(['init', 'python', 'style', 'screen', 'transform', 'image', 'define', 'default',
  'translate', 'layeredimage', 'testcase']);
const SUPPRESS_RE = /oppai(?:-lint)?\s*:\s*(ignore-next-line|ignore)\b([^#]*)/i;

const didYouMean = (s: string | undefined) => (s ? ` Você quis dizer '${s}'?` : '');

class Linter {
  private diags: Diag[] = [];
  private extraKnown: Set<string>;
  private extraStatements: Set<string>;
  private knownCandidates: string[] | null = null;

  constructor(private parsed: Parsed, private file: string, private index: ProjectIndex, private opts: LintOptions) {
    this.extraKnown = new Set(opts.knownNames ?? []);
    this.extraStatements = new Set(opts.knownStatements ?? []);
  }

  run(): Diag[] {
    this.checkDuplicateLabels();
    this.checkImageStatements(this.parsed.root.children);
    // A label's flow is its own block plus any top-level lines after it, up to the next label.
    // (Ren'Py allows blockless labels: `label x:` followed by lines at the same indentation.)
    const top = this.parsed.root.children;
    const idx = top.map((n, i) => (keywordOf(n) === 'label' ? i : -1)).filter(i => i >= 0);
    idx.forEach((at, k) => {
      const end = idx[k + 1] ?? top.length;
      const n = top[at];
      const trailing = top.slice(at + 1, end).filter(x => !INIT_TIME.has(keywordOf(x)));
      this.lintLabel(n, [...n.children, ...trailing], top[idx[k + 1]]);
    });
    return this.finish([...this.parsed.diagnostics, ...this.diags]);
  }

  // ---------------------------------------------------------------- helpers

  private add(rule: RuleId, message: string, from: Token, to: Token = from): void {
    this.diags.push(diag(rule, message, from.line, from.col, to.endLine, to.endCol));
  }

  private addNode(rule: RuleId, message: string, n: Node): void {
    this.add(rule, message, n.tokens[0], n.tokens[n.tokens.length - 1]);
  }

  private isKnown(name: string): boolean {
    return name.startsWith('_') || BUILTIN_NAMES.has(name) || this.extraKnown.has(name) || this.index.known.has(name);
  }

  private isDeclared(name: string): boolean {
    return name.startsWith('_') || BUILTIN_NAMES.has(name) || this.extraKnown.has(name) || this.index.declared.has(name);
  }

  private candidates(): string[] {
    if (!this.knownCandidates) this.knownCandidates = [...new Set([...this.index.known, ...this.extraKnown, ...BUILTIN_NAMES])];
    return this.knownCandidates;
  }

  private finish(all: Diag[]): Diag[] {
    const comments = this.parsed.lex.comments;
    const suppressed = (d: Diag) => {
      const check = (line: number, kind: string) => {
        const c = comments.get(line);
        const m = c && SUPPRESS_RE.exec(c);
        if (!m || m[1].toLowerCase() !== kind) return false;
        const rules = m[2].split(/[\s,]+/).filter(Boolean);
        return rules.length === 0 || rules.includes(d.rule);
      };
      return check(d.line, 'ignore') || check(d.line - 1, 'ignore-next-line');
    };
    const out: Diag[] = [];
    for (const d of all) {
      const sev = this.opts.rules?.[d.rule] ?? d.severity;
      if (sev === 'off' || suppressed(d)) continue;
      out.push({ ...d, severity: (sev in { error: 1, warning: 1, information: 1, hint: 1 } ? sev : RULES[d.rule].severity) as Severity });
    }
    return out.sort((a, b) => a.line - b.line || a.col - b.col);
  }

  // ---------------------------------------------------------------- labels

  private checkDuplicateLabels(): void {
    for (const def of this.parsed.symbols.labels) {
      const all = this.index.labels.get(def.name) ?? [];
      if (all.length < 2) continue;
      const others = all
        .filter(o => !(o.file === this.file && o.def.line === def.line))
        .map(o => o.file === this.file
          ? `linha ${o.def.line + 1}`
          : `${this.opts.displayFile?.(o.file) ?? o.file}:${o.def.line + 1}`);
      this.diags.push(diag('duplicate-label', `Label '${def.name}' está definido mais de uma vez (também em ${others.join(', ')}).`,
        def.line, def.col, def.line, def.endCol));
    }
  }

  private globalLabelAt(line: number): string | null {
    let g: string | null = null;
    for (const l of this.parsed.symbols.labels) {
      if (l.line > line) break;
      if (l.global) g = l.name;
    }
    return g;
  }

  private labelHeader(n: Node): string | null {
    const ref = labelHeaderRef(n);
    if (!ref) {
      this.add('missing-label-name', "'label' sem nome.", n.tokens[0]);
      return null;
    }
    return ref.name;
  }

  private lintLabel(n: Node, body: Node[], next: Node | undefined): void {
    const name = this.labelHeader(n) ?? '?';
    this.requireColon(n, 'label');
    this.lintBlock(body);
    // Falling off the end of a file is an implicit return; only falling into another label is a bug.
    if (next && !this.blockTerminal(body)) {
      const ref = labelHeaderRef(n);
      const nextName = labelHeaderRef(next)?.name ?? '?';
      const msg = `Label '${name}' termina sem 'jump' ou 'return' — a execução vai continuar no label '${nextName}' logo abaixo.`;
      if (ref) this.add('label-fallthrough', msg, ref.start, ref.end);
      else this.add('label-fallthrough', msg, n.tokens[0]);
    }
  }

  // ---------------------------------------------------------------- blocks

  private lintBlock(children: Node[]): void {
    let terminated = false;
    let reported = false;
    for (let i = 0; i < children.length; i++) {
      const n = children[i];
      const k = keywordOf(n);
      if (k === 'label') { terminated = false; reported = false; }
      // a defensive `pass`/`return` after a jump is harmless
      else if (terminated && !reported && k !== 'pass' && k !== 'return') {
        this.addNode('unreachable-code', 'Código inalcançável — vem depois de um jump/return e nunca será executado.', n);
        reported = true;
      }

      if (k === 'if') {
        const end = this.chainEnd(children, i);
        for (let j = i; j <= end; j++) this.lintStatement(children[j]);
        if (this.chainTerminal(children, i, end)) terminated = true;
        i = end;
        continue;
      }
      if (k === 'elif' || k === 'else') {
        this.add('orphan-else', `'${k}' sem um 'if' antes, no mesmo nível de indentação.`, n.tokens[0]);
      }
      this.lintStatement(n);
      if (this.statementTerminal(n)) terminated = true;
    }
  }

  private chainEnd(children: Node[], i: number): number {
    let j = i;
    while (j + 1 < children.length) {
      const k = keywordOf(children[j + 1]);
      if (k !== 'elif' && k !== 'else') break;
      j++;
      if (k === 'else') break;
    }
    return j;
  }

  private chainTerminal(children: Node[], i: number, end: number): boolean {
    if (keywordOf(children[end]) !== 'else') return false;
    for (let j = i; j <= end; j++) if (!this.blockTerminal(children[j].children)) return false;
    return true;
  }

  private blockTerminal(children: Node[]): boolean {
    for (let i = 0; i < children.length; i++) {
      const n = children[i];
      if (keywordOf(n) === 'if') {
        const end = this.chainEnd(children, i);
        if (this.chainTerminal(children, i, end)) return true;
        i = end;
        continue;
      }
      if (this.statementTerminal(n)) return true;
    }
    return false;
  }

  private statementTerminal(n: Node): boolean {
    const t = n.tokens;
    switch (keywordOf(n)) {
      case 'jump': return t.length > 1;
      case 'return': return true;
      case '$': return TERMINAL_PY.test(t.map(x => x.value).join(' '));
      case 'while': return t.length === 3 && (t[1].value === 'True' || t[1].value === '1') && endsWithColon(n);
      case 'label': return this.blockTerminal(n.children);
      case 'menu': {
        const choices = n.children.filter(c => c.tokens[0].type === 'string' && (endsWithColon(c) || c.children.length));
        return choices.length > 0 && choices.every(c => this.blockTerminal(c.children));
      }
      default: return false;
    }
  }

  // ---------------------------------------------------------------- statements

  private requireColon(n: Node, what: string): void {
    if (endsWithColon(n)) return;
    const last = n.tokens[n.tokens.length - 1];
    this.add('missing-colon', `Faltou ':' no final do '${what}'.`, last);
  }

  private emptyBlock(n: Node): void {
    this.addNode('empty-block',
      "Bloco vazio depois de ':' — o Ren'Py exige pelo menos uma linha indentada aqui (use 'pass' se for intencional).", n);
  }

  /** Statement that can't own a block but has indented lines below it. */
  private noChildren(n: Node): void {
    if (!n.children.length) return;
    const c = n.children[0];
    this.addNode('unexpected-indent', `Indentação inesperada — a linha ${n.line + 1} não abre um bloco (faltou ':' ou sobrou espaço?).`, c);
  }

  private blockBody(n: Node): void {
    if (!n.children.length) {
      if (endsWithColon(n)) this.emptyBlock(n);
      return;
    }
    this.lintBlock(n.children);
  }

  private lintStatement(n: Node): void {
    const t = n.tokens;
    const k = keywordOf(n);
    const colon = endsWithColon(n);
    switch (k) {
      case '$':
        this.checkDollar(n);
        this.noChildren(n);
        return;
      case 'label':
        // nested labels may be blockless: the following siblings are their content
        this.labelHeader(n);
        this.requireColon(n, 'label');
        this.lintBlock(n.children);
        return;
      case 'menu':
        this.requireColon(n, 'menu');
        this.lintMenu(n);
        return;
      case 'if':
      case 'elif':
      case 'while':
        this.requireColon(n, k);
        this.checkExpr(t.slice(1, colon ? -1 : undefined));
        this.blockBody(n);
        return;
      case 'else':
        this.requireColon(n, 'else');
        this.blockBody(n);
        return;
      case 'jump':
        this.checkJump(n);
        this.noChildren(n);
        return;
      case 'call':
        this.checkCall(n);
        this.noChildren(n);
        return;
      case '"':
        this.lintStringStatement(n);
        return;
      case 'name':
        this.lintNameStatement(n);
        return;
      default:
        if (k === 'show' || k === 'scene') this.checkShow(n);
        else if (k === 'play' || k === 'queue') this.checkPlay(n);
        else if (k === 'voice' && t[1]?.type === 'string') this.checkAudioPath(t[1]);
        // python:, show ...: (ATL), other keywords. Their blocks are another language; don't descend.
        if (isPythonBlock(n) || colon) {
          if (!n.children.length) this.emptyBlock(n);
        } else if (k === 'python') {
          this.requireColon(n, 'python');
        } else {
          this.noChildren(n);
        }
    }
  }

  private lintStringStatement(n: Node): void {
    if (endsWithColon(n)) {
      this.addNode('choice-outside-menu', "Isto parece uma opção de menu (termina com ':'), mas não está dentro de um 'menu:'.", n);
      this.lintBlock(n.children);
      return;
    }
    this.checkSayStrings(n);
    this.noChildren(n);
  }

  private lintNameStatement(n: Node): void {
    const t = n.tokens;
    const v = t[0].value;
    if (this.extraStatements.has(v)) {
      if (endsWithColon(n) && !n.children.length) this.emptyBlock(n);
      else if (!endsWithColon(n)) this.noChildren(n);
      return;
    }
    if (isSayShape(t)) {
      this.checkSpeaker(t[0]);
      this.checkSayStrings(n);
      this.noChildren(n);
      return;
    }
    const next = t[1];
    if (next?.type === 'op' && (next.value === '=' || AUG_OPS.has(next.value))) {
      this.add('python-without-dollar', `Atribuição sem '$' — escreva '$ ${v} ${next.value} ...'.`, t[0], next);
    } else if (next?.type === 'op' && ['.', '(', '['].includes(next.value)) {
      this.addNode('python-without-dollar', "Código Python sem '$' no início da linha.", n);
    } else {
      const s = suggest(v, [...STATEMENT_KEYWORDS, ...this.extraStatements]);
      this.add('unknown-statement', s
        ? `Instrução desconhecida '${v}'.${didYouMean(s)}`
        : `Instrução desconhecida '${v}'. Se for uma fala, o texto precisa estar entre aspas (ex.: ${v} "...").`, t[0]);
    }
  }

  private lintMenu(n: Node): void {
    if (!n.children.length) {
      if (endsWithColon(n)) this.addNode('menu-no-choices', "Menu vazio — adicione as opções (\"Texto da opção\":).", n);
      return;
    }
    let choices = 0;
    let seenItem = false;
    const texts = new Map<string, Token>();
    for (const c of n.children) {
      const t0 = c.tokens[0];
      const colon = endsWithColon(c);
      if (t0.type === 'name' && t0.value === 'set') {
        this.checkExpr(c.tokens.slice(1));
        this.noChildren(c);
        continue;
      }
      if (t0.type === 'string' && (colon || c.children.length)) {
        choices++;
        seenItem = true;
        if (!colon) this.add('missing-colon', "Faltou ':' no final da opção de menu.", c.tokens[c.tokens.length - 1]);
        this.checkInterpolation(t0);
        const ifIdx = c.tokens.findIndex(x => x.type === 'name' && x.value === 'if');
        const cond = ifIdx >= 0 ? c.tokens.slice(ifIdx + 1, colon ? -1 : undefined) : [];
        this.checkExpr(cond);
        const key = (t0.content ?? '') + '\u0000' + cond.map(x => x.value).join(' ');
        if (texts.has(key)) this.add('duplicate-choice', `Opção "${t0.content}" repetida neste menu.`, t0);
        else texts.set(key, t0);
        if (!c.children.length) {
          this.add('empty-block',
            `Opção "${t0.content}" está vazia — adicione as falas e um 'jump' (ou 'pass' se for intencional).`,
            t0, c.tokens[c.tokens.length - 1]);
        } else {
          this.lintBlock(c.children);
        }
        continue;
      }
      const caption = !colon && !c.children.length && (t0.type === 'string' || (t0.type === 'name' && !STATEMENT_KEYWORDS.has(t0.value) && isSayShape(c.tokens)));
      if (caption) {
        if (seenItem) {
          this.addNode('menu-invalid-item',
            "Texto solto dentro do menu — se for uma opção, termine com ':' e coloque o conteúdo indentado embaixo. Só a primeira linha do menu pode ser uma fala.", c);
        } else {
          if (t0.type === 'name') this.checkSpeaker(t0);
          this.checkSayStrings(c);
        }
        seenItem = true;
        continue;
      }
      this.addNode('menu-invalid-item',
        `'${t0.value}' não pode ficar direto dentro de 'menu:' — coloque-o dentro de uma opção ("Texto":).`, c);
      seenItem = true;
    }
    if (choices === 0) this.addNode('menu-no-choices', "Menu sem nenhuma opção (\"Texto da opção\":).", n);
  }

  // ---------------------------------------------------------------- jumps

  private checkJump(n: Node): void {
    const t = n.tokens;
    if (t.length < 2) { this.add('missing-label-name', "'jump' sem destino.", t[0]); return; }
    if (t[1].value === 'expression') { this.checkExpr(t.slice(2)); return; }
    const ref = readDotted(t, 1);
    if (!ref) { this.add('missing-label-name', "'jump' sem um nome de label válido.", t[1]); return; }
    this.checkLabelRef(ref.name, ref.start, ref.end);
  }

  private checkCall(n: Node): void {
    const t = n.tokens;
    if (t.length < 2) { this.add('missing-label-name', "'call' sem destino.", t[0]); return; }
    if (t[1].value === 'screen') return;
    const fromIdx = t.findIndex((x, i) => i > 1 && x.type === 'name' && x.value === 'from');
    const body = fromIdx >= 0 ? t.slice(0, fromIdx) : t;
    if (t[1].value === 'expression') {
      const passIdx = body.findIndex((x, i) => i > 1 && x.value === 'pass');
      this.checkExpr(body.slice(2, passIdx >= 0 ? passIdx : undefined));
      return;
    }
    const ref = readDotted(body, 1);
    if (!ref) { this.add('missing-label-name', "'call' sem um nome de label válido.", t[1]); return; }
    this.checkLabelRef(ref.name, ref.start, ref.end);
    if (body[ref.next]?.value === '(') this.checkExpr(body.slice(ref.next));
  }

  private checkLabelRef(name: string, start: Token, end: Token): void {
    if (name.startsWith('_')) return;
    const global = this.globalLabelAt(start.line);
    const full = name.startsWith('.') ? (global ?? '') + name : name;
    const labels = this.index.labels;
    if (labels.has(full)) return;
    let s: string | undefined;
    if (name.startsWith('.')) {
      const prefix = global ?? '';
      const locals = [...labels.keys()].filter(l => l.startsWith(prefix + '.')).map(l => l.slice(prefix.length));
      s = suggest(name, locals);
    } else {
      s = suggest(name, labels.keys());
    }
    this.add('undefined-label', `Label '${name}' não existe no projeto.${didYouMean(s)}`, start, end);
  }

  // ---------------------------------------------------------------- names

  private undefinedVar(name: string, line: number, col: number, endLine: number, endCol: number): void {
    const s = suggest(name, this.candidates());
    this.diags.push(diag('undefined-variable', s
      ? `Variável '${name}' não foi definida.${didYouMean(s)}`
      : `Variável '${name}' não foi definida — declare com 'default ${name} = ...'.`, line, col, endLine, endCol));
  }

  private checkSpeaker(tok: Token): void {
    if (this.isKnown(tok.value)) return;
    const s = suggest(tok.value, this.candidates());
    this.add('undefined-character', s
      ? `Personagem '${tok.value}' não foi definido.${didYouMean(s)}`
      : `Personagem '${tok.value}' não foi definido — crie com 'define ${tok.value} = Character("...")'.`, tok);
  }

  private checkSayStrings(n: Node): void {
    for (const t of n.tokens) if (t.type === 'string') this.checkInterpolation(t);
  }

  /** `[nome]`, `[player.name]`, `[x!t]` inside dialogue/menu text. */
  private checkInterpolation(tok: Token): void {
    const s = tok.content ?? '';
    if (!s.includes('[')) return;
    let i = 0;
    while (i < s.length) {
      if (s[i] !== '[') { i++; continue; }
      if (s[i + 1] === '[') { i += 2; continue; }
      let depth = 1;
      let j = i + 1;
      while (j < s.length && depth > 0) {
        if (s[j] === '[') depth++;
        else if (s[j] === ']') depth--;
        j++;
      }
      const at = (off: number, len: number): [number, number, number, number] => tok.multiline
        ? [tok.line, tok.col, tok.endLine, tok.endCol]
        : [tok.line, tok.contentCol! + off, tok.line, tok.contentCol! + off + len];
      if (depth > 0) {
        this.diags.push(diag('bad-interpolation', "'[' sem ']' no texto — para mostrar um colchete literal use '[['.", ...at(i, 1)));
        return;
      }
      const inner = s.slice(i + 1, j - 1);
      const m = /^(\s*)([\p{L}_][\p{L}\p{N}_]*)/u.exec(inner);
      if (m) {
        if (!this.isKnown(m[2])) this.undefinedVar(m[2], ...at(i + 1 + m[1].length, m[2].length));
      } else if (inner.trim() === '') {
        this.diags.push(diag('bad-interpolation', "Interpolação vazia '[]' — para mostrar colchetes literais use '[['.", ...at(i, 2)));
      }
      i = j;
    }
  }

  private checkDollar(n: Node): void {
    for (const stmt of splitTopLevel(n.tokens.slice(1), ';')) this.checkPyStmt(stmt);
    // $ renpy.music.play("audio/x.opus") with a literal path
    const t = n.tokens;
    for (let i = 1; i < t.length; i++) {
      if (t[i].value !== '(' || t[i + 1]?.type !== 'string') continue;
      let j = i - 1;
      let callee = '';
      while (j >= 1 && (t[j].type === 'name' || t[j].value === '.')) callee = t[j--].value + callee;
      if (PY_AUDIO_RE.test(callee)) this.checkAudioPath(t[i + 1]);
    }
  }

  // ---------------------------------------------------------------- assets

  private get assets(): GameAssets | undefined {
    const a = this.opts.assets;
    return a && a.size > 0 ? a : undefined;
  }

  /** Image names that could satisfy `tag`: files in images/ plus `image` statements. */
  private imageCandidates(tag: string): string[] {
    return [...(this.assets?.imageNamesForTag(tag) ?? []), ...(this.index.imagesByTag.get(tag) ?? [])];
  }

  private imageExists(parts: string[]): boolean {
    const [tag, ...attrs] = parts;
    const full = parts.join(' ');
    if (this.assets?.hasImage(full) || this.index.imagesByTag.get(tag)?.has(full)) return true; // fast path
    if (this.index.layeredTags.has(tag)) return true;
    if (!attrs.length && BUILTIN_IMAGES.has(tag)) return true;
    // Ren'Py picks an image of that tag that has all requested attributes
    return this.imageCandidates(tag).some(name => {
      const have = name.split(' ');
      return attrs.every(a => have.includes(a));
    });
  }

  private checkShow(n: Node): void {
    if (!this.assets) return;
    const t = n.tokens;
    if (!t[1] || (t[1].type === 'name' && SHOW_SKIP.has(t[1].value)) || t[1].type === 'string') return;
    const parts: string[] = [];
    let first: Token | undefined;
    let last: Token | undefined;
    for (let i = 1; i < t.length; i++) {
      const x = t[i];
      if (x.type === 'op' && x.value === '-') { i++; continue; } // `show eileen -happy` removes an attribute
      if (x.type === 'name' && SHOW_STOP.has(x.value)) break;
      if (x.type !== 'name' && x.type !== 'number') break;
      parts.push(x.value.toLowerCase());
      first ??= x;
      last = x;
    }
    if (!parts.length || !first || !last || this.imageExists(parts)) return;
    const name = parts.join(' ');
    const s = suggest(name, this.imageCandidates(parts[0]));
    this.add('missing-image', `Imagem '${name}' não encontrada — nenhum arquivo em game/images nem 'image' com esse nome.${didYouMean(s)}`, first, last);
  }

  private checkPlay(n: Node): void {
    if (!this.assets) return;
    const t = n.tokens;
    const expr: Token[] = [];
    let depth = 0;
    for (let i = 2; i < t.length; i++) {
      const x = t[i];
      if (depth === 0 && x.type === 'name' && PLAY_STOP.has(x.value)) break;
      if (x.type === 'op' && '([{'.includes(x.value)) depth++;
      if (x.type === 'op' && ')]}'.includes(x.value)) depth--;
      expr.push(x);
    }
    if (expr.length === 1 && expr[0].type === 'name') { this.checkAudioName(expr[0]); return; }
    if (expr.length === 3 && expr[0].value === 'audio' && expr[1].value === '.' && expr[2].type === 'name') {
      this.checkAudioName(expr[2], true);
      return;
    }
    if (expr.every(x => x.type === 'string' || (x.type === 'op' && '[],'.includes(x.value)))) {
      for (const x of expr) if (x.type === 'string') this.checkAudioPath(x);
    }
  }

  private checkAudioName(tok: Token, explicitAudio = false): void {
    const a = this.assets;
    if (!a) return;
    const name = tok.value;
    if (a.hasAudioName(name) || this.index.audioDefs.has(name.toLowerCase())) return;
    if (!explicitAudio && this.isKnown(name)) return; // a variable holding the audio
    const s = suggest(name.toLowerCase(), a.audioNames());
    this.add('missing-audio', `Áudio '${name}' não existe — nenhum arquivo em game/audio com esse nome (o jogo vai crashar).${didYouMean(s)}`, tok);
  }

  private checkAudioPath(tok: Token): void {
    const a = this.assets;
    if (!a || tok.type !== 'string') return;
    const path = (tok.content ?? '').replace(/^<[^>]*>/, '').trim();
    if (!path || /[{[]/.test(path) || tok.multiline) return;
    if (a.hasFile(path) || a.hasFile('audio/' + path)) return;
    this.add('missing-audio', `Arquivo de áudio '${path}' não existe (o jogo vai crashar).`, tok);
  }

  /** `image x = "caminho.png"` pointing at a file that doesn't exist. */
  private checkImageStatements(nodes: Node[]): void {
    const a = this.assets;
    if (!a) return;
    for (const n of nodes) {
      const k = keywordOf(n);
      if (k === 'screen') continue;
      if (k === 'image' && imageStatementName(n.tokens)) {
        const eq = n.tokens.findIndex(x => x.type === 'op' && x.value === '=');
        const rhs = eq >= 0 ? n.tokens.slice(eq + 1) : [];
        const str = rhs[0];
        if (rhs.length === 1 && str.type === 'string' && !str.multiline) {
          const path = (str.content ?? '').trim();
          if (path && !/[{[]/.test(path) && !a.hasFile(path) && !a.hasFile('images/' + path)) {
            this.add('missing-image', `Arquivo de imagem '${path}' não existe.`, str);
          }
        }
      }
      if (n.children.length && k !== 'python' && !isPythonBlock(n)) this.checkImageStatements(n.children);
    }
  }

  private checkPyStmt(t: Token[]): void {
    if (!t.length) return;
    const v0 = t[0].type === 'name' ? t[0].value : '';
    if (['import', 'from', 'global', 'nonlocal', 'pass', 'break', 'continue'].includes(v0)) return;
    if (['del', 'return', 'raise', 'assert'].includes(v0)) { this.checkExpr(t.slice(1)); return; }
    let depth = 0;
    const eqs: number[] = [];
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      if (x.type !== 'op') continue;
      if ('([{'.includes(x.value)) depth++;
      else if (')]}'.includes(x.value)) depth = Math.max(0, depth - 1);
      else if (depth === 0 && AUG_OPS.has(x.value)) {
        this.checkExpr(t.slice(0, i));
        this.checkExpr(t.slice(i + 1));
        return;
      } else if (depth === 0 && x.value === '=') eqs.push(i);
    }
    if (!eqs.length) { this.checkExpr(t); return; }
    let s = 0;
    for (const e of eqs) { this.checkTarget(t.slice(s, e)); s = e + 1; }
    this.checkExpr(t.slice(s));
  }

  private checkTarget(lhs: Token[]): void {
    const colon = lhs.findIndex(x => x.value === ':');
    if (colon >= 0) lhs = lhs.slice(0, colon);
    const simple = lhs.every(x => x.type === 'name' || [',', '(', ')', '*'].includes(x.value));
    if (!simple) { this.checkExpr(lhs); return; }
    // Only flag assignments that look like a typo of a declared variable; plain temp vars are fine.
    for (const x of lhs) {
      if (x.type !== 'name' || this.isDeclared(x.value)) continue;
      const s = suggest(x.value, [...this.index.declared, ...this.extraKnown], true);
      if (!s) continue;
      this.add('undeclared-assignment',
        `Variável '${x.value}' não foi declarada com 'default' — parece erro de digitação.${didYouMean(s)}`, x);
    }
  }

  /** Reports names in a python expression that aren't defined anywhere. */
  private checkExpr(t: Token[]): void {
    if (!t.length) return;
    const locals = new Set<string>();
    for (let i = 0; i < t.length; i++) {
      if (t[i].type !== 'name') continue;
      const v = t[i].value;
      if (v === 'for') {
        for (let j = i + 1; j < t.length && t[j].value !== 'in'; j++) if (t[j].type === 'name') locals.add(t[j].value);
      } else if (v === 'lambda') {
        for (let j = i + 1; j < t.length && t[j].value !== ':'; j++) if (t[j].type === 'name') locals.add(t[j].value);
      } else if (t[i + 1]?.value === ':=') {
        locals.add(v);
      }
    }
    let depth = 0;
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      if (x.type === 'op') {
        if ('([{'.includes(x.value)) depth++;
        else if (')]}'.includes(x.value)) depth = Math.max(0, depth - 1);
        continue;
      }
      if (x.type !== 'name') continue;
      if (PY_KEYWORDS.has(x.value) || locals.has(x.value)) continue;
      if (t[i - 1]?.type === 'op' && t[i - 1].value === '.') continue;
      if (depth > 0 && t[i + 1]?.type === 'op' && t[i + 1].value === '=') continue;
      if (this.isKnown(x.value)) continue;
      this.undefinedVar(x.value, x.line, x.col, x.endLine, x.endCol);
    }
  }
}

/** Lints one parsed file. The file's own symbols must already be in `index`. */
export function lintParsed(parsed: Parsed, file: string, index: ProjectIndex, opts: LintOptions = {}): Diag[] {
  return new Linter(parsed, file, index, opts).run();
}
