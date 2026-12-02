import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PATHS } from '../config/audit.config.mjs';

const execFileAsync = promisify(execFile);

async function git(args) {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd: PATHS.repoRoot,
      timeout: 8000,
      maxBuffer: 4 * 1024 * 1024
    });
    return stdout.trim();
  } catch {
    return '';
  }
}

export async function collectGitInfo(previousCommit = null) {
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])) || 'unknown';
  const commit = (await git(['rev-parse', 'HEAD'])) || 'unknown';
  const shortCommit = (await git(['rev-parse', '--short', 'HEAD'])) || 'unknown';
  const commitTimestamp = (await git(['show', '-s', '--format=%cI', 'HEAD'])) || null;
  const commitSubject = (await git(['show', '-s', '--format=%s', 'HEAD'])) || '';
  const statusRaw = await git(['status', '--porcelain']);
  const logRaw = await git(['log', '-n', '10', '--pretty=format:%h|%cI|%s']);

  const modifiedFiles = [];
  const untrackedFiles = [];
  const stagedFiles = [];

  for (const line of statusRaw.split('\n')) {
    if (!line) continue;
    const code = line.slice(0, 2);
    const filePath = line.slice(3).trim();
    if (code === '??') {
      untrackedFiles.push(filePath);
    } else {
      if (code[0] !== ' ' && code[0] !== '?') stagedFiles.push(filePath);
      if (code[1] !== ' ' && code[1] !== '?') modifiedFiles.push(filePath);
    }
  }

  let addedSincePrev = [];
  let modifiedSincePrev = [];
  let removedSincePrev = [];
  if (previousCommit && previousCommit !== 'unknown' && commit !== 'unknown' && previousCommit !== commit) {
    const diffRaw = await git(['diff', '--name-status', `${previousCommit}..${commit}`]);
    for (const line of diffRaw.split('\n')) {
      if (!line) continue;
      const [status, ...rest] = line.split('\t');
      const target = rest.join('\t').trim();
      if (!target) continue;
      if (status.startsWith('A')) addedSincePrev.push(target);
      else if (status.startsWith('D')) removedSincePrev.push(target);
      else modifiedSincePrev.push(target);
    }
  }

  const recentCommits = logRaw
    .split('\n')
    .filter(Boolean)
    .map((row) => {
      const [hash, date, ...msgParts] = row.split('|');
      return { hash, date, message: msgParts.join('|') };
    });

  return {
    available: commit !== 'unknown',
    branch,
    commit,
    shortCommit,
    commitTimestamp,
    commitSubject,
    workingTreeDirty: modifiedFiles.length > 0 || stagedFiles.length > 0 || untrackedFiles.length > 0,
    modifiedFiles,
    stagedFiles,
    untrackedFiles,
    changesSincePreviousCommit: {
      previousCommit,
      added: addedSincePrev,
      modified: modifiedSincePrev,
      removed: removedSincePrev
    },
    recentCommits
  };
}
