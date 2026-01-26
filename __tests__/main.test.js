const mockOctokit = {
  rest: {
    repos: {
      listCollaborators: jest.fn(),
    },
    reactions: {
      listForIssue: jest.fn(),
    },
    issues: {
      listComments: jest.fn(),
      createComment: jest.fn(),
      updateComment: jest.fn(),
    },
    pulls: {
      update: jest.fn(),
    },
  },
};

jest.mock('@actions/core', () => ({
  getInput: jest.fn(),
  setOutput: jest.fn(),
  setFailed: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
}));

jest.mock('@actions/github', () => ({
  getOctokit: jest.fn(() => mockOctokit),
  context: {
    repo: { owner: 'testowner', repo: 'testrepo' },
    payload: {
      pull_request: {
        number: 42,
        user: { login: 'contributor' },
        body: 'Fixes #10',
        labels: [],
      },
    },
  },
}));

const core = require('@actions/core');
const github = require('@actions/github');

beforeEach(() => {
  jest.clearAllMocks();

  // Reset context for each test
  github.context.repo = { owner: 'testowner', repo: 'testrepo' };
  github.context.payload = {
    pull_request: {
      number: 42,
      user: { login: 'contributor' },
      body: 'Fixes #10',
      labels: [],
    },
  };

  core.getInput.mockImplementation((name) => {
    const defaults = {
      'github-token': 'fake-token',
      'mode': 'close',
      'reaction': '+1',
      'no-issue-message': 'No linked issue found.',
      'no-approval-message': 'No approved reaction found.',
      'exempt-authors': '',
      'exempt-label': '',
    };
    return defaults[name] || '';
  });

  mockOctokit.rest.repos.listCollaborators.mockResolvedValue({
    data: [{ login: 'maintainer' }],
  });
  mockOctokit.rest.reactions.listForIssue.mockResolvedValue({ data: [] });
  mockOctokit.rest.issues.listComments.mockResolvedValue({ data: [] });
  mockOctokit.rest.issues.createComment.mockResolvedValue({});
  mockOctokit.rest.issues.updateComment.mockResolvedValue({});
  mockOctokit.rest.pulls.update.mockResolvedValue({});
});

async function runAction() {
  const { run } = require('../src/main');
  await run();
}

describe('main — exemptions', () => {
  test('skips check when PR author has write access', async () => {
    mockOctokit.rest.repos.listCollaborators.mockResolvedValue({
      data: [{ login: 'contributor' }],
    });

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'true');
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  test('skips check when PR author is in exempt-authors', async () => {
    core.getInput.mockImplementation((name) => {
      if (name === 'exempt-authors') return 'contributor,otherbot';
      if (name === 'github-token') return 'fake-token';
      if (name === 'mode') return 'close';
      if (name === 'reaction') return '+1';
      if (name === 'exempt-label') return '';
      return '';
    });

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'true');
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
  });

  test('skips check when PR has exempt label', async () => {
    core.getInput.mockImplementation((name) => {
      if (name === 'exempt-label') return 'skip-approval';
      if (name === 'github-token') return 'fake-token';
      if (name === 'mode') return 'close';
      if (name === 'reaction') return '+1';
      if (name === 'exempt-authors') return '';
      return '';
    });
    github.context.payload.pull_request.labels = [{ name: 'skip-approval' }];

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'true');
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
  });
});

describe('main — close mode', () => {
  test('closes PR when no linked issues in body', async () => {
    github.context.payload.pull_request.body = 'No issues here';

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'false');
    expect(mockOctokit.rest.issues.createComment).toHaveBeenCalled();
    expect(mockOctokit.rest.pulls.update).toHaveBeenCalledWith({
      owner: 'testowner',
      repo: 'testrepo',
      pull_number: 42,
      state: 'closed',
    });
  });

  test('closes PR when body is null', async () => {
    github.context.payload.pull_request.body = null;

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'false');
    expect(mockOctokit.rest.pulls.update).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'closed' })
    );
  });

  test('closes PR when linked issue has no approved reaction', async () => {
    mockOctokit.rest.reactions.listForIssue.mockResolvedValue({
      data: [{ content: '+1', user: { login: 'random-user' } }],
    });

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'false');
    expect(mockOctokit.rest.pulls.update).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'closed' })
    );
  });

  test('approves PR when linked issue has maintainer reaction', async () => {
    mockOctokit.rest.reactions.listForIssue.mockResolvedValue({
      data: [{ content: '+1', user: { login: 'maintainer' } }],
    });

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'true');
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
    expect(core.setFailed).not.toHaveBeenCalled();
  });
});

describe('main — status-check mode', () => {
  beforeEach(() => {
    core.getInput.mockImplementation((name) => {
      if (name === 'mode') return 'status-check';
      if (name === 'github-token') return 'fake-token';
      if (name === 'reaction') return '+1';
      if (name === 'no-issue-message') return 'No linked issue found.';
      if (name === 'no-approval-message') return 'No approved reaction found.';
      if (name === 'exempt-authors') return '';
      if (name === 'exempt-label') return '';
      return '';
    });
  });

  test('fails check but does not close PR when no linked issues', async () => {
    github.context.payload.pull_request.body = 'No issues here';

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'false');
    expect(core.setFailed).toHaveBeenCalled();
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
  });

  test('fails check but does not close PR when no approved reaction', async () => {
    mockOctokit.rest.reactions.listForIssue.mockResolvedValue({
      data: [{ content: '+1', user: { login: 'random-user' } }],
    });

    await runAction();

    expect(core.setOutput).toHaveBeenCalledWith('approved', 'false');
    expect(core.setFailed).toHaveBeenCalled();
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
  });
});

describe('main — duplicate comment prevention', () => {
  test('updates existing comment instead of creating new one', async () => {
    github.context.payload.pull_request.body = 'No issues here';
    mockOctokit.rest.issues.listComments.mockResolvedValue({
      data: [
        { id: 555, body: '<!-- require-approved-issue-action -->\nOld message' },
      ],
    });

    await runAction();

    expect(mockOctokit.rest.issues.updateComment).toHaveBeenCalledWith(
      expect.objectContaining({ comment_id: 555 })
    );
    expect(mockOctokit.rest.issues.createComment).not.toHaveBeenCalled();
  });
});

describe('main — error handling', () => {
  test('calls setFailed on unexpected error without closing PR', async () => {
    mockOctokit.rest.repos.listCollaborators.mockRejectedValue(
      new Error('Network error')
    );

    await runAction();

    expect(core.setFailed).toHaveBeenCalledWith('Action failed: Network error');
    expect(mockOctokit.rest.pulls.update).not.toHaveBeenCalled();
  });

  test('fails when not triggered by pull_request event', async () => {
    github.context.payload = {};

    await runAction();

    expect(core.setFailed).toHaveBeenCalledWith(
      'This action must be triggered by a pull_request event.'
    );
  });
});
