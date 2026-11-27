import { Diag } from './diagnostics';
import { lex, LexResult } from './lexer';
import { extractSymbols, FileSymbols } from './symbols';
import { buildTree, Node } from './tree';

export interface Parsed {
  lex: LexResult;
  root: Node;
  symbols: FileSymbols;
  /** Lexical + indentation problems (whole file). */
  diagnostics: Diag[];
}

export function parse(text: string): Parsed {
  const lx = lex(text);
  const diagnostics = [...lx.diagnostics];
  const root = buildTree(lx.lines, diagnostics);
  return { lex: lx, root, symbols: extractSymbols(root), diagnostics };
}
