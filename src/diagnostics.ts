export type Severity = 'error' | 'warning' | 'information' | 'hint';

export const RULES = {
  // Lexical (checked in the whole file)
  'tab-indent': { severity: 'error', description: 'Tab used for indentation (Ren\'Py only accepts spaces).' },
  'unclosed-string': { severity: 'error', description: 'Quote opened and never closed.' },
  'inner-quote': { severity: 'error', description: 'Unescaped quotes inside the text.' },
  'unclosed-bracket': { severity: 'error', description: 'Parenthesis/bracket/brace opened and never closed.' },
  'unmatched-bracket': { severity: 'error', description: 'Closing parenthesis/bracket/brace without a matching opener.' },
  'inconsistent-indent': { severity: 'error', description: 'Indentation that doesn\'t match any previous level.' },
  // Structure (inside label blocks)
  'empty-block': { severity: 'error', description: 'Line ending in ":" with no indented content.' },
  'missing-colon': { severity: 'error', description: 'label/menu/if/elif/else/while without ":" at the end.' },
  'unexpected-indent': { severity: 'error', description: 'Indented lines under something that doesn\'t open a block.' },
  'orphan-else': { severity: 'error', description: 'elif/else without an if before it.' },
  'menu-no-choices': { severity: 'error', description: 'menu without any choice.' },
  'menu-invalid-item': { severity: 'error', description: 'Invalid content directly inside a menu.' },
  'choice-outside-menu': { severity: 'error', description: 'Menu choice ("text":) outside a menu.' },
  'duplicate-choice': { severity: 'warning', description: 'Two choices with the same text in the same menu.' },
  // Flow
  'missing-label-name': { severity: 'error', description: 'label/jump/call without a name.' },
  'undefined-label': { severity: 'error', description: 'jump/call to a label that doesn\'t exist.' },
  'duplicate-label': { severity: 'error', description: 'Label defined more than once in the project.' },
  'label-fallthrough': { severity: 'warning', description: 'Label ends without jump/return and falls into the next label.' },
  'unreachable-code': { severity: 'warning', description: 'Code after jump/return that will never run.' },
  // Names
  'undefined-character': { severity: 'error', description: 'Dialogue with a character that was not defined.' },
  'undefined-variable': { severity: 'warning', description: 'Use of a variable that is not defined anywhere.' },
  'undeclared-assignment': { severity: 'warning', description: 'Assignment ($ x = ...) to a variable not declared with default/define.' },
  'bad-interpolation': { severity: 'warning', description: 'Malformed [ ] interpolation in the text.' },
  'unknown-statement': { severity: 'error', description: 'Statement Ren\'Py doesn\'t recognize (typo or dialogue without quotes).' },
  'python-without-dollar': { severity: 'error', description: 'Python code on a script line without "$".' },
  // Assets
  'missing-audio': { severity: 'error', description: 'play/queue/voice of an audio file that doesn\'t exist (the game crashes).' },
  'missing-image': { severity: 'warning', description: 'show/scene of an image that doesn\'t exist.' },
} satisfies Record<string, { severity: Severity; description: string }>;

export type RuleId = keyof typeof RULES;

export interface Diag {
  rule: RuleId;
  severity: Severity;
  message: string;
  /** 0-based, UTF-16 columns (same convention as VS Code). */
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Suggested replacement for a misspelled name (used by the quick fix). */
  fix?: { from: string; to: string };
}

export function diag(rule: RuleId, message: string, line: number, col: number, endLine: number, endCol: number): Diag {
  return { rule, severity: RULES[rule].severity as Severity, message, line, col, endLine, endCol };
}
