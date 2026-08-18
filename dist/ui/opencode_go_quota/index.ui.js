"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = Screen;
const TOOL_PACKAGE = "opencode_go_quota_tools";
const WINDOWS = [
    { key: "rolling", name: "5小时滚动", limit: 12 },
    { key: "weekly", name: "本周", limit: 30 },
    { key: "monthly", name: "本月", limit: 60 },
];
let toolQueue = Promise.resolve();
function state(ctx, key, initial) {
    const pair = ctx.useState(key, initial);
    return { value: pair[0], set: pair[1] };
}
function parseResult(value) {
    if (typeof value !== "string")
        return value || {};
    try {
        return JSON.parse(value);
    }
    catch {
        return { success: false, error: value };
    }
}
async function callTool(ctx, name, params = {}) {
    let release;
    const previous = toolQueue;
    toolQueue = new Promise(resolve => { release = resolve; });
    await previous;
    try {
        if (ctx.isPackageImported && !(await ctx.isPackageImported(TOOL_PACKAGE)) && ctx.importPackage) {
            await ctx.importPackage(TOOL_PACKAGE);
        }
        if (ctx.usePackage)
            await ctx.usePackage(TOOL_PACKAGE);
        let resolved = `${TOOL_PACKAGE}:${name}`;
        if (ctx.resolveToolName) {
            try {
                const value = await ctx.resolveToolName({ packageName: TOOL_PACKAGE, toolName: name, preferImported: true });
                if (String(value || "").trim())
                    resolved = String(value).trim();
            }
            catch { }
        }
        return parseResult(await ctx.callTool(resolved, params));
    }
    finally {
        release();
    }
}
function pct(value) {
    const n = Number(value);
    return Number.isFinite(n) ? `${Math.round(n * 10) / 10}%` : "--";
}
function money(value) { return `$${value.toFixed(2)}`; }
function countdown(iso) {
    const diff = Date.parse(String(iso || "")) - Date.now();
    if (!Number.isFinite(diff))
        return "未知";
    if (diff <= 0)
        return "即将重置";
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    if (days)
        return `${days}天${hours % 24}小时`;
    if (hours)
        return `${hours}小时${minutes % 60}分`;
    return `${minutes}分钟`;
}
function localTime(iso) {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime()))
        return "--";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function levelColor(value) {
    const n = Number(value);
    return n >= 90 ? "#BA1A1A" : n >= 70 ? "#9A6700" : "#1B7F4B";
}
const surface = { fillMaxWidth: true, shape: { cornerRadius: 12 }, containerColor: "surfaceVariant", alpha: 0.45 };
function section(ctx, icon, text) {
    return ctx.UI.Row({ verticalAlignment: "center" }, [
        ctx.UI.Icon({ name: icon, tint: "primary", size: 20 }),
        ctx.UI.Spacer({ width: 8 }),
        ctx.UI.Text({ text, style: "titleMedium", fontWeight: "bold", color: "primary" }),
    ]);
}
function toggle(ctx, title, subtitle, checked, change) {
    return ctx.UI.Surface(surface, [ctx.UI.Row({ fillMaxWidth: true, padding: 14, verticalAlignment: "center", horizontalArrangement: "spaceBetween" }, [
            ctx.UI.Column({ weight: 1, spacing: 4 }, [
                ctx.UI.Text({ text: title, style: "bodyMedium", fontWeight: "medium" }),
                ctx.UI.Text({ text: subtitle, style: "bodySmall", color: "onSurfaceVariant" }),
            ]),
            ctx.UI.Spacer({ width: 12 }),
            ctx.UI.Switch({ checked, onCheckedChange: change }),
        ])]);
}
function field(ctx, label, description, value, change, password = false, singleLine = true) {
    return ctx.UI.Surface(surface, [ctx.UI.Column({ fillMaxWidth: true, padding: 14, spacing: 7 }, [
            ctx.UI.TextField({ label, value, onValueChange: change, isPassword: password, singleLine }),
            ctx.UI.Text({ text: description, style: "bodySmall", color: "onSurfaceVariant" }),
        ])]);
}
function Screen(ctx) {
    const usage = state(ctx, "ocgq_usage", null);
    const loading = state(ctx, "ocgq_loading", false);
    const initialized = state(ctx, "ocgq_initialized", false);
    const error = state(ctx, "ocgq_error", "");
    const message = state(ctx, "ocgq_message", "");
    const configured = state(ctx, "ocgq_configured", false);
    const maskedKey = state(ctx, "ocgq_masked", "");
    const apiKey = state(ctx, "ocgq_key", "");
    const enabled = state(ctx, "ocgq_enabled", false);
    const threshold = state(ctx, "ocgq_threshold", "80");
    const frequency = state(ctx, "ocgq_frequency", "3");
    const alwaysInject = state(ctx, "ocgq_always", false);
    const interval = state(ctx, "ocgq_interval", "5");
    const customText = state(ctx, "ocgq_custom", "");
    const syncConfig = (result) => {
        configured.set(Boolean(result?.configured));
        maskedKey.set(String(result?.key_masked || ""));
        const s = result?.settings || {};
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
            const result = await callTool(ctx, "query_quota", { force_refresh: force });
            if (result?.success && result.windows)
                usage.set(result);
            else
                error.set(String(result?.error || result?.message || "额度查询失败"));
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
            const result = await callTool(ctx, "get_config", {});
            if (!result?.success)
                throw new Error(result?.error || "读取配置失败");
            syncConfig(result);
            if (result.configured)
                await refresh(false);
            else
                message.set("尚未配置API Key。旧版配置存在时会自动迁移。");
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
            const result = await callTool(ctx, "save_api_key", { api_key: apiKey.value.trim() });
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
            const result = await callTool(ctx, "clear_api_key", {});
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
            const result = await callTool(ctx, "save_settings", {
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
    const data = usage.value;
    let maxPct = -1;
    let maxName = "尚无数据";
    for (const w of WINDOWS) {
        const value = Number(data?.windows?.[w.key]?.usagePercent);
        if (Number.isFinite(value) && value > maxPct) {
            maxPct = value;
            maxName = w.name;
        }
    }
    const children = [
        ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 16 }, containerColor: "primaryContainer" }, [
            ctx.UI.Column({ padding: 18, spacing: 9 }, [
                ctx.UI.Row({ fillMaxWidth: true, verticalAlignment: "center", horizontalArrangement: "spaceBetween" }, [
                    ctx.UI.Row({ verticalAlignment: "center" }, [
                        ctx.UI.Icon({ name: "dataUsage", tint: "onPrimaryContainer", size: 25 }),
                        ctx.UI.Spacer({ width: 9 }),
                        ctx.UI.Text({ text: "OpenCode Go额度提醒", style: "titleLarge", fontWeight: "bold", color: "onPrimaryContainer" }),
                    ]),
                    ctx.UI.IconButton({ enabled: !loading.value && configured.value, onClick: () => refresh(true) }, [
                        ctx.UI.Icon({ name: "refresh", tint: "onPrimaryContainer" }),
                    ]),
                ]),
                ctx.UI.Text({ text: maxPct >= 0 ? `${maxName}当前最高，已用 ${pct(maxPct)}` : "配置API Key后获取实时额度", style: "bodyMedium", color: "onPrimaryContainer" }),
                ctx.UI.LinearProgressIndicator({ progress: maxPct >= 0 ? Math.min(1, maxPct / 100) : 0, color: levelColor(maxPct), background: "#00000020" }),
                ctx.UI.Text({ text: data?.fetchedAt ? `更新于 ${localTime(data.fetchedAt)}${data.fromCache ? " · 缓存" : ""}` : (loading.value ? "正在读取额度…" : "尚未读取"), style: "bodySmall", color: "onPrimaryContainer" }),
            ]),
        ]),
        section(ctx, "dashboard", "额度概览"),
    ];
    for (const w of WINDOWS) {
        const window = data?.windows?.[w.key];
        const used = Number(window?.usagePercent);
        const spent = Number.isFinite(used) ? w.limit * used / 100 : 0;
        children.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 }, containerColor: "surface", border: { width: 1, color: "outlineVariant" } }, [
            ctx.UI.Column({ padding: 15, spacing: 8 }, [
                ctx.UI.Row({ fillMaxWidth: true, horizontalArrangement: "spaceBetween", verticalAlignment: "center" }, [
                    ctx.UI.Text({ text: w.name, style: "titleMedium", fontWeight: "bold" }),
                    ctx.UI.Text({ text: pct(used), style: "titleLarge", fontWeight: "bold", color: levelColor(used) }),
                ]),
                ctx.UI.LinearProgressIndicator({ progress: Number.isFinite(used) ? Math.min(1, used / 100) : 0, color: levelColor(used), background: "outlineVariant" }),
                ctx.UI.Row({ fillMaxWidth: true, horizontalArrangement: "spaceBetween" }, [
                    ctx.UI.Text({ text: Number.isFinite(used) ? `估算 ${money(spent)} / ${money(w.limit)}` : `限额 ${money(w.limit)}`, style: "bodySmall", color: "onSurfaceVariant" }),
                    ctx.UI.Text({ text: window ? `${countdown(window.resetTimeIso)}后重置` : "--", style: "bodySmall", color: "onSurfaceVariant" }),
                ]),
            ]),
        ]));
    }
    children.push(section(ctx, "notifications", "注入与提醒"));
    children.push(toggle(ctx, "启用额度注入与提醒", "在系统提示词组装后读取额度；关闭时不会查询或注入", enabled.value, enabled.set));
    children.push(toggle(ctx, "额度充足时也注入", "让角色始终知道三个窗口的额度状态", alwaysInject.value, alwaysInject.set));
    children.push(field(ctx, "已用额度提醒阈值（%）", "三个窗口中任一达到该比例即进入提醒计数，允许0-100。", threshold.value, threshold.set));
    children.push(field(ctx, "提醒频率（每N轮）", "达到阈值后每N轮加入一次提醒指引。", frequency.value, frequency.set));
    children.push(field(ctx, "最小刷新间隔（分钟）", "避免每轮请求接口；0表示每次实时查询。", interval.value, interval.set));
    children.push(field(ctx, "自定义提醒文案（可选）", "支持 {window} {usage} {remaining} {threshold}；留空使用默认文案。", customText.value, customText.set, false, false));
    children.push(ctx.UI.Button({ text: "保存注入与提醒规则", enabled: !loading.value, fillMaxWidth: true, onClick: saveRules }));
    children.push(section(ctx, "key", "API Key"));
    children.push(field(ctx, "OpenCode Go API Key", "Key仅保存在本机；首次加载会从旧opencode_go_usage配置自动迁移。", apiKey.value, apiKey.set, true));
    children.push(ctx.UI.Row({ fillMaxWidth: true, spacing: 10 }, [
        ctx.UI.Button({ text: configured.value ? "更新Key" : "保存Key", enabled: !loading.value, weight: 1, onClick: saveKey }),
        ctx.UI.Button({ text: "清除新Key", enabled: configured.value && !loading.value, weight: 1, onClick: clearKey }),
    ]));
    children.push(ctx.UI.Text({ text: configured.value ? `当前Key: ${maskedKey.value}` : "当前未配置Key", style: "bodySmall", color: configured.value ? "primary" : "error" }));
    if (message.value)
        children.push(ctx.UI.Card({ fillMaxWidth: true, containerColor: "secondaryContainer" }, [ctx.UI.Text({ text: message.value, padding: 12, style: "bodyMedium" })]));
    if (error.value)
        children.push(ctx.UI.Card({ fillMaxWidth: true, containerColor: "errorContainer" }, [ctx.UI.Text({ text: error.value, padding: 12, style: "bodyMedium", color: "onErrorContainer" })]));
    children.push(ctx.UI.Text({ text: "数据来自OpenCode Go官方额度接口。网络失败时保留已有页面数据；Prompt注入会静默跳过，不阻塞对话。", style: "bodySmall", color: "onSurfaceVariant" }));
    return ctx.UI.LazyColumn({
        fillMaxSize: true,
        padding: 16,
        spacing: 13,
        onLoad: async () => {
            if (!initialized.value) {
                initialized.set(true);
                await load();
            }
        },
    }, children);
}
