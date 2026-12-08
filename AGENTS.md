# OpenCode Go Quota 开发规则

1. 本项目是 Operit ToolPkg，以当前 Operit 官方 types、源码和示例为 API 权威。
2. 新 ToolPkg ID 固定为 `opencode_go_quota`，显示名为“OpenCode Go额度提醒”；旧 `opencode_go_usage` 仅作为迁移来源。
3. API Key 只能保存在 `/sdcard/Download/Operit/plugins/opencode_go_quota/config.json`，不得写入源码、日志、Git、提示词或工具返回；首次读取可从旧配置迁移。
4. 用量数据来自 `https://opencode.ai/inference/go/v1/usage`，三个窗口必须完整校验；失败时保留旧缓存，Prompt Hook 静默跳过。
5. SystemPromptCompose Hook 只在 `after_compose_system_prompt` 运行；提醒阈值按三个窗口最高已用百分比判断，提醒状态更新必须串行。
6. Compose render 必须纯函数；网络、文件、工具调用只放在 onLoad 或 action。所有依赖返回值的 `callTool` 进入模块共享串行队列。
7. 配置与缓存采用临时文件加移动替换；解析失败有限重试，不覆盖旧有效数据。
8. 修改后执行 TypeScript、JS 语法、模拟 API/Hook/UI 测试、归档检查、ToolPkg 烧录及重启后实机验证。
9. 旧包迁移时先安装并验证新包，再禁用旧包；未经用户明确授权不永久删除旧包或旧配置。
