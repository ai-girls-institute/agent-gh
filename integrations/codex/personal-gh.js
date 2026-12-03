// Windows Codex integration. The expected login is configured outside the repository.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const readCommands = new Set([
  'issue list', 'issue view', 'issue status', 'pr list', 'pr view', 'pr diff',
  'pr checks', 'pr status', 'repo list', 'repo view', 'release list', 'release view',
  'run list', 'run view', 'workflow list', 'workflow view', 'search repos',
  'search issues', 'search prs', 'search commits', 'search code',
]);

function isRead(args) {
  if (readCommands.has(args.slice(0, 2).join(' '))) return true;
  // A field flag would make gh api use POST. Only accept a plain REST GET here.
  return args.length === 2 && args[0] === 'api' &&
    /^[a-z0-9][\w./?&=%+-]*$/i.test(args[1]) && !/^graphql(?:[/?]|$)/i.test(args[1]);
}

function run(args, environment = process.env, spawn = spawnSync) {
  const login = environment.AGENT_GH_PERSONAL_LOGIN;
  if (!login) throw new Error('Configure AGENT_GH_PERSONAL_LOGIN in the Codex shell environment.');
  const explicitWrite = args[0] === '--allow-write';
  if (explicitWrite) args = args.slice(1);
  if (!args.length || (!explicitWrite && !isRead(args))) {
    throw new Error('Expected a supported read. A personal write requires specific user authorization and --allow-write.');
  }
  if (args.some(arg => /^--hostname(?:=|$)/i.test(arg))) throw new Error('Expected github.com.');
  const gh = environment.AGENT_GH_GH_EXE || path.join(environment.ProgramFiles, 'GitHub CLI', 'gh.exe');
  const env = { ...environment, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1' };
  for (const key of Object.keys(env)) {
    if (/^(GH_TOKEN|GITHUB_TOKEN|GH_ENTERPRISE_TOKEN|GITHUB_ENTERPRISE_TOKEN|GH_DEBUG)$/i.test(key)) delete env[key];
  }
  // Pin the same credential for verification and execution even if the active account changes.
  const capture = { env, encoding: 'utf8' };
  const stored = spawn(gh, ['auth', 'token', '--hostname', 'github.com', '--user', login], capture);
  if (stored.status !== 0 || !stored.stdout.trim()) throw new Error('Could not load the configured personal login.');
  env.GH_TOKEN = stored.stdout.trim();
  const identity = spawn(gh, ['api', 'user', '--jq', '.login'], capture);
  if (identity.status !== 0 || identity.stdout.trim().toLowerCase() !== login.toLowerCase()) {
    throw new Error('Could not verify the configured personal login.');
  }
  return spawn(gh, args, { env, stdio: 'inherit' }).status ?? 1;
}

if (require.main === module) {
  try { process.exitCode = run(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { run };
