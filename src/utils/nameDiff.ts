export type DiffSegmentKind = 'equal' | 'removed' | 'added';

export interface DiffSegment {
  kind: DiffSegmentKind;
  text: string;
}

const MAX_DIFF_LENGTH = 260;

/**
 * Computes a minimal character-level diff between oldText and newText using
 * common prefix/suffix trimming plus an LCS table on the changed middle window.
 * Falls back to a clean removed+added block for very long strings to stay O(1) memory.
 */
export function computeTextDiff(oldText: string, newText: string): DiffSegment[] {
  if (oldText === newText) {
    return oldText ? [{ kind: 'equal', text: oldText }] : [];
  }
  if (!oldText) {
    return [{ kind: 'added', text: newText }];
  }
  if (!newText) {
    return [{ kind: 'removed', text: oldText }];
  }

  // Trim shared prefix
  let prefixLen = 0;
  const minLen = Math.min(oldText.length, newText.length);
  while (prefixLen < minLen && oldText[prefixLen] === newText[prefixLen]) {
    prefixLen++;
  }

  // Trim shared suffix without overlapping the prefix
  let suffixLen = 0;
  const maxSuffix = minLen - prefixLen;
  while (
    suffixLen < maxSuffix &&
    oldText[oldText.length - 1 - suffixLen] === newText[newText.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const prefix = oldText.slice(0, prefixLen);
  const suffix = suffixLen > 0 ? oldText.slice(oldText.length - suffixLen) : '';
  const oldMid = oldText.slice(prefixLen, oldText.length - suffixLen);
  const newMid = newText.slice(prefixLen, newText.length - suffixLen);

  const segments: DiffSegment[] = [];
  if (prefix) segments.push({ kind: 'equal', text: prefix });

  if (!oldMid && newMid) {
    segments.push({ kind: 'added', text: newMid });
  } else if (oldMid && !newMid) {
    segments.push({ kind: 'removed', text: oldMid });
  } else if (oldMid && newMid) {
    if (oldMid.length > MAX_DIFF_LENGTH || newMid.length > MAX_DIFF_LENGTH) {
      segments.push({ kind: 'removed', text: oldMid });
      segments.push({ kind: 'added', text: newMid });
    } else {
      const m = oldMid.length;
      const n = newMid.length;
      const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

      for (let i = m - 1; i >= 0; i--) {
        const row = dp[i];
        const nextRow = dp[i + 1];
        const chA = oldMid[i];
        for (let j = n - 1; j >= 0; j--) {
          if (chA === newMid[j]) {
            row[j] = nextRow[j + 1] + 1;
          } else {
            const down = nextRow[j];
            const right = row[j + 1];
            row[j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < m && j < n) {
        if (oldMid[i] === newMid[j]) {
          pushSegment(segments, 'equal', oldMid[i]);
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          pushSegment(segments, 'removed', oldMid[i]);
          i++;
        } else {
          pushSegment(segments, 'added', newMid[j]);
          j++;
        }
      }
      while (i < m) {
        pushSegment(segments, 'removed', oldMid[i++]);
      }
      while (j < n) {
        pushSegment(segments, 'added', newMid[j++]);
      }
    }
  }

  if (suffix) pushSegment(segments, 'equal', suffix);
  return coalesceSmallEqualIslands(segments);
}

/**
 * Merges short (1-2 char) unchanged islands trapped between changed segments so
 * word replacements like "Draft" -> "Final" render as [Draft][Final] instead of
 * choppy "[Dr][Fin]a[ft][l]".
 */
function coalesceSmallEqualIslands(segments: DiffSegment[]): DiffSegment[] {
  if (segments.length < 3) return segments;
  let result = [...segments];
  let changed = true;
  while (changed) {
    changed = false;
    const next: DiffSegment[] = [];
    for (let i = 0; i < result.length; i++) {
      const curr = result[i];
      const prev = next[next.length - 1];
      const upcoming = result[i + 1];
      if (
        curr.kind === 'equal' &&
        curr.text.length <= 2 &&
        prev &&
        upcoming &&
        prev.kind !== 'equal' &&
        upcoming.kind !== 'equal'
      ) {
        // Gather the entire adjacent removed/added run around this tiny island
        let removedText = '';
        let addedText = '';
        // Pop immediately preceding changed segments (at most removed + added)
        while (next.length > 0 && next[next.length - 1].kind !== 'equal') {
          const popped = next.pop()!;
          if (popped.kind === 'removed') removedText = popped.text + removedText;
          else addedText = popped.text + addedText;
        }
        removedText += curr.text;
        addedText += curr.text;
        i++;
        while (i < result.length && result[i].kind !== 'equal') {
          if (result[i].kind === 'removed') removedText += result[i].text;
          else addedText += result[i].text;
          i++;
        }
        i--; // compensate for loop increment
        if (removedText) pushSegment(next, 'removed', removedText);
        if (addedText) pushSegment(next, 'added', addedText);
        changed = true;
        continue;
      }
      pushSegment(next, curr.kind, curr.text);
    }
    result = next;
  }
  return result;
}

function pushSegment(segments: DiffSegment[], kind: DiffSegmentKind, text: string): void {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last && last.kind === kind) {
    last.text += text;
  } else {
    segments.push({ kind, text });
  }
}

/**
 * Returns the inclusive slice of IDs between anchorId and targetId within orderedIds.
 * Returns null if either ID is not present in orderedIds.
 */
export function computeRangeSelectionIds(
  orderedIds: string[],
  anchorId: string | null,
  targetId: string
): string[] | null {
  if (!anchorId) return null;
  const startIdx = orderedIds.indexOf(anchorId);
  const endIdx = orderedIds.indexOf(targetId);
  if (startIdx === -1 || endIdx === -1) return null;
  const lo = Math.min(startIdx, endIdx);
  const hi = Math.max(startIdx, endIdx);
  return orderedIds.slice(lo, hi + 1);
}

/**
 * Sanitizes a user-provided ZIP archive name into a safe cross-platform `.zip` file name.
 */
export function sanitizeZipFileName(raw: string, fallbackDate?: string): string {
  const dateSuffix = fallbackDate ?? new Date().toISOString().slice(0, 10);
  const fallback = `renamed-files-${dateSuffix}.zip`;
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;

  // Remove any .zip suffix temporarily so we clean the stem consistently
  let stem = trimmed.replace(/\.zip$/i, '');
  // Replace invalid OS filename characters and path separators
  stem = stem.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s{2,}/g, ' ').trim();
  // Remove leading/trailing dots and spaces
  stem = stem.replace(/^[.\s]+|[.\s]+$/g, '');
  if (!stem) return fallback;

  // Cap stem length safely so full name stays well under 255 chars
  if (stem.length > 200) {
    stem = stem.slice(0, 200).replace(/[.\s]+$/g, '');
  }
  return stem ? `${stem}.zip` : fallback;
}
