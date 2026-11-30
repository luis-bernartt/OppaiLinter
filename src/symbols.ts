import { Token } from './lexer';
import { endsWithColon, isPythonBlock, keywordOf, readDotted, splitTopLevel } from './syntax';
import { Node } from './tree';

export interface LabelDef {
  /** Full name: `start`, `start.fim` (for `label .fim` under `label start`). */
  name: string;
  line: number;
  col: number;
  endCol: number;
  global: boolean;
}

export interface FileSymbols {
  labels: LabelDef[];
  /** Names declared with define/default, python blocks, imports, label params, transforms. */
  declared: Set<string>;
  /** Names only assigned through `$ x = ...` lines. */
  assigned: Set<string>;
  /** Image names defined in script (`image f01 cena = ...`, `renpy.image("...")`), lowercase. */
  images: Set<string>;
  /** Tags of `layeredimage` (accept any attributes). */
  layeredTags: Set<string>;
  /** `define audio.x = ...` names, lowercase. */
  audioDefs: Set<string>;
}

/** `image f01 cena_01 = ...` -> "f01 cena_01" */
export function imageStatementName(t: Token[]): string | null {
  const parts: string[] = [];
  for (let i = 1; i < t.length; i++) {
    const x = t[i];
    if (x.type === 'op' && (x.value === '=' || x.value === ':')) break;
    if (x.type !== 'name' && x.type !== 'number') return null;
    parts.push(x.value.toLowerCase());
  }
  return parts.length ? parts.join(' ') : null;
}

/** `renpy.image("name", ...)` calls inside python tokens. */
function pythonImageDefs(t: Token[], out: Set<string>): void {
  for (let i = 0; i + 4 < t.length; i++) {
    if (t[i].value === 'renpy' && t[i + 1].value === '.' && t[i + 2].value === 'image' && t[i + 3].value === '('
      && t[i + 4].type === 'string' && !(t[i + 4].content ?? '').includes('{')) {
      out.add((t[i + 4].content ?? '').trim().toLowerCase().split(/\s+/).join(' '));
    }
  }
}

const AUG_OPS = new Set(['+=', '-=', '*=', '/=', '//=', '%=', '**=', '&=', '|=', '^=', '>>=', '<<=', '@=']);
export { AUG_OPS };

/** Names bound by a python statement (assignment targets, def, class, import, global...). */
export function pythonBindings(t: Token[]): string[] {
  if (!t.length) return [];
  const out: string[] = [];
  const v0 = t[0].type === 'name' ? t[0].value : '';
  const names = (from: number, to = t.length) => {
    for (let i = from; i < to; i++) if (t[i].type === 'name' && t[i - 1]?.value !== '.') out.push(t[i].value);
  };
  if (v0 === 'global' || v0 === 'nonlocal') { names(1); return out; }
  if ((v0 === 'def' || v0 === 'class') && t[1]?.type === 'name') return [t[1].value];
  if (v0 === 'import' || v0 === 'from') {
    const imp = v0 === 'import' ? 0 : t.findIndex(x => x.value === 'import');
    if (imp < 0) return out;
    for (const part of splitTopLevel(t.slice(imp + 1), ',')) {
      const as = part.findIndex(x => x.value === 'as');
      const tok = as >= 0 ? part[as + 1] : part[0];
      if (tok?.type === 'name') out.push(tok.value);
    }
    return out;
  }
  if (v0 === 'for') {
    const inIdx = t.findIndex(x => x.value === 'in');
    names(1, inIdx < 0 ? t.length : inIdx);
    return out;
  }
  for (let i = 0; i < t.length; i++) {
    if (t[i].value === 'as' && t[i + 1]?.type === 'name') out.push(t[i + 1].value);
    if (t[i].value === ':=' && t[i - 1]?.type === 'name') out.push(t[i - 1].value);
  }
  // assignment targets: everything left of a top-level '=' (augmented ops like += don't create names)
  if (t.some(x => x.type === 'op' && AUG_OPS.has(x.value))) return out;
  let depth = 0;
  let segStart = 0;
  for (let i = 0; i < t.length; i++) {
    const tok = t[i];
    if (tok.type !== 'op') continue;
    if ('([{'.includes(tok.value)) depth++;
    else if (')]}'.includes(tok.value)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && tok.value === '=') {
      let lhs = t.slice(segStart, i);
      const colon = lhs.findIndex(x => x.value === ':');
      if (colon >= 0) lhs = lhs.slice(0, colon);
      for (let k = 0; k < lhs.length; k++) {
        const x = lhs[k];
        if (x.type !== 'name') continue;
        if (lhs[k - 1]?.value === '.') {
          // store.x = ... binds x
          if (lhs[k - 2]?.value === 'store') out.push(x.value);
          continue;
        }
        if (lhs[k + 1]?.value === '.' || lhs[k + 1]?.value === '[') continue;
        out.push(x.value);
      }
      segStart = i + 1;
    }
  }
  return out;
}

