# OpenCode Go额度提醒

Operit ToolPkg，用于查看 OpenCode Go 的5小时、周、月额度，并在系统提示词中注入额度快照或按阈值提醒。

## 入口
启用插件后，在 **工具箱 → OpenCode Go 额度与设置**，或在 **插件详情 → 插件配置 → OpenCode Go 额度与设置** 打开同一面板。两个入口均可刷新用量、管理 API Key、编辑提醒和设置悬浮窗；不注册主侧边栏入口。

## 功能

- 额度面板：三行显示已用比例、限额状态与本地重置时间；提醒与 Key 设置可折叠。
- API Key仅保存在本机，不进入源码、Git、提示词或工具返回。
- 自动迁移旧 `opencode_go_usage` 的本机API Key；旧配置保持不变以便回滚。
- 支持已用百分比阈值、每N轮提醒、额度充足时也注入、最小刷新间隔和自定义文案。
- SystemPromptCompose查询失败时静默跳过，不阻塞对话；页面刷新失败不覆盖旧数据。
- 子包工具支持查询额度、查看配置、保存/清除Key和更新提醒规则。

## 悬浮窗（ToolPkg API 1.1.0）
在面板点「打开悬浮窗」。若进入系统授权页，授权并返回后再点一次。透明悬浮窗只显示已用百分比。默认显示三项（216 × 30 dp），开启「悬浮窗只显示 5 小时」后缩到 88 × 30 dp。开关自动保存，已打开的悬浮窗会在原位置切换文字与宽度，不用关掉重开；不影响额度面板或额度提醒。点数字刷新、拖动移位、长按关闭；`!` 表示该窗口已用尽，`·旧` 表示刷新失败后保留的上次读数。重复打开复用已有窗口。首次读取使用与额度面板相同的缓存策略，不常驻轮询，不显示 API Key。

## 用量接口
`GET https://opencode.ai/inference/go/v1/usage`。三个窗口分别接受 `ok` 和 `rate-limited`；百分比是已用比例，重置时间取服务端值。API Key 需要有查询用量权限。接口未返回金额，不按固定美元上限反推费用。

## 构建

```bash
tsc
node --test tests/*.test.cjs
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
dist/ui/quota-view.js
dist/ui/quota-window.js
dist/ui/quota-float.ui.js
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
