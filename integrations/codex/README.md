# Codex on Windows

Use this optional integration with the Windows PowerShell shell in Codex CLI or Desktop. Configure the Codex GitHub App and bot Git author/committer as described in the repository README first. Install GitHub CLI and sign in to the personal github.com account you want Codex to use for personal reads.

1. From the repository root, copy `integrations/codex/github-identity.ps1` and `integrations/codex/personal-gh.js` to a persistent directory such as `~/.codex/hooks/`. In Codex's existing `[shell_environment_policy.set]` table, set `AGENT_GH_PERSONAL_LOGIN = "your-github-login"` alongside `ROOM_AGENT = "codex"`. If gh.exe is installed outside the default GitHub CLI folder under Program Files, set `AGENT_GH_GH_EXE` to its absolute path.
2. Add the following entry to the `hooks.PreToolUse` array in your Codex user `hooks.json`. Substitute the absolute path to your installed script. Preserve other hooks. If this guard is already registered, reuse its entry.

   ```json
   {
     "matcher": "^(Bash|exec_command)$",
     "hooks": [{
       "type": "command",
       "command": "powershell.exe -NoProfile -NonInteractive -File \"C:/Users/YOUR_USER/.codex/hooks/github-identity.ps1\"",
       "timeout": 10
     }]
   }
   ```

3. Add these rules to your Codex user `AGENTS.md` (adjust the helper path if needed):

   - Before committing, verify both `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` against the expected bot. For authorized GitHub writes, use `ROOM_AGENT=codex` and `agent-gh exec -- gh ...` or `agent-gh exec -- git push ...`. Stop on authentication failure and verify the actor after posting.
   - For requested personal reads, including a personal repository inaccessible to the bot, run `node "$env:USERPROFILE/.codex/hooks/personal-gh.js" pr view 12 -R OWNER/REPO` or use a plain REST GET such as `api repos/OWNER/REPO`. Specify the target repository when working outside its checkout.
   - Only when the user explicitly authorizes their personal identity for a specific write, run the helper with `--allow-write` before the gh arguments. Apply this authorization rule to connectors and scripts as well. Subsequent writes default to the bot.

4. Start a Codex session and trust the hook in `/hooks` (CLI) or Settings → Hooks (Desktop). For an offline check through Codex, `gh issue comment --help` should show help, and `gh api graphql` should be blocked by the hook before gh runs.

The guard recognizes direct PowerShell commands. Scripts, aliases, other shells and connectors require their own identity checks. Personal mode supports common list/view/search commands and plain REST GET requests. The write flag is an explicit choice by the caller based on the user's instructions.

Run the offline regression tests from the repository root with `node --test tests/codex-identity.test.js`.
