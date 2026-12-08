"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = Screen;
const quota_view_js_1 = require("../quota-view.js");
const quota_window_js_1 = require("../quota-window.js");
function toggle(ctx, title, subtitle, checked, change, active = true) {
    return ctx.UI.Surface({ fillMaxWidth: true }, [ctx.UI.Row({ fillMaxWidth: true, padding: 4, verticalAlignment: "center", horizontalArrangement: "spaceBetween" }, [
            ctx.UI.Column({ weight: 1, spacing: 4 }, [
                ctx.UI.Text({ text: title, style: "bodyMedium", fontWeight: "medium" }),
                ctx.UI.Text({ text: subtitle, style: "bodySmall", color: "onSurfaceVariant" }),
            ]),
            ctx.UI.Spacer({ width: 12 }),
            ctx.UI.Switch({ enabled: active, checked, onCheckedChange: change }),
        ])]);
}
function field(ctx, label, description, value, change, password = false, singleLine = true) {
    return ctx.UI.Surface({ fillMaxWidth: true }, [ctx.UI.Column({ fillMaxWidth: true, padding: 4, spacing: 2 }, [
            ctx.UI.TextField({ label, value, onValueChange: change, isPassword: password, singleLine }),
            ctx.UI.Text({ text: description, style: "bodySmall", color: "onSurfaceVariant" }),
        ])]);
}
// Standard settings row: the entire row toggles the section; labels follow the host theme.
function disclosure(ctx, label, open, toggleOpen) {
    return ctx.UI.Row({ fillMaxWidth: true, paddingVertical: 10, spacing: 8, verticalAlignment: "center", onClick: toggleOpen }, [
        ctx.UI.Text({ text: label, weight: 1, style: "bodyLarge" }),
        ctx.UI.Text({ text: open ? "收起" : "展开", style: "labelMedium", color: "primary" }),
    ]);
}
function Screen(ctx) {
    const usage = (0, quota_view_js_1.state)(ctx, "ocgq_usage", null);
    const loading = (0, quota_view_js_1.state)(ctx, "ocgq_loading", false);
    const initialized = (0, quota_view_js_1.state)(ctx, "ocgq_initialized", false);
    const error = (0, quota_view_js_1.state)(ctx, "ocgq_error", "");
    const message = (0, quota_view_js_1.state)(ctx, "ocgq_message", "");
    const rulesOpen = (0, quota_view_js_1.state)(ctx, "ocgq_rules_open", false);
    const keyOpen = (0, quota_view_js_1.state)(ctx, "ocgq_key_open", false);
    const rollingOnly = (0, quota_view_js_1.state)(ctx, "ocgq_float_rolling_only", false);
    const modeReady = (0, quota_view_js_1.state)(ctx, "ocgq_float_ready", false);
    const modeSaving = (0, quota_view_js_1.state)(ctx, "ocgq_float_saving", false);
    const configured = (0, quota_view_js_1.state)(ctx, "ocgq_configured", false);
    const maskedKey = (0, quota_view_js_1.state)(ctx, "ocgq_masked", "");
    const apiKey = (0, quota_view_js_1.state)(ctx, "ocgq_key", "");
    const enabled = (0, quota_view_js_1.state)(ctx, "ocgq_enabled", false);
    const threshold = (0, quota_view_js_1.state)(ctx, "ocgq_threshold", "80");
    const frequency = (0, quota_view_js_1.state)(ctx, "ocgq_frequency", "3");
    const alwaysInject = (0, quota_view_js_1.state)(ctx, "ocgq_always", false);
    const interval = (0, quota_view_js_1.state)(ctx, "ocgq_interval", "5");
    const customText = (0, quota_view_js_1.state)(ctx, "ocgq_custom", "");
    const syncConfig = (result) => {
        configured.set(Boolean(result?.configured));
        maskedKey.set(String(result?.key_masked || ""));
        const s = result?.settings || {};
        rollingOnly.set(s.floating_rolling_only === true);
        modeReady.set(true);
        enabled.set(Boolean(s.enabled));
        threshold.set(String(s.usage_threshold_percent ?? 80));
        frequency.set(String(s.remind_every_n_turns ?? 3));
        alwaysInject.set(Boolean(s.always_inject_usage));
        interval.set(String(s.min_check_interval_minutes ?? 5));
        customText.set(String(s.custom_reminder_text || ""));
    };
    const refresh = async (force = true) => {
        loading.set(true);
        error.set("");
        message.set("");
        try {
            usage.set(await (0, quota_view_js_1.readSnapshot)(ctx, force));
        }
        catch (e) {
            error.set(`额度查询失败: ${String(e?.message || e)}`);
        }
        finally {
            loading.set(false);
        }
    };
    const load = async () => {
        loading.set(true);
        error.set("");
        try {
            const result = await (0, quota_view_js_1.callTool)(ctx, "get_config", {});
            if (!result?.success)
                throw new Error(result?.error || "读取配置失败");
            syncConfig(result);
            if (result.configured)
                await refresh(false);
            else {
                keyOpen.set(true);
                message.set("请先保存 OpenCode Go API Key。");
            }
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
        finally {
            loading.set(false);
        }
    };
    const saveKey = async () => {
        if (!apiKey.value.trim()) {
            error.set("请输入API Key");
            return;
        }
        loading.set(true);
        error.set("");
        try {
            const result = await (0, quota_view_js_1.callTool)(ctx, "save_api_key", { api_key: apiKey.value.trim() });
            if (!result?.success)
                throw new Error(result?.error || "保存失败");
            apiKey.set("");
            configured.set(true);
            maskedKey.set(String(result.key_masked || ""));
            message.set("API Key已保存到本机");
            await refresh(true);
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
        finally {
            loading.set(false);
        }
    };
    const clearKey = async () => {
        loading.set(true);
        error.set("");
        try {
            const result = await (0, quota_view_js_1.callTool)(ctx, "clear_api_key", {});
            if (!result?.success)
                throw new Error(result?.error || "清除失败");
            configured.set(false);
            maskedKey.set("");
            usage.set(null);
            message.set("新插件配置中的API Key已清除");
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
        finally {
            loading.set(false);
        }
    };
    const saveRules = async () => {
        const t = Number(threshold.value), f = Number(frequency.value), i = Number(interval.value);
        if (!Number.isFinite(t) || t < 0 || t > 100) {
            error.set("提醒阈值必须为0-100");
            return;
        }
        if (!Number.isFinite(f) || f < 1) {
            error.set("提醒频率必须至少为1轮");
            return;
        }
        if (!Number.isFinite(i) || i < 0) {
            error.set("刷新间隔不能为负数");
            return;
        }
        loading.set(true);
        error.set("");
        try {
            const result = await (0, quota_view_js_1.callTool)(ctx, "save_settings", {
                enabled: enabled.value,
                usage_threshold_percent: t,
                remind_every_n_turns: Math.floor(f),
                always_inject_usage: alwaysInject.value,
                min_check_interval_minutes: i,
                custom_reminder_text: customText.value,
            });
            if (!result?.success)
                throw new Error(result?.error || "保存失败");
            message.set("额度注入与提醒规则已保存");
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
        finally {
            loading.set(false);
        }
    };
    const changeMode = async (next) => {
        if (!modeReady.value || modeSaving.value)
            return;
        modeSaving.set(true);
        error.set("");
        message.set("");
        try {
            const saved = await (0, quota_view_js_1.callTool)(ctx, "set_float_mode", { rolling_only: next });
            if (!saved?.success || saved.floating_rolling_only !== next)
                throw new Error(saved?.error || "悬浮窗设置保存失败");
            rollingOnly.set(next);
            try {
                await (0, quota_window_js_1.syncOpenFloat)(next);
            }
            catch {
                error.set("显示设置已保存；若悬浮窗未切换，请关闭后重新打开。");
            }
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
        finally {
            modeSaving.set(false);
        }
    };
    const openWindow = async () => {
        error.set("");
        try {
            message.set(await (0, quota_window_js_1.openQuotaWindow)(rollingOnly.value));
        }
        catch (e) {
            error.set(String(e?.message || e));
        }
    };
    const children = [
        (0, quota_view_js_1.quotaPanel)(ctx, usage.value, loading.value),
        ctx.UI.Row({ fillMaxWidth: true, spacing: 6 }, [
            ctx.UI.Button({ text: "刷新额度", weight: 1, enabled: !loading.value && configured.value, onClick: () => refresh(true) }),
            ctx.UI.Button({ text: "打开悬浮窗", weight: 1, enabled: modeReady.value && !modeSaving.value, onClick: openWindow }),
        ]),
    ];
    children.push(ctx.UI.HorizontalDivider({ fillMaxWidth: true }));
    children.push(ctx.UI.Text({ text: "设置", style: "titleMedium" }));
    children.push(toggle(ctx, "悬浮窗只显示 5 小时", "关闭时显示 5 小时、周、月。点数字刷新，拖动移位，长按关闭。", rollingOnly.value, changeMode, modeReady.value && !modeSaving.value));
    if (error.value || message.value)
        children.push(ctx.UI.Text({ text: error.value || message.value, style: "bodySmall", color: error.value ? "error" : "onSurfaceVariant" }));
    children.push(disclosure(ctx, "提醒设置", rulesOpen.value, () => rulesOpen.set(!rulesOpen.value)));
    if (rulesOpen.value) {
        children.push(toggle(ctx, "启用额度注入与提醒", "在系统提示词组装后读取额度；关闭时不会查询或注入", enabled.value, enabled.set));
        children.push(toggle(ctx, "额度充足时也注入", "让角色始终知道三个窗口的额度状态", alwaysInject.value, alwaysInject.set));
        children.push(field(ctx, "已用额度提醒阈值（%）", "三个窗口中任一达到该比例即进入提醒计数，允许0-100。", threshold.value, threshold.set));
        children.push(field(ctx, "提醒频率（每N轮）", "达到阈值后每N轮加入一次提醒指引。", frequency.value, frequency.set));
        children.push(field(ctx, "最小刷新间隔（分钟）", "避免每轮请求接口；0表示每次实时查询。", interval.value, interval.set));
        children.push(field(ctx, "自定义提醒文案（可选）", "支持 {window} {usage} {remaining} {threshold}；留空使用默认文案。", customText.value, customText.set, false, false));
        children.push(ctx.UI.Button({ text: "保存注入与提醒规则", enabled: !loading.value, fillMaxWidth: true, onClick: saveRules }));
    }
    children.push(disclosure(ctx, `API Key · ${configured.value ? "已配置" : "未配置"}`, keyOpen.value, () => keyOpen.set(!keyOpen.value)));
    if (keyOpen.value) {
        children.push(field(ctx, "OpenCode Go API Key", "此 API Key 需要有查询用量权限。Key 仅保存在本机。", apiKey.value, apiKey.set, true));
        children.push(ctx.UI.Row({ fillMaxWidth: true, spacing: 10 }, [
            ctx.UI.Button({ text: configured.value ? "更新 Key" : "保存 Key", enabled: !loading.value, weight: 1, onClick: saveKey }),
            ctx.UI.Button({ text: "清除 Key", enabled: configured.value && !loading.value, weight: 1, onClick: clearKey }),
        ]));
        children.push(ctx.UI.Text({ text: configured.value ? `当前Key: ${maskedKey.value}` : "当前未配置Key", style: "bodySmall", color: configured.value ? "primary" : "error" }));
    }
    return ctx.UI.LazyColumn({
        fillMaxSize: true,
        padding: 16,
        spacing: 8,
        onLoad: async () => {
            if (!initialized.value) {
                initialized.set(true);
                await load();
            }
        },
    }, children);
}
