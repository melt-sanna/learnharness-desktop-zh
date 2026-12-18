# LearnHarness 配对网页前端

前端于 2026-12-18 修改。输出 `public/` 是配对网页的构建基线。Windows 发行版还会通过根目录的 `offer.py` 在连接和设置页面加入源码下载入口，重新生成缓存清单，在服务器上提供同版源码压缩包。在本目录执行以下命令即可复现网页文件，无需历史安装、APK、前序压缩包、浏览器或运行中的服务。

## 构建与验证

实测 Windows x64、Node.js 24.21.0、npm 11.19.0、Python 3.14。命令行须能调用 `node` 和 `python`。保留本目录的 `.gitattributes`，部分静态资源和样式保留混合换行。请使用干净输出目录，构建不会自动删除多余文件。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
```

首次安装需要 npm 注册表或已填充的缓存。缓存完整时可为第一条命令增加 `--offline`。保留平台可选包，esbuild 需要匹配的原生二进制。Python 仅用标准库。无需全局安装打包工具。

`expected.json` 记录基线全部 32 个网页文件的 SHA-256。测试同时检查遗漏与多余文件、JS 语法、图片及我的发言索引、侧聊与作答、看板筛选和未判分、闪卡缺失、四类图形的登记结果与放大、失效图形、TikZ 短文档包装和离线缓存校验。测试直接抽取产物函数，使用合成记录、元素、JSX 运行时和缓存替身。未执行真实浏览器布局、插件编译、设备连接或服务端交互。

## 修改入口与来源

基于 [LearnHarness v0.8.0](https://github.com/amosblomqvist/learnharness/tree/0aecb368fd47d4ad679949664c581cff74f9cce2) 的组件、核心工具、画板与图标。此分支改动涉及配对网页外壳、课堂与图片、统计、学习计划、图形展示和离线校验。上游许可见 `LICENSE`。下表说明各阶段保留的可修改输入。

| 模块 | 当前入口 |
|---|---|
| 课堂与导航 | `src/main.tsx`、`session.tsx`、`drawing.tsx`、`session-plan.tsx`、`features/`、`components/` 等共 84 个实际参与打包的模块。已合入课堂组件裁剪、单页路由、学习计划、资料库与窄屏适配。 |
| UI 样式与静态文件 | `styles/` 按功能拆分。core.css 保留原基础样式与插件 CSS，含编译后的工具类。KaTeX 样式与 20 个 WOFF2 从锁定的 npm 包生成。static 中含单页入口、图片逻辑、合并后的图片工作线程、清单、图标和原许可。512 图标源于上游 build/icon.png，192 是该图标的缩小版。 |
| 统计和复习 | `build.cjs` 调用 esbuild 0.28.2。`layers/review.json` 保存画板、闪卡、统计和活动等九个函数的有序局部替换，每对依次为原文与新文。`scope.py` 生成样式作用域和升级回退。 |
| 看板和图集 | `layers/board.cjs`、`phone.inc`、`phone.css` 生成看板。随后按 mobilegallery、finishmobile、mobileart、mobiletex 顺序应用各模块。gallery.js 管理图片和发言，art.js 收集 Mermaid、TikZ、ABC 和 SMILES。compat.js 含已展开的符号目录与兼容规则，short.js 补全独立 TikZ 图。 |
| 缓存 | `assemble.py` 按最终文件字节生成清单、缓存版本与 sw.js。 |

这里从合入早期变更后的源文件开始。学习路径模块保留部分紧凑 JS，基础样式没有重跑上游 Next 构建，后期变更仍依赖压缩代码锚点。源码修改可运行 `npm run edit` 和 `node test.cjs --edit`，跳过发行哈希对比。改变符号分配、组件结构或样式作用域可能使锚点失效，此时根据报错更新对应变换并审查差异。正式复现始终使用上面的严格命令。

## 运行边界与许可

宿主需提供同源 `/device.js?desk=1`、`/push-sw.js`、`/assets/lesson-blocks/main.js` 及其字体等资源和业务接口。device.js 的发行 SHA-256 固定在 assemble.py，宿主变动需同步更新。此目录仅生成前端，无法独立提供以上服务。

原项目采用 AGPL-3.0-only。修改后的前端沿用该许可，分发时保留许可、修改说明、相应源码和构建材料。原网页声明保存在 `static/assets/LICENSE.txt`。另见 `THIRD-PARTY.txt`，按实测打包输入汇总 156 个 npm 包的声明，分发时一并保留。react-remove-scroll-bar 2.3.8 在包元数据和 README 声明 MIT，包中未附独立许可文件，已注明来源并补列 MIT 条款。

依赖版本和完整性来自上游 package-lock.json 与 jsqr 1.4.0 锁记录，精简后保留上游 KaTeX override。安装地址及完整性见本目录 package-lock.json。没有随源码分发 node_modules、完整网页包或外部插件二进制。
