/**
 * Media files of one Ren'Py game (everything under a `game/` folder), named the way Ren'Py names them:
 * - images/ (any subfolder): "images/f01/x/f01 mansion4_001@2.avif" -> image "f01 mansion4_001"
 * - movies/ (any subfolder): "movies/f01/x/f01 anim_x_01.webm" -> image "f01 anim_x_01"
 * - audio/  (any subfolder): "audio/sfx/sitting_bed.opus" -> audio name "sitting_bed"
 */
export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp', '.gif', '.svg', '.tga']);
export const AUDIO_EXTS = new Set(['.opus', '.ogg', '.oga', '.mp3', '.wav', '.flac', '.mp2', '.m4a', '.aac']);
export const VIDEO_EXTS = new Set(['.webm', '.mp4', '.mkv', '.ogv', '.avi', '.m4v']);
export const MEDIA_GLOB = `**/*.{${[...IMAGE_EXTS, ...AUDIO_EXTS, ...VIDEO_EXTS].map(e => e.slice(1)).join(',')}}`;

function inc(m: Map<string, number>, k: string, d: number) {
  const v = (m.get(k) ?? 0) + d;
  if (v > 0) m.set(k, v); else m.delete(k);
}

function split(rel: string) {
  const p = rel.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const slash = p.lastIndexOf('/');
  const base = p.slice(slash + 1);
  const dot = base.lastIndexOf('.');
  return { p, stem: dot > 0 ? base.slice(0, dot) : base, ext: dot > 0 ? base.slice(dot) : '' };
}

export class GameAssets {
  /** lowercase path relative to game/, '/' separators */
  readonly files = new Set<string>();
  /** image name -> number of files defining it */
  private imageNames = new Map<string, number>();
  /** image tag -> image names */
  private byTag = new Map<string, Map<string, number>>();
  /** audio name -> number of files */
  private audio = new Map<string, number>();

  add(rel: string): void { this.update(rel, 1); }
  remove(rel: string): void { this.update(rel, -1); }

  private update(rel: string, d: number): void {
    const { p, stem, ext } = split(rel);
    if (d > 0) { if (this.files.has(p)) return; this.files.add(p); }
    else if (!this.files.delete(p)) return;
    const isImage = (p.startsWith('images/') && (IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext)))
      || (p.startsWith('movies/') && VIDEO_EXTS.has(ext)); // animations registered as images by name
    if (isImage) {
      const name = stem.replace(/@[\d.]+$/, '').trim().split(/\s+/).join(' ');
      if (!name) return;
      inc(this.imageNames, name, d);
      const tag = name.split(' ')[0];
      const m = this.byTag.get(tag) ?? new Map<string, number>();
      inc(m, name, d);
      if (m.size) this.byTag.set(tag, m); else this.byTag.delete(tag);
    } else if (p.startsWith('audio/') && AUDIO_EXTS.has(ext)) {
      inc(this.audio, stem, d);
      if (stem.includes(' ')) inc(this.audio, stem.replace(/\s+/g, '_'), d);
    }
  }

  hasFile(rel: string): boolean { return this.files.has(split(rel).p); }
  hasImage(name: string): boolean { return this.imageNames.has(name); }
  hasAudioName(name: string): boolean { return this.audio.has(name.toLowerCase()); }
  audioNames(): Iterable<string> { return this.audio.keys(); }
  imageNamesForTag(tag: string): Iterable<string> { return this.byTag.get(tag.toLowerCase())?.keys() ?? []; }
  allImageNames(): Iterable<string> { return this.imageNames.keys(); }
  get size(): number { return this.files.size; }
}

const SKIP_DIRS = new Set(['cache', 'saves', '.git', 'node_modules']);

/** Reads every file under a game folder from disk (Node only). */
export async function scanGameFolder(root: string): Promise<GameAssets> {
  const fs = await import('fs');
  const path = await import('path');
  const assets = new GameAssets();
  const walk = async (dir: string, rel: string): Promise<void> => {
    let entries: import('fs').Dirent[];
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
    await Promise.all(entries.map(async e => {
      const full = path.join(dir, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      let isDir = e.isDirectory();
      if (e.isSymbolicLink()) { try { isDir = (await fs.promises.stat(full)).isDirectory(); } catch { return; } }
      if (isDir) { if (!SKIP_DIRS.has(e.name.toLowerCase())) await walk(full, r); }
      else assets.add(r);
    }));
  };
  await walk(root, '');
  return assets;
}

/** Absolute game folder (…/game) containing `filePath`, or null. Works with / and \ separators. */
export function gameRootOf(filePath: string): string | null {
  const norm = filePath.replace(/\\/g, '/');
  const i = norm.toLowerCase().lastIndexOf('/game/');
  return i < 0 ? null : filePath.slice(0, i + 5);
}
