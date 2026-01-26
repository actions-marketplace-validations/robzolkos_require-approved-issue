const core = require('@actions/core');

async function hasApprovedReaction(octokit, owner, repo, issueNumber, reactionType, authorizedUsers) {
  let page = 1;

  while (true) {
    let data;
    try {
      ({ data } = await octokit.rest.reactions.listForIssue({
        owner,
        repo,
        issue_number: issueNumber,
        per_page: 100,
        page,
      }));
    } catch (err) {
      if (err.status === 404) {
        core.warning(`Issue #${issueNumber} not found, skipping.`);
        return false;
      }
      throw err;
    }

    for (const reaction of data) {
      if (reaction.content === reactionType && authorizedUsers.has(reaction.user.login)) {
        return true;
      }
    }

    if (data.length < 100) break;
    page++;
  }

  return false;
}

module.exports = { hasApprovedReaction };
