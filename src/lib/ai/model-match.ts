export function extractModelToken(text: string) {
  const tokens = text.toUpperCase().match(/[A-Z][A-Z0-9()/_-]{3,}/g) || [];
  return tokens
    .filter((token) => (token.match(/[A-Z]/g) || []).length >= 2 && /\d/.test(token))
    .sort((left, right) => right.length - left.length)[0];
}

export function normalizeModelCode(value: string) {
  const asciiCode = value.toUpperCase().match(/[A-Z0-9()/_-]+/)?.[0] || "";
  return asciiCode.replace(/[^A-Z0-9]/g, "");
}

function damerauLevenshtein(left: string, right: string) {
  const matrix = Array.from({ length: left.length + 1 }, () => Array<number>(right.length + 1).fill(0));
  for (let row = 0; row <= left.length; row++) matrix[row][0] = row;
  for (let column = 0; column <= right.length; column++) matrix[0][column] = column;
  for (let row = 1; row <= left.length; row++) {
    for (let column = 1; column <= right.length; column++) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + cost,
      );
      if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1]) {
        matrix[row][column] = Math.min(matrix[row][column], matrix[row - 2][column - 2] + cost);
      }
    }
  }
  return matrix[left.length][right.length];
}

export function rankSimilarModels<T extends { model: string }>(query: string, products: T[], limit = 5) {
  const normalizedQuery = normalizeModelCode(query);
  if (!normalizedQuery) return [];
  const alphaPrefix = normalizedQuery.match(/^[A-Z]+/)?.[0] || "";
  const ranked = products.map((product) => {
    const code = normalizeModelCode(product.model);
    const codeAlphaPrefix = code.match(/^[A-Z]+/)?.[0] || "";
    if (
      !code ||
      (alphaPrefix &&
        !code.startsWith(alphaPrefix) &&
        (!codeAlphaPrefix || damerauLevenshtein(alphaPrefix, codeAlphaPrefix) > 1))
    ) return null;
    if (code === normalizedQuery) return { product, score: 0, exact: true };
    if (code.startsWith(normalizedQuery)) return { product, score: 0, exact: false };
    let score = Number.POSITIVE_INFINITY;
    const minLength = Math.max(2, normalizedQuery.length - 2);
    const maxLength = Math.min(code.length, normalizedQuery.length + 2);
    for (let length = minLength; length <= maxLength; length++) {
      score = Math.min(score, damerauLevenshtein(normalizedQuery, code.slice(0, length)));
    }
    return { product, score, exact: false };
  }).filter((item): item is { product: T; score: number; exact: boolean } => Boolean(item));
  ranked.sort((left, right) => left.score - right.score || left.product.model.localeCompare(right.product.model));
  if (!ranked.length || ranked[0].score > 2) return [];
  const bestScore = ranked[0].score;
  const bestCount = ranked.filter((item) => item.score === bestScore).length;
  const threshold = bestCount >= 2 ? bestScore : Math.min(2, bestScore + 1);
  return ranked.filter((item) => item.score <= threshold).slice(0, limit);
}
