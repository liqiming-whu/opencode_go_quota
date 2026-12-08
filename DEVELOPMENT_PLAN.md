# 开发计划

## v0.2.0 原始目标

将已安装的 `opencode_go_usage` 重构为 `opencode_go_quota`，插件名称更新为“OpenCode Go额度提醒”，保留额度查询并新增提示词注入和阈值提醒。

## 成功标准

- 侧边栏页面使用一致的 Material Compose 风格，完整显示三种额度窗口、刷新状态和设置。
- 保留 API Key 保存、清除、实时查询和旧配置迁移。
- 支持总开关、已用百分比阈值、每 N 轮提醒、充足时也注入、最小刷新间隔和自定义提醒文案。
- SystemPromptCompose 注入三个窗口的额度快照；达到阈值后按频率加入提醒指引。
- 查询失败不阻塞对话，不泄露 API Key，不覆盖旧缓存。
- 编译、测试、打包、烧录、重启后 UI 和真实 Hook 均通过。

## v0.2.0 阶段记录

- [x] 核对已安装 v0.1.0 包结构、额度 API 和旧配置格式。
- [x] 核对 DeepSeek Balance Watch 的 Prompt Hook、阈值和提醒状态设计。
- [x] 实现共享配置、额度查询、缓存和迁移。
- [x] 重构侧边栏 UI。
- [x] 实现注入与提醒 Hook。
- [x] TypeScript、JS语法和模拟API/Hook/UI测试通过。
- [ ] ToolPkg烧录、旧包禁用和重启后实机验证。

## v0.3.3 实机验收
- 2026-12-08：用户确认 v0.3.3 实机测试通过：先打开悬浮窗，再切换仅 5 小时，百分比不再截断。
- 本版改用工具箱 / 插件详情配置入口；不注册主侧边栏。
- 验收包：`opencode-go-quota-v0.3.3.toolpkg`，SHA-256：`b8cad4a8b4befc2deef8309cada5a0178a09148de4212bc3a6ba5d3aa2af49c1`。
