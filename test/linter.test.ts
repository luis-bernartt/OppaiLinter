import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { lintText, ProjectIndex, Diag } from '../src/linter';
import { LintOptions } from '../src/rules';

const HEADER = `
define l = Character("Lucy")
default lucy_afeto = 0
`;

/** Lints `main` (plus optional extra files in the same project). */
function lint(main: string, extra: Record<string, string> = {}, opts: LintOptions = {}): Diag[] {
  const index = new ProjectIndex();
  for (const [f, t] of Object.entries(extra)) lintText(t, f, index, opts);
  return lintText(main, 'main.rpy', index, opts);
}
const rules = (ds: Diag[]) => ds.map(d => d.rule);
const only = (ds: Diag[], rule: string) => ds.filter(d => d.rule === rule);

test('menu com opções vazias (caso do card)', () => {
  const ds = lint(`${HEADER}
label start:
    menu:
        "Aceitar o convite de Lucy":

        "Recusar a proposta":
`);
  const empty = only(ds, 'empty-block');
  assert.equal(empty.length, 2);
  assert.match(empty[0].message, /Aceitar o convite de Lucy/);
  assert.equal(empty[0].line, 6);
  assert.equal(empty[1].line, 8);
});

test('roteiro válido não gera nenhum diagnóstico', () => {
  const ds = lint(`
define l = Character("Lucy", color="#ff66aa")
define mc = Character("[nome_jogador]")
default lucy_afeto = 0
default nome_jogador = "Você"
default nome = ""

init python:
    def aumenta(x):
        global lucy_afeto
        lucy_afeto += x

label start:
    scene bg quarto with fade
    show lucy feliz at center:
        linear 0.5 xalign 0.5
    l "Oi, [nome_jogador]! Tudo bem?"
    "Ela sorri. Ele disse 'oi'."
    $ nome = renpy.input("Seu nome?").strip()
    l feliz "Prazer, [nome]. [[isto não é variável]"
    menu:
        l "Vamos sair hoje?"
        "Aceitar o convite de Lucy":
            $ aumenta(1)
            l "Oba!"
            jump encontro
        "Recusar a proposta" if lucy_afeto < 5:
            l "Que pena..."
            jump .fim

label .fim:
    "Fim."
    return

label encontro:
    if lucy_afeto >= 1:
        l "Que bom."
    elif lucy_afeto == 0:
        l "Hm."
    else:
        pass
    l "Uma fala longa
       que continua na linha de baixo."
    $ renpy.notify("Oi; tudo bem")
    $ lucy_afeto += 1
    call cena_extra
    jump fim_jogo

label cena_extra:
    python:
        resultado = [x * 2 for x in range(3)]
    if lucy_afeto > 3:
        return
    else:
        return

label fim_jogo:
    $ renpy.full_restart()
`);
  assert.deepEqual(ds.map(d => `${d.line + 1}: [${d.rule}] ${d.message}`), []);
});

test('aspas não fechadas', () => {
  const ds = lint(`${HEADER}
label start:
    l "Olá, tudo bem?
    l "Tudo ótimo."
    return
`);
  const u = only(ds, 'unclosed-string');
  assert.equal(u.length, 1);
  assert.equal(u[0].line, 5);
});

test('aspas internas sem escape', () => {
  const ds = lint(`${HEADER}
label start:
    l "Ele disse "oi" pra mim."
    return
`);
  assert.deepEqual(rules(ds), ['inner-quote']);
});

test('aspas simples fechando aspas duplas', () => {
  const ds = lint(`${HEADER}
label start:
    l "Olá'
    return
`);
  assert.ok(rules(ds).includes('unclosed-string'));
});

test('variável com nome errado sugere o correto', () => {
  const ds = lint(`${HEADER}
label start:
    if lucy_afto >= 2:
        l "Oi."
    l "Afeto: [lucy_afetto]"
    return
`);
  const u = only(ds, 'undefined-variable');
  assert.equal(u.length, 2);
  assert.match(u[0].message, /Você quis dizer 'lucy_afeto'\?/);
  // range points exactly at the name inside the string
  assert.equal(u[1].endCol - u[1].col, 'lucy_afetto'.length);
});

test('atribuição a variável não declarada (typo)', () => {
  const ds = lint(`${HEADER}
label start:
    $ lucy_afetoo = 3
    return
`);
  const u = only(ds, 'undeclared-assignment');
  assert.equal(u.length, 1);
  assert.match(u[0].message, /lucy_afeto/);
});

test('personagem não definido', () => {
  const ds = lint(`${HEADER}
label start:
    lucy "Oi."
    return
`);
  assert.deepEqual(rules(ds), ['undefined-character']);
});

test('label sem jump/return cai no próximo', () => {
  const ds = lint(`${HEADER}
label start:
    l "Oi."

label capitulo2:
    return
`);
  const f = only(ds, 'label-fallthrough');
  assert.equal(f.length, 1);
  assert.match(f[0].message, /capitulo2/);
});

