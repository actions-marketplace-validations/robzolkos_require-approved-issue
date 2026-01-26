const { hasApprovedReaction } = require('../src/reactions');

jest.mock('@actions/core', () => ({
  warning: jest.fn(),
}));

function createMockOctokit(pages, shouldThrow = null) {
  return {
    rest: {
      reactions: {
        listForIssue: jest.fn(async ({ page }) => {
          if (shouldThrow) throw shouldThrow;
          const idx = (page || 1) - 1;
          return { data: pages[idx] || [] };
        }),
      },
    },
  };
}

describe('hasApprovedReaction', () => {
  test('returns true when matching reaction from authorized user exists', async () => {
    const octokit = createMockOctokit([
      [
        { content: 'heart', user: { login: 'alice' } },
        { content: '+1', user: { login: 'bob' } },
      ],
    ]);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 1, '+1', new Set(['bob', 'charlie'])
    );
    expect(result).toBe(true);
  });

  test('returns false when reaction exists but user not authorized', async () => {
    const octokit = createMockOctokit([
      [{ content: '+1', user: { login: 'outsider' } }],
    ]);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 1, '+1', new Set(['bob'])
    );
    expect(result).toBe(false);
  });

  test('returns false when authorized user reacted but with wrong type', async () => {
    const octokit = createMockOctokit([
      [{ content: 'heart', user: { login: 'bob' } }],
    ]);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 1, '+1', new Set(['bob'])
    );
    expect(result).toBe(false);
  });

  test('returns false when no reactions', async () => {
    const octokit = createMockOctokit([[]]);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 1, '+1', new Set(['bob'])
    );
    expect(result).toBe(false);
  });

  test('handles paginated reactions', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({
      content: '+1',
      user: { login: `random${i}` },
    }));
    const page2 = [{ content: '+1', user: { login: 'maintainer' } }];

    const octokit = createMockOctokit([page1, page2]);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 1, '+1', new Set(['maintainer'])
    );
    expect(result).toBe(true);
  });

  test('returns false and warns on 404', async () => {
    const core = require('@actions/core');
    const error = new Error('Not Found');
    error.status = 404;
    const octokit = createMockOctokit([], error);

    const result = await hasApprovedReaction(
      octokit, 'owner', 'repo', 999, '+1', new Set(['bob'])
    );
    expect(result).toBe(false);
    expect(core.warning).toHaveBeenCalledWith('Issue #999 not found, skipping.');
  });

  test('throws on non-404 errors', async () => {
    const error = new Error('Forbidden');
    error.status = 403;
    const octokit = createMockOctokit([], error);

    await expect(
      hasApprovedReaction(octokit, 'owner', 'repo', 1, '+1', new Set(['bob']))
    ).rejects.toThrow('Forbidden');
  });
});
