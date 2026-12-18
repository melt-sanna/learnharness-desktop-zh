# 许可与来源

修改日期为 2026-12-18。这是独立维护的非官方版本。上游作者与各插件作者未为本发行包背书。

## LearnHarness

[原项目](https://github.com/amosblomqvist/learnharness) 采用 [GNU Affero General Public License v3.0](LICENSE)。本项目的 LearnHarness 修改沿用 AGPL-3.0-only，不改变独立第三方组件各自的许可。上游固定版本为 [v0.8.0 的提交](https://github.com/amosblomqvist/learnharness/tree/0aecb368fd47d4ad679949664c581cff74f9cce2)。

发行物修改了桌面入口、课堂界面、部分核心插件、本地课务服务、配对网页和同步逻辑。应用内保留许可与声明。完整对应源码提供在同版 `LearnHarness-Community-0.8.0-source.zip`，Windows 包也内嵌同一份源码。网页连接页和设置页提供同源下载。再次分发或修改后提供网络服务时请保留适用的声明、修改说明与对应源代码，参阅[许可证原文](https://spdx.org/licenses/AGPL-3.0-only.html)。构建输入与重建方式见 [BUILD.md](BUILD.md)。

## Windows 发行文件

| 组件 | 位置与说明 |
|---|---|
| Electron、Chromium 与随附库 | Windows 包根目录保留 `LICENSE.electron.txt`、`LICENSES.chromium.html`，其他声明随应用资源和对应的第三方库保留。 |
| 官方核心插件 | `resources/server/standalone/core-plugins` 中各组件的 LICENSE 和相关 notices。图形库和字体的来源见 `rich-code-blocks/THIRD-PARTY.md`、`licenses` 及字体所在目录。 |
| 配对网页 | [前端许可汇总](web/THIRD-PARTY.txt)、[适配器许可汇总](core/THIRD-PARTY.txt)。包含网页、代码编辑、数学排版、图形处理、字体等构建时实际采用的组件。网页另保留原始 `assets/LICENSE.txt`。 |
| 二维码 | [二维码说明](phone/desktop/qr/NOTICE)。Kazuhiko Arase 的生成器来自 qrcode-terminal 0.12.0，随附 [MIT](phone/desktop/qr/LICENSE-MIT) 和该 npm 包的 [Apache 2.0](phone/desktop/qr/LICENSE-npm) 文本。 |
| 浏览器推送 | [web-push 3.6.7](https://github.com/web-push-libs/web-push/tree/v3.6.7) 及其运行依赖按[锁文件](phone/gateway/package-lock.json)安装。Windows 包内保留原始 npm 代码和许可。http_ece 1.2.0 另附 [MIT 原文](phone/gateway/LICENSE.http_ece.txt)，来源为[对应提交](https://github.com/web-push-libs/encrypted-content-encoding/blob/0562510a30819f52424724a6fd5504becacd98a1/LICENSE)。 |
| 简体中文包 | [jieye666，1.3.0](https://github.com/jieye666/learnharness-zh-cn/releases/tag/v1.3.0)，附[原始 MIT 声明](language/LICENSE.zh-cn-language-pack.txt)。原始 ZIP 仅置于可选目录，不随主程序自动安装或启用。 |
| 其他社区插件 | [来源、版本与许可](plugins/README.md)。不随安装目录预装。桌面源码中可选的历史适配脚本需要另外取得符合条件的输入。 |

[7zip-bin](https://www.npmjs.com/package/7zip-bin/v/5.2.0) 仅用作构建机上的解压工具。Tailscale 属于独立安装的外部服务。此项目不打包这两项工具。