test('menu em que uma opção não termina com jump também cai', () => {
  const ds = lint(`${HEADER}
label start:
    menu:
        "A":
            jump fim
        "B":
            l "Hm."

label fim:
    return
`);
  assert.deepEqual(rules(ds), ['label-fallthrough']);
});

test('jump para label inexistente (inclusive em outro arquivo)', () => {
  const ds = lint(`${HEADER}
label start:
    jump capitulo_2
`, { 'outro.rpy': 'label capitulo2:\n    return\n' });
  const u = only(ds, 'undefined-label');
  assert.equal(u.length, 1);
  assert.match(u[0].message, /Você quis dizer 'capitulo2'\?/);
});

test('label duplicado entre arquivos', () => {
  const ds = lint('label start:\n    return\n', { 'outro.rpy': 'label start:\n    return\n' }, { displayFile: f => f });
  const d = only(ds, 'duplicate-label');
  assert.equal(d.length, 1);
  assert.match(d[0].message, /outro\.rpy:1/);
});

test('código depois de jump', () => {
  const ds = lint(`${HEADER}
label start:
    jump fim
    l "Nunca."

label fim:
    return
`);
  assert.deepEqual(rules(ds), ['unreachable-code']);
});

test('faltou dois-pontos e indentação errada', () => {
  const ds = lint(`${HEADER}
label start:
    menu
        "A":
            l "a"
    if lucy_afeto > 1
        return
    l "Oi."
        l "Indentado demais."
    return
`);
  assert.deepEqual(rules(ds), ['missing-colon', 'missing-colon', 'unexpected-indent']);
});

test('texto solto no menu (opção sem dois-pontos)', () => {
  const ds = lint(`${HEADER}
label start:
    menu:
        "Aceitar":
            return
        "Recusar"
    return
`);
  assert.ok(rules(ds).includes('menu-invalid-item'));
});

test('typo de instrução e python sem $', () => {
  const ds = lint(`${HEADER}
label start:
    jmup fim
    lucy_afeto = 2
    renpy.pause(1)
    return
label fim:
    return
`);
  assert.deepEqual(rules(ds), ['unknown-statement', 'python-without-dollar', 'python-without-dollar']);
  assert.match(ds[0].message, /Você quis dizer 'jump'\?/);
});

test('tab na indentação e indentação inconsistente', () => {
  const ds = lint(`${HEADER}
label start:
\tl "Oi."
    return
`);
  assert.ok(rules(ds).includes('tab-indent'));

  const ds2 = lint(`${HEADER}
label start:
    if lucy_afeto:
        l "a"
      l "b"
    return
`);
  assert.ok(rules(ds2).includes('inconsistent-indent'));
});

test('parênteses não fechados não engolem o resto do arquivo', () => {
  const ds = lint(`${HEADER}
label start:
    $ renpy.notify("oi"
    l "Continua sendo analisado: [nao_existe]"
    return
`);
  assert.ok(rules(ds).includes('unclosed-bracket'));
  assert.ok(rules(ds).includes('undefined-variable'));
});

test('comentário de supressão', () => {
  const ds = lint(`${HEADER}
label start:  # oppai: ignore label-fallthrough
    l "Oi."

label b:
    # oppai: ignore-next-line
    lucy "Oi."
    return
`);
  assert.deepEqual(rules(ds), []);
});

test('severidade configurável e knownNames', () => {
  const src = `${HEADER}
label start:
    l "[var_externa]"
`;
  const ds = lint(src, {}, { rules: { 'label-fallthrough': 'off' }, knownNames: ['var_externa'] });
  assert.deepEqual(rules(ds), []);
  const ds2 = lint(src, {}, { rules: { 'undefined-variable': 'error' } });
  assert.equal(only(ds2, 'undefined-variable')[0].severity, 'error');
});

test('padrões reais dos jogos não geram falso positivo', () => {
  const ds = lint(`${HEADER}
screen opcoes():
    label _("Som")
    label _("Vídeo")

label cena:
    l "Oi."
    label snippet_cena:
    l"Sem espaço depois do nome."
    l "LEMBREI!"nointeract
    if lucy_afeto:
        jump cena_fim
        pass
    jump cena_fim

label cena_fim:

$ renpy.pause(1)
l "Label sem bloco, conteúdo no mesmo nível."
$ temporaria = 1
return

label ultimo:
    l "Cai no fim do arquivo = return implícito."
`);
  assert.deepEqual(ds.map(d => `${d.line + 1}: [${d.rule}] ${d.message}`), []);
});

test('label sem bloco que cai no próximo label', () => {
  const ds = lint(`${HEADER}
label a:
l "Sem jump."

label b:
    return
`);
  assert.deepEqual(rules(ds), ['label-fallthrough']);
});

test('fora de labels só checa erros léxicos', () => {
  const ds = lint(`
screen teste():
    vbox:
        text "Oi [qualquer]"
define x = "aberta
`);
  assert.deepEqual(rules(ds), ['unclosed-string']);
});
