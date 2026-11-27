/** Edit distance where swapping two adjacent letters counts as one edit ("jmup" -> "jump"). */
function editDistance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) d.push([i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Closest candidate within a small edit distance ("did you mean ...?"), or undefined. */
export function suggest(word: string, candidates: Iterable<string>, strict = false): string | undefined {
  const max = strict
    ? (word.length <= 4 ? 0 : word.length <= 10 ? 1 : 2)
    : (word.length <= 2 ? 0 : word.length <= 4 ? 1 : word.length <= 7 ? 2 : 3);
  const lw = word.toLowerCase();
  let best: string | undefined;
  let bestD = Infinity;
  for (const c of candidates) {
    if (c === word || Math.abs(c.length - word.length) > max) continue;
    const lc = c.toLowerCase();
    const d = lc === lw ? 0 : editDistance(lw, lc);
    if (d < bestD || (d === bestD && best !== undefined && c < best)) { best = c; bestD = d; }
  }
  return bestD <= max ? best : undefined;
}
