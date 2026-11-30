import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { GameAssets, gameRootOf } from '../src/assets';
import { lintText, ProjectIndex, Diag } from '../src/linter';

function project(): GameAssets {
  const a = new GameAssets();
  for (const f of [
    'images/f01/mansion4/f01 mansion4_001.avif',
    'images/f01/mansion4/f01 mansion4_001@2.avif',
    'images/bg/bg quarto.webp',
    'images/sprites/lucy feliz casual.png',
    'movies/f01/hospital/f01 anim_hospital_01.webm',
    'audio/music/therapy_2.opus',
    'audio/sfx/sitting_bed.opus',
    'audio/sfx/Porta Batendo.ogg',
  ]) a.add(f);
  return a;
}

function lint(src: string, assets: GameAssets | null = project()): Diag[] {
  return lintText(`define l = Character("Lucy")\n${src}`, 'game/main.rpy', new ProjectIndex(), { assets: assets ?? undefined });
}
const rules = (ds: Diag[]) => ds.map(d => `${d.rule}:${d.severity}`);

test('imagens e áudios que existem não geram aviso', () => {
  const ds = lint(`
image cg especial = "images/bg/bg quarto.webp"
layeredimage alyssa:
    always:
        "alyssa_base"

label start:
    scene bg quarto with fade
    show f01 mansion4_001 with d
    show lucy feliz at left
    show lucy casual
    show lucy -feliz
    show f01 anim_hospital_01
    show alyssa sorrindo qualquer
    show cg especial
    show expression "qualquer.png"
    show screen tela
    show text "Oi"
    scene black
    play music therapy_2 fadein 2.0 loop
    play sound sitting_bed volume 0.5
    play sound porta_batendo
    queue sound audio.sitting_bed
    play music "audio/music/therapy_2.opus"
    play music ["audio/sfx/sitting_bed.opus", "<from 1.0>audio/music/therapy_2.opus"]
    play sound f"audio/voice/{nome}.opus"
    $ renpy.sound.play("audio/sfx/sitting_bed.opus")
    voice "audio/sfx/sitting_bed.opus"
    return
`);
  assert.deepEqual(ds.map(d => `${d.line + 1}: [${d.rule}] ${d.message}`), []);
});

test('áudio que não existe é erro (crasha o jogo)', () => {
  const ds = lint(`
label start:
    play sound sitting_bd
    play music "audio/music/nao_existe.opus"
    $ renpy.music.play("audio/sfx/sumiu.ogg")
    voice "audio/voice/v001.opus"
    return
`);
  assert.deepEqual(rules(ds), ['missing-audio:error', 'missing-audio:error', 'missing-audio:error', 'missing-audio:error']);
  assert.deepEqual(ds[0].fix, { from: 'sitting_bd', to: 'sitting_bed' });
  assert.match(ds[0].message, /Did you mean 'sitting_bed'\?/);
});

test('imagem que não existe é aviso, com sugestão', () => {
  const ds = lint(`
label start:
    show f01 mansion4_002 with d
    scene bg qaurto
    show lucy triste
    return
`);
  assert.deepEqual(rules(ds), ['missing-image:warning', 'missing-image:warning', 'missing-image:warning']);
  assert.equal(ds[0].fix?.to, 'f01 mansion4_001');
  assert.equal(ds[1].fix?.to, 'bg quarto');
});

test("arquivo de 'image' que não existe", () => {
  const ds = lint('image cg sumiu = "images/cg/sumiu.png"\n');
  assert.deepEqual(rules(ds), ['missing-image:warning']);
});

test('sem índice de arquivos, não checa nada (evita falso positivo)', () => {
  const ds = lint('label start:\n    show qualquer coisa\n    play sound nada\n    return\n', null);
  assert.deepEqual(rules(ds), []);
});

test('adicionar/remover arquivos atualiza o índice', () => {
  const a = project();
  assert.ok(a.hasAudioName('sitting_bed'));
  a.remove('audio/sfx/sitting_bed.opus');
  assert.ok(!a.hasAudioName('sitting_bed'));
  assert.ok(a.hasImage('f01 mansion4_001'));
  a.remove('images/f01/mansion4/f01 mansion4_001.avif');
  assert.ok(a.hasImage('f01 mansion4_001'), 'a variante @2 ainda define a imagem');
  a.remove('images/f01/mansion4/f01 mansion4_001@2.avif');
  assert.ok(!a.hasImage('f01 mansion4_001'));
});

test('gameRootOf', () => {
  assert.equal(gameRootOf('C:\\Jogos\\FW\\game\\update\\f01\\a.rpy'), 'C:\\Jogos\\FW\\game');
  assert.equal(gameRootOf('/x/y/game/a.rpy'), '/x/y/game');
  assert.equal(gameRootOf('/x/y/a.rpy'), null);
});
