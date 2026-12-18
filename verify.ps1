# SPDX-License-Identifier: AGPL-3.0-only
# Verify an unpacked Windows edition before first use. Does not launch the app.
#requires -Version 5.1
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ((Split-Path -Leaf $PSScriptRoot) -cne 'Community') { throw 'Use the copy under Community in the Windows ZIP.' }
$root = [IO.DirectoryInfo]::new((Split-Path -Parent $PSScriptRoot))
function Assert-PlainItem([IO.FileSystemInfo]$Item) {
    if (-not $Item.Exists -or ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Missing path or link. Extract the original ZIP into a new, plain local directory.'
    }
}
for ($dir = [IO.DirectoryInfo]::new($PSScriptRoot); $null -ne $dir; $dir = $dir.Parent) { Assert-PlainItem $dir }
$manifest = [IO.FileInfo]::new((Join-Path $PSScriptRoot 'files.sha256'))
Assert-PlainItem $manifest
$entries = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::Ordinal)
foreach ($row in [IO.File]::ReadLines($manifest.FullName,[Text.Encoding]::UTF8)) {
    if ($row -cnotmatch '^([0-9a-f]{64})  (.+)$') { throw 'Malformed manifest entry' }
    $entries.Add($Matches[2],$Matches[1])
}
if ($entries.Count -lt 6600 -or -not $entries.ContainsKey('LearnHarness.exe') -or
    -not $entries.ContainsKey('resources/phone-web/ui/public/source.zip')) { throw 'Incomplete manifest' }
$initial = $entries.Count
$stack = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
$stack.Push($root)
$algo = [Security.Cryptography.SHA256]::Create()
try {
    while ($stack.Count -gt 0) {
        $folder = $stack.Pop()
        foreach ($item in $folder.EnumerateFileSystemInfos()) {
            Assert-PlainItem $item
            if ($item -is [IO.DirectoryInfo]) { $stack.Push($item); continue }
            $key = $item.FullName.Substring($root.FullName.Length+1).Replace('\','/')
            if ($key -ceq 'Community/files.sha256') { continue }
            if (-not $entries.ContainsKey($key)) { throw "Unexpected file: $key" }
            $stream = $item.OpenRead()
            try { $digest = [BitConverter]::ToString($algo.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
            finally { $stream.Dispose() }
            if ($digest -cne $entries[$key]) { throw "File mismatch: $key" }
            [void]$entries.Remove($key)
        }
    }
} finally { $algo.Dispose() }
if ($entries.Count) { throw "Files missing: $($entries.Count)" }
Write-Output "PASS - verified $initial program and reference files. No application was launched."
