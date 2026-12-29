(() => {
  const POLL_MS = 2000;
  const CLOCK_MS = 1000;
  const COLOR_KEYS = ["cpu", "ram", "storage", "temp"];
  const DEFAULT_API_URL = "https://altraim.su/spy/api/stats";
  const MAX_URL_LENGTH = 2048;

  const byId = (id) => document.getElementById(id);

  const els = {
    widget: byId("widget"),
    mainView: byId("main-view"),
    settingsView: byId("settings-view"),
    settingsBack: byId("settings-back"),
    statusDot: byId("status-dot"),
    host: byId("host"),
    stamp: byId("stamp"),
    displaySelect: byId("display-select"),
    apiUrl: byId("api-url"),
    apiApply: byId("api-apply"),
    apiReset: byId("api-reset"),
    apiMessage: byId("api-message"),
    scale: byId("scale"),
    scaleValue: byId("scale-value"),
    transparency: byId("transparency"),
    transparencyValue: byId("transparency-value"),
    blurToggle: byId("blur-toggle"),
    windowBorderToggle: byId("window-border-toggle"),
    textOutlineToggle: byId("text-outline-toggle"),
    textContrast: byId("text-contrast"),
    textContrastValue: byId("text-contrast-value"),
    autoStartToggle: byId("autostart-toggle"),
    dragToggle: byId("drag-toggle"),
    paletteGrid: byId("palette-grid"),
    colorInputs: [...document.querySelectorAll('input[type="color"][data-color]')],
    cornerButtons: [...document.querySelectorAll("[data-corner]")],
  };

  const state = {
    settings: null,
    palettes: {},
    displays: [],
    defaultApiUrl: DEFAULT_API_URL,
  };

  const bridge = window.widget && typeof window.widget.getState === "function"
    ? window.widget
    : createPreviewBridge();

  function createPreviewBridge() {
    const settings = {
      apiUrl: DEFAULT_API_URL,
      corner: "top-right",
      displayId: null,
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
    const displays = [
      { id: 1, label: "Основной монитор — 1920×1080", primary: true },
      { id: 2, label: "Второй монитор — 2560×1440", primary: false },
    ];
    const snapshot = () => ({
      settings: { ...settings, custom: { ...settings.custom } },
      palettes: PALETTES,
      displays,
      defaultApiUrl: DEFAULT_API_URL,
    });
    const sample = {
      cpu: 12.4,
      ram: 36.2,
      storage: 22.4,
      temperatures: { cpu: 42.1, gpu: 40.5, nvme: 52.8, ram: 47.2 },
      host: "altraim-F1",
    };
    return {
      getState: async () => snapshot(),
      getStats: async () => ({ ok: true, data: { ...sample, time: Math.floor(Date.now() / 1000) } }),
      updateSettings: async (patch) => {
        Object.assign(settings, patch);
        if (patch.custom) {
          settings.custom = { ...settings.custom, ...patch.custom };
        }
        return snapshot();
      },
      fit: () => {},
      hide: () => {},
      onOpenSettings: () => () => {},
      onSettingsChanged: () => () => {},
    };
  }

  function normalizeApiUrl(value) {
    const trimmed = String(value).trim();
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

  function hexToRgbTriplet(hex) {
    const value = String(hex).replace("#", "");
    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    return `${red}, ${green}, ${blue}`;
  }

  function clampChannel(value) {
    return Math.max(0, Math.min(255, Math.round(value)));
  }

  function adjustContrast(hex, level) {
    const value = String(hex).replace("#", "");
    const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
    const factor = level / 100;
    const adjusted = channels.map((channel) => clampChannel((channel - 128) * factor + 128));
    return `#${adjusted.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }

  function applyTextContrast(level) {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--text", adjustContrast("#e8edf2", level));
    rootStyle.setProperty("--muted", adjustContrast("#9aa4b0", level));
    rootStyle.setProperty("--dim", adjustContrast("#68717c", level));
  }

  function activePalette() {
    const paletteId = state.settings.palette;
    if (paletteId === "custom") {
      return {
        tint: PALETTES.graphite.tint,
        colors: state.settings.custom,
      };
    }
    return state.palettes[paletteId] || state.palettes.graphite;
  }

  function applyTheme() {
    if (!state.settings) {
      return;
    }
    const palette = activePalette();
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--tint-rgb", hexToRgbTriplet(palette.tint));
    const alpha = Math.max(0.15, 1 - state.settings.transparency / 100);
    rootStyle.setProperty("--surface-alpha", alpha.toFixed(2));
    const textContrast = state.settings.textContrast ?? 100;
    for (const key of COLOR_KEYS) {
      rootStyle.setProperty(`--${key}`, adjustContrast(palette.colors[key], textContrast));
    }
    const contrast = (state.settings.textContrast ?? 100) / 100;
    rootStyle.setProperty("--text-contrast", contrast.toFixed(2));
    applyTextContrast(state.settings.textContrast ?? 100);
    document.body.classList.toggle("no-blur", !state.settings.blur);
    document.body.classList.toggle("drag-locked", state.settings.dragLocked);
    document.body.classList.toggle("no-window-border", !state.settings.windowBorder);
    document.body.classList.toggle("text-outline", Boolean(state.settings.textOutline));
    syncControls(palette);
  }

  function syncControls(palette) {
    const settings = state.settings;

    els.transparency.value = String(settings.transparency);
    els.transparencyValue.textContent = `${settings.transparency}%`;
    els.scale.value = String(settings.scale);
    els.scaleValue.textContent = `${settings.scale}%`;
    els.blurToggle.checked = settings.blur;
    els.windowBorderToggle.checked = settings.windowBorder;
    els.textOutlineToggle.checked = settings.textOutline;
    els.textContrast.value = String(settings.textContrast ?? 100);
    els.textContrastValue.textContent = `${settings.textContrast ?? 100}%`;
    els.autoStartToggle.checked = settings.autoStart;
    els.dragToggle.checked = !settings.dragLocked;
    els.displaySelect.value = settings.displayId === null ? "" : String(settings.displayId);
    if (document.activeElement !== els.apiUrl) {
      els.apiUrl.value = settings.apiUrl;
    }

    for (const button of els.cornerButtons) {
      button.classList.toggle("active", button.dataset.corner === settings.corner);
    }

    for (const button of els.paletteGrid.querySelectorAll("[data-palette]")) {
      button.classList.toggle("active", button.dataset.palette === settings.palette);
    }

    for (const input of els.colorInputs) {
      input.value = palette.colors[input.dataset.color];
    }
  }

  function renderDisplayOptions() {
    const options = [];
    const primaryOption = document.createElement("option");
    primaryOption.value = "";
    primaryOption.textContent = "Авто (основной)";
    options.push(primaryOption);

    for (const display of state.displays) {
      const option = document.createElement("option");
      option.value = String(display.id);
      option.textContent = `${display.label}${display.primary ? " (основной)" : ""}`;
      options.push(option);
    }
    els.displaySelect.replaceChildren(...options);
  }

  function createPaletteButton(id, name, colors) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "palette-btn";
    button.dataset.palette = id;

    const swatch = document.createElement("span");
    swatch.className = "swatch";
    for (const key of COLOR_KEYS) {
      const part = document.createElement("span");
      part.style.background = colors[key];
      swatch.append(part);
    }

    const label = document.createElement("span");
    label.className = "palette-name";
    label.textContent = name;

    button.append(swatch, label);
    button.addEventListener("click", () => {
      updateSettings({ palette: id }, true);
    });
    return button;
  }

  function renderPaletteButtons() {
    els.paletteGrid.replaceChildren();
    for (const [id, palette] of Object.entries(state.palettes)) {
      els.paletteGrid.append(createPaletteButton(id, palette.name, palette.colors));
    }
    const customButton = createPaletteButton("custom", "Своя", state.settings.custom);
    customButton.dataset.customSwatch = "true";
    els.paletteGrid.append(customButton);
  }

  function updateCustomSwatch() {
    const button = els.paletteGrid.querySelector('[data-palette="custom"]');
    if (!button) {
      return;
    }
    const parts = button.querySelectorAll(".swatch span");
    COLOR_KEYS.forEach((key, index) => {
      if (parts[index]) {
        parts[index].style.background = state.settings.custom[key];
      }
    });
  }

  let fitFrame = 0;

  function requestFit() {
    if (fitFrame) {
      cancelAnimationFrame(fitFrame);
    }
    fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      const height = els.widget.getBoundingClientRect().height;
      if (height > 0) {
        bridge.fit(height);
      }
    });
  }

  let pendingPatch = {};
  let saveTimer = 0;

  function setApiMessage(text, isError = false) {
    els.apiMessage.textContent = text;
    els.apiMessage.classList.toggle("error", isError);
    requestFit();
  }

  function applyApiUrl() {
    const apiUrl = normalizeApiUrl(els.apiUrl.value);
    if (!apiUrl) {
      setApiMessage("нужен адрес http:// или https://", true);
      return;
    }
    els.apiUrl.value = apiUrl;
    setApiMessage("адрес сохранён", false);
    updateSettings({ apiUrl }, true);
  }

  async function flushSettings() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = 0;
    }
    const patch = pendingPatch;
    pendingPatch = {};
    if (Object.keys(patch).length === 0) {
      return;
    }
    try {
      await bridge.updateSettings(patch);
      if (Object.hasOwn(patch, "apiUrl")) {
        pollStats();
      }
    } catch (error) {
      console.warn("server-monitor-widget: settings save failed", error);
    }
  }

  function updateSettings(patch, immediate = false) {
    const current = state.settings;
    state.settings = { ...current, ...patch };
    if (patch.custom) {
      state.settings.custom = { ...current.custom, ...patch.custom };
    }

    applyTheme();
    if (patch.palette === "custom" || patch.custom) {
      updateCustomSwatch();
    }

    pendingPatch = { ...pendingPatch, ...patch };
    if (patch.custom) {
      pendingPatch.custom = { ...state.settings.custom };
    }

    if (immediate) {
      flushSettings();
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSettings, 140);
  }

  function applyStatePayload(payload) {
    if (!payload || typeof payload !== "object" || !payload.settings) {
      return;
    }
    state.settings = payload.settings;
    if (payload.palettes) {
      state.palettes = payload.palettes;
    }
    if (payload.defaultApiUrl) {
      state.defaultApiUrl = payload.defaultApiUrl;
    }
    if (Array.isArray(payload.displays)) {
      state.displays = payload.displays;
      renderDisplayOptions();
    }
    renderPaletteButtons();
    applyTheme();
    requestFit();
  }

  function setOnline(online) {
    els.statusDot.classList.toggle("offline", !online);
    els.statusDot.title = online ? "online" : "offline";
  }

  function paintMetric(key, raw, unit) {
    const valueEl = byId(`val-${key}`);
    const fillEl = byId(`fill-${key}`);
    const value = Number(raw);
    const hasValue = raw !== null && raw !== undefined && Number.isFinite(value);
    fillEl.style.width = hasValue ? `${Math.max(0, Math.min(100, value))}%` : "0%";
    valueEl.textContent = hasValue ? `${Math.round(value)}${unit}` : "--";
  }

  function paintStats(data) {
    paintMetric("cpu", data.cpu, "%");
    paintMetric("ram", data.ram, "%");
    paintMetric("storage", data.storage, "%");

    const temps = data.temperatures || {};
    paintMetric("temp-cpu", temps.cpu, "°C");
    paintMetric("temp-gpu", temps.gpu, "°C");
    paintMetric("temp-nvme", temps.nvme, "°C");
    paintMetric("temp-ram", temps.ram, "°C");

    if (data.host) {
      els.host.textContent = data.host;
    }
  }

  let pollToken = 0;

  async function pollStats() {
    const token = ++pollToken;
    try {
      const result = await bridge.getStats();
      if (token !== pollToken) {
        return;
      }
      if (!result || !result.ok || !result.data) {
        throw new Error(result && result.error ? result.error : "offline");
      }
      paintStats(result.data);
      setOnline(true);
    } catch {
      if (token === pollToken) {
        setOnline(false);
      }
    }
  }

  function updateClock() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    els.stamp.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function showView(view) {
    const showSettings = view === "settings";
    els.mainView.hidden = showSettings;
    els.settingsView.hidden = !showSettings;
    requestFit();
  }

  function bindEvents() {
    els.settingsBack.addEventListener("click", () => showView("main"));

    for (const button of els.cornerButtons) {
      button.addEventListener("click", () => {
        updateSettings({ corner: button.dataset.corner }, true);
      });
    }

    els.displaySelect.addEventListener("change", () => {
      const raw = els.displaySelect.value;
      updateSettings({ displayId: raw === "" ? null : Number(raw) }, true);
    });

    els.apiApply.addEventListener("click", applyApiUrl);
    els.apiReset.addEventListener("click", () => {
      els.apiUrl.value = state.defaultApiUrl;
      setApiMessage("", false);
      updateSettings({ apiUrl: state.defaultApiUrl }, true);
    });
    els.apiUrl.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyApiUrl();
      } else if (event.key === "Escape") {
        els.apiUrl.value = state.settings.apiUrl;
        setApiMessage("", false);
      }
    });

    els.scale.addEventListener("input", () => {
      updateSettings({ scale: Number(els.scale.value) });
    });

    els.transparency.addEventListener("input", () => {
      updateSettings({ transparency: Number(els.transparency.value) });
    });

    els.blurToggle.addEventListener("change", () => {
      updateSettings({ blur: els.blurToggle.checked }, true);
    });

    els.windowBorderToggle.addEventListener("change", () => {
      updateSettings({ windowBorder: els.windowBorderToggle.checked }, true);
    });

    els.textOutlineToggle.addEventListener("change", () => {
      updateSettings({ textOutline: els.textOutlineToggle.checked }, true);
    });

    els.textContrast.addEventListener("input", () => {
      updateSettings({ textContrast: Number(els.textContrast.value) });
    });

    els.autoStartToggle.addEventListener("change", () => {
      updateSettings({ autoStart: els.autoStartToggle.checked }, true);
    });

    els.dragToggle.addEventListener("change", () => {
      updateSettings({ dragLocked: !els.dragToggle.checked }, true);
    });

    for (const input of els.colorInputs) {
      input.addEventListener("input", () => {
        const currentColors = activePalette().colors;
        const nextColors = {
          ...currentColors,
          [input.dataset.color]: input.value,
        };
        updateSettings({ palette: "custom", custom: nextColors });
      });
    }

    bridge.onOpenSettings(() => showView("settings"));
    bridge.onSettingsChanged((payload) => applyStatePayload(payload));
    window.addEventListener("resize", requestFit);
  }

  async function init() {
    const loaded = await bridge.getState();
    state.settings = loaded.settings;
    state.palettes = loaded.palettes;
    state.displays = Array.isArray(loaded.displays) ? loaded.displays : [];
    state.defaultApiUrl = loaded.defaultApiUrl || DEFAULT_API_URL;
    renderDisplayOptions();
    renderPaletteButtons();
    applyTheme();
    bindEvents();
    requestFit();

    updateClock();
    setInterval(updateClock, CLOCK_MS);
    pollStats();
    setInterval(pollStats, POLL_MS);

    if (new URLSearchParams(window.location.search).has("settings")) {
      showView("settings");
    }
  }

  init().catch((error) => {
    console.error("server-monitor-widget: init failed", error);
  });
})();
