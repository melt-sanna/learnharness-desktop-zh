# Study Timer 离线对照

脚本沿用 desk/shell.cjs 的 App Router 合成装载，适用 Windows x64 0.8.0 官方解包树。需要 Node 24、支持 ZIP 的 Windows tar、Playwright 和匹配的 Chromium Headless Shell。可通过 BSDTAR、PW_MODULE、HEADLESS_SHELL 指向已有工具。所有参数均可用相对或绝对路径。

    node timer.cjs input/resources/server/standalone study-timer.zip plugins/plugins.lock.json out

最后一项是包含 .next 的桌面增量目录。省略时只跑原版。传入时先验原版，再分别验证增量启用和禁用插件的行为。运行目录不限，Playwright 管理临时浏览器档案。需要保存合成界面时可将 LH_TIMER_SCREENSHOT 设为新的 PNG 输出路径。

只使用可信官方资源、可信增量和仓库内的锁文件。脚本先核对 ZIP 及所用文件的 SHA-256，再装载插件代码。真实客户端通过原 plugin-loader.js 获取插件前端和 CSS，原 backend.cjs 通过 activate 的 open 和 now 参数接入独立内存存储和虚构时间。使用固定的原宿主 revision。合成插件清单表示用户已授权启用或已禁用，没有操作本机插件设置。

页面请求由 Playwright 本地拦截，后端 changed 事件经合成的 plugin-message 送到客户端原 EventSource 监听器。测试覆盖两处入口、原面板、跨日、空闲、休息、5/10/25 分钟目标、暂停继续、结束、无效读取重试和禁用后的回忆。未验证 Electron 窗口、真实 HTTP 服务、授权流程、磁盘持久化或真实系统时钟。
