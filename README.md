# OppaiLinter — Validador de roteiro Ren'Py

Extensão do VS Code que valida roteiros Ren'Py (`.rpy`) enquanto você escreve. Os erros aparecem sublinhados no editor e no painel **Problemas**.

O foco desta versão são os blocos `label`, onde fica o roteiro.

## O que ela pega

| Regra | Exemplo | Padrão |
|---|---|---|
| `empty-block` | `"Aceitar o convite":` sem nada embaixo | erro |
| `unclosed-string` | `l "Olá, tudo bem?` | erro |
| `inner-quote` | `l "Ele disse "oi" pra mim"` | erro |
| `undefined-character` | `lucy "Oi"` sem `define lucy = Character(...)` | erro |
| `undefined-variable` | `if lucy_afto >= 2:` / `"[lucy_afetto]"` | aviso |
| `undeclared-assignment` | `$ lucy_afetoo = 3` sem `default` | aviso |
| `undefined-label` | `jump capitulo_2`, sendo que o label é `capitulo2` | erro |
| `duplicate-label` | mesmo label em dois arquivos | erro |
| `label-fallthrough` | label que termina sem `jump`/`return` | aviso |
| `unreachable-code` | linhas depois de um `jump` | aviso |
| `missing-colon` | `menu` / `if x` sem `:` | erro |
| `unexpected-indent` / `inconsistent-indent` / `tab-indent` | indentação errada ou com tab | erro |
| `menu-no-choices` / `menu-invalid-item` / `duplicate-choice` | problemas dentro de `menu:` | erro/aviso |
| `unknown-statement` / `python-without-dollar` | `jmup fim`, `x = 1` sem `$` | erro |
| `unclosed-bracket` / `unmatched-bracket` / `bad-interpolation` | `(`, `[` e `{` sem fechar | erro/aviso |

Quando o nome parece um erro de digitação, a mensagem sugere o nome certo ("Você quis dizer 'lucy_afeto'?"). Use **Ctrl+.** para aplicar a correção.

## Ignorar um aviso

```renpy
label final:  # oppai: ignore label-fallthrough
    # oppai: ignore-next-line
    personagem_externo "Oi"
```

Sem nome de regra, o comentário ignora todas as regras daquela linha.

## Configurações

- `oppaiLinter.enable`: liga ou desliga a extensão.
- `oppaiLinter.lintWorkspace`: mostra os erros de todos os `.rpy` do projeto, e não só dos arquivos abertos.
- `oppaiLinter.knownNames`: nomes de variáveis e personagens que o linter não consegue enxergar (por exemplo, criados via Python).
- `oppaiLinter.knownStatements`: instruções customizadas (creator-defined statements).
- `oppaiLinter.rules`: muda a severidade de uma regra ou a desliga. Exemplo: `{ "label-fallthrough": "error", "undeclared-assignment": "off" }`.

Comando: **OppaiLinter: Validar projeto inteiro**.

## Linha de comando (CI / pre-commit)

```bash
npm install && npm run compile
node out/src/cli.js caminho/do/jogo/game
```

O comando sai com código 1 se encontrar algum erro.

## Desenvolvimento

```bash
npm install
npm test        # compila e roda os testes
```

Para abrir uma janela do VS Code com a extensão carregada, aperte **F5**.
