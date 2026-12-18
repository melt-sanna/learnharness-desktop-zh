# Windows 手机网页宿主补丁

2026-12-18 修改。基于 [LearnHarness v0.8.0 的 Electron 入口](https://github.com/amosblomqvist/learnharness/blob/0aecb368fd47d4ad679949664c581cff74f9cce2/electron/main.cjs)，沿用 AGPL-3.0-only，见 LICENSE。发行时保留上游声明，并随发行物提供相应版本的完整对应源代码、构建说明及所有修改。本目录只覆盖桌面壳。

## 使用

需要 Python 3.10+。测试另需 Node.js 22+。所有命令在本目录执行，参数替换为可信的只读上游输入和新的暂存输出路径。

```sh
python -B test_host.py upstream/electron/main.cjs
python -B test_host.py official/resources/app.asar
python -B patch_host.py official/resources/app.asar staged/app.asar
```

最后一条命令要求暂存目录已存在，拒绝覆盖已有文件。也可导入 `patch_host.shell(raw)`，输入和输出均为 ASAR 字节。打包方将输出置于新版程序的 `resources/app.asar`，无需另放 `phone-host.cjs`。保留新版程序的其余上游资源和单独构建的配对网页组件。

Windows x64 v0.8.0 实包复现摘要（SHA-256）

| 文件 | 摘要 |
| --- | --- |
| 原始 app.asar | `128e67d4fecc3a337eaf41deeb6280a99442f6a6131dea5777b86f4b6c0c5a1e` |
| 补丁后 app.asar | `c64a50f851e91998e5ff3f4e79b9cad812194b3ad26f6fde8bb2fc2bf0f4f52e` |

补丁只改 `electron/main.cjs`，校验包名、版本、入口、包元数据及入口文件的完整性和换行归一化后的源码摘要。重写 ASAR 偏移、入口 SHA-256 与分块摘要。它不验证整包来源或签名，必须另行核验发行输入。不同版本或已修改的入口需要重新审查。启用了可执行文件内嵌 ASAR 校验的构建需由发布方重新打包与签名。

## 桌面行为与集成约定

- 打包版 Windows 独立使用应用数据目录下的 `LearnHarness-Phone`，同时隔离 Chromium 会话和单实例锁。忽略开发服务器地址。不会导入原版配置或自动迁移旧设备。用户需要在电脑端自行配置模型。
- 保留官方独立服务器、随机回环端口和每次启动生成的进程认证。普通启动不导入配对模块，不调用网关。禁用上游桌面自动更新、手动安装更新以及远程启动公告。设置页的上游更新选项不再执行更新。桌面自身使用模型等功能仍可能联网。
- 按 Alt 显示菜单，在应用菜单选择“手机学习网页…”，或按 Ctrl+Alt+M。启动参数 `--phone-control` 也可打开面板，包括已有实例和启动尚未完成的情况。缺少组件时提示错误，电脑窗口仍可使用。
- 只有用户请求打开面板时才加载 `resources/phone-web/desktop/electron.cjs`，调用 `attach({origin, secret, child})`，复用返回对象的 `open()`。三个参数属于主进程，分别为官方回环源、进程内认证值和服务器子进程。不得传给网页或写入日志。面板负责退出与子进程终止时的清理。
- 打开面板必须保持离线。控制器不得自动恢复上线，须另行明确启用。网关、二维码、学习接口及其授权由配套组件提供。此补丁不安装云同步、设备绑定服务或网络工具。

测试用内存构造的多文件 ASAR 检查 LF、CRLF、损坏输入、版本漂移、重复打补丁和邻接文件。传入官方 ASAR 时还会核对实包中其他文件的字节和元数据。Node 测试在模拟 Electron、进程和网络模块中运行修改后的完整入口，不启动实际服务。仅使用可信上游输入。测试未覆盖真实安装、窗口渲染、手机连接和端到端认证。
