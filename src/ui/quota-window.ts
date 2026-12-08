export const WINDOW_ROUTE = 'toolpkg:opencode_go_quota:ui:quota_float';
const WINDOW_ID = 'quota_float';
function api() {
  const windows = typeof ToolPkg !== 'undefined' && ToolPkg.ui?.floatingWindows;
  if (!windows) throw new Error('当前 Operit 不支持插件悬浮窗；仍可在额度面板查看用量。');
  return windows;
}
const COMPACT_WIDTH = 88, FULL_WIDTH = 216, HEIGHT = 30;
function geometry(rollingOnly: boolean) {
  return { width: rollingOnly ? COMPACT_WIDTH : FULL_WIDTH, height: HEIGHT };
}
// Android reports measured pixels, but window options use dp. Both presets have
// the same height, so classify the *actual* size without assuming a device density.
export function compactAtSize(width: number, height: number): boolean | undefined {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined;
  return width / height < (COMPACT_WIDTH + FULL_WIDTH) / (2 * HEIGHT);
}
// Only resize the existing surface. The live Compose context owns its display state. Never open a window or request permission from a settings toggle.
export async function syncOpenFloat(rollingOnly: boolean): Promise<void> {
  const windows = typeof ToolPkg === 'undefined' ? undefined : ToolPkg.ui?.floatingWindows;
  if (!windows) return;
  const existing = (await windows.list()).find(w => w.id === WINDOW_ID);
  if (existing) await windows.update(WINDOW_ID, geometry(rollingOnly));
}
async function open(rollingOnly: boolean): Promise<string> {
  const windows = api();
  let caps = await windows.capabilities();
  if (!caps.supported) throw new Error('当前宿主不支持悬浮窗；仍可在额度面板查看用量。');
  if (!caps.permissionGranted) {
    await windows.requestPermission();
    caps = await windows.capabilities();
    if (!caps.permissionGranted) return '请允许 Operit 显示悬浮窗，再回来点「打开悬浮窗」。';
  }
  const existing = (await windows.list()).find(w => w.id === WINDOW_ID);
  if (existing) {
    const size = geometry(rollingOnly);
    if (existing.options?.width !== size.width || existing.options?.height !== size.height) {
      await windows.update(WINDOW_ID, size);
    }
    if (!existing.visible) await windows.show(WINDOW_ID);
    return '额度悬浮窗已显示';
  }
  await windows.open({ id: WINDOW_ID, route: WINDOW_ROUTE, state: { rollingOnly }, options: { ...geometry(rollingOnly), draggable: true, focusable: false } });
  return caps.scope === 'application' ? '额度悬浮窗已在应用内打开' : '额度悬浮窗已打开，可拖动';
}
let opening: Promise<string> | null = null;
export function openQuotaWindow(rollingOnly = false): Promise<string> {
  if (!opening) opening = open(rollingOnly).finally(() => { opening = null; });
  return opening;
}
export async function closeQuotaWindow(): Promise<void> { await api().close(WINDOW_ID); }
