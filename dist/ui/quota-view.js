"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.state = state;
exports.callTool = callTool;
exports.readSnapshot = readSnapshot;
exports.quotaPanel = quotaPanel;
const TOOL_PACKAGE = "opencode_go_quota_tools";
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
const windows = [['rolling', '5 小时'], ['weekly', '本周'], ['monthly', '本月']];
async function readSnapshot(ctx, force) {
    const result = await callTool(ctx, 'query_quota', { force_refresh: force });
    if (!result?.success)
        throw new Error(result?.error || '额度查询失败');
    if (!Number.isFinite(Date.parse(result.fetchedAt)) || !windows.every(([key]) => {
        const w = result.windows?.[key];
        return w && (w.status === 'ok' || w.status === 'rate-limited') && Number.isInteger(w.usagePercent)
            && w.usagePercent >= 0 && w.usagePercent <= 100 && Number.isFinite(Date.parse(w.resetTimeIso));
    }))
        throw new Error('额度数据不完整，请刷新重试');
    return result;
}
function stamp(iso) {
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function quotaPanel(ctx, data, loading) {
    const { UI } = ctx;
    const rows = windows.map(([key, label]) => {
        const w = data?.windows[key];
        const limited = w?.status === 'rate-limited';
        const color = limited ? 'error' : 'primary';
        return UI.Column({ fillMaxWidth: true, spacing: 2 }, [
            UI.Row({ fillMaxWidth: true, verticalAlignment: 'center', spacing: 4 }, [
                UI.Text({ text: label, style: 'bodyMedium', weight: 1 }),
                UI.Text({ text: w ? `${w.usagePercent}%${limited ? ' · 已用尽' : ''}` : '—', style: 'labelMedium', color }),
                UI.Text({ text: w ? `重置 ${stamp(w.resetTimeIso)}` : '重置 —', style: 'bodySmall', color: 'onSurfaceVariant' }),
            ]),
            UI.LinearProgressIndicator({ fillMaxWidth: true, progress: (w?.usagePercent ?? 0) / 100, color, background: 'outlineVariant' }),
        ]);
    });
    return UI.Card({ fillMaxWidth: true, containerColor: 'surface', border: { width: 1, color: 'outlineVariant' } }, [
        UI.Column({ fillMaxWidth: true, padding: 8, spacing: 5 }, [
            UI.Row({ fillMaxWidth: true, verticalAlignment: 'center' }, [
                UI.Text({ text: 'Go 额度 · 已用', style: 'titleSmall', weight: 1 }),
                UI.Text({ text: loading ? '正在读取…' : data ? `${data.fromCache ? '缓存' : '更新'} ${stamp(data.fetchedAt)}` : '暂无快照', style: 'bodySmall', color: 'onSurfaceVariant' }),
            ]), ...rows,
        ]),
    ]);
}
