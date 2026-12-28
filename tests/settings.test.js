const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { FALLBACK_STATS_URL } = require("../src/stats");
const {
  normalizeApiUrl,
  sanitizeSettings,
  loadSettings,
} = require("../src/settings");

test("normalizeApiUrl accepts http and https URLs", () => {
  assert.equal(normalizeApiUrl("https://example.com/api/stats"), "https://example.com/api/stats");
  assert.equal(normalizeApiUrl("  http://127.0.0.1:8080/api/stats  "), "http://127.0.0.1:8080/api/stats");
  assert.equal(normalizeApiUrl("https://example.com"), "https://example.com/");
});

test("normalizeApiUrl rejects non-http URLs and empty values", () => {
  assert.equal(normalizeApiUrl("ftp://example.com/api"), null);
  assert.equal(normalizeApiUrl("javascript:alert(1)"), null);
  assert.equal(normalizeApiUrl(""), null);
  assert.equal(normalizeApiUrl("not a url"), null);
});

test("sanitizeSettings normalizes fields and keeps defaults", () => {
  const clean = sanitizeSettings({
    apiUrl: " https://example.com/api/stats ",
    corner: "bottom-left",
    displayId: 12,
    scale: 250,
    transparency: 200,
    blur: false,
    autoStart: true,
    dragLocked: true,
    palette: "ocean",
    custom: { cpu: "#ABCDEF", ram: "bad" },
  });

  assert.equal(clean.apiUrl, "https://example.com/api/stats");
  assert.equal(clean.corner, "bottom-left");
  assert.equal(clean.displayId, 12);
  assert.equal(clean.scale, 130);
  assert.equal(clean.transparency, 85);
  assert.equal(clean.blur, false);
  assert.equal(clean.autoStart, true);
  assert.equal(clean.dragLocked, true);
  assert.equal(clean.palette, "ocean");
  assert.equal(clean.custom.cpu, "#abcdef");
  assert.match(clean.custom.ram, /^#[0-9a-f]{6}$/);
});

test("sanitizeSettings keeps previous API URL when patch is invalid", () => {
  const base = sanitizeSettings({ apiUrl: "http://127.0.0.1:8080/api/stats" });
  const clean = sanitizeSettings({ apiUrl: "ftp://bad.example/api" }, base);
  assert.equal(clean.apiUrl, "http://127.0.0.1:8080/api/stats");
});

test("loadSettings returns valid defaults when file is missing", () => {
  const filePath = path.join(os.tmpdir(), `server-monitor-widget-missing-${Date.now()}.json`);
  const settings = loadSettings(filePath);
  assert.ok(normalizeApiUrl(settings.apiUrl));
  if (!process.env.WIDGET_STATS_URL) {
    assert.equal(sanitizeSettings({}).apiUrl, FALLBACK_STATS_URL);
  }
  assert.equal(settings.corner, "top-right");
  assert.equal(settings.scale, 100);
});
