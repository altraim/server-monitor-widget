const path = require("node:path");
const { execFile } = require("node:child_process");
const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
} = require("electron");
const { PALETTES } = require("./renderer/palettes");
const {
  DEFAULT_API_URL,
  loadSettings,
  saveSettings,
  sanitizeSettings,
} = require("./settings");
const { fetchStats } = require("./stats");

const IS_WINDOWS = process.platform === "win32";
const BASE_WIDTH = 180;
const MIN_CSS_HEIGHT = 100;
const MAX_CSS_HEIGHT = 2000;
const FALLBACK_MAIN_HEIGHT = 400;
const ICON_PATH = path.join(
  __dirname,
  "..",
  "assets",
  IS_WINDOWS ? "icon.ico" : "icon.png",
);

app.setName("ServerMonitorWidget");

if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals");
}


let mainWindow = null;
let tray = null;
let settings = null;
let settingsFile = "";
let lastContentHeight = null;
let hasShownWindow = false;
let showFallbackTimer = null;
let isQuitting = false;
let ignoreMoveSave = false;
let saveMoveTimer = null;

function listDisplays() {
  const primary = screen.getPrimaryDisplay();
  const displays = screen.getAllDisplays().map((display, index) => ({
    id: display.id,
    label: `${display.label || `Монитор ${index + 1}`} — ${display.size.width}×${display.size.height}`,
    primary: display.id === primary.id,
  }));
  displays.sort((a, b) => Number(b.primary) - Number(a.primary) || a.id - b.id);
  return displays;
}

function displayById(id) {
  if (id === null) {
    return null;
  }
  return screen.getAllDisplays().find((display) => display.id === id) || null;
}

function targetDisplay() {
  return displayById(settings.displayId) || screen.getPrimaryDisplay();
}

function publicState() {
  return {
    settings,
    palettes: PALETTES,
    displays: listDisplays(),
    defaultApiUrl: DEFAULT_API_URL,
  };
}

function applyNativeRoundedCorners() {
  if (!IS_WINDOWS || !mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  try {
    const handle = mainWindow.getNativeWindowHandle();
    if (!handle || handle.length < 8) {
      return;
    }
    const hwnd = handle.readBigUInt64LE(0).toString();
    const script = [
      "$ErrorActionPreference = 'SilentlyContinue';",
      "Add-Type -Name Win32 -Namespace Dwm -MemberDefinition @'",
      '[DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);',
      "'@",
      "$pref = 2;", // DWMWCP_ROUND
      "[void][Dwm.Win32]::DwmSetWindowAttribute([IntPtr]::new([uint64]'" + hwnd + "'), 33, [ref]$pref, 4);",
    ].join("\n");
    execFile("powershell.exe", ["-NoProfile", "-NoLogo", "-Command", script], { windowsHide: true }, () => {});
  } catch (error) {
    console.warn(`server-monitor-widget: native rounded corners unavailable: ${error.message}`);
  }
}

function applyMaterial(enabled) {
  if (!IS_WINDOWS || !mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  try {
    mainWindow.setBackgroundMaterial(enabled ? "acrylic" : "none");
  } catch (error) {
    console.warn(`server-monitor-widget: background material unavailable: ${error.message}`);
  }
  applyNativeRoundedCorners();
}

function applyZoom() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  try {
    mainWindow.webContents.setZoomFactor(settings.scale / 100);
  } catch (error) {
    console.warn(`server-monitor-widget: zoom unavailable: ${error.message}`);
  }
}

function applyMovable(locked) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  try {
    mainWindow.setMovable(!locked);
  } catch (error) {
    console.warn(`server-monitor-widget: movable state unavailable: ${error.message}`);
  }
}

function applyAutoStart(enabled) {
  if (!IS_WINDOWS || !app.isPackaged) {
    return;
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: [],
    });
  } catch (error) {
    console.warn(`server-monitor-widget: autostart unavailable: ${error.message}`);
  }
}

function syncAutoStartFromSystem() {
  if (!IS_WINDOWS || !app.isPackaged) {
    return;
  }
  try {
    const info = app.getLoginItemSettings({ path: process.execPath, args: [] });
    if (typeof info.openAtLogin === "boolean" && settings.autoStart !== info.openAtLogin) {
      settings.autoStart = info.openAtLogin;
      saveSettings(settingsFile, settings);
    }
    applyAutoStart(settings.autoStart);
  } catch (error) {
    console.warn(`server-monitor-widget: cannot read autostart state: ${error.message}`);
  }
}

