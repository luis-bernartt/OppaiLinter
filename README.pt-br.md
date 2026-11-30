# OppaiLinter — Validador de roteiro Ren'Py

[English](README.md) | **Português**

Extensão do VS Code que valida roteiros Ren'Py (`.rpy`) enquanto você escreve. Os erros aparecem sublinhados no editor e no painel **Problemas**.

O foco desta versão são os blocos `label`, onde fica o roteiro. As mensagens seguem o idioma do VS Code: português se o editor estiver em português, inglês nos outros casos.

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
| `missing-audio` | `play sound porta_batendoo`, sendo que o arquivo é `porta_batendo` (o jogo crasha) | erro |
| `missing-image` | `show f01 cena_099` sem o arquivo em `images/` ou `movies/` | aviso |

### Imagens e áudios

A extensão lê a pasta `game/` do projeto e segue as mesmas regras de nome do Ren'Py:

- **Áudio:** `audio/sfx/sitting_bed.opus` vira `sitting_bed`, em qualquer subpasta de `audio/`. Também valem caminhos entre aspas (`play music "audio/music/x.opus"`), `voice "..."` e `$ renpy.sound.play("...")`.
- **Imagem:** `images/f01/cena/f01 cena_001@2.avif` vira `f01 cena_001`. A pasta é ignorada, os espaços separam as partes do nome e o `@2` é descartado. Vídeos em `movies/` também contam, além de `image` e `layeredimage` definidos no script.

Quando um arquivo é adicionado ou apagado, a validação se atualiza sozinha. Para desligar, use a configuração `oppaiLinter.checkAssets`.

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

O comando sai com código 1 se encontrar algum erro. Para ver as mensagens em português, use `--lang=pt`.

## Desenvolvimento

```bash
npm install
npm test        # compila e roda os testes
```

Para abrir uma janela do VS Code com a extensão carregada, aperte **F5**.
