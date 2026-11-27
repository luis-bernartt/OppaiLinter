import { Diag, diag } from './diagnostics';
import { LogicalLine, Token } from './lexer';

export interface Node {
  tokens: Token[];
  indent: number;
  /** First physical line (0-based). */
  line: number;
  children: Node[];
  parent: Node | null;
}

/** Turns logical lines into a block tree using indentation, like Python/Ren'Py do. */
export function buildTree(lines: LogicalLine[], diags: Diag[]): Node {
  const root: Node = { tokens: [], indent: -1, line: -1, children: [], parent: null };
  const stack: Node[] = [root];
  for (const ll of lines) {
    let popped: Node | null = null;
    while (stack.length > 1 && stack[stack.length - 1].indent > ll.indent) popped = stack.pop()!;
    let parent: Node;
    if (stack.length > 1 && stack[stack.length - 1].indent === ll.indent) {
      stack.pop();
      parent = stack[stack.length - 1];
    } else {
      parent = stack[stack.length - 1];
      if (popped) {
        const t = ll.tokens[0];
        diags.push(diag('inconsistent-indent',
          `Indentação (${ll.indent} espaços) não bate com nenhum nível anterior (esperado ${popped.indent} ou ${parent.indent < 0 ? 0 : parent.indent}).`,
          t.line, 0, t.line, t.col));
      }
    }
    const node: Node = { tokens: ll.tokens, indent: ll.indent, line: ll.line, children: [], parent };
    parent.children.push(node);
    stack.push(node);
  }
  return root;
}