function cornerBounds(width, height) {
  const area = targetDisplay().workArea;
  const rawX = settings.corner.endsWith("left")
    ? area.x
    : area.x + area.width - width;
  const rawY = settings.corner.startsWith("top")
    ? area.y
    : area.y + area.height - height;
  return {
    x: Math.round(Math.max(area.x, Math.min(area.x + area.width - width, rawX))),
    y: Math.round(Math.max(area.y, Math.min(area.y + area.height - height, rawY))),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

function clampToDisplay(bounds, width, height) {
  const area = screen.getDisplayMatching(bounds).workArea;
  const maxX = area.x + Math.max(0, area.width - width);
  const maxY = area.y + Math.max(0, area.height - height);
  return {
    x: Math.round(Math.max(area.x, Math.min(maxX, bounds.x))),
    y: Math.round(Math.max(area.y, Math.min(maxY, bounds.y))),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

function savedBounds(width, height) {
  if (!Number.isInteger(settings.windowX) || !Number.isInteger(settings.windowY)) {
    return null;
  }
  return clampToDisplay(
    { x: settings.windowX, y: settings.windowY, width, height },
    width,
    height,
  );
}

function applyWindowBounds(bounds) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  ignoreMoveSave = true;
  mainWindow.setBounds(bounds, false);
  ignoreMoveSave = false;
}

function persistWindowPosition() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  const bounds = mainWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const nextDisplayId = settings.displayId === null ? null : display.id;
  const changed =
    settings.windowX !== bounds.x ||
    settings.windowY !== bounds.y ||
    settings.displayId !== nextDisplayId;
  if (!changed) {
    return;
  }
  settings = sanitizeSettings(
    { windowX: bounds.x, windowY: bounds.y, displayId: nextDisplayId },
    settings,
  );
  saveSettings(settingsFile, settings);
}

function scheduleSaveWindowPosition() {
  if (ignoreMoveSave || !hasShownWindow || !mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (saveMoveTimer) {
    clearTimeout(saveMoveTimer);
  }
  saveMoveTimer = setTimeout(() => {
    saveMoveTimer = null;
    persistWindowPosition();
  }, 150);
}

function positionWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  const [width, height] = mainWindow.getSize();
  const bounds = cornerBounds(width, height);
  applyWindowBounds(bounds);
  settings = sanitizeSettings(
    { windowX: bounds.x, windowY: bounds.y },
    settings,
  );
  saveSettings(settingsFile, settings);
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (showFallbackTimer) {
    clearTimeout(showFallbackTimer);
    showFallbackTimer = null;
  }
  if (!hasShownWindow) {
    hasShownWindow = true;
    const [width, height] = mainWindow.getSize();
    const bounds = savedBounds(width, height) || cornerBounds(width, height);
    applyWindowBounds(bounds);
    settings = sanitizeSettings({ windowX: bounds.x, windowY: bounds.y }, settings);
    saveSettings(settingsFile, settings);
    applyMaterial(settings.blur);
    mainWindow.show();
    if (settings.blur) {
      // Some Windows 11 builds need a second call once the window is visible.
      applyMaterial(true);
    }
  } else {
    mainWindow.show();
  }
  mainWindow.moveTop();
}

function fitWindow(cssHeight) {
  const height = Number(cssHeight);
  if (!Number.isFinite(height) || !mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  lastContentHeight = Math.max(MIN_CSS_HEIGHT, Math.min(MAX_CSS_HEIGHT, height));
  const scale = settings.scale / 100;
  const width = BASE_WIDTH * scale;
  const heightPx = lastContentHeight * scale;
  const bounds = hasShownWindow
    ? clampToDisplay(mainWindow.getBounds(), width, heightPx)
    : (savedBounds(width, heightPx) || cornerBounds(width, heightPx));
  applyWindowBounds(bounds);
  if (!hasShownWindow) {
    settings = sanitizeSettings({ windowX: bounds.x, windowY: bounds.y }, settings);
    saveSettings(settingsFile, settings);
    showMainWindow();
  }
}

function toggleWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    showMainWindow();
  }
}

function openSettingsFromTray() {
  showMainWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("open-settings");
  }
}

function setAutoStartFromTray(enabled) {
  settings = sanitizeSettings({ autoStart: enabled }, settings);
  saveSettings(settingsFile, settings);
  applyAutoStart(settings.autoStart);
  refreshTrayMenu();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("settings:changed", publicState());
  }
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

