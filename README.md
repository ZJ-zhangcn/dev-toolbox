# Dev Toolbox

一个本地优先、高完成度的个人开发者工具箱。根地址提供控制台式工具首页，包含 JSON、SQL、XML、Hex/字符编码、网络诊断和 Cron 表达式六个工作台，所有转换都在浏览器内完成。

## 功能

- **控制台首页**：根地址不重定向；支持 `/` 聚焦搜索、中文别名检索、分类筛选、工具卡片、GitHub 仓库入口和主题切换。
- **JSON 工作台**：严格校验、格式化和压缩；保留大整数、重复键、原始指数写法与转义。
- **SQL 工作台**：支持 MySQL、PostgreSQL 和通用 SQL；格式化、压缩并保护字符串、标识符、dollar-quoted 内容、优化器提示和 MySQL 可执行注释。
- **XML 工作台**：严格校验、格式化（2/4 空格）和安全压缩；保留文本、CDATA、处理指令与 DOCTYPE，压缩时可选择移除注释。
- **Hex 与字符编码**：UTF-8、GBK、GB18030 双向转换；按字节解析、精确报错、BOM 提示和控制字符可视化。
- **网络诊断**：纯静态命令生成器，覆盖本机到目标的去程与目标到本机的回程；支持 Windows、Linux、macOS 的 Ping、TCP Ping、路由追踪和 Linux MTR，支持 IPv4/IPv6/域名与 `host:port` 自动拆分。可跳转 Zstatic CDN 三网节点目录选择测试节点，但工具本身不发起任何网络请求。
- **Cron 工作台**：解析标准 5 字段与含秒 6 字段表达式，支持别名、英文月份/星期缩写、列表、范围、步长和 `?`；提供自然语言说明、字段解释与未来执行时间预览。
- **隐私边界**：输入、输出和错误不会写入浏览器存储，也不会发送到服务器。
- **高完成度界面**：浅色/深色主题、响应式布局、CodeMirror 编辑器、中文别名搜索、`Ctrl/Cmd+Enter` 执行快捷键和完整交互状态。

## 本地开发

需要 Node.js 22 或更高版本。

```bash
npm ci
npm run dev
```

打开 `http://localhost:5173`。

## 验证

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run test:production
```

视觉基线位于 `tests/visual.spec.ts-snapshots/`，覆盖 `1440×900` 的浅色/深色桌面和 `390×844` 手机布局，包含控制台首页与各工作台，包括网络诊断工作台。

本地 Playwright 默认使用已安装的 Microsoft Edge。GitHub Actions 会安装与项目锁定的 Chromium。

## 部署到 GitHub Pages

1. 将项目推送到 GitHub 仓库的 `main` 分支。
2. 打开仓库 **Settings → Pages**，把 **Source** 设置为 **GitHub Actions**。
3. 运行或等待 `Deploy to GitHub Pages` 工作流完成。

站点默认位于 `https://<用户名>.github.io/<仓库名>/`。应用使用 Hash 路由和相对资源路径，不需要服务器重写规则。

如需自定义域名，在仓库的 Pages 设置中配置域名，并在项目根目录添加由 GitHub 提供的 `CNAME` 文件即可。

## 架构

- React、TypeScript、Vite 与 CodeMirror 6。
- SQL 格式化使用 `sql-formatter`；GBK/GB18030 编码使用 `iconv-lite` 浏览器构建；XML 解析与转换逻辑独立实现，不引入额外运行时依赖。
- JSON、SQL、XML、Hex 四个转换任务运行在独立 Web Worker 中，新任务会终止旧任务；Cron 解析与网络命令生成计算轻量，在主线程执行。
- 工具注册表采用编译期元数据和路由懒加载，不包含运行时插件或远程代码加载；根地址渲染控制台首页，`#/json`、`#/sql`、`#/xml`、`#/hex`、`#/network`、`#/cron` 可直接访问。
- 生产构建通过 CSP 禁止网络连接；字体和脚本全部随构建产物发布。

设计约束与视觉令牌记录在 [DESIGN.md](./DESIGN.md)。

## 许可证

[MIT](./LICENSE)