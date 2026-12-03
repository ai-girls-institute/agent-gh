$ErrorActionPreference = 'Stop'
function Deny([string]$reason) {
    [Console]::Out.WriteLine((@{ decision = 'block'; reason = $reason } | ConvertTo-Json -Compress))
    exit 0
}

try {
    $event = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $command = $event.tool_input.command
    if (-not $command) { $command = $event.tool_input.cmd }
    if ($command -isnot [string]) { Deny 'Missing shell command in identity hook input.' }
    if ($command -notmatch '(?i)\b(?:gh|git)\b') { exit 0 }
    $errors = $null
    $tokens = $null
    $tree = [Management.Automation.Language.Parser]::ParseInput($command, [ref]$tokens, [ref]$errors)
    $calls = $tree.FindAll({param($n) $n -is [Management.Automation.Language.CommandAst]}, $true)
    foreach ($call in $calls) {
        $name = $call.GetCommandName()
        if (-not $name) { continue }
        $name = [IO.Path]::GetFileNameWithoutExtension($name)
        $words = @($call.CommandElements | Select-Object -Skip 1 | ForEach-Object {
            if ($_ -is [Management.Automation.Language.StringConstantExpressionAst]) { $_.Value }
            else { $_.Extent.Text }
        })
        if ($name -eq 'git') {
            $i = 0
            while ($i -lt $words.Count -and $words[$i] -like '-*') {
                if ($words[$i] -cin '-C','-c','--git-dir','--work-tree','--namespace','--config-env') { $i++ }
                $i++
            }
            if ($words[$i] -ne 'push') { continue }
            if ($words.Count -eq $i + 2 -and $words[$i+1] -in '-h','--help') { continue }
            $target = $words[$i+1]
            if ($target -match '^(https?://|ssh://|git@)' -and $target -notmatch '(?i)github\.com(?:[:/]|$)') { continue }
            Deny 'Use agent-gh exec -- git push for GitHub. An explicit non-GitHub remote URL is also accepted.'
        }
        if ($name -ne 'gh') { continue }
        # Only accept the literal help form. A flag value can itself be "--help".
        if ($words.Count -eq 3 -and $words[0] -match '^[a-z]+$' -and
            $words[1] -match '^[a-z-]+$' -and $words[2] -in '-h','--help') { continue }
        if ($words.Count -ge 2 -and $words[0] -in 'issue','pr','repo','release','run','workflow','search' -and
            $words[1] -in 'list','view','diff','checks','status','issues','prs','repos','commits','code') { continue }
        if ($words.Count -ge 1 -and ($words[0] -in '--version','--help','help' -or
            ($words[0] -eq 'auth' -and $words[1] -eq 'status'))) { continue }
        if ($words[0] -eq 'api' -and $words.Count -eq 2 -and $words[1] -match '^[\w/][\w./?&=%+-]*$' -and $words[1] -notmatch '(^|/)graphql($|\?)') { continue }
        Deny 'Use agent-gh exec -- gh for bot operations. For personal access use the Codex personal-gh helper under the authorization rules in AGENTS.md.'
    }
} catch {
    Deny 'Codex could not evaluate the GitHub identity check.'
}
