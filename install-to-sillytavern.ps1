param(
  [Parameter(Mandatory = $true)]
  [string]$SillyTavernPath
)

$ErrorActionPreference = 'Stop'
$pluginRoot = $PSScriptRoot
$thirdParty = Join-Path $SillyTavernPath 'public\scripts\extensions\third-party'
if (-not (Test-Path -LiteralPath (Join-Path $SillyTavernPath 'server.js'))) {
  throw "没有在 $SillyTavernPath 找到 server.js，请给 SillyTavern 根目录。"
}
if (-not (Test-Path -LiteralPath $thirdParty)) {
  throw "没有找到 $thirdParty，请确认这是 SillyTavern 的安装目录。"
}
$target = Join-Path $thirdParty 'witch-paintbox-local'
if (Test-Path -LiteralPath $target) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $backup = Join-Path $thirdParty "witch-paintbox-local.bak-$stamp"
  Move-Item -LiteralPath $target -Destination $backup
  Write-Host "旧版已备份到: $backup"
}
if (-not (Test-Path -LiteralPath (Join-Path $pluginRoot 'manifest.json'))) {
  throw "当前脚本不在插件根目录里，找不到 manifest.json。请先解压，然后在插件文件夹里运行本脚本。"
}
New-Item -ItemType Directory -Force -Path $target | Out-Null
foreach ($item in @('manifest.json', 'style.css', 'package.json', 'README.local.md', 'README.md', 'INSTALL-OFFLINE.md', 'install-to-sillytavern.ps1', 'tsconfig.json', 'dist', 'pet', 'private', 'src', 'scripts', 'docs')) {
  $from = Join-Path $pluginRoot $item
  if (Test-Path -LiteralPath $from) {
    Copy-Item -LiteralPath $from -Destination $target -Recurse -Force
  }
}
Write-Host "插件已安装到: $target"
Write-Host '请刷新 SillyTavern 页面（如果之前开着酒馆，刷新即可；不需要重启服务）。'
if (Test-Path -LiteralPath (Join-Path $target 'private\seed-archive.json')) {
  Write-Host '检测到私人配置种子：首次打开酒馆时会自动导入到当前浏览器，无需手动填密钥。'
} else {
  Write-Host '这个包不含私人配置种子：打开画匣后需要自己填写密钥/地址，或导入你的配置 JSON。'
}
