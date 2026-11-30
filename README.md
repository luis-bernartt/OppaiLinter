# OppaiLinter — Ren'Py Script Linter

**English** | [Português](README.pt-br.md)

A VS Code extension that checks your Ren'Py scripts (`.rpy`) as you type. Problems are underlined in the editor and listed in the **Problems** panel, so you find them before they crash your game.

This version focuses on `label` blocks, where the script lives. Messages follow VS Code's display language (English or Brazilian Portuguese).

## What it catches

| Rule | Example | Default |
|---|---|---|
| `empty-block` | `"Accept the invitation":` with nothing below it | error |
| `unclosed-string` | `e "Hi, how are you?` | error |
| `inner-quote` | `e "He said "hi" to me"` | error |
| `undefined-character` | `lucy "Hi"` without `define lucy = Character(...)` | error |
| `undefined-variable` | `if lucy_afection >= 2:` / `"[lucy_afection]"` | warning |
| `undeclared-assignment` | `$ lucy_affectionn = 3` with no `default` | warning |
| `undefined-label` | `jump chapter_2` when the label is `chapter2` | error |
| `duplicate-label` | the same label in two files | error |
| `label-fallthrough` | a label that ends without `jump`/`return` and runs into the next one | warning |
| `unreachable-code` | lines after a `jump` | warning |
| `missing-colon` | `menu` / `if x` without `:` | error |
| `unexpected-indent` / `inconsistent-indent` / `tab-indent` | wrong indentation or tabs | error |
| `menu-no-choices` / `menu-invalid-item` / `duplicate-choice` | problems inside `menu:` | error/warning |
| `unknown-statement` / `python-without-dollar` | `jmup end`, `x = 1` without `$` | error |
| `unclosed-bracket` / `unmatched-bracket` / `bad-interpolation` | unclosed `(`, `[` and `{` | error/warning |
| `missing-audio` | `play sound door_knockk` when the file is `door_knock` (the game crashes) | error |
| `missing-image` | `show eileen happyy` with no matching file in `images/` or `movies/` | warning |

When a name looks like a typo, the message suggests the right one ("Did you mean 'lucy_affection'?"). Press **Ctrl+.** to apply the fix.

### Images and audio

The extension reads the project's `game/` folder and follows Ren'Py's naming rules:

- **Audio:** `audio/sfx/sitting_bed.opus` becomes `sitting_bed`, in any subfolder of `audio/`. Quoted paths (`play music "audio/music/x.opus"`), `voice "..."` and `$ renpy.sound.play("...")` are checked too.
- **Images:** `images/ch01/room/bg room@2.avif` becomes `bg room`. The folder is ignored, spaces separate the parts of the name and `@2` is dropped. Videos in `movies/` also count, as well as `image` and `layeredimage` defined in the script.

The check updates by itself when files are added or deleted. Assets packed in `.rpa` archives are not read; if your project keeps them there, turn the check off with `oppaiLinter.checkAssets`.

## Ignoring a warning

```renpy
label ending:  # oppai: ignore label-fallthrough
    # oppai: ignore-next-line
    external_character "Hi"
```

Without a rule name, the comment ignores every rule on that line.

## Settings

- `oppaiLinter.enable`: turn the extension on or off.
- `oppaiLinter.lintWorkspace`: show problems from every `.rpy` in the project, not only open files.
- `oppaiLinter.checkAssets`: check that images and audio used in the script exist.
- `oppaiLinter.knownNames`: variable and character names the linter can't see (for example, created from Python).
- `oppaiLinter.knownStatements`: custom statements (creator-defined statements).
- `oppaiLinter.rules`: change a rule's severity or turn it off. Example: `{ "label-fallthrough": "error", "undeclared-assignment": "off" }`.

Command: **OppaiLinter: Check whole project**.

## Command line (CI / pre-commit)

```bash
npm install && npm run compile
node out/src/cli.js path/to/your/game
```

The command exits with code 1 when it finds an error. Use `--lang=pt` for Portuguese messages.

## Development

```bash
npm install
npm test        # compiles and runs the tests
```

Press **F5** to open a VS Code window with the extension loaded.