export function labelHeaderRef(n: Node) {
  return readDotted(n.tokens, 1);
}

export function extractSymbols(root: Node): FileSymbols {
  const sym: FileSymbols = {
    labels: [], declared: new Set(), assigned: new Set(), images: new Set(), layeredTags: new Set(), audioDefs: new Set(),
  };
  let lastGlobal: string | null = null;

  const walk = (n: Node, inPython: boolean, inScreen = false) => {
    for (const c of n.children) {
      const t = c.tokens;
      if (inPython) {
        for (const name of pythonBindings(t)) sym.declared.add(name);
        pythonImageDefs(t, sym.images);
        walk(c, true);
        continue;
      }
      const k = keywordOf(c);
      if (k === '$') {
        for (const stmt of splitTopLevel(t.slice(1), ';')) for (const name of pythonBindings(stmt)) sym.assigned.add(name);
        pythonImageDefs(t, sym.images);
      } else if (k === 'image' && !inScreen) {
        const name = imageStatementName(t);
        if (name) sym.images.add(name);
      } else if (k === 'layeredimage' && t[1]?.type === 'name') {
        sym.layeredTags.add(t[1].value.toLowerCase());
      } else if (k === 'define' || k === 'default') {
        let i = 1;
        if (t[i]?.value === '-') i++;
        if (t[i]?.type === 'number') i++;
        if (t[i]?.type === 'name') {
          let root = t[i].value;
          if (root === 'store' && t[i + 1]?.value === '.' && t[i + 2]?.type === 'name') root = t[i + 2].value;
          sym.declared.add(root);
          if (root === 'audio' && t[i + 1]?.value === '.' && t[i + 2]?.type === 'name') sym.audioDefs.add(t[i + 2].value.toLowerCase());
        }
      } else if (k === 'label' && !inScreen) {
        // (inside a screen, `label` is the text widget, not a script label)
        const ref = labelHeaderRef(c);
        if (ref) {
          let full = ref.name;
          const global = !ref.name.includes('.');
          if (ref.name.startsWith('.')) full = (lastGlobal ?? '') + ref.name;
          if (global) lastGlobal = ref.name;
          sym.labels.push({ name: full, line: ref.start.line, col: ref.start.col, endCol: ref.end.endCol, global });
          // parameters: label foo(a, b=1):
          if (t[ref.next]?.value === '(') {
            let depth = 0;
            for (let i = ref.next; i < t.length; i++) {
              const x = t[i];
              if (x.value === '(') depth++;
              else if (x.value === ')') { depth--; if (depth === 0) break; }
              else if (depth === 1 && x.type === 'name' && ['(', ',', '*', '**'].includes(t[i - 1].value)) sym.declared.add(x.value);
            }
          }
        }
      } else if (k === 'transform' && t[1]?.type === 'name') {
        sym.declared.add(t[1].value);
      }
      if (isPythonBlock(c)) {
        const inIdx = t.findIndex(x => x.value === 'in');
        if (inIdx >= 0 && t[inIdx + 1]?.type === 'name') sym.declared.add(t[inIdx + 1].value);
        walk(c, true);
        continue;
      }
      if (endsWithColon(c) || c.children.length) walk(c, false, inScreen || k === 'screen');
    }
  };
  walk(root, false);
  return sym;
}