function refreshTrayMenu() {
  if (!tray) {
    return;
  }
  const visible = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible());
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? "Скрыть виджет" : "Показать виджет",
      click: toggleWindow,
    },
    {
      label: "Настройки",
      click: openSettingsFromTray,
    },
    { type: "separator" },
    {
      label: "Автозапуск",
      type: "checkbox",
      checked: Boolean(settings.autoStart),
      click: (item) => setAutoStartFromTray(item.checked),
    },
    { type: "separator" },
    {
      label: "Выход",
      click: quitApp,
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  try {
    tray = new Tray(ICON_PATH);
    tray.setToolTip("Server Monitor Widget");
    tray.on("click", toggleWindow);
    tray.on("double-click", showMainWindow);
    refreshTrayMenu();
  } catch (error) {
    console.warn(`server-monitor-widget: tray unavailable: ${error.message}`);
  }
}

function createWindow() {
  settingsFile = path.join(app.getPath("userData"), "settings.json");
  settings = loadSettings(settingsFile);
  syncAutoStartFromSystem();

  const scale = settings.scale / 100;
  mainWindow = new BrowserWindow({
    width: Math.round(BASE_WIDTH * scale),
    height: Math.round(FALLBACK_MAIN_HEIGHT * scale),
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    backgroundMaterial: settings.blur ? "acrylic" : "none",
    show: false,
    resizable: false,
    movable: !settings.dragLocked,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    roundedCorners: true,
    title: "Server Monitor Widget",
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setAlwaysOnTop(true, "floating");
  applyMovable(settings.dragLocked);
  applyZoom();
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));

  mainWindow.once("ready-to-show", () => {
    applyMaterial(settings.blur);
    if (!hasShownWindow) {
      showFallbackTimer = setTimeout(showMainWindow, 900);
    }
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      persistWindowPosition();
      mainWindow.hide();
    }
  });

  mainWindow.on("show", refreshTrayMenu);
  mainWindow.on("hide", () => {
    refreshTrayMenu();
    persistWindowPosition();
  });
  mainWindow.on("moved", scheduleSaveWindowPosition);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  createTray();
}

ipcMain.handle("state:get", () => publicState());

ipcMain.handle("settings:update", (_event, patch) => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return publicState();
  }
  const previous = settings;
  const cornerRequested = Boolean(
    patch && typeof patch === "object" && Object.hasOwn(patch, "corner"),
  );
  settings = sanitizeSettings(patch, settings);
  saveSettings(settingsFile, settings);

  if (settings.autoStart !== previous.autoStart) {
    applyAutoStart(settings.autoStart);
  }
  if (settings.dragLocked !== previous.dragLocked) {
    applyMovable(settings.dragLocked);
  }
  if (settings.blur !== previous.blur) {
    applyMaterial(settings.blur);
  }
  if (settings.scale !== previous.scale) {
    applyZoom();
    if (lastContentHeight !== null) {
      fitWindow(lastContentHeight);
    }
  }
  if (cornerRequested || settings.displayId !== previous.displayId) {
    positionWindow();
  }
  refreshTrayMenu();
  return publicState();
});

ipcMain.on("window:fit", (_event, payload) => {
  if (payload && typeof payload === "object") {
    fitWindow(payload.height);
  }
});

ipcMain.on("window:hide", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
});

ipcMain.handle("stats:get", async () => {
  try {
    return { ok: true, data: await fetchStats(settings.apiUrl) };
  } catch (error) {
    return { ok: false, error: error.message || "offline" };
  }
});

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    createWindow();
    const reposition = () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }
      const before = settings.displayId;
      const displays = screen.getAllDisplays();
      if (before !== null && !displays.some((display) => display.id === before)) {
        settings = sanitizeSettings({ displayId: null }, settings);
        saveSettings(settingsFile, settings);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("settings:changed", publicState());
        }
      }
      const [width, height] = mainWindow.getSize();
      const bounds = savedBounds(width, height) || cornerBounds(width, height);
      applyWindowBounds(bounds);
      persistWindowPosition();
    };
    screen.on("display-metrics-changed", reposition);
    screen.on("display-added", reposition);
    screen.on("display-removed", reposition);
  });

  app.on("before-quit", () => {
    isQuitting = true;
    if (saveMoveTimer) {
      clearTimeout(saveMoveTimer);
      saveMoveTimer = null;
    }
    persistWindowPosition();
  });

  app.on("session-end", () => {
    isQuitting = true;
    if (saveMoveTimer) {
      clearTimeout(saveMoveTimer);
      saveMoveTimer = null;
    }
    persistWindowPosition();
  });

  app.on("window-all-closed", () => {
    // The tray icon keeps the app alive until the user chooses Выход.
  });
}
