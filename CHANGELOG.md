# Changelog

## 0.2.0 - 2026-08-18

- 项目和ToolPkg ID更新为`opencode_go_quota`，插件名称更新为“OpenCode Go额度提醒”。
- 重构Material Compose侧边栏额度面板。
- 新增SystemPromptCompose额度快照注入。
- 新增已用百分比阈值、每N轮提醒、常态注入、刷新间隔和自定义提醒文案。
- 支持从旧`opencode_go_usage`配置迁移API Key，并保留旧配置用于回滚。
- 增加全局串行工具调用、额度缓存、原子配置写入和失败静默降级。