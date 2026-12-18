# 按需获取 LearnHarness 社区插件

在 LearnHarness 0.8.0 的设置中打开插件浏览页，按名称和作者核对插件，查看权限与说明后再选择安装。官方浏览页从[社区目录](https://learnharness.ai/community-plugins.json)选择当前兼容的最高版本，并在安装时核对原包。安装后默认停用。请只在信任插件时允许社区插件运行并单独启用所需项目。社区插件可包含后端程序。

需要复核特定旧版时，使用下表及 [固定清单](plugins.lock.json)。此清单记录 2026-12-18 核查的版本，浏览页可能提供更新版本。例如当次目录同时提供热力图 1.3.3。清单中的前六项来自官方社区目录，最后一项来自独立社区仓库。列入目录并不代表由官方开发。

| 功能和标识 | 固定版本与仓库 | 署名 | 标签许可 |
|---|---|---|---|
| 活动热力图 activity-heatmap | [1.0.0](https://github.com/Huskhd/learnharness-activity-heatmap/releases/tag/v1.0.0) | Huskhd | [MIT](https://github.com/Huskhd/learnharness-activity-heatmap/blob/v1.0.0/LICENSE) |
| 学习路径 learning-path | [1.0.1](https://github.com/kerr-mwv/learning-path-plugin/releases/tag/v1.0.1) | kerr-mwv | [AGPL v3](https://github.com/kerr-mwv/learning-path-plugin/blob/v1.0.1/LICENSE) |
| 掌握度 learnharness-mastery | [0.5.0](https://github.com/ssyeu/Learning-Harness-Mastery-Plugin/releases/tag/v0.5.0) | ssyeu | [MIT](https://github.com/ssyeu/Learning-Harness-Mastery-Plugin/blob/v0.5.0/LICENSE) |
| 用量 usage-tracker | [0.1.0](https://github.com/Sarik200809/learnharness-usage-tracker/releases/tag/v0.1.0) | Sarik | [AGPL v3](https://github.com/Sarik200809/learnharness-usage-tracker/blob/v0.1.0/LICENSE) |
| 学习计时 study-timer | [0.1.0](https://github.com/KingXaney/learnharness-study-timer/releases/tag/v0.1.0) | KingXaney | [AGPL v3](https://github.com/KingXaney/learnharness-study-timer/blob/v0.1.0/LICENSE) |
| 背景 backdrop | [0.1.0](https://github.com/prinxipia/learnharness-backdrop/releases/tag/v0.1.0) | prinxipia | [Unlicense](https://github.com/prinxipia/learnharness-backdrop/blob/v0.1.0/LICENSE) |
| 简体中文 zh-cn-language-pack，独立来源 | [1.3.0](https://github.com/jieye666/learnharness-zh-cn/releases/tag/v1.3.0) | LearnHarness 中文社区，版权署名 jieye666 | [MIT](https://github.com/jieye666/learnharness-zh-cn/blob/v1.3.0/LICENSE) |

## 仅下载或核验原包

使用可信发布渠道提供的脚本及同目录清单。Windows 需要 Python 3 和系统 curl.exe。普通用户在空的可写工作目录运行，每次明确选择一个插件。以下第一条命令会访问 GitHub，第二条仅离线核验已有文件。可替换为表内其他标识和新的 ZIP 文件名。

~~~powershell
py -3 -IB .\plugin_zip.py activity-heatmap --download .\heatmap.zip
py -3 -IB .\plugin_zip.py activity-heatmap --check .\heatmap.zip
~~~

脚本只在指定 --download 时联网。它先核对整个 ZIP 的 SHA-256，再检查包内文件摘要以及插件标识、版本、最低应用版本和 API 版本。成功显示 Verified。已有文件不会被覆盖。若校验失败，请停止使用并重新核对来源。摘要仅证明字节一致，不能证明代码安全。工具不会解压到磁盘、安装、加载或启用插件。

官方浏览页不提供离线导入。若需要独立中文包或锁定历史版本，请先查看对应仓库的版本说明，确认支持的安装方法及目录布局。中文包的 manifest.json 和 main.js 位于 ZIP 根目录，热力图则位于 activity-heatmap/dist/。请勿将整个 ZIP 直接覆盖应用或学习目录。上游插件仅包含原作者发布的功能。
