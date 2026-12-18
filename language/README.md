# 为 LearnHarness-Phone 添加简体中文

这是 jieye666 维护的[简体中文语言包 1.3.0](https://github.com/jieye666/learnharness-zh-cn/releases/tag/v1.3.0)，来自独立社区。核查时，LearnHarness 的[社区目录](https://learnharness.ai/community-plugins.json)未列出此包。0.8.0 支持手动放入预构建插件，然后在设置中发现并启用。

插件通过前端词典替换桌面界面的文字、提示和部分动态内容，不改变模型的回答语言。部分新界面可能仍显示英文。插件没有后端入口，但前端代码能接触当前窗口内容。仅在信任作者及来源时启用。手机网页有自己的界面，本包不负责手机翻译。

## 1. 准备原包和专用档案

使用随发行版提供的原始 ZIP，或从作者的[发布页下载 ZIP](https://github.com/jieye666/learnharness-zh-cn/releases/download/v1.3.0/zh-cn-language-pack-1.3.0.zip)。无需运行仓库中的安装脚本。首次正常打开 Windows 版 LearnHarness-Phone 后完全退出。使用自己的新档案，确保没有其他程序同步或改动该目录。

按 Win+R，输入下方路径并确认其中已有 data 文件夹。如果目录不存在，请先核对使用的桌面版本，勿自行新建同名档案，也不要选择原版 LearnHarness 档案。

~~~text
%APPDATA%\LearnHarness-Phone
~~~

## 2. 二选一导入

**手动导入，无需 Python。** 在 ZIP 所在目录打开 PowerShell，核对 SHA-256 与文末一致。若插件目录已存在，停止操作，不要合并或覆盖。只在上述独立档案内创建以下目录，将 ZIP 根部的两个文件直接放入 dist。缺失的 plugins 文件夹可以创建。不要通过快捷方式或目录联接操作。

~~~powershell
Get-FileHash .\zh-cn-language-pack-1.3.0.zip -Algorithm SHA256
~~~

~~~text
LearnHarness-Phone
└─ data
   └─ plugins
      └─ zh-cn-language-pack
         └─ dist
            ├─ manifest.json
            └─ main.js
~~~

**可选离线脚本，需要 Windows 和 Python 3.13 以上版本。** 将脚本和原 ZIP 放在同一目录，用普通用户在该目录打开 PowerShell。第一条 Python 命令只校验。确认输出 Verified 后，如需导入，再运行最后一条命令。提示时粘贴手选档案的绝对路径，末尾应是 LearnHarness-Phone，不带引号。

~~~powershell
$zip = Join-Path $PWD 'zh-cn-language-pack-1.3.0.zip'
py -3 -IB .\import_zh.py $zip --check
py -3 -IB .\import_zh.py $zip --import-into (Read-Host '独立档案完整路径')
~~~

脚本只接受本地固定磁盘上已存在的档案和 data 目录。它核验原包和两个文件，拒绝已存在的插件目录、上级路径跳转和重解析点。它不会联网、安装依赖、启动应用、修改插件状态或更改信任设置。脚本按路径和目录结构检查，无法判断档案归属，请核对选择。

## 3. 在应用中启用或停用

1. 打开 LearnHarness-Phone，进入 **Settings → Community plugins**。如果显示 **Exit restricted mode**，先阅读提示。退出限制模式会同时恢复以前启用的其他社区插件。如果档案来源不明或有不信任的插件，请保持限制模式。
2. 决定允许社区插件运行后，点击 **Exit restricted mode**。若已显示 **Turn on restricted mode**，当前已允许社区插件，无需点击。
3. 在 **Installed plugins** 旁点击 **Refresh plugins**，找到“简体中文语言包”并单独打开开关。新档案默认停用。若没有出现，使用 **Open plugins folder** 核对实际目录，检查 dist 下是否多嵌套了一层文件夹。
4. 恢复英文时先关闭该插件的开关，必要时完全退出并重新打开桌面。**Turn on restricted mode** 会暂停所有社区插件并保留选择。手动放入的插件不能通过目录卸载。要移除它，请先单独停用并退出桌面，将该插件的 dist 目录移到档案外保留备份。

## 原包摘要与署名

[来源提交](https://github.com/jieye666/learnharness-zh-cn/tree/d9b7418b011c924b1658ea8c6064db9a239b22a8) · [标签许可](https://github.com/jieye666/learnharness-zh-cn/blob/v1.3.0/LICENSE) · [随附 MIT 全文](LICENSE.zh-cn-language-pack.txt)

插件清单署名 LearnHarness 中文社区。Copyright (c) 2026 jieye666。分发原包时请一并保留版权和许可全文。以下为 SHA-256。

~~~text
1f5a057f4e62da628b4e98bb1daad0a7b40041b926a07305cdf95646168b0973  zh-cn-language-pack-1.3.0.zip
33df54cc0999a37d35dd374f4e1098b6d404baa6f642cc14ffe0515493677b06  manifest.json
5acec378fe2e108a62016c5a9df0622f7ca6973c54e53380cdd8e2fcdb9664c0  main.js
23cf1ac19487ae803227bf3090c760a80561c73d9dcb7c05cdd950c2af572d0a  LICENSE.zh-cn-language-pack.txt
~~~
