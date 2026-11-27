import { FileSymbols, LabelDef } from './symbols';

export interface LabelLocation {
  file: string;
  def: LabelDef;
}

function signature(s: FileSymbols): string {
  return JSON.stringify([
    s.labels.map(l => `${l.name}@${l.line}:${l.col}`),
    [...s.declared].sort(),
    [...s.assigned].sort(),
  ]);
}

/** Project-wide symbols (labels, variables, characters) from every indexed .rpy file. */
export class ProjectIndex {
  private files = new Map<string, { sym: FileSymbols; sig: string }>();
  private cache: { declared: Set<string>; known: Set<string>; labels: Map<string, LabelLocation[]> } | null = null;

  /** Returns true when the project-wide symbols changed (other files may need re-linting). */
  set(file: string, sym: FileSymbols): boolean {
    const sig = signature(sym);
    const old = this.files.get(file);
    this.files.set(file, { sym, sig });
    if (old && old.sig === sig) return false;
    this.cache = null;
    return true;
  }

  delete(file: string): boolean {
    const had = this.files.delete(file);
    if (had) this.cache = null;
    return had;
  }

  clear(): void {
    this.files.clear();
    this.cache = null;
  }

  private build() {
    if (this.cache) return this.cache;
    const declared = new Set<string>();
    const known = new Set<string>();
    const labels = new Map<string, LabelLocation[]>();
    for (const [file, { sym }] of this.files) {
      for (const n of sym.declared) { declared.add(n); known.add(n); }
      for (const n of sym.assigned) known.add(n);
      for (const def of sym.labels) {
        const list = labels.get(def.name) ?? [];
        list.push({ file, def });
        labels.set(def.name, list);
      }
    }
    this.cache = { declared, known, labels };
    return this.cache;
  }

  /** Declared via define/default/python/etc. */
  get declared(): Set<string> { return this.build().declared; }
  /** Declared or assigned anywhere. */
  get known(): Set<string> { return this.build().known; }
  get labels(): Map<string, LabelLocation[]> { return this.build().labels; }
}
