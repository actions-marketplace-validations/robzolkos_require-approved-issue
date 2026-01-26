const core = require('@actions/core');
const github = require('@actions/github');
const { parseLinkedIssues } = require('./issues');
const { getWriteUsers } = require('./permissions');
const { hasApprovedReaction } = require('./reactions');

const ACTION_COMMENT_MARKER = '<!-- require-approved-issue-action -->';

async function findExistingComment(octokit, owner, repo, prNumber) {
  let page = 1;
  while (true) {
    const { data: comments } = await octokit.rest.issues.listComments({
      owner,
      repo,
      issue_number: prNumber,
      per_page: 100,
      page,
    });

    for (const comment of comments) {
      if (comment.body && comment.body.includes(ACTION_COMMENT_MARKER)) {
        return comment;
      }
    }

    if (comments.length < 100) break;
    page++;
  }
  return null;
}

async function postComment(octokit, owner, repo, prNumber, message) {
  const existing = await findExistingComment(octokit, owner, repo, prNumber);
  const body = `${ACTION_COMMENT_MARKER}\n${message}`;

  if (existing) {
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existing.id,
      body,
    });
  } else {
    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body,
    });
  }
}

async function run() {
  try {
    const token = core.getInput('github-token', { required: true });
    const mode = core.getInput('mode') || 'close';
    const reactionType = core.getInput('reaction') || '+1';
    const noIssueMessage = core.getInput('no-issue-message');
    const noApprovalMessage = core.getInput('no-approval-message');
    const exemptAuthors = core.getInput('exempt-authors')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const exemptLabel = core.getInput('exempt-label').trim();

    const octokit = github.getOctokit(token);
    const { owner, repo } = github.context.repo;
    const pr = github.context.payload.pull_request;

    if (!pr) {
      core.setFailed('This action must be triggered by a pull_request event.');
      return;
    }

    const prNumber = pr.number;
    const prAuthor = pr.user.login;

    core.info(`Checking PR #${prNumber} by ${prAuthor}`);

    // Exemption: write-access author
    const writeUsers = await getWriteUsers(octokit, owner, repo);
    if (writeUsers.has(prAuthor)) {
      core.info(`PR author ${prAuthor} has write access — skipping check.`);
      core.setOutput('approved', 'true');
      core.setOutput('linked-issues', '');
      return;
    }

    // Exemption: exempt-authors list
    if (exemptAuthors.includes(prAuthor)) {
      core.info(`PR author ${prAuthor} is in exempt-authors — skipping check.`);
      core.setOutput('approved', 'true');
      core.setOutput('linked-issues', '');
      return;
    }

    // Exemption: exempt-label
    if (exemptLabel) {
      const labels = pr.labels.map(l => l.name);
      if (labels.includes(exemptLabel)) {
        core.info(`PR has exempt label "${exemptLabel}" — skipping check.`);
        core.setOutput('approved', 'true');
        core.setOutput('linked-issues', '');
        return;
      }
    }

    // Parse linked issues
    const issueNumbers = parseLinkedIssues(pr.body);
    core.setOutput('linked-issues', issueNumbers.join(','));

    if (issueNumbers.length === 0) {
      core.info('No linked issues found in PR body.');
      await handleFailure(octokit, owner, repo, prNumber, mode, noIssueMessage);
      core.setOutput('approved', 'false');
      return;
    }

    core.info(`Found linked issues: ${issueNumbers.join(', ')}`);

    // Check each linked issue for approved reaction
    for (const issueNum of issueNumbers) {
      const approved = await hasApprovedReaction(
        octokit, owner, repo, issueNum, reactionType, writeUsers
      );
      if (approved) {
        core.info(`Issue #${issueNum} has an approved "${reactionType}" reaction from a maintainer.`);
        core.setOutput('approved', 'true');
        return;
      }
    }

    // No approved issue found
    core.info('No linked issue has an approved reaction from a maintainer.');
    await handleFailure(octokit, owner, repo, prNumber, mode, noApprovalMessage);
    core.setOutput('approved', 'false');
  } catch (err) {
    core.setFailed(`Action failed: ${err.message}`);
  }
}

async function handleFailure(octokit, owner, repo, prNumber, mode, message) {
  await postComment(octokit, owner, repo, prNumber, message);

  if (mode === 'close') {
    await octokit.rest.pulls.update({
      owner,
      repo,
      pull_number: prNumber,
      state: 'closed',
    });
    core.info(`PR #${prNumber} closed.`);
  } else {
    core.setFailed(message);
  }
}

/* istanbul ignore next */
if (process.env.NODE_ENV !== 'test') {
  run();
}

module.exports = { run, findExistingComment, postComment, ACTION_COMMENT_MARKER };
