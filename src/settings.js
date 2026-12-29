const fs = require("node:fs");
const path = require("node:path");
const { PALETTES, CUSTOM_PALETTE_DEFAULT } = require("./renderer/palettes");
const { FALLBACK_STATS_URL } = require("./stats");

const CORNERS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
const COLOR_KEYS = ["cpu", "ram", "storage", "temp"];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_TRANSPARENCY = 85;
const MAX_URL_LENGTH = 2048;

function normalizeApiUrl(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

const DEFAULT_API_URL = normalizeApiUrl(process.env.WIDGET_STATS_URL) || FALLBACK_STATS_URL;

const DEFAULTS = {
  apiUrl: DEFAULT_API_URL,
  corner: "top-right",
  displayId: null,
  windowX: null,
  windowY: null,
  scale: 100,
  transparency: 45,
  blur: true,
  windowBorder: true,
  textOutline: false,
  textContrast: 100,
  autoStart: false,
  dragLocked: false,
  palette: "amoled",
  custom: { ...CUSTOM_PALETTE_DEFAULT },
};

const MIN_SCALE = 80;
const MAX_SCALE = 130;

function sanitizeSettings(input, base = DEFAULTS) {
  const next = {
    ...base,
    custom: { ...base.custom },
  };
  if (!input || typeof input !== "object") {
    return next;
  }

  const apiUrl = normalizeApiUrl(input.apiUrl);
  if (apiUrl) {
    next.apiUrl = apiUrl;
  }

  if (CORNERS.has(input.corner)) {
    next.corner = input.corner;
  }

  if (input.displayId === null) {
    next.displayId = null;
  } else if (Number.isInteger(input.displayId)) {
    next.displayId = input.displayId;
  }

  if (input.windowX === null) {
    next.windowX = null;
  } else if (Number.isFinite(Number(input.windowX))) {
    next.windowX = Math.round(Number(input.windowX));
  }

  if (input.windowY === null) {
    next.windowY = null;
  } else if (Number.isFinite(Number(input.windowY))) {
    next.windowY = Math.round(Number(input.windowY));
  }

  if (input.scale !== undefined) {
    const value = Number(input.scale);
    if (Number.isFinite(value)) {
      next.scale = Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, value)));
    }
  }

  if (input.transparency !== undefined) {
    const value = Number(input.transparency);
    if (Number.isFinite(value)) {
      next.transparency = Math.round(Math.min(MAX_TRANSPARENCY, Math.max(0, value)));
    }
  }

  if (typeof input.blur === "boolean") {
    next.blur = input.blur;
  }

  if (typeof input.windowBorder === "boolean") {
    next.windowBorder = input.windowBorder;
  }

  if (typeof input.textOutline === "boolean") {
    next.textOutline = input.textOutline;
  }

  if (input.textContrast !== undefined) {
    const value = Number(input.textContrast);
    if (Number.isFinite(value)) {
      next.textContrast = Math.round(Math.min(160, Math.max(60, value)));
    }
  }

  if (typeof input.autoStart === "boolean") {
    next.autoStart = input.autoStart;
  }

  if (typeof input.dragLocked === "boolean") {
    next.dragLocked = input.dragLocked;
  }

  if (input.palette === "custom" || Object.hasOwn(PALETTES, input.palette)) {
    next.palette = input.palette;
  }

  if (input.custom && typeof input.custom === "object") {
    for (const key of COLOR_KEYS) {
      if (typeof input.custom[key] === "string" && HEX_COLOR.test(input.custom[key])) {
        next.custom[key] = input.custom[key].toLowerCase();
      }
    }
  }

  return next;
}

function loadSettings(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return sanitizeSettings(JSON.parse(raw));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn(`server-monitor-widget: cannot read settings: ${error.message}`);
    }
    return sanitizeSettings({});
  }
}

function saveSettings(filePath, settings) {
  const clean = sanitizeSettings(settings);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(clean, null, 2), "utf8");
}

module.exports = {
  DEFAULT_API_URL,
  DEFAULTS,
  MIN_SCALE,
  MAX_SCALE,
  MAX_TRANSPARENCY,
  normalizeApiUrl,
  sanitizeSettings,
  loadSettings,
  saveSettings,
};
