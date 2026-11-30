/**
 * User-facing messages in English (default) and Brazilian Portuguese.
 * The VS Code extension picks the language from the editor's display language;
 * the CLI from --lang or the LANG environment variable.
 */
export type Locale = 'en' | 'pt';

let current: Locale = 'en';

export function setLocale(locale: string | undefined): void {
  current = locale && locale.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function getLocale(): Locale {
  return current;
}

type Text = string | ((...a: any[]) => string);

const MESSAGES = {
  // lexer / tree
  tabIndent: [
    "Tab used for indentation — Ren'Py only accepts spaces.",
    "Tab usado na indentação — o Ren'Py só aceita espaços.",
  ],
  innerQuote: [
    'Quotes inside the text don\'t seem to be escaped — use \\" (or single quotes) inside the line.',
    'Aspas dentro do texto parecem não estar escapadas — use \\" (ou aspas simples) dentro da fala.',
  ],
  unclosedBracket: [
    (open: string, close: string) => `'${open}' opened here is never closed (missing '${close}').`,
    (open: string, close: string) => `'${open}' aberto aqui nunca foi fechado (faltou '${close}').`,
  ],
  unclosedTriple: [
    (q: string) => `String opened with ${q} is never closed.`,
    (q: string) => `String aberta com ${q} nunca foi fechada.`,
  ],
  unclosedQuote: [
    (q: string) => `Unclosed quote — the closing ${q} is missing on this line.`,
    (q: string) => `Aspas não fechadas — falta o ${q} de fechamento nesta linha.`,
  ],
  unmatchedClose: [
    (op: string) => `'${op}' closes something that was never opened.`,
    (op: string) => `'${op}' fecha algo que não foi aberto.`,
  ],
  mismatchedClose: [
    (op: string, open: string, line: number, expected: string) =>
      `'${op}' doesn't match the '${open}' opened on line ${line} (expected '${expected}').`,
    (op: string, open: string, line: number, expected: string) =>
      `'${op}' não combina com o '${open}' aberto na linha ${line} (esperado '${expected}').`,
  ],
  inconsistentIndent: [
    (n: number, a: number, b: number) => `Indentation (${n} spaces) doesn't match any previous level (expected ${a} or ${b}).`,
    (n: number, a: number, b: number) => `Indentação (${n} espaços) não bate com nenhum nível anterior (esperado ${a} ou ${b}).`,
  ],

  // labels and flow
  duplicateLabel: [
    (name: string, others: string) => `Label '${name}' is defined more than once (also in ${others}).`,
    (name: string, others: string) => `Label '${name}' está definido mais de uma vez (também em ${others}).`,
  ],
  lineRef: [(n: number) => `line ${n}`, (n: number) => `linha ${n}`],
  labelNoName: ["'label' without a name.", "'label' sem nome."],
  fallthrough: [
    (name: string, next: string) => `Label '${name}' ends without 'jump' or 'return' — execution will continue into label '${next}' right below.`,
    (name: string, next: string) => `Label '${name}' termina sem 'jump' ou 'return' — a execução vai continuar no label '${next}' logo abaixo.`,
  ],
  unreachable: [
    'Unreachable code — it comes after a jump/return and will never run.',
    'Código inalcançável — vem depois de um jump/return e nunca será executado.',
  ],
  orphanElse: [
    (k: string) => `'${k}' without an 'if' before it at the same indentation level.`,
    (k: string) => `'${k}' sem um 'if' antes, no mesmo nível de indentação.`,
  ],
  jumpNoTarget: ["'jump' without a target.", "'jump' sem destino."],
  jumpBadName: ["'jump' without a valid label name.", "'jump' sem um nome de label válido."],
  callNoTarget: ["'call' without a target.", "'call' sem destino."],
  callBadName: ["'call' without a valid label name.", "'call' sem um nome de label válido."],
  undefinedLabel: [
    (name: string) => `Label '${name}' doesn't exist in the project.`,
    (name: string) => `Label '${name}' não existe no projeto.`,
  ],

  // blocks
  missingColon: [
    (what: string) => `Missing ':' at the end of '${what}'.`,
    (what: string) => `Faltou ':' no final do '${what}'.`,
  ],
  emptyBlock: [
    "Empty block after ':' — Ren'Py requires at least one indented line here (use 'pass' if it's intentional).",
    "Bloco vazio depois de ':' — o Ren'Py exige pelo menos uma linha indentada aqui (use 'pass' se for intencional).",
  ],
  unexpectedIndent: [
    (line: number) => `Unexpected indentation — line ${line} doesn't open a block (missing ':' or extra spaces?).`,
    (line: number) => `Indentação inesperada — a linha ${line} não abre um bloco (faltou ':' ou sobrou espaço?).`,
  ],

  // menus
  choiceOutsideMenu: [
    "This looks like a menu choice (it ends with ':'), but it isn't inside a 'menu:'.",
    "Isto parece uma opção de menu (termina com ':'), mas não está dentro de um 'menu:'.",
  ],
  menuEmpty: [
    'Empty menu — add the choices ("Choice text":).',
    'Menu vazio — adicione as opções ("Texto da opção":).',
  ],
  menuNoChoices: [
    'Menu without any choice ("Choice text":).',
    'Menu sem nenhuma opção ("Texto da opção":).',
  ],
  choiceMissingColon: ["Missing ':' at the end of the menu choice.", "Faltou ':' no final da opção de menu."],
  duplicateChoice: [
    (text: string) => `Choice "${text}" is repeated in this menu.`,
    (text: string) => `Opção "${text}" repetida neste menu.`,
  ],
  emptyChoice: [
    (text: string) => `Choice "${text}" is empty — add the lines and a 'jump' (or 'pass' if it's intentional).`,
    (text: string) => `Opção "${text}" está vazia — adicione as falas e um 'jump' (ou 'pass' se for intencional).`,
  ],
  menuLooseText: [
    "Loose text inside the menu — if it's a choice, end it with ':' and indent its content below. Only the first line of a menu can be dialogue.",
    "Texto solto dentro do menu — se for uma opção, termine com ':' e coloque o conteúdo indentado embaixo. Só a primeira linha do menu pode ser uma fala.",
  ],
  menuInvalid: [
    (v: string) => `'${v}' can't be directly inside 'menu:' — put it inside a choice ("Text":).`,
    (v: string) => `'${v}' não pode ficar direto dentro de 'menu:' — coloque-o dentro de uma opção ("Texto":).`,
  ],

  // statements and names
  assignNoDollar: [
    (v: string, op: string) => `Assignment without '$' — write '$ ${v} ${op} ...'.`,
    (v: string, op: string) => `Atribuição sem '$' — escreva '$ ${v} ${op} ...'.`,
  ],
  pythonNoDollar: ["Python code without '$' at the start of the line.", "Código Python sem '$' no início da linha."],
  unknownStatement: [
    (v: string) => `Unknown statement '${v}'.`,
    (v: string) => `Instrução desconhecida '${v}'.`,
  ],
  unknownStatementSay: [
    (v: string) => `Unknown statement '${v}'. If it's dialogue, the text must be in quotes (e.g. ${v} "...").`,
    (v: string) => `Instrução desconhecida '${v}'. Se for uma fala, o texto precisa estar entre aspas (ex.: ${v} "...").`,
  ],
  undefinedVariable: [
    (name: string) => `Variable '${name}' is not defined.`,
    (name: string) => `Variável '${name}' não foi definida.`,
  ],
  undefinedVariableHint: [
    (name: string) => `Variable '${name}' is not defined — declare it with 'default ${name} = ...'.`,
    (name: string) => `Variável '${name}' não foi definida — declare com 'default ${name} = ...'.`,
  ],
  undefinedCharacter: [
    (name: string) => `Character '${name}' is not defined.`,
    (name: string) => `Personagem '${name}' não foi definido.`,
  ],
  undefinedCharacterHint: [
    (name: string) => `Character '${name}' is not defined — create it with 'define ${name} = Character("...")'.`,
    (name: string) => `Personagem '${name}' não foi definido — crie com 'define ${name} = Character("...")'.`,
  ],
  undeclaredAssignment: [
    (name: string) => `Variable '${name}' was not declared with 'default' — it looks like a typo.`,
    (name: string) => `Variável '${name}' não foi declarada com 'default' — parece erro de digitação.`,
  ],
  interpUnclosed: [
    "'[' without ']' in the text — to show a literal bracket use '[['.",
    "'[' sem ']' no texto — para mostrar um colchete literal use '[['.",
  ],
  interpEmpty: [
    "Empty interpolation '[]' — to show literal brackets use '[['.",
    "Interpolação vazia '[]' — para mostrar colchetes literais use '[['.",
  ],

  // assets
  missingImage: [
    (name: string) => `Image '${name}' not found — no file in game/images and no 'image' with that name.`,
    (name: string) => `Imagem '${name}' não encontrada — nenhum arquivo em game/images nem 'image' com esse nome.`,
  ],
  missingImageFile: [
    (p: string) => `Image file '${p}' doesn't exist.`,
    (p: string) => `Arquivo de imagem '${p}' não existe.`,
  ],
  missingAudio: [
    (name: string) => `Audio '${name}' doesn't exist — no file in game/audio with that name (the game will crash).`,
    (name: string) => `Áudio '${name}' não existe — nenhum arquivo em game/audio com esse nome (o jogo vai crashar).`,
  ],
  missingAudioFile: [
    (p: string) => `Audio file '${p}' doesn't exist (the game will crash).`,
    (p: string) => `Arquivo de áudio '${p}' não existe (o jogo vai crashar).`,
  ],

  didYouMean: [(s: string) => ` Did you mean '${s}'?`, (s: string) => ` Você quis dizer '${s}'?`],

  // editor / CLI
  fixReplace: [(s: string) => `Replace with '${s}'`, (s: string) => `Trocar por '${s}'`],
  fixIgnore: [(rule: string) => `Ignore '${rule}' on this line`, (rule: string) => `Ignorar '${rule}' nesta linha`],
  workspaceSummary: [
    (files: number, errors: number, warnings: number) =>
      `OppaiLinter: ${files} .rpy file(s) checked — ${errors} error(s), ${warnings} warning(s).`,
    (files: number, errors: number, warnings: number) =>
      `OppaiLinter: ${files} arquivo(s) .rpy validado(s) — ${errors} erro(s), ${warnings} aviso(s).`,
  ],
  cliSummary: [
    (files: number, errors: number, warnings: number) => `${files} file(s) — ${errors} error(s), ${warnings} warning(s).`,
    (files: number, errors: number, warnings: number) => `${files} arquivo(s) — ${errors} erro(s), ${warnings} aviso(s).`,
  ],
} satisfies Record<string, [Text, Text]>;

type Messages = typeof MESSAGES;
type Args<K extends keyof Messages> = Messages[K][0] extends (...a: infer A) => string ? A : [];

/** Translated message for the current locale. */
export function msg<K extends keyof Messages>(key: K, ...args: Args<K>): string {
  const m: Text = MESSAGES[key][current === 'pt' ? 1 : 0];
  return typeof m === 'function' ? m(...args) : m;
}
