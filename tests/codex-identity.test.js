const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { run } = require('../integrations/codex/personal-gh');

function fixture(login = 'Example', credentialStatus = 0) {
  const seen = [];
  const env = { ProgramFiles: 'programs', AGENT_GH_PERSONAL_LOGIN: 'example', GH_TOKEN: 'bot' };
  function spawn(exe, args, options) {
    seen.push({ args, credential: options.env.GH_TOKEN });
    if (args[0] === 'auth') return { status: credentialStatus, stdout: 'personal-test' };
    if (args[1] === 'user') return { status: 0, stdout: login };
    return { status: 7 };
  }
  return { seen, invoke: args => run(args, env, spawn) };
}

test('personal read uses one verified credential and preserves the child status', () => {
  const { seen, invoke } = fixture();
  assert.equal(invoke(['pr', 'view', '1']), 7);
  assert.deepEqual(seen.map(call => call.credential), [undefined, 'personal-test', 'personal-test']);
});

test('missing or mismatched credentials stop before the requested operation', () => {
  for (const [login, status, count] of [['other', 0, 2], ['example', 1, 1]]) {
    const { seen, invoke } = fixture(login, status);
    assert.throws(() => invoke(['api', 'repos/owner/repo']));
    assert.equal(seen.length, count);
  }
});

test('personal writes require explicit mode', () => {
  const { seen, invoke } = fixture();
  for (const args of [['api', 'graphql'], ['api', 'repos/o/r/issues', '-f', 'title=x'], ['pr', 'merge']]) {
    assert.throws(() => invoke(args));
  }
  assert.equal(seen.length, 0);
  assert.equal(invoke(['--allow-write', 'pr', 'comment', '1', '--body', 'example']), 7);
});

test('PowerShell hook decisions', { skip: process.platform !== 'win32' }, () => {
  const script = path.join(__dirname, '../integrations/codex/github-identity.ps1');
  for (const [command, blocked] of [
    ['gh issue comment --help', false], ['git push -h', false], ['git stash push', false],
    ['gh issue comment 1 --body "--help"', true], ['git -C repo push origin main', true],
    ['gh pr view 1; gh pr merge 1', true], ['gh api repos/a/b', false],
    ['gh api graphql', true], ['agent-gh exec -- gh pr merge 1', false],
  ]) {
    const result = spawnSync('powershell.exe', ['-NoProfile', '-File', script], {
      input: JSON.stringify({ tool_input: { command } }), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim() ? JSON.parse(result.stdout).decision : '', blocked ? 'block' : '', command);
  }
});
