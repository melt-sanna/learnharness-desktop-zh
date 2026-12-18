# LearnHarness 课堂增强版 0.8.0 · 社区版 1

Windows x64 便携版和手机、平板配对网页。基于 [LearnHarness v0.8.0](https://github.com/amosblomqvist/learnharness/releases/tag/v0.8.0) 独立维护，非官方发行。

## 下载与启动

| 文件 | 用途 |
| --- | --- |
| `LearnHarness-Community-0.8.0-win-x64.zip` | Windows 程序、配对网页、说明、可选中文包及同版完整源码 |
| `LearnHarness-Community-0.8.0-source.zip` | 社区源码、对应上游源码、构建与验证工具 |
| `SHA256SUMS.txt` | 两个 ZIP 的 SHA-256 校验值 |

下载 Windows ZIP 和校验清单，用 PowerShell 的 `Get-FileHash` 核对 SHA-256。先完整解压到新的本地短路径，再打开 `LearnHarness.exe`。社区修改包未另加发布者签名。若电脑已有 `%APPDATA%\LearnHarness-Phone` 档案，请先退出应用并备份。请保留旧程序和旧档案备份，方便回退。

首次运行需要自行配置模型。要用图形、画板或闪卡，请在设置中启用对应的内置插件。桌面部分控件保留英文，可选的简体中文包位于 `Community\language`，需自行选择是否安装和启用。

## 课堂里可以这样用

- 将示意图固定在右侧，继续读推导。打开「图片与发言」搜索自己的提问和已交答案，跳到原处后用「返回刚才」接着读。
- 「今日看板」按日期回到学过的课，区分当天复习的卡片数和复习次数。「快找课程」支持 Ctrl + Shift + K，计划图可定位当前步骤。
- 安装并启用支持的 Study Timer 0.1.0 后，侧栏和课堂顶栏打开同一组专注控件。5、10、25 分钟目标取自学习计时器。暂停、休息和空闲按插件结算，日历按天显示实际记录。未启用时也可做主动回忆。
- 改善中文组字、重复按键与回执不明时的交卷处理。图形可以放大和重试，TikZ 增加常用符号兼容。画板清空可撤销，闪卡可在本轮结束后加练。

## 手机入口默认关闭

按 Ctrl + Alt + M 可查看手机面板。远程使用需要 Windows 端的 Tailscale 和可用的 Funnel。**确认开启后会提供互联网可达的 HTTPS 网址**，连接页、静态资源和源码可公开访问。请核对设备和两端数字再批准配对。获准设备可以访问允许范围内的课程并使用电脑上配置的模型。请及时撤销不再使用的设备。

## 版本范围与验证

- 此版本独立于安卓应用，使用单独的 Windows 档案，不自动迁移普通版的课程、账号或配对。上游自动更新已关闭。
- 桌面增强适配于固定的 0.8.0 Windows x64 构建。旧版扩展中的单词批测、定制学习路径、全局快捷操作和第三方热力图周比较未整套移植。社区插件不预装，不自动改变信任设置。
- 以合成数据验证了桌面组件、计时插件、隔离的 Next 服务、网页配对与撤销、源码下载及包内文件。尚未在新电脑上验证 Electron 首次启动、真实模型、实体手机或公网隧道。
- [使用说明](https://github.com/melt-sanna/learnharness-desktop-zh/blob/v0.8.0-community.1/README.md) · [构建与复验](https://github.com/melt-sanna/learnharness-desktop-zh/blob/v0.8.0-community.1/BUILD.md) · [许可和来源](https://github.com/melt-sanna/learnharness-desktop-zh/blob/v0.8.0-community.1/THIRD-PARTY.md)

2026-12-18 修改。LearnHarness 改动按 AGPL-3.0-only 发布。复建请下载上表的完整源码 ZIP，GitHub 自动生成的代码归档另需取得指定上游提交。
