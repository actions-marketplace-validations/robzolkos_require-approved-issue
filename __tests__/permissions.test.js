const { getWriteUsers } = require('../src/permissions');

function createMockOctokit(pages) {
  return {
    rest: {
      repos: {
        listCollaborators: jest.fn(async ({ page }) => {
          const idx = (page || 1) - 1;
          return { data: pages[idx] || [] };
        }),
      },
    },
  };
}

describe('getWriteUsers', () => {
  test('returns set of collaborator logins from single page', async () => {
    const octokit = createMockOctokit([
      [{ login: 'alice' }, { login: 'bob' }],
    ]);

    const users = await getWriteUsers(octokit, 'owner', 'repo');
    expect(users).toEqual(new Set(['alice', 'bob']));
  });

  test('handles paginated responses', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({ login: `user${i}` }));
    const page2 = [{ login: 'lastuser' }];

    const octokit = createMockOctokit([page1, page2]);
    const users = await getWriteUsers(octokit, 'owner', 'repo');

    expect(users.size).toBe(101);
    expect(users.has('user0')).toBe(true);
    expect(users.has('user99')).toBe(true);
    expect(users.has('lastuser')).toBe(true);
  });

  test('returns empty set when no collaborators', async () => {
    const octokit = createMockOctokit([[]]);
    const users = await getWriteUsers(octokit, 'owner', 'repo');
    expect(users.size).toBe(0);
  });

  test('passes correct parameters to API', async () => {
    const octokit = createMockOctokit([[]]);
    await getWriteUsers(octokit, 'myowner', 'myrepo');

    expect(octokit.rest.repos.listCollaborators).toHaveBeenCalledWith({
      owner: 'myowner',
      repo: 'myrepo',
      permission: 'push',
      per_page: 100,
      page: 1,
    });
  });
});
