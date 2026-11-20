<#
.SYNOPSIS
  Thiết lập 2 tài khoản Claude Code trên Windows: tài khoản chính A (~/.claude) và tài khoản phụ B (~/.claude-b),
  lệnh claude-a / claude-b trong PowerShell, và wrapper để Antigravity IDE tự chọn tài khoản theo thư mục dự án.

.PARAMETER PathsA
  Thư mục dùng tài khoản chính A, phân cách bằng dấu ;  (bắt buộc, ít nhất 1). A chỉ dùng ở các thư mục này.
.PARAMETER PathsB
  Thư mục dùng tài khoản phụ B, phân cách bằng dấu ;  (tùy chọn — mọi thư mục không khai báo đã mặc định dùng B).
.PARAMETER DryRun
  Chỉ in kế hoạch, không sửa gì.

.EXAMPLE
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File setup.ps1 -PathsA "<thư mục A>" -PathsB "<thư mục B1>;<thư mục B2>" -DryRun
#>
param(
    [Parameter(Mandatory = $true)][string]$PathsA,
    [string]$PathsB = '',
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

# ---------- Hằng số ----------
$Utf8Bom    = New-Object Text.UTF8Encoding($true)
$Utf8       = New-Object Text.UTF8Encoding($false)
$Stamp      = Get-Date -Format 'yyyyMMdd-HHmmss'
$SkillDir   = $PSScriptRoot
$HomeA      = Join-Path $HOME '.claude'
$HomeB      = Join-Path $HOME '.claude-b'
$WrapDir    = Join-Path $HOME '.claude-wrapper'
$WrapExe    = Join-Path $WrapDir 'claude-account-wrapper.exe'
$MapFile    = Join-Path $WrapDir 'accounts.txt'
$BValue     = '%USERPROFILE%\.claude-b'
$BlockStart = '# >>> claude multi-account >>>'
$BlockEnd   = '# <<< claude multi-account <<<'
$WrapperKey = 'claudeCode.claudeProcessWrapper'
# Quy tắc quyền / biến env khớp mẫu này bị bỏ khi chép settings.json sang B.
$SecretRule = '(?i)password|passwd|secret|token|api[_-]?key|bearer|credential'
# File có nội dung khớp mẫu này không được chép sang B.
$SecretFile = '(?i)sk-ant-[a-z0-9]|accessToken|refreshToken|"oauth'
# Thư mục con của skills/ không chép (rác, hoặc skill do tài khoản A đồng bộ về).
$SkipSkills = @('.trash', 'synced')

$Backups  = New-Object System.Collections.Generic.List[string]
$Changed  = New-Object System.Collections.Generic.List[string]
$Warnings = New-Object System.Collections.Generic.List[string]

function Section($t) { Write-Host ''; Write-Host "== $t ==" }
function Info($m)    { Write-Host "  $m" }
function Act($m)     { if ($DryRun) { Write-Host "  [SẼ LÀM] $m" } else { Write-Host "  [ĐÃ LÀM] $m" } }
function Warn($m)    { $Warnings.Add($m); Write-Host "  [CẢNH BÁO] $m" }

function Backup-File($f) {
    if (-not (Test-Path $f)) { return }
    $b = "$f.bak-$Stamp"
    Copy-Item -LiteralPath $f -Destination $b
    $Backups.Add($b)
}

function Split-Paths([string]$s, [string]$label) {
    $out = @()
    foreach ($raw in ($s -split ';')) {
        $p = $raw.Trim().Trim('"')
        if (-not $p) { continue }
        if (-not [IO.Path]::IsPathRooted($p)) { throw "Đường dẫn $label phải là đường dẫn tuyệt đối: $p" }
        $p = [IO.Path]::GetFullPath($p).TrimEnd('\', '/')
        if (-not (Test-Path -LiteralPath $p)) { Warn "Thư mục $label chưa tồn tại (vẫn ghi vào danh sách): $p" }
        $out += $p
    }
    return , $out
}

# ---------- 0. Đầu vào và môi trường ----------
Section 'Đầu vào và môi trường'
$ListA = Split-Paths $PathsA 'A'
$ListB = Split-Paths $PathsB 'B'
if ($ListA.Count -eq 0) { throw 'Cần ít nhất 1 thư mục cho tài khoản chính A (-PathsA).' }
foreach ($a in $ListA) { foreach ($b in $ListB) { if ($a -ieq $b) { throw "Thư mục vừa khai báo A vừa khai báo B: $a" } } }
Info "Tài khoản chính A (~/.claude):   $($ListA -join ' ; ')"
Info "Tài khoản phụ  B (~/.claude-b): $(if ($ListB.Count) { $ListB -join ' ; ' } else { '(không khai báo riêng)' }) + mọi thư mục khác"
if ($DryRun) { Info 'Chế độ DryRun: không sửa file nào.' }

$claudeCmd = Get-Command claude -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if ($claudeCmd) { Info "claude: $($claudeCmd.Source)" } else { Warn 'Không thấy lệnh claude trong PATH — claude-a/claude-b chỉ chạy được sau khi cài Claude Code.' }

$csc = @("$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe", "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if ($csc) { Info "csc: $csc" } else { throw 'Không tìm thấy csc.exe của .NET Framework 4 — không biên dịch được wrapper.' }

# Antigravity IDE: thư mục settings + thư mục extensions có Claude Code.
$Ides = @(
    @{ Name = 'Antigravity IDE'; Settings = Join-Path $env:APPDATA 'Antigravity IDE\User\settings.json'; Ext = Join-Path $HOME '.antigravity-ide\extensions' }
)
$IdeTargets = @()
foreach ($ide in $Ides) {
    $userDir = Split-Path $ide.Settings
    if (-not (Test-Path $userDir)) { continue }
    $hasExt = (Test-Path $ide.Ext) -and @(Get-ChildItem $ide.Ext -Directory -Filter 'anthropic.claude-code*' -ErrorAction SilentlyContinue).Count -gt 0
    if ($hasExt) { $IdeTargets += $ide; Info "$($ide.Name): có extension Claude Code" }
    else { Warn "$($ide.Name) đã cài nhưng chưa có extension Claude Code — bỏ qua. Cài extension rồi chạy lại skill." }
}
if ($IdeTargets.Count -eq 0) { Warn 'Không tìm thấy Antigravity IDE có extension Claude Code — chỉ thiết lập phần PowerShell.' }

# ---------- 1. Thư mục tài khoản phụ B + chép cấu hình dùng chung ----------
Section 'Thư mục ~/.claude-b và cấu hình dùng chung'
if (-not (Test-Path $HomeB)) {
    Act "Tạo $HomeB"
    if (-not $DryRun) { New-Item -ItemType Directory -Path $HomeB | Out-Null; $Changed.Add($HomeB) }
} else { Info "$HomeB đã có" }

function Copy-FileIfSafe($src, $dst) {
    if (-not (Test-Path -LiteralPath $src) -or (Test-Path -LiteralPath $dst)) { return }
    $text = $null
    try { $text = [IO.File]::ReadAllText($src) } catch { }
    if ($text -and $text -match $SecretFile) { Warn "Bỏ qua (nghi chứa token): $src"; return }
    Act "Chép $src"
    if (-not $DryRun) {
        New-Item -ItemType Directory -Path (Split-Path $dst) -Force | Out-Null
        Copy-Item -LiteralPath $src -Destination $dst
        $Changed.Add($dst)
    }
}

function Copy-TreeMissing($srcDir, $dstDir, [string[]]$skipTop = @()) {
    if (-not (Test-Path $srcDir)) { return }
    foreach ($item in Get-ChildItem -LiteralPath $srcDir -Force) {
        if ($skipTop -contains $item.Name) { continue }
        $target = Join-Path $dstDir $item.Name
        if ($item.PSIsContainer) {
            if (Test-Path $target) { Info "Giữ nguyên (B đã có): $target"; continue }
            foreach ($f in Get-ChildItem -LiteralPath $item.FullName -Recurse -File -Force) {
                Copy-FileIfSafe $f.FullName (Join-Path $target $f.FullName.Substring($item.FullName.Length).TrimStart('\'))
            }
        } else { Copy-FileIfSafe $item.FullName $target }
    }
}

if (Test-Path $HomeA) {
    $srcS = Join-Path $HomeA 'settings.json'
    $dstS = Join-Path $HomeB 'settings.json'
    if ((Test-Path $srcS) -and -not (Test-Path $dstS)) {
        $j = [IO.File]::ReadAllText($srcS) | ConvertFrom-Json
        $removed = 0
        if ($j.permissions) {
            foreach ($k in 'allow', 'deny', 'ask') {
                if ($null -eq $j.permissions.$k) { continue }
                $before = @($j.permissions.$k).Count
                $j.permissions.$k = @(@($j.permissions.$k) | Where-Object { $_ -notmatch $SecretRule })
                $removed += $before - @($j.permissions.$k).Count
            }
        }
        if ($j.env) {
            foreach ($p in @($j.env.PSObject.Properties)) {
                if ($p.Name -match $SecretRule -or "$($p.Value)" -match $SecretRule) { $j.env.PSObject.Properties.Remove($p.Name); $removed++ }
            }
        }
        Act "Chép settings.json sang B (bỏ $removed quy tắc quyền/biến env có dấu hiệu chứa mật khẩu, token)"
        if (-not $DryRun) { [IO.File]::WriteAllText($dstS, ($j | ConvertTo-Json -Depth 100), $Utf8); $Changed.Add($dstS) }
    } elseif (Test-Path $dstS) { Info "Giữ nguyên (B đã có): $dstS" }

    Copy-FileIfSafe (Join-Path $HomeA 'CLAUDE.md') (Join-Path $HomeB 'CLAUDE.md')
    foreach ($d in 'commands', 'agents') { Copy-TreeMissing (Join-Path $HomeA $d) (Join-Path $HomeB $d) }
    Copy-TreeMissing (Join-Path $HomeA 'skills') (Join-Path $HomeB 'skills') $SkipSkills
} else { Info "Chưa có $HomeA — không có gì để chép." }

# ---------- 2. Lệnh claude-a / claude-b trong PowerShell profile ----------
Section 'PowerShell profile'
$Block = @'
# >>> claude multi-account >>>
# Tài khoản chính A: thư mục cấu hình mặc định (~/.claude). Gỡ CLAUDE_CONFIG_DIR, không đặt tường minh.
function claude-a {
    $old = $env:CLAUDE_CONFIG_DIR
    try {
        Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue
        & claude @args
    } finally {
        if ($null -ne $old) { $env:CLAUDE_CONFIG_DIR = $old }
    }
}

# Tài khoản phụ B: thư mục cấu hình riêng (~/.claude-b).
function claude-b {
    $old = $env:CLAUDE_CONFIG_DIR
    try {
        $env:CLAUDE_CONFIG_DIR = Join-Path $HOME '.claude-b'
        & claude @args
    } finally {
        if ($null -eq $old) { Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue }
        else { $env:CLAUDE_CONFIG_DIR = $old }
    }
}
# <<< claude multi-account <<<
'@

$docs = [Environment]::GetFolderPath('MyDocuments')
$Profiles = @(Join-Path $docs 'WindowsPowerShell\Microsoft.PowerShell_profile.ps1')
if (Get-Command pwsh -ErrorAction SilentlyContinue) { $Profiles += Join-Path $docs 'PowerShell\Microsoft.PowerShell_profile.ps1' }

foreach ($prof in $Profiles) {
    $old = if (Test-Path $prof) { [IO.File]::ReadAllText($prof) } else { '' }
    $s = $old.IndexOf($BlockStart); $e = $old.IndexOf($BlockEnd)
    if ($s -ge 0 -and $e -gt $s) {
        $new = $old.Substring(0, $s) + $Block + $old.Substring($e + $BlockEnd.Length)
        $how = 'Thay khối claude multi-account trong'
    } else {
        $sep = if ($old.Length -gt 0 -and -not $old.EndsWith("`n")) { "`r`n`r`n" } elseif ($old.Length -gt 0) { "`r`n" } else { '' }
        $new = $old + $sep + $Block + "`r`n"
        $how = if ($old.Length -gt 0) { 'Thêm khối claude multi-account vào cuối' } else { 'Tạo mới' }
    }
    if ($new -eq $old) { Info "Không đổi: $prof"; continue }
    Act "$how $prof"
    if ($DryRun) { continue }
    Backup-File $prof
    New-Item -ItemType Directory -Path (Split-Path $prof) -Force | Out-Null
    [IO.File]::WriteAllText($prof, $new, $Utf8Bom)
    $errs = $null
    [void][System.Management.Automation.Language.Parser]::ParseFile($prof, [ref]$null, [ref]$errs)
    if ($errs.Count -gt 0) {
        if ($old.Length -gt 0) { [IO.File]::WriteAllText($prof, $old, $Utf8Bom) } else { Remove-Item $prof }
        throw "Profile lỗi cú pháp sau khi sửa, đã khôi phục: $prof — $($errs[0].Message)"
    }
    $Changed.Add($prof)
}

# ---------- 3. Wrapper ----------
Section 'Wrapper chọn tài khoản theo thư mục'
$csSrc = Join-Path $SkillDir 'claude-account-wrapper.cs'
if (-not (Test-Path $csSrc)) { throw "Thiếu mã nguồn wrapper: $csSrc" }
Act "Biên dịch wrapper vào $WrapExe"
if (-not $DryRun) {
    New-Item -ItemType Directory -Path $WrapDir -Force | Out-Null
    $csDst = Join-Path $WrapDir 'claude-account-wrapper.cs'
    Copy-Item -LiteralPath $csSrc -Destination $csDst -Force
    $tmp = Join-Path $WrapDir "build-$Stamp.exe"
    & $csc /nologo /optimize "/out:$tmp" $csDst | Out-Host
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $tmp)) { throw 'Biên dịch wrapper thất bại.' }
    # Bản cũ có thể đang chạy (IDE đang mở): Windows cho đổi tên file đang chạy, không cho xóa.
    Get-ChildItem $WrapDir -Filter 'claude-account-wrapper.old-*.exe' -ErrorAction SilentlyContinue | ForEach-Object { try { Remove-Item $_.FullName -Force } catch { } }
    if (Test-Path $WrapExe) {
        try { Remove-Item $WrapExe -Force } catch { Rename-Item $WrapExe "claude-account-wrapper.old-$Stamp.exe" }
    }
    Move-Item $tmp $WrapExe
    $Changed.Add($WrapExe)
}

# ---------- 4. Danh sách gán thư mục -> tài khoản (gộp) ----------
Section 'Danh sách gán thư mục (accounts.txt)'
$map = New-Object System.Collections.Specialized.OrderedDictionary([StringComparer]::OrdinalIgnoreCase)
if (Test-Path $MapFile) {
    foreach ($raw in [IO.File]::ReadAllLines($MapFile)) {
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith('#')) { continue }
        $eq = $line.IndexOf('=')
        if ($eq -le 0) { continue }
        $v = $line.Substring($eq + 1).Trim()
        if ($v -ieq 'default') { $v = 'A' }   # định dạng cũ: "default" = tài khoản A
        $map[$line.Substring(0, $eq).Trim().TrimEnd('\', '/')] = $v
    }
}
$before = @{}
foreach ($k in $map.Keys) { $before[$k] = $map[$k] }
foreach ($p in $ListA) { $map[$p] = 'A' }
foreach ($p in $ListB) { $map[$p] = $BValue }
$map.Remove('*'); $map['*'] = $BValue   # mọi thư mục khác -> B, luôn ở cuối file
foreach ($k in $map.Keys) {
    $acc = if ($map[$k] -ieq 'A') { 'A (chính)' } elseif ($map[$k] -ieq $BValue) { 'B (phụ)' } else { $map[$k] }
    $state = if (-not $before.ContainsKey($k)) { 'mới' } elseif ($before[$k] -ne $map[$k]) { 'đổi' } else { 'giữ nguyên' }
    $name = if ($k -eq '*') { '* (mọi thư mục khác)' } else { $k }
    Info ("{0,-11} {1} -> {2}" -f "[$state]", $name, $acc)
}
$header = @(
    '# Gán thư mục dự án -> tài khoản Claude Code. Mỗi dòng: <thư mục dự án> = <A | thư mục cấu hình>'
    '# - A = tài khoản chính (~/.claude). Thư mục cấu hình khác (vd %USERPROFILE%\.claude-b) = tài khoản đó.'
    '# - Áp dụng cho cả thư mục con; nhiều dòng cùng khớp thì đường dẫn dài nhất thắng.'
    '# - Dòng "* = ..." áp dụng cho mọi thư mục không có trong danh sách.'
    '# - Sửa xong: Developer: Reload Window (hoặc đóng/mở lại khung chat Claude Code) để áp dụng.'
    ''
)
$lines = $header + @($map.Keys | ForEach-Object { "$_ = $($map[$_])" })
$newMap = ($lines -join "`r`n") + "`r`n"
$oldMap = if (Test-Path $MapFile) { [IO.File]::ReadAllText($MapFile) } else { '' }
if ($newMap -ne $oldMap) {
    Act "Ghi $MapFile"
    if (-not $DryRun) {
        Backup-File $MapFile
        New-Item -ItemType Directory -Path $WrapDir -Force | Out-Null
        [IO.File]::WriteAllText($MapFile, $newMap, $Utf8Bom)
        $Changed.Add($MapFile)
    }
} else { Info "Không đổi: $MapFile" }

# ---------- 5. Antigravity IDE settings ----------
Section 'Antigravity IDE'
$jsonVal = $WrapExe.Replace('\', '\\')
foreach ($ide in $IdeTargets) {
    $f = $ide.Settings
    $old = if (Test-Path $f) { [IO.File]::ReadAllText($f) } else { "{`r`n}`r`n" }
    $keyRe = '"' + [regex]::Escape($WrapperKey) + '"\s*:\s*"(?:[^"\\]|\\.)*"'
    $entry = '"' + $WrapperKey + '": "' + $jsonVal + '"'
    if ([regex]::IsMatch($old, $keyRe)) {
        $new = [regex]::Replace($old, $keyRe, [System.Text.RegularExpressions.MatchEvaluator] { param($m) $entry })
    } else {
        $end = $old.LastIndexOf('}')
        if ($end -lt 0) { Warn "Không đọc được cấu trúc $f — bỏ qua, hãy tự thêm $entry"; continue }
        $head = $old.Substring(0, $end).TrimEnd()
        $comma = if ($head.EndsWith('{') -or $head.EndsWith(',')) { '' } else { ',' }
        $new = $head + $comma + "`r`n  " + $entry + "`r`n" + $old.Substring($end)
    }
    if ($new -eq $old) { Info "Không đổi: $f"; continue }
    Act "Đặt $WrapperKey trong $f"
    if ($DryRun) { continue }
    Backup-File $f
    [IO.File]::WriteAllText($f, $new, $Utf8)
    if ($new -notmatch '(?m)^\s*//|/\*') {
        try { $null = $new | ConvertFrom-Json } catch {
            [IO.File]::WriteAllText($f, $old, $Utf8)
            throw "settings.json của $($ide.Name) không còn là JSON hợp lệ sau khi sửa, đã khôi phục: $f"
        }
    }
    $Changed.Add($f)
}

# ---------- 6. Chỗ ghi cứng ~/.claude (chỉ báo cáo) ----------
Section 'Chỗ ghi cứng ~/.claude trong hook / statusLine (chỉ báo cáo, không sửa)'
$homeVariants = @('~', '\$HOME', '\$env:USERPROFILE', '%USERPROFILE%', [regex]::Escape($HOME), [regex]::Escape($HOME.Replace('\', '\\')), [regex]::Escape($HOME.Replace('\', '/')))
$hardRe = '(?i)(' + ($homeVariants -join '|') + ')(\\\\|\\|/)\.claude(?![\w-])'
$hits = 0
$scan = @()
foreach ($h in $HomeA, $HomeB) {
    $s = Join-Path $h 'settings.json'
    if (Test-Path $s) { $scan += @{ File = $s; OnlyCommands = $true } }
    $hd = Join-Path $h 'hooks'
    if (Test-Path $hd) { Get-ChildItem $hd -Recurse -File | ForEach-Object { $scan += @{ File = $_.FullName; OnlyCommands = $false } } }
}
foreach ($t in $scan) {
    $n = 0
    foreach ($line in [IO.File]::ReadAllLines($t.File)) {
        $n++
        if ($t.OnlyCommands -and $line -notmatch '"command"') { continue }
        if ($line -match $hardRe) { $hits++; Info "$($t.File):$n  $($line.Trim())" }
    }
}
if ($hits -eq 0) { Info 'Không có.' } else { Info 'Đề xuất: đổi các chỗ trên thành ${CLAUDE_CONFIG_DIR:-$HOME/.claude} (bash) để mỗi tài khoản dùng đúng thư mục của mình.' }

# ---------- 7. Kiểm tra ----------
if (-not $DryRun) {
    Section 'Kiểm tra'
    $out = & powershell.exe -NoLogo -Command "if (Get-Command claude-a, claude-b -ErrorAction SilentlyContinue | Measure-Object | Where-Object Count -eq 2) { 'OK' } else { 'MISSING' }"
    if ("$out" -match 'OK') { Info 'PowerShell mới có lệnh claude-a và claude-b: OK' } else { Warn "PowerShell mới chưa thấy claude-a/claude-b: $out" }

    # Đặt sẵn một giá trị dò (chỉ trong tiến trình này) để chứng minh thư mục A thật sự gỡ được biến.
    $env:CLAUDE_CONFIG_DIR = 'PROBE'
    $checks = [ordered]@{}
    foreach ($k in $map.Keys) { if ($k -ne '*') { $checks[$k] = $map[$k] } }
    $checks[$env:WINDIR] = $map['*']   # một thư mục không có trong danh sách -> dòng "*"
    foreach ($k in $checks.Keys) {
        if (-not (Test-Path -LiteralPath $k)) { Info "Bỏ qua kiểm tra (thư mục chưa có): $k"; continue }
        Push-Location -LiteralPath $k
        try { $got = (& $WrapExe $env:ComSpec /d /c 'echo %CLAUDE_CONFIG_DIR%' | Select-Object -First 1).Trim() } finally { Pop-Location }
        $isA = $checks[$k] -ieq 'A'
        $expect = if ($isA) { '%CLAUDE_CONFIG_DIR%' } else { [Environment]::ExpandEnvironmentVariables($checks[$k]) }
        $label = if ($isA) { 'A' } else { 'B' }
        $name = if ($k -eq $env:WINDIR) { "$k (thư mục ngoài danh sách)" } else { $k }
        if ($got -ieq $expect) { Info "Wrapper tại $name -> tài khoản $label`: OK" } else { Warn "Wrapper tại $name cho '$got', mong đợi '$expect'" }
    }
    Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue
}

# ---------- Tổng kết ----------
Section 'Tổng kết'
if ($DryRun) { Info 'DryRun xong — chưa sửa gì.' }
else {
    Info 'File đã tạo/sửa:'; $Changed | ForEach-Object { Info "  $_" }
    Info 'File sao lưu:';    if ($Backups.Count) { $Backups | ForEach-Object { Info "  $_" } } else { Info '  (không có — các file trên đều mới tạo)' }
}
if ($Warnings.Count) { Info "Cảnh báo: $($Warnings.Count)"; $Warnings | ForEach-Object { Info "  - $_" } }
Write-Host ''
Write-Host $(if ($DryRun) { 'KET QUA: DRYRUN_OK' } else { 'KET QUA: XONG' })
