# SPDX-License-Identifier: AGPL-3.0-only
# Compile the local lifecycle helper only. No Tailscale command is executed.
#requires -Version 7.2
[CmdletBinding()]
param([Parameter(Mandatory)][string]$OutFile)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows -or -not [Environment]::Is64BitOperatingSystem) { throw 'Windows x64 is required' }
$target = [IO.Path]::GetFullPath($OutFile)
if ([IO.Path]::GetFileName($target) -cne 'FunnelOwner.exe') { throw 'Unexpected target name' }
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$refs = [Microsoft.CodeAnalysis.MetadataReference[]]@(
    foreach ($name in 'mscorlib','System','System.Core','System.Security') {
        [Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile((Join-Path $framework ($name+'.dll')))
    }
)
$source = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'phone/desktop/FunnelOwner.cs'), [Text.Encoding]::UTF8)
$tree = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText($source)
$opts = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new([Microsoft.CodeAnalysis.OutputKind]::ConsoleApplication)
$opts = $opts.WithDeterministic($true).WithOptimizationLevel([Microsoft.CodeAnalysis.OptimizationLevel]::Release).WithPlatform([Microsoft.CodeAnalysis.Platform]::X64).WithConcurrentBuild($false)
$compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create('FunnelOwner',[Microsoft.CodeAnalysis.SyntaxTree[]]@($tree),$refs,$opts)
$mem = [IO.MemoryStream]::new()
try {
    $result = $compilation.Emit($mem)
    if (-not $result.Success) { throw ($result.Diagnostics -join [Environment]::NewLine) }
    $out = [IO.File]::Open($target,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $mem.WriteTo($out) } finally { $out.Dispose() }
} finally { $mem.Dispose() }
