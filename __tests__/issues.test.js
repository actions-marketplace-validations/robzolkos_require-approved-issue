const { parseLinkedIssues } = require('../src/issues');

describe('parseLinkedIssues', () => {
  test('returns empty array for null body', () => {
    expect(parseLinkedIssues(null)).toEqual([]);
  });

  test('returns empty array for undefined body', () => {
    expect(parseLinkedIssues(undefined)).toEqual([]);
  });

  test('returns empty array for empty string', () => {
    expect(parseLinkedIssues('')).toEqual([]);
  });

  test('returns empty array when no closing keywords present', () => {
    expect(parseLinkedIssues('This is a PR about #123')).toEqual([]);
  });

  test('parses "Fixes #123"', () => {
    expect(parseLinkedIssues('Fixes #123')).toEqual([123]);
  });

  test('parses "fixes #123" (case-insensitive)', () => {
    expect(parseLinkedIssues('fixes #123')).toEqual([123]);
  });

  test('parses "Fix #45"', () => {
    expect(parseLinkedIssues('Fix #45')).toEqual([45]);
  });

  test('parses "Fixed #99"', () => {
    expect(parseLinkedIssues('Fixed #99')).toEqual([99]);
  });

  test('parses "Closes #10"', () => {
    expect(parseLinkedIssues('Closes #10')).toEqual([10]);
  });

  test('parses "Close #10"', () => {
    expect(parseLinkedIssues('Close #10')).toEqual([10]);
  });

  test('parses "Closed #10"', () => {
    expect(parseLinkedIssues('Closed #10')).toEqual([10]);
  });

  test('parses "Resolves #7"', () => {
    expect(parseLinkedIssues('Resolves #7')).toEqual([7]);
  });

  test('parses "Resolve #7"', () => {
    expect(parseLinkedIssues('Resolve #7')).toEqual([7]);
  });

  test('parses "Resolved #7"', () => {
    expect(parseLinkedIssues('Resolved #7')).toEqual([7]);
  });

  test('parses keyword with colon "Fixes: #123"', () => {
    expect(parseLinkedIssues('Fixes: #123')).toEqual([123]);
  });

  test('parses multiple references', () => {
    expect(parseLinkedIssues('Fixes #1, Closes #2, Resolves #3')).toEqual([1, 2, 3]);
  });

  test('deduplicates references', () => {
    expect(parseLinkedIssues('Fixes #5, also fixes #5')).toEqual([5]);
  });

  test('handles mixed content around references', () => {
    const body = `
## Summary
This PR fixes a bug.

Fixes #42

Also related to #99 but that is not a closing keyword.
    `;
    expect(parseLinkedIssues(body)).toEqual([42]);
  });

  test('handles references on same line', () => {
    expect(parseLinkedIssues('Fixes #1 Closes #2')).toEqual([1, 2]);
  });
});
