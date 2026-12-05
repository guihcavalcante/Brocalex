export interface DiffToken {
  word: string;
  normalized: string;
  decoded: boolean;
}

export function normalizeToken(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9']/g, '');
}

/**
 * Compares the revealed native transcript word-by-word against the user's attempt,
 * marking exact or fuzzy-matched decoded words vs. undecoded auditory blind spots.
 */
export function computeAuditoryTokenDiff(
  nativeTranscript: string,
  userAttempt: string,
): { tokens: DiffToken[]; decodedRatio: number; missedWords: string[] } {
  const rawWords = nativeTranscript.trim().split(/\s+/).filter(Boolean);
  const userNormWords = new Set(
    userAttempt
      .trim()
      .split(/\s+/)
      .map(normalizeToken)
      .filter((w) => w.length > 0),
  );

  const tokens: DiffToken[] = [];
  const missedWords: string[] = [];
  let decodedCount = 0;

  for (const word of rawWords) {
    const norm = normalizeToken(word);
    if (!norm) {
      tokens.push({ word, normalized: '', decoded: true });
      continue;
    }

    let decoded = userNormWords.has(norm);
    // Allow 1-character fuzzy tolerance on longer words (e.g. phonetic typo)
    if (!decoded && norm.length >= 5) {
      for (const candidate of userNormWords) {
        if (Math.abs(candidate.length - norm.length) <= 1 && levenshtein(norm, candidate) <= 1) {
          decoded = true;
          break;
        }
      }
    }

    if (decoded) {
      decodedCount += 1;
    } else if (norm.length >= 2) {
      missedWords.push(word.replace(/[.,!?;:¿¡"]/g, ''));
    }

    tokens.push({ word, normalized: norm, decoded });
  }

  const meaningfulCount = tokens.filter((t) => t.normalized.length > 0).length;
  const decodedRatio =
    meaningfulCount > 0 ? Math.round((decodedCount / meaningfulCount) * 100) : 0;

  return { tokens, decodedRatio, missedWords };
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}
