export type GitHubEnvironment = Record<string, string | undefined>;
export type DirectoryMember = {
  path: string;
  slug: string;
  name: string;
  url: string;
  description: string;
};

const apiBase = 'https://api.github.com';

function repositoryPath(repository: string, path: string) {
  return `${apiBase}/repos/${repository}${path}`;
}

function headers(token: string, json = false) {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'user-agent': 'Beyond-88-Webring',
    ...(json ? { 'content-type': 'application/json' } : {})
  };
}

async function github<T>(token: string, repository: string, path: string, init: RequestInit = {}) {
  const response = await fetch(repositoryPath(repository, path), {
    ...init,
    headers: { ...headers(token, Boolean(init.body)), ...(init.headers || {}) }
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub returned ${response.status}: ${detail.slice(0, 300)}`);
  }
  return response.json() as Promise<T>;
}

function decodeContent(content: string) {
  const bytes = Uint8Array.from(atob(content.replace(/\s/g, '')), (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function yamlScalar(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) {
    try { return String(JSON.parse(trimmed)); } catch { return ''; }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function parseMemberYaml(content: string) {
  const values: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*(name|url|description)\s*:\s*(.*?)\s*$/);
    if (match) values[match[1]] = yamlScalar(match[2]);
  }
  return values;
}

export async function directoryMembers(token: string, repository: string, branch = 'main') {
  const entries = await github<Array<{ type: string; name: string; path: string }>>(
    token,
    repository,
    `/contents/directory?ref=${encodeURIComponent(branch)}`
  );
  const members: DirectoryMember[] = [];
  for (const entry of entries) {
    if (entry.type !== 'file' || !entry.name.endsWith('.yaml')) continue;
    const file = await github<{ content: string }>(
      token,
      repository,
      `/contents/${entry.path}?ref=${encodeURIComponent(branch)}`
    );
    const values = parseMemberYaml(decodeContent(file.content));
    if (!values.name || !values.url || !values.description || !/^https?:\/\/[^\s]+$/i.test(values.url)) continue;
    members.push({
      path: entry.path,
      slug: entry.name.slice(0, -'.yaml'.length),
      name: values.name,
      url: values.url,
      description: values.description
    });
  }
  return members;
}

export function slugify(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'submission';
}

export function yaml(value: string) {
  return JSON.stringify(value);
}

export function memberYaml(submission: { name: string; url: string; description: string }) {
  return [
    `name: ${yaml(submission.name)}`,
    `url: ${yaml(submission.url)}`,
    `description: ${yaml(submission.description)}`,
    ''
  ].join('\n');
}

export function encoded(value: string) {
  return btoa(unescape(encodeURIComponent(value)));
}

export async function createSubmissionPullRequest(
  submission: { id: number; name: string; url: string; description: string },
  runtimeEnv: GitHubEnvironment
) {
  const token = runtimeEnv.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not configured.');
  const repository = runtimeEnv.GITHUB_REPOSITORY || 'WesTIChU/beyond88-webring';
  const branch = `submissions/${slugify(submission.name)}-${submission.id}`;
  const filePath = `directory/${slugify(submission.name)}.yaml`;
  const main = await github<{ object: { sha: string } }>(
    token,
    repository,
    `/git/ref/heads/${runtimeEnv.GITHUB_BRANCH || 'main'}`
  );

  await github(token, repository, '/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: main.object.sha })
  });
  await github(token, repository, `/contents/${filePath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `Prepare Webring submission: ${submission.name}`,
      content: encoded(memberYaml(submission)),
      branch
    })
  });

  const pullRequest = await github<{ number: number; html_url: string }>(token, repository, '/pulls', {
    method: 'POST',
    body: JSON.stringify({
      title: `Review Webring submission: ${submission.name}`,
      head: branch,
      base: runtimeEnv.GITHUB_BRANCH || 'main',
      body: [
        `## Webring submission`,
        '',
        `**Site:** ${submission.name}`,
        `**URL:** ${submission.url}`,
        `**Description:** ${submission.description}`,
        '',
        '## Review checklist',
        '',
        '- [ ] Check that the site is reachable.',
        '- [ ] Check that the site matches the Webring guidelines.',
        '- [ ] Check that the submitted content is appropriate for the ring.',
        '',
        'Please check the site before merging this pull request. Merging approves the submission.'
      ].join('\n')
    })
  });

  return { branch, filePath, number: pullRequest.number, url: pullRequest.html_url };
}

export async function pullRequestFiles(
  token: string,
  repository: string,
  number: number
) {
  return github<Array<{ filename: string; status: string }>>(
    token,
    repository,
    `/pulls/${number}/files?per_page=100`
  );
}

export async function createRemovalPullRequest(
  member: {
    id: number;
    name: string;
    filePath: string;
    lastSuccessfulCheck: string | null;
    lastFailedCheck: string | null;
    consecutiveFailures: number;
    verificationError: string | null;
  },
  runtimeEnv: GitHubEnvironment
) {
  const token = runtimeEnv.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not configured.');
  const repository = runtimeEnv.GITHUB_REPOSITORY || 'WesTIChU/beyond88-webring';
  const base = runtimeEnv.GITHUB_BRANCH || 'main';
  const branch = `removals/${slugify(member.name)}-${member.id}`;
  const main = await github<{ object: { sha: string } }>(token, repository, `/git/ref/heads/${base}`);
  const file = await github<{ sha: string }>(token, repository, `/contents/${member.filePath}?ref=${base}`);

  await github(token, repository, '/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: main.object.sha })
  });
  await github(token, repository, `/contents/${member.filePath}`, {
    method: 'DELETE',
    body: JSON.stringify({
      message: `Propose removing inactive Webring member: ${member.name}`,
      sha: file.sha,
      branch
    })
  });

  const pullRequest = await github<{ number: number; html_url: string }>(token, repository, '/pulls', {
    method: 'POST',
    body: JSON.stringify({
      title: `Review removal of inactive Webring member: ${member.name}`,
      head: branch,
      base,
      body: [
        '## Inactive Webring member',
        '',
        `**Member:** ${member.name}`,
        `**Member file:** \`${member.filePath}\``,
        '',
        'This pull request proposes removing the member file after repeated external verification failures.',
        '',
        '## Verification history',
        '',
        `- Last successful check: ${member.lastSuccessfulCheck || 'No successful check recorded'}`,
        `- Last failed check: ${member.lastFailedCheck || 'Unknown'}`,
        `- Consecutive failures: ${member.consecutiveFailures}`,
        `- Latest verification error: ${member.verificationError || 'Unknown'}`,
        '',
        'Please check the site before merging. Merging permanently removes the YAML from the directory. Closing this pull request retains the file.'
      ].join('\n')
    })
  });

  return { branch, number: pullRequest.number, url: pullRequest.html_url };
}
