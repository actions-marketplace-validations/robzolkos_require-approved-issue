async function getWriteUsers(octokit, owner, repo) {
  const users = new Set();
  let page = 1;

  while (true) {
    const { data: collaborators } = await octokit.rest.repos.listCollaborators({
      owner,
      repo,
      permission: 'push',
      per_page: 100,
      page,
    });

    for (const c of collaborators) {
      users.add(c.login);
    }

    if (collaborators.length < 100) break;
    page++;
  }

  return users;
}

module.exports = { getWriteUsers };
