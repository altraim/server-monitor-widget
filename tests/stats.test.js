const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { buildStatsUrl, fetchStats } = require("../src/stats");

test("buildStatsUrl adds cache-busting timestamp and keeps query params", () => {
  const url = new URL(buildStatsUrl("https://example.com/api/stats?token=abc", 123));
  assert.equal(url.origin + url.pathname, "https://example.com/api/stats");
  assert.equal(url.searchParams.get("token"), "abc");
  assert.equal(url.searchParams.get("t"), "123");
});

test("buildStatsUrl rejects non-http protocols", () => {
  assert.throws(() => buildStatsUrl("file:///etc/passwd", 123), /invalid API URL/);
});

test("fetchStats reads JSON from configured URL", async (t) => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ host: "test-host", path: request.url }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());

  const { port } = server.address();
  const data = await fetchStats(`http://127.0.0.1:${port}/api/stats`);
  assert.equal(data.host, "test-host");
  assert.match(data.path, /^\/api\/stats\?t=\d+$/);
});
