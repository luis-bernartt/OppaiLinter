export type Severity = 'error' | 'warning' | 'information' | 'hint';

export const RULES = {
  // Lexical (checked in the whole file)
  'tab-indent': { severity: 'error', description: 'Tab usado na indentação (Ren\'Py só aceita espaços).' },
  'unclosed-string': { severity: 'error', description: 'Aspas abertas e nunca fechadas.' },
  'inner-quote': { severity: 'error', description: 'Aspas dentro do texto que não foram escapadas.' },
  'unclosed-bracket': { severity: 'error', description: 'Parêntese/colchete/chave aberto e nunca fechado.' },
  'unmatched-bracket': { severity: 'error', description: 'Fechamento de parêntese/colchete/chave sem abertura correspondente.' },
  'inconsistent-indent': { severity: 'error', description: 'Indentação que não corresponde a nenhum nível anterior.' },
  // Structure (inside label blocks)
  'empty-block': { severity: 'error', description: 'Linha terminada em ":" sem nenhum conteúdo indentado.' },
  'missing-colon': { severity: 'error', description: 'label/menu/if/elif/else/while sem ":" no final.' },
  'unexpected-indent': { severity: 'error', description: 'Linhas indentadas debaixo de algo que não abre bloco.' },
  'orphan-else': { severity: 'error', description: 'elif/else sem um if antes.' },
  'menu-no-choices': { severity: 'error', description: 'menu sem nenhuma opção.' },
  'menu-invalid-item': { severity: 'error', description: 'Conteúdo inválido direto dentro de um menu.' },
  'choice-outside-menu': { severity: 'error', description: 'Opção de menu ("texto":) fora de um menu.' },
  'duplicate-choice': { severity: 'warning', description: 'Duas opções com o mesmo texto no mesmo menu.' },
  // Flow
  'missing-label-name': { severity: 'error', description: 'label/jump/call sem nome.' },
  'undefined-label': { severity: 'error', description: 'jump/call para um label que não existe.' },
  'duplicate-label': { severity: 'error', description: 'Label definido mais de uma vez no projeto.' },
  'label-fallthrough': { severity: 'warning', description: 'Label termina sem jump/return e cai no próximo label.' },
  'unreachable-code': { severity: 'warning', description: 'Código depois de jump/return que nunca será executado.' },
  // Names
  'undefined-character': { severity: 'error', description: 'Fala com um personagem que não foi definido.' },
  'undefined-variable': { severity: 'warning', description: 'Uso de variável que não foi definida em lugar nenhum.' },
  'undeclared-assignment': { severity: 'warning', description: 'Atribuição ($ x = ...) a uma variável que não foi declarada com default/define.' },
  'bad-interpolation': { severity: 'warning', description: 'Interpolação [ ] malformada no texto.' },
  'unknown-statement': { severity: 'error', description: 'Instrução que o Ren\'Py não reconhece (typo ou fala sem aspas).' },
  'python-without-dollar': { severity: 'error', description: 'Código Python numa linha de roteiro sem "$".' },
  // Assets
  'missing-audio': { severity: 'error', description: 'play/queue/voice de um áudio que não existe (o jogo crasha).' },
  'missing-image': { severity: 'warning', description: 'show/scene de uma imagem que não existe.' },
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
}

export function diag(rule: RuleId, message: string, line: number, col: number, endLine: number, endCol: number): Diag {
  return { rule, severity: RULES[rule].severity as Severity, message, line, col, endLine, endCol };
}
