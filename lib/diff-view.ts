export interface DiffLine {
  type: "added" | "removed" | "context";
  value: string;
}

/** Minimal line diff (LCS) — no external deps. */
export function buildDiffLines(original: string, fixed: string): DiffLine[] {
  const a = original.split("\n");
  const b = fixed.split("\n");
  const n = a.length;
  const m = b.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array(m + 1).fill(0)
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      lines.push({ type: "context", value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: "removed", value: a[i] });
      i++;
    } else {
      lines.push({ type: "added", value: b[j] });
      j++;
    }
  }
  while (i < n) {
    lines.push({ type: "removed", value: a[i++] });
  }
  while (j < m) {
    lines.push({ type: "added", value: b[j++] });
  }
  return lines;
}

export function buildUnifiedDiff(
  filename: string,
  original: string,
  fixed: string
): string {
  const lines = buildDiffLines(original, fixed);
  const out = [
    `--- a/${filename}`,
    `+++ b/${filename}`,
  ];
  for (const line of lines) {
    const p =
      line.type === "added" ? "+" : line.type === "removed" ? "-" : " ";
    out.push(`${p}${line.value}`);
  }
  return out.join("\n");
}
