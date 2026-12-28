const FALLBACK_STATS_URL = "https://altraim.su/spy/api/stats";
const DEFAULT_STATS_URL = process.env.WIDGET_STATS_URL || FALLBACK_STATS_URL;
const TIMEOUT_MS = 4500;

function buildStatsUrl(apiUrl, timestamp = Date.now()) {
  const url = new URL(apiUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("invalid API URL");
  }
  url.searchParams.set("t", String(timestamp));
  return url.toString();
}

async function fetchStats(apiUrl = DEFAULT_STATS_URL) {
  const url = buildStatsUrl(apiUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "ServerMonitorWidget/1.0",
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || typeof data !== "object") {
      throw new Error("invalid API response");
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  FALLBACK_STATS_URL,
  DEFAULT_STATS_URL,
  buildStatsUrl,
  fetchStats,
};
