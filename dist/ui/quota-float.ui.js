"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = FloatScreen;
const quota_view_js_1 = require("./quota-view.js");
const quota_window_js_1 = require("./quota-window.js");
const WINDOWS = [['rolling', '5h'], ['weekly', '周'], ['monthly', '月']];
function FloatScreen(ctx) {
    const { UI } = ctx;
    const rollingOnly = (0, quota_view_js_1.state)(ctx, 'rollingOnly', false);
    const data = (0, quota_view_js_1.state)(ctx, 'quota', null);
    const loading = (0, quota_view_js_1.state)(ctx, 'loading', false);
    const error = (0, quota_view_js_1.state)(ctx, 'error', false);
    const initialized = (0, quota_view_js_1.state)(ctx, 'initialized', false);
    const refresh = async (force) => {
        if (loading.value)
            return;
        loading.set(true);
        error.set(false);
        try {
            data.set(await (0, quota_view_js_1.readSnapshot)(ctx, force));
        }
        catch {
            error.set(true);
        }
        finally {
            loading.set(false);
        }
    };
    const close = async () => {
        try {
            await (0, quota_window_js_1.closeQuotaWindow)();
        }
        catch {
            error.set(true);
        }
    };
    const labels = (rollingOnly.value ? WINDOWS.slice(0, 1) : WINDOWS).map(([key, name]) => {
        const w = data.value?.windows[key];
        return `${name} ${w ? `${w.usagePercent}%${w.status === 'rate-limited' ? '!' : ''}` : '—'}`;
    });
    const text = error.value && !data.value ? '点我重试' : labels.join('   ') + (error.value ? ' ·旧' : '');
    const font = { text, fontSize: 13, style: 'labelMedium', fontWeight: 'bold', maxLines: 1, softWrap: false };
    return UI.Box({ fillMaxSize: true, contentAlignment: 'center',
        modifier: ctx.Modifier.fillMaxSize().onSizeChanged(({ width, height }) => {
            // open() seeds the first frame. Subsequent resizes do not replace useState
            // in some Operit bridges: switch the label inside this very UI session.
            const compact = (0, quota_window_js_1.compactAtSize)(width, height);
            if (compact !== undefined && compact !== rollingOnly.value)
                rollingOnly.set(compact);
        }).combinedClickable({ onClick: () => refresh(true), onLongClick: close }),
        onLoad: async () => { if (!initialized.value) {
            initialized.set(true);
            await refresh(false);
        } },
    }, [
        // Offset only the glyphs, not the window: stays legible on light and dark content.
        UI.Text({ ...font, color: '#202124', modifier: ctx.Modifier.offset(1, 1) }),
        UI.Text({ ...font, color: '#FFFFFF' }),
    ]);
}
