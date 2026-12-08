"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CONFIG = exports.LEGACY_CONFIG_PATH = exports.STATE_PATH = exports.CONFIG_PATH = exports.PLUGIN_DIR = void 0;
exports.readFloatMode = readFloatMode;
exports.writeFloatMode = writeFloatMode;
exports.loadConfig = loadConfig;
exports.saveConfig = saveConfig;
exports.clearApiKey = clearApiKey;
exports.maskKey = maskKey;
exports.readReminderState = readReminderState;
exports.writeReminderState = writeReminderState;
exports.PLUGIN_DIR = "/sdcard/Download/Operit/plugins/opencode_go_quota";
exports.CONFIG_PATH = `${exports.PLUGIN_DIR}/config.json`;
exports.STATE_PATH = `${exports.PLUGIN_DIR}/state.json`;
exports.LEGACY_CONFIG_PATH = "/sdcard/Download/Operit/plugins/opencode_go_usage/config.json";
exports.DEFAULT_CONFIG = {
    apiKey: "",
    updatedAt: "",
    enabled: false,
    usageThresholdPercent: 80,
    remindEveryNTurns: 3,
    alwaysInjectUsage: false,
    minCheckIntervalMinutes: 5,
    customReminderText: "",
};
const DEFAULT_STATE = { turnCount: 0, lastRemindAt: 0 };
function numberInRange(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}
function normalizeConfig(input) {
    return {
        apiKey: String(input?.apiKey ?? input?.api_key ?? "").trim(),
        updatedAt: String(input?.updatedAt ?? input?.updated_at ?? ""),
        enabled: Boolean(input?.enabled ?? exports.DEFAULT_CONFIG.enabled),
        usageThresholdPercent: numberInRange(input?.usageThresholdPercent, 0, 100, exports.DEFAULT_CONFIG.usageThresholdPercent),
        remindEveryNTurns: Math.floor(numberInRange(input?.remindEveryNTurns, 1, 1000, exports.DEFAULT_CONFIG.remindEveryNTurns)),
        alwaysInjectUsage: Boolean(input?.alwaysInjectUsage ?? exports.DEFAULT_CONFIG.alwaysInjectUsage),
        minCheckIntervalMinutes: numberInRange(input?.minCheckIntervalMinutes, 0, 1440, exports.DEFAULT_CONFIG.minCheckIntervalMinutes),
        customReminderText: String(input?.customReminderText ?? "").slice(0, 1000),
    };
}
function textOf(result) {
    return typeof result === "string" ? result : String(result?.content || "");
}
async function readJson(path, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
            const exists = await Tools.Files.exists(path);
            if (!exists?.exists)
                return null;
            const text = textOf(await Tools.Files.read(path)).trim();
            if (!text)
                return null;
            return JSON.parse(text);
        }
        catch (error) {
            if (attempt >= retries)
                return null;
        }
    }
    return null;
}
async function atomicWriteJson(path, value) {
    await Tools.Files.mkdir(exports.PLUGIN_DIR, true);
    const temp = `${path}.tmp.${Date.now()}`;
    const content = JSON.stringify(value);
    await Tools.Files.write(temp, content, false);
    try {
        await Tools.Files.move(temp, path);
    }
    catch {
        await Tools.Files.write(path, content, false);
        try {
            await Tools.Files.deleteFile(temp, false);
        }
        catch { }
    }
}
// Keep presentation preferences separate: toggling the overlay never writes the API key.
const FLOAT_VIEW_PATH = `${exports.PLUGIN_DIR}/float-view.json`;
async function readFloatMode() {
    return (await readJson(FLOAT_VIEW_PATH))?.rollingOnly === true;
}
async function writeFloatMode(rollingOnly) {
    await atomicWriteJson(FLOAT_VIEW_PATH, { rollingOnly });
}
async function loadConfig() {
    const current = await readJson(exports.CONFIG_PATH);
    if (current)
        return normalizeConfig(current);
    const legacy = await readJson(exports.LEGACY_CONFIG_PATH);
    if (legacy && String(legacy.api_key || "").trim()) {
        const migrated = normalizeConfig({ ...exports.DEFAULT_CONFIG, apiKey: legacy.api_key, updatedAt: legacy.updated_at });
        try {
            await atomicWriteJson(exports.CONFIG_PATH, migrated);
        }
        catch { }
        return migrated;
    }
    return { ...exports.DEFAULT_CONFIG };
}
async function saveConfig(patch) {
    const next = normalizeConfig({ ...(await loadConfig()), ...patch, updatedAt: new Date().toISOString() });
    await atomicWriteJson(exports.CONFIG_PATH, next);
    return next;
}
async function clearApiKey() {
    return saveConfig({ apiKey: "" });
}
function maskKey(key) {
    const value = String(key || "");
    if (!value)
        return "";
    if (value.length <= 8)
        return "***";
    return `${value.slice(0, 4)}****${value.slice(-4)}`;
}
async function readReminderState() {
    const raw = await readJson(exports.STATE_PATH);
    if (!raw)
        return { ...DEFAULT_STATE };
    return {
        turnCount: Math.max(0, Math.floor(Number(raw.turnCount) || 0)),
        lastRemindAt: Math.max(0, Number(raw.lastRemindAt) || 0),
    };
}
async function writeReminderState(state) {
    await atomicWriteJson(exports.STATE_PATH, {
        turnCount: Math.max(0, Math.floor(Number(state.turnCount) || 0)),
        lastRemindAt: Math.max(0, Number(state.lastRemindAt) || 0),
    });
}
