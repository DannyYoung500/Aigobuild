export interface DiffLine {
  kind: 'context' | 'add' | 'remove';
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface FileDiffSummary {
  path: string;
  isNew: boolean;
  added: number;
  removed: number;
  lines: DiffLine[];
  changed: boolean;
}

/**
 * Pure LCS-based line diff for reviewing proposed AI file changes.
 * Bounds matrix work gracefully on very large files by falling back to
 * trimmed prefix/suffix comparison when product exceeds budget.
 */
export function computeLineDiff(oldText: string, newText: string): {
  lines: DiffLine[];
  added: number;
  removed: number;
  changed: boolean;
} {
  const a = oldText === '' ? [] : oldText.replace(/\r\n/g, '\n').split('\n');
  const b = newText === '' ? [] : newText.replace(/\r\n/g, '\n').split('\n');

  if (oldText.replace(/\r\n/g, '\n') === newText.replace(/\r\n/g, '\n')) {
    return {
      lines: a.map((text, idx) => ({
        kind: 'context' as const,
        text,
        oldLine: idx + 1,
        newLine: idx + 1,
      })),
      added: 0,
      removed: 0,
      changed: false,
    };
  }

  // Trim shared prefix and suffix to keep DP matrix tiny and fast
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  const lines: DiffLine[] = [];
  for (let i = 0; i < start; i++) {
    lines.push({ kind: 'context', text: a[i], oldLine: i + 1, newLine: i + 1 });
  }

  let added = 0;
  let removed = 0;

  if (midA.length * midB.length <= 160_000) {
    const m = midA.length;
    const n = midB.length;
    const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        lines.push({
          kind: 'context',
          text: midA[i],
          oldLine: start + i + 1,
          newLine: start + j + 1,
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        lines.push({
          kind: 'remove',
          text: midA[i],
          oldLine: start + i + 1,
          newLine: null,
        });
        removed++;
        i++;
      } else {
        lines.push({
          kind: 'add',
          text: midB[j],
          oldLine: null,
          newLine: start + j + 1,
        });
        added++;
        j++;
      }
    }
    while (i < m) {
      lines.push({ kind: 'remove', text: midA[i], oldLine: start + i + 1, newLine: null });
      removed++;
      i++;
    }
    while (j < n) {
      lines.push({ kind: 'add', text: midB[j], oldLine: null, newLine: start + j + 1 });
      added++;
      j++;
    }
  } else {
    for (let i = 0; i < midA.length; i++) {
      lines.push({ kind: 'remove', text: midA[i], oldLine: start + i + 1, newLine: null });
      removed++;
    }
    for (let j = 0; j < midB.length; j++) {
      lines.push({ kind: 'add', text: midB[j], oldLine: null, newLine: start + j + 1 });
      added++;
    }
  }

  for (let i = endA + 1, j = endB + 1; i < a.length; i++, j++) {
    lines.push({ kind: 'context', text: a[i], oldLine: i + 1, newLine: j + 1 });
  }

  return {
    lines,
    added,
    removed,
    changed: added > 0 || removed > 0,
  };
}

export function buildFileDiffSummaries(
  existingFiles: Array<{ path: string; content: string }>,
  incomingFiles: Array<{ path: string; content: string }>
): FileDiffSummary[] {
  const existingMap = new Map(existingFiles.map((f) => [f.path, f.content]));
  return incomingFiles.map((inc) => {
    const prev = existingMap.get(inc.path);
    const isNew = prev === undefined;
    const diff = computeLineDiff(prev ?? '', inc.content);
    return {
      path: inc.path,
      isNew,
      added: diff.added,
      removed: diff.removed,
      lines: diff.lines,
      changed: isNew || diff.changed,
    };
  });
}

export function collapseDiffContext(lines: DiffLine[], contextRadius = 3): Array<DiffLine | { kind: 'gap'; skipped: number }> {
  const interesting = new Set<number>();
  lines.forEach((line, idx) => {
    if (line.kind !== 'context') {
      for (let k = Math.max(0, idx - contextRadius); k <= Math.min(lines.length - 1, idx + contextRadius); k++) {
        interesting.add(k);
      }
    }
  });

  if (interesting.size === 0) {
    return lines.slice(0, Math.min(lines.length, 40));
  }

  const output: Array<DiffLine | { kind: 'gap'; skipped: number }> = [];
  let gap = 0;
  for (let i = 0; i < lines.length; i++) {
    if (interesting.has(i)) {
      if (gap > 0) {
        output.push({ kind: 'gap', skipped: gap });
        gap = 0;
      }
      output.push(lines[i]);
    } else {
      gap++;
    }
  }
  if (gap > 0) {
    output.push({ kind: 'gap', skipped: gap });
  }
  return output;
}
