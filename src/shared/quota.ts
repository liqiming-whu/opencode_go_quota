import { PLUGIN_DIR, loadConfig } from "./config.js";

export type WindowKey = "rolling" | "weekly" | "monthly";
export interface QuotaWindow {
  status: "ok" | "rate-limited";
  usagePercent: number;
  percentRemaining: number;
  resetTimeIso: string;
}
export interface QuotaSnapshot {
  success: true;
  fetchedAt: string;
  fromCache: boolean;
  windows: Record<WindowKey, QuotaWindow>;
}
export interface QuotaFailure { success: false; error: string; statusCode?: number; }
export type QuotaResult = QuotaSnapshot | QuotaFailure;

const USAGE_URL = "https://opencode.ai/inference/go/v1/usage";
const CACHE_PATH = `${PLUGIN_DIR}/quota-cache.json`;
const WINDOW_ORDER: WindowKey[] = ["rolling", "weekly", "monthly"];
let memoryCache: QuotaSnapshot | null = null;
let quotaQueue: Promise<void> = Promise.resolve();

function parseWindow(value: any): QuotaWindow {
  if (!value || typeof value !== "object" || (value.status !== "ok" && value.status !== "rate-limited")) throw new Error("window missing or unknown status");
  const percent = value.percent;
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Error("percent must be 0-100");
  const reset = typeof value.resetsAt === "string" ? Date.parse(value.resetsAt) : NaN;
  if (!Number.isFinite(reset)) throw new Error("reset timestamp invalid");
  return {
    status: value.status,
    usagePercent: percent,
    percentRemaining: Math.max(0, 100 - percent),
    resetTimeIso: new Date(reset).toISOString(),
  };
}

function normalizePayload(payload: any): Record<WindowKey, QuotaWindow> {
  if (!payload?.usage || typeof payload.usage !== "object") throw new Error("usage must be an object");
  return {
    rolling: parseWindow(payload.usage.rolling),
    weekly: parseWindow(payload.usage.weekly),
    monthly: parseWindow(payload.usage.monthly),
  };
}

async function readCache(): Promise<QuotaSnapshot | null> {
  if (memoryCache) return memoryCache;
  try {
    const exists = await Tools.Files.exists(CACHE_PATH);
    if (!exists?.exists) return null;
    const raw = await Tools.Files.read(CACHE_PATH);
    const parsed = JSON.parse(typeof raw === "string" ? raw : String(raw?.content || ""));
    const windows = normalizePayload({ usage: {
      rolling: { status: parsed.windows?.rolling?.status, percent: parsed.windows?.rolling?.usagePercent, resetsAt: parsed.windows?.rolling?.resetTimeIso },
      weekly: { status: parsed.windows?.weekly?.status, percent: parsed.windows?.weekly?.usagePercent, resetsAt: parsed.windows?.weekly?.resetTimeIso },
      monthly: { status: parsed.windows?.monthly?.status, percent: parsed.windows?.monthly?.usagePercent, resetsAt: parsed.windows?.monthly?.resetTimeIso },
    }});
    memoryCache = { success: true, fetchedAt: String(parsed.fetchedAt || ""), fromCache: true, windows };
    return memoryCache;
  } catch {
    return null;
  }
}

async function writeCache(snapshot: QuotaSnapshot): Promise<void> {
  await Tools.Files.mkdir(PLUGIN_DIR, true);
  const temp = `${CACHE_PATH}.tmp.${Date.now()}`;
  const content = JSON.stringify({ fetchedAt: snapshot.fetchedAt, windows: snapshot.windows });
  await Tools.Files.write(temp, content, false);
  try { await Tools.Files.move(temp, CACHE_PATH); }
  catch {
    await Tools.Files.write(CACHE_PATH, content, false);
    try { await Tools.Files.deleteFile(temp, false); } catch {}
  }
}

function isFresh(snapshot: QuotaSnapshot, intervalMinutes: number): boolean {
  const fetched = Date.parse(snapshot.fetchedAt);
  return Number.isFinite(fetched) && Date.now() - fetched < Math.max(0, intervalMinutes) * 60_000;
}

async function fetchRemote(apiKey: string): Promise<QuotaResult> {
  try {
    const response = await Tools.Net.http({
      url: USAGE_URL,
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      connect_timeout: 8,
      read_timeout: 10,
      validateStatus: false,
    });
    const statusCode = Number(response.statusCode || 0);
    const content = String(response.content || "");
    if (statusCode < 200 || statusCode >= 300) {
      return { success: false, statusCode, error: `OpenCode Go API HTTP ${statusCode}` };
    }
    const windows = normalizePayload(JSON.parse(content));
    const snapshot: QuotaSnapshot = {
      success: true,
      fetchedAt: new Date().toISOString(),
      fromCache: false,
      windows,
    };
    memoryCache = snapshot;
    try { await writeCache(snapshot); } catch {}
    return snapshot;
  } catch (error) {
    return { success: false, error: `额度查询失败: ${String((error as any)?.message || error).slice(0, 200)}` };
  }
}

export async function getQuotaSnapshot(forceRefresh = false, apiKeyOverride = ""): Promise<QuotaResult> {
  let resolveDone!: () => void;
  const previous = quotaQueue;
  quotaQueue = new Promise<void>(resolve => { resolveDone = resolve; });
  await previous;
  try {
    const config = await loadConfig();
    const apiKey = String(apiKeyOverride || config.apiKey).trim();
    if (!apiKey) return { success: false, error: "尚未配置 OpenCode Go API Key" };
    const cached = await readCache();
    if (!forceRefresh && cached && isFresh(cached, config.minCheckIntervalMinutes)) {
      return { ...cached, fromCache: true };
    }
    return await fetchRemote(apiKey);
  } finally {
    resolveDone();
  }
}

export function highestUsage(snapshot: QuotaSnapshot): { key: WindowKey; window: QuotaWindow } {
  let selected: WindowKey = "rolling";
  for (const key of WINDOW_ORDER) {
    if (snapshot.windows[key].usagePercent > snapshot.windows[selected].usagePercent) selected = key;
  }
  return { key: selected, window: snapshot.windows[selected] };
}

export const WINDOW_LABELS: Record<WindowKey, string> = {
  rolling: "5小时滚动",
  weekly: "本周",
  monthly: "本月",
};
