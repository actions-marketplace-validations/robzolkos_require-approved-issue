const CLOSING_KEYWORD_RE = /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s*#(\d+)/gi;

function parseLinkedIssues(body) {
  if (!body) return [];

  const matches = [];
  let match;
  while ((match = CLOSING_KEYWORD_RE.exec(body)) !== null) {
    const num = parseInt(match[1], 10);
    if (num > 0) matches.push(num);
  }

  return [...new Set(matches)];
}

module.exports = { parseLinkedIssues };
