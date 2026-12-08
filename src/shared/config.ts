export const PLUGIN_DIR = "/sdcard/Download/Operit/plugins/opencode_go_quota";
export const CONFIG_PATH = `${PLUGIN_DIR}/config.json`;
export const STATE_PATH = `${PLUGIN_DIR}/state.json`;
export const LEGACY_CONFIG_PATH = "/sdcard/Download/Operit/plugins/opencode_go_usage/config.json";

export interface QuotaConfig {
  apiKey: string;
  updatedAt: string;
  enabled: boolean;
  usageThresholdPercent: number;
  remindEveryNTurns: number;
  alwaysInjectUsage: boolean;
  minCheckIntervalMinutes: number;
  customReminderText: string;
}

export interface ReminderState {
  turnCount: number;
  lastRemindAt: number;
}

export const DEFAULT_CONFIG: QuotaConfig = {
  apiKey: "",
  updatedAt: "",
  enabled: false,
  usageThresholdPercent: 80,
  remindEveryNTurns: 3,
  alwaysInjectUsage: false,
  minCheckIntervalMinutes: 5,
  customReminderText: "",
};

const DEFAULT_STATE: ReminderState = { turnCount: 0, lastRemindAt: 0 };

function numberInRange(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function normalizeConfig(input: any): QuotaConfig {
  return {
    apiKey: String(input?.apiKey ?? input?.api_key ?? "").trim(),
    updatedAt: String(input?.updatedAt ?? input?.updated_at ?? ""),
    enabled: Boolean(input?.enabled ?? DEFAULT_CONFIG.enabled),
    usageThresholdPercent: numberInRange(input?.usageThresholdPercent, 0, 100, DEFAULT_CONFIG.usageThresholdPercent),
    remindEveryNTurns: Math.floor(numberInRange(input?.remindEveryNTurns, 1, 1000, DEFAULT_CONFIG.remindEveryNTurns)),
    alwaysInjectUsage: Boolean(input?.alwaysInjectUsage ?? DEFAULT_CONFIG.alwaysInjectUsage),
    minCheckIntervalMinutes: numberInRange(input?.minCheckIntervalMinutes, 0, 1440, DEFAULT_CONFIG.minCheckIntervalMinutes),
    customReminderText: String(input?.customReminderText ?? "").slice(0, 1000),
  };
}

function textOf(result: any): string {
  return typeof result === "string" ? result : String(result?.content || "");
}

async function readJson(path: string, retries = 2): Promise<any | null> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const exists = await Tools.Files.exists(path);
      if (!exists?.exists) return null;
      const text = textOf(await Tools.Files.read(path)).trim();
      if (!text) return null;
      return JSON.parse(text);
    } catch (error) {
      if (attempt >= retries) return null;
    }
  }
  return null;
}

async function atomicWriteJson(path: string, value: unknown): Promise<void> {
  await Tools.Files.mkdir(PLUGIN_DIR, true);
  const temp = `${path}.tmp.${Date.now()}`;
  const content = JSON.stringify(value);
  await Tools.Files.write(temp, content, false);
  try {
    await Tools.Files.move(temp, path);
  } catch {
    await Tools.Files.write(path, content, false);
    try { await Tools.Files.deleteFile(temp, false); } catch {}
  }
}

// Keep presentation preferences separate: toggling the overlay never writes the API key.
const FLOAT_VIEW_PATH = `${PLUGIN_DIR}/float-view.json`;
export async function readFloatMode(): Promise<boolean> {
  return (await readJson(FLOAT_VIEW_PATH))?.rollingOnly === true;
}
export async function writeFloatMode(rollingOnly: boolean): Promise<void> {
  await atomicWriteJson(FLOAT_VIEW_PATH, { rollingOnly });
}
export async function loadConfig(): Promise<QuotaConfig> {
  const current = await readJson(CONFIG_PATH);
  if (current) return normalizeConfig(current);

  const legacy = await readJson(LEGACY_CONFIG_PATH);
  if (legacy && String(legacy.api_key || "").trim()) {
    const migrated = normalizeConfig({ ...DEFAULT_CONFIG, apiKey: legacy.api_key, updatedAt: legacy.updated_at });
    try { await atomicWriteJson(CONFIG_PATH, migrated); } catch {}
    return migrated;
  }
  return { ...DEFAULT_CONFIG };
}

export async function saveConfig(patch: Partial<QuotaConfig>): Promise<QuotaConfig> {
  const next = normalizeConfig({ ...(await loadConfig()), ...patch, updatedAt: new Date().toISOString() });
  await atomicWriteJson(CONFIG_PATH, next);
  return next;
}

export async function clearApiKey(): Promise<QuotaConfig> {
  return saveConfig({ apiKey: "" });
}

export function maskKey(key: string): string {
  const value = String(key || "");
  if (!value) return "";
  if (value.length <= 8) return "***";
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}

export async function readReminderState(): Promise<ReminderState> {
  const raw = await readJson(STATE_PATH);
  if (!raw) return { ...DEFAULT_STATE };
  return {
    turnCount: Math.max(0, Math.floor(Number(raw.turnCount) || 0)),
    lastRemindAt: Math.max(0, Number(raw.lastRemindAt) || 0),
  };
}

export async function writeReminderState(state: ReminderState): Promise<void> {
  await atomicWriteJson(STATE_PATH, {
    turnCount: Math.max(0, Math.floor(Number(state.turnCount) || 0)),
    lastRemindAt: Math.max(0, Number(state.lastRemindAt) || 0),
  });
}