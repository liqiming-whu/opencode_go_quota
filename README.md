# OpenCode Go额度提醒

Operit ToolPkg，用于查看 OpenCode Go 的5小时、周、月额度，并在系统提示词中注入额度快照或按阈值提醒。

## 功能

- Material Compose侧边栏额度面板与三窗口进度卡。
- API Key仅保存在本机，不进入源码、Git、提示词或工具返回。
- 自动迁移旧 `opencode_go_usage` 的本机API Key；旧配置保持不变以便回滚。
- 支持已用百分比阈值、每N轮提醒、额度充足时也注入、最小刷新间隔和自定义文案。
- SystemPromptCompose查询失败时静默跳过，不阻塞对话；页面刷新失败不覆盖旧数据。
- 子包工具支持查询额度、查看配置、保存/清除Key和更新提醒规则。

## 构建

```bash
tsc
```

ToolPkg根目录需要包含：

```text
manifest.json
dist/main.js
dist/packages/opencode_go_quota.js
dist/shared/config.js
dist/shared/quota.js
dist/shared/injection.js
dist/ui/opencode_go_quota/index.ui.js
```

## 配置迁移

新配置路径：

```text
/sdcard/Download/Operit/plugins/opencode_go_quota/config.json
```

若新配置不存在，插件首次读取时会从以下旧路径读取API Key并写入新配置：

```text
/sdcard/Download/Operit/plugins/opencode_go_usage/config.json
```

旧配置和旧ToolPkg不会被自动删除。