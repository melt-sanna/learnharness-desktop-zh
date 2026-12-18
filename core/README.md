# 配对网页的同步核心适配器

修改日期 2026-12-18。用于 LearnHarness v0.8.0 配对网页的课程同步。保留 `require('./core.cjs').loadCore(root)` 同步调用。运行时忽略 root，直接返回编入文件的 18 个函数和置信度常量。无需加载 Next.js 分块、安装依赖或联网。完整性检查移至构建与分发验证阶段。

## 接入与复现

发行树只需使用本目录的 `adapter/core.cjs` 替换 `resources/phone-web/adapter/core.cjs`。保留同版本其他适配器文件。发布时保留本源码目录、许可及前端的 npm 锁。文件摘要见 `release.json`。

以下命令从包含 core 和 web 两个目录的父目录执行。Node.js 24.21.0、npm 11.19.0、Windows x64 实测。首条命令复用网页的锁文件，已有依赖时可省略，缓存完整时可添加 `--offline`。

```sh
npm ci --prefix web --ignore-scripts --no-audit --no-fund
node core/build.cjs core web build/adapter
node core/test.cjs
```

构建参数依次为含 `src/core` 的源码根目录、已安装依赖的 web 目录、输出目录。脚本校验 24 个源文件和 esbuild 版本，检查产物无外部导入且 SHA-256 符合发行记录，最后写入输出目录的 `core.cjs`。修改代码后需独立核对新产物和预期值。使用不同的目录布局时按实替换参数。也可以把第一个参数换为官方 v0.8.0 源码根目录或该版本官方发行包的 standalone 目录。

无参数测试核验随附编译文件和所有导出，调用时传入不存在的根路径。要验证重建文件和目标适配器的配合，将同版 `projection.cjs` 与重建的 `core.cjs` 放到同一暂存目录，再运行以下命令。此项只加载本地纯程序函数。

```sh
node core/test.cjs build/adapter
```

## 兼容性与出处

`entry.ts` 明列所有旧键的官方函数映射。特别地，yfB 对应 pluginQuestionCallsOf，NAP 对应 pendingQuestionOf，ppT 是 CONFIDENCE_STOPS。旧安装的运行时模块校验由构建输入和产物校验替代。部署时须按项目发布清单核验实际文件。

`src/core` 取自 [LearnHarness v0.8.0](https://github.com/amosblomqvist/learnharness/tree/0aecb368fd47d4ad679949664c581cff74f9cce2/src/core)，只收录打包器实际读取的 TypeScript 模块，换行统一为 LF。与官方安装包的同名源码逐一核对。使用 web 的 esbuild 0.28.2 和锁定依赖。许可见 LICENSE 和 THIRD-PARTY.txt。此子集用于 esbuild 打包，未包含全项目类型检查所需的纯类型依赖。

合成回归取材于原适配器的 reading、history 用例。测试覆盖侧聊隐藏边界、计划节点、教学揭题、作答与图片、练习题生效和结束、插件题异常。旧版合成结果按确定性编码取 SHA-256，直接调用的作答时间固定为合成值。matrix.cjs 组合 10 种工具、6 种停止状态、4 种可见性或标注条件、2 种回执状态，共 480 例。已在同版投影上逐例对照旧实现，公开测试只保留输入生成器和期望摘要。这些断言针对指定版本，不覆盖所有可能的记录、服务端或真实设备流程。
