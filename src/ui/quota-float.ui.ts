import type { ComposeDslContext, ComposeNode } from '../../types/compose-dsl';
import type { QuotaSnapshot } from '../shared/quota.js';
import { readSnapshot, state } from './quota-view.js';
import { closeQuotaWindow, compactAtSize } from './quota-window.js';

const WINDOWS = [['rolling', '5h'], ['weekly', '周'], ['monthly', '月']] as const;
export default function FloatScreen(ctx: ComposeDslContext): ComposeNode {
  const { UI } = ctx;
  const rollingOnly = state(ctx, 'rollingOnly', false);
  const data = state<QuotaSnapshot | null>(ctx, 'quota', null);
  const loading = state(ctx, 'loading', false);
  const error = state(ctx, 'error', false);
  const initialized = state(ctx, 'initialized', false);
  const refresh = async (force: boolean) => {
    if (loading.value) return;
    loading.set(true); error.set(false);
    try { data.set(await readSnapshot(ctx, force)); }
    catch { error.set(true); }
    finally { loading.set(false); }
  };
  const close = async () => {
    try { await closeQuotaWindow(); } catch { error.set(true); }
  };
  const labels = (rollingOnly.value ? WINDOWS.slice(0, 1) : WINDOWS).map(([key, name]) => {
    const w = data.value?.windows[key];
    return `${name} ${w ? `${w.usagePercent}%${w.status === 'rate-limited' ? '!' : ''}` : '—'}`;
  });
  const text = error.value && !data.value ? '点我重试' : labels.join('   ') + (error.value ? ' ·旧' : '');
  const font = { text, fontSize: 13, style: 'labelMedium', fontWeight: 'bold', maxLines: 1, softWrap: false } as const;
  return UI.Box({ fillMaxSize: true, contentAlignment: 'center',
    modifier: ctx.Modifier.fillMaxSize().onSizeChanged(({ width, height }) => {
      // open() seeds the first frame. Subsequent resizes do not replace useState
      // in some Operit bridges: switch the label inside this very UI session.
      const compact = compactAtSize(width, height);
      if (compact !== undefined && compact !== rollingOnly.value) rollingOnly.set(compact);
    }).combinedClickable({ onClick: () => refresh(true), onLongClick: close }),
    onLoad: async () => { if (!initialized.value) { initialized.set(true); await refresh(false); } },
  }, [
    // Offset only the glyphs, not the window: stays legible on light and dark content.
    UI.Text({ ...font, color: '#202124', modifier: ctx.Modifier.offset(1, 1) }),
    UI.Text({ ...font, color: '#FFFFFF' }),
  ]);
}
