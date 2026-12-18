# 从干净输入构建 Windows x64 版

普通使用请直接下载 Windows ZIP。以下命令用于审查、复现和修改代码。完整流程不需要个人学习档案、管理员权限、已安装的 LearnHarness、模型账号或 Tailscale。

## 工具与输入

验证环境为 Windows x64、PowerShell 7.7.1、.NET Framework 4.x、Python 3.14、Node.js 24.21.0 和 npm 11.19.0。构建脚本使用 Python 3.13 及以上的标准库、PowerShell 7 随附的 Roslyn 及本机 .NET Framework 引用。请保留换行格式，使用不经目录联接的空工作目录和短路径。建议准备 4 GB 可用空间。需要下载时只访问自己核实过的来源。

先将 `LearnHarness-Community-0.8.0-source.zip` 完整解压，进入含本说明的根目录。在它旁边创建 `inputs` 目录。把下列文件按表中名称放入 `..\inputs`。

| 文件及来源 | SHA-256 |
|---|---|
| [LearnHarness-0.8.0-x64-setup.exe](https://github.com/amosblomqvist/learnharness/releases/download/v0.8.0/LearnHarness-0.8.0-x64-setup.exe) | `f94857389c49ec12ce06806541362419cf20bc625a71e1dd929796390a0fb9af` |
| [7zip-bin-5.2.0.tgz](https://registry.npmjs.org/7zip-bin/-/7zip-bin-5.2.0.tgz) | `04f9738ee00be8be53f5d06254a9e6e4b5117b17f8b74058477d870e62764a7d` |
| [zh-cn-language-pack-1.3.0.zip](https://github.com/jieye666/learnharness-zh-cn/releases/download/v1.3.0/zh-cn-language-pack-1.3.0.zip) | `1f5a057f4e62da628b4e98bb1daad0a7b40041b926a07305cdf95646168b0973` |

`prepare.py` 只使用归档中已校验的 Windows x64 解压工具，读取安装器内的程序文件，不执行安装器。7-Zip 可能报告 `There are data after the end of archive`，这是在读取带有外层安装器的归档。必须以脚本成功退出且通过 6,604 个文件的完整清单为准。

## 构建

在 PowerShell 一行一行运行。任何一步失败请停下检查原因。输出目录必须尚不存在。npm 只在项目内的两个依赖目录工作，使用锁文件，不执行包的安装脚本。已填充缓存时可以给两条 `npm ci` 加上 `--offline`。

```powershell
python -B source_set.py
python -B prepare.py ..\inputs\LearnHarness-0.8.0-x64-setup.exe ..\inputs\7zip-bin-5.2.0.tgz ..\inputs\official
npm ci --prefix web --ignore-scripts --no-fund --no-audit
npm ci --prefix phone/gateway --ignore-scripts --no-fund --no-audit
python -B build.py --official ..\inputs\official --language ..\inputs\zh-cn-language-pack-1.3.0.zip --output ..\out
python -B check.py ..\out
```

完整源码 ZIP 已附 `upstream`，其中的代码来自 [v0.8.0 固定提交](https://github.com/amosblomqvist/learnharness/tree/0aecb368fd47d4ad679949664c581cff74f9cce2)。若从此社区仓库的 Git 副本或 GitHub 自动生成的源码包开始，需要另外取得上游。可以按下列命令取得固定版本，并在上面的 `build.py` 命令后追加 `--upstream ..\inputs\upstream-git`。构建器只取固定提交的 Git 对象，不读取工作区中的私人文件。

```powershell
git clone --no-checkout --depth 1 --branch v0.8.0 https://github.com/amosblomqvist/learnharness.git ..\inputs\upstream-git
git -C ..\inputs\upstream-git rev-parse HEAD
```

预期提交为 `0aecb368fd47d4ad679949664c581cff74f9cce2`。上游树、安装包内容、npm 运行时依赖、桌面和服务模块、网页基线及语言包分别校验。上游的两份测试证书材料和五份包含示例密钥或个人路径的测试文件不进入发布物，精确名单见 `source_set.py`。需要运行这些上游测试时请另取上游原始提交。

## 独立复验

```powershell
$base = (Resolve-Path ..\inputs\official).Path
$standalone = Join-Path $base 'resources\server\standalone'
python -B host\test_host.py (Join-Path $base 'resources\app.asar')
python -B desk\test.py $standalone
python -B service\test_service.py $standalone
python -I -B nextcheck\run.py . $base
python -B language\import_zh.py (Resolve-Path ..\inputs\zh-cn-language-pack-1.3.0.zip).Path --check
pwsh -NoProfile -File ..\out\LearnHarness-Community-0.8.0-win-x64\Community\verify.ps1
```

最后一项是可选的解压目录核验，仅在允许本地脚本的系统使用。若系统禁止执行脚本，无需修改策略，直接用 `Get-FileHash` 核对下载的 ZIP。核验前请勿将其他文件放入程序目录。

构建本身会重跑网页及适配器测试。网关验证只在回环地址使用随机端口和临时密钥。它会检查源码下载、页面缓存、169 项绘图资源、配对、撤销与重复写入保护。`nextcheck` 在临时空档案和合成课程档案中启动隔离的 Next 服务，细节见[集成复验](nextcheck/README.md)。另有[桌面组件测试](desk/README.md)和[手机浏览器配对、撤销与下载测试](tests/browser/README.md)。

### 可选的学习计时联测

准备与 Chromium 匹配的 Playwright。按[插件说明](plugins/README.md)获取固定的 Study Timer 0.1.0 原包，放在 `..\inputs\study-timer.zip`。测试装载原版和增强版客户端，并使用临时的合成课程与内存计时记录。

```powershell
node tests\timer\ledger.cjs
node tests\timer\timer.cjs $standalone ..\inputs\study-timer.zip plugins\plugins.lock.json ..\out\desktop-delta
```

参见[计时验证](tests/timer/README.md)。测试不会为你的学习档案安装或启用插件。

## 如何判断复现成功

`..\out` 下的两个 ZIP 和 `SHA256SUMS.txt` 是发布物。其他目录、临时程序和差量文件仅用于本机构建。外部 ZIP 校验和请与已发布的同版清单核对。版本一致的工具链在本机的两次独立构建中产生了相同的压缩包。压缩库、编译器或输入字节变化都可能影响校验值。

同一份源码包会嵌入 Windows 包中的 `resources\phone-web\ui\public\source.zip`。`check.py` 核对压缩包清单、内嵌源码、必需许可及常见敏感文件和凭证特征。校验和用来判断文件是否一致，不能取代发布者身份验证或人工代码审查。

## 修改代码

| 修改内容 | 入口 |
|---|---|
| 桌面课堂、目录、日看板、绘图 | [desk](desk/README.md) 中的 `official` 适配器和分项变换 |
| 手机与平板 | [web](web/README.md) 的 React 源码及样式，`offer.py` 添加同源源码下载，并按最终字节重算缓存 |
| 桌面主进程和服务 | [host](host/README.md)、[service](service/README.md) |
| 手机控制器和配对 | `phone/desktop`、`phone/gateway`、`phone/adapter`、`phone/features` 和 [core](core/README.md) |

桌面端以已核准的上游构建为输入，复用原生组件，精准变换编译后的 Turbopack 模块。相同版本号的其他构建未必具有相同摘要、模块名和代码位置。更换基线、资源、符号或 npm 版本后请审查对应变换、更新固定摘要，并重新做交互和构建测试。维护者在独立 Git 仓库中逐项审查并暂存源文件后，才可运行 `python -B source_set.py --snapshot` 更新 `sources.sha256`。发布前应从干净检出的分支再构建一次。
