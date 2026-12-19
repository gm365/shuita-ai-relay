import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const indexFixture = {
  schema_version: 1,
  generated_at: "2026-12-19 04:00 UTC",
  updated: "2026-12-19 03:10 UTC",
  usd_cny: 7.2,
  stats: {
    sites: 2,
    probed_sites: 1,
    top_sites: 1,
    models: 2,
    changes_14d: 2,
    updated: "2026-12-19 03:10 UTC",
  },
  sites: [
    {
      rank: 1,
      slug: "alpha-relay",
      name: "Alpha API",
      url_host: "alpha.example",
      engine: "sub2api",
      tier: "top",
      score: 86,
      score_parts: { ok: 28, price: 22, ttft: 18, clean: 15, exp: 3 },
      recharge: 1,
      min_topup: "¥5",
      listed: "2026-10-01",
      models_n: 68,
      groups_n: 3,
      cn_direct: true,
      pay: ["alipay", "wechat"],
      invoice: true,
      refund: "未用可退",
      prices: { openai: 0.4, anthropic: 0.8 },
      tested: { group: "GPT 满血", vendor: "openai", cny: 0.5, nominal: 0.5, src: "paid" },
      paid: { group: "GPT 满血", vendor: "openai", cny: 0.5, nominal: 0.5, rate: 0.5, mult: 0.5, diff: 0, model: "gpt-6-astra" },
      probe: {
        n24: 24, ok24: 1, n7d: 168, ok7d: 0.994, ttft: 980, ttft7d: 1020, ttft7d_p90: 1450,
        tps: 58, fail_streak: 0, good_days: 28, in_tokens: 20, model: "gpt-6-astra",
      },
      otter: { model: "gpt-6-astra", tools_ok: true, ttft_ms: 1100, total_ms: 8200, out_tokens: 1800 },
      flags: [{ kind: "clean", value: 1 }, { kind: "billing_ok", value: 1 }],
      changes_n: 2,
    },
    {
      rank: 2,
      slug: "beta-relay",
      name: "Beta Relay",
      url_host: "beta.example",
      engine: "newapi",
      tier: "fair",
      score: 59,
      score_cap: "severe_hidden",
      recharge: 2,
      min_topup: "$10",
      listed: "2026-12-01",
      models_n: 30,
      groups_n: 1,
      cn_direct: false,
      pay: ["usdt"],
      invoice: false,
      refund: false,
      prices: { anthropic: 1.2 },
      tested: null,
      paid: null,
      probe: {
        n24: 24, ok24: 0.92, n7d: 168, ok7d: 0.94, ttft: 2400, ttft7d: 2500, ttft7d_p90: 3800,
        tps: 30, fail_streak: 2, good_days: 10, in_tokens: 6200, hidden_rate: 0.95, hidden_tokens: 6200, severe_rate: 0.9,
      },
      otter: null,
      flags: [{ kind: "hidden_tokens", value: 6200, rate: 0.95 }],
      changes_n: 0,
    },
  ],
  recent_changes: [
    { slug: "alpha-relay", site_name: "Alpha API", grp: "Claude 标准", at: "2026-12-18 10:00", old_rate: 1.0, new_rate: 0.8 },
    { slug: "alpha-relay", site_name: "Alpha API", grp: "GPT 满血", at: "2026-12-17 08:00", old_rate: 0.4, new_rate: 0.5 },
  ],
};

const modelsFixture = {
  schema_version: 1,
  generated_at: "2026-12-19 04:00 UTC",
  updated: "2026-12-19 03:10 UTC",
  usd_cny: 7.2,
  models: [
    {
      id: "claude-opus-5-5",
      slug: "claude-opus-5-5",
      name: "Claude Opus 5.5",
      vendor: "anthropic",
      official: { in: 36, cache: 3.6, w5m: 45, out: 180, usd: [5, 25], checked: "2026-12-01" },
      sites_count: 2,
      min_in: 4.0,
      min_out: 20.0,
      min_site: { slug: "alpha-relay", name: "Alpha API", group: "Claude 标准", tier: "top", score: 86 },
    },
    {
      id: "gpt-6-astra",
      slug: "gpt-6-astra",
      name: "GPT-6 Astra",
      vendor: "openai",
      official: { in: 14.4, cache: 3.6, out: 57.6, usd: [2, 8], checked: "2026-12-01" },
      sites_count: 1,
      min_in: 1.0,
      min_out: 4.0,
      min_site: { slug: "alpha-relay", name: "Alpha API", group: "GPT 满血", tier: "top", score: 86 },
    },
  ],
  subscriptions: {
    anthropic: [
      { sku: "claude_pro", label: "Claude Pro", price: 138 },
      { sku: "claude_5x", label: "Claude Max 5X", price: 780 },
    ],
    openai: [{ sku: "gpt_plus_topup", label: "ChatGPT Plus", price: 100 }],
  },
};

const alphaSiteFixture = {
  schema_version: 1,
  generated_at: "2026-12-19 04:00 UTC",
  updated: "2026-12-19 03:10 UTC",
  usd_cny: 7.2,
  site: indexFixture.sites[0],
  groups: [
    {
      name: "GPT 满血",
      vendor: "openai",
      cny: 0.5,
      n: 20,
      rate: 0.5,
      probe: { n24: 24, ok24: 1, n7d: 168, ok7d: 0.994, ttft: 980, tps: 58, mult: 0.5, in_tokens: 20, model: "gpt-6-astra" },
    },
    { name: "Claude 标准", vendor: "anthropic", cny: 0.8, n: 12 },
  ],
  models: [
    { id: "claude-opus-5-5", slug: "claude-opus-5-5", name: "Claude Opus 5.5", vendor: "anthropic", in: 4.0, out: 20.0, group: "Claude 标准" },
  ],
  changes: indexFixture.recent_changes,
};

const opusModelFixture = {
  schema_version: 1,
  generated_at: "2026-12-19 04:00 UTC",
  updated: "2026-12-19 03:10 UTC",
  usd_cny: 7.2,
  id: "claude-opus-5-5",
  slug: "claude-opus-5-5",
  name: "Claude Opus 5.5",
  vendor: "anthropic",
  official: modelsFixture.models[0].official,
  offers: [
    {
      slug: "alpha-relay",
      name: "Alpha API",
      tier: "top",
      score: 86,
      min_topup: "¥5",
      cn_direct: true,
      pay: ["alipay", "wechat"],
      flags: [{ kind: "clean", value: 1 }],
      best: { group: "Claude 标准", in: 4.0, out: 20.0, cny: 0.8, paid_in: 4.0 },
      more_count: 0,
      more: [],
      probe: { n24: 24, ok24: 1, ttft: 980, model: "gpt-6-astra" },
    },
    {
      slug: "beta-relay",
      name: "Beta Relay",
      tier: "fair",
      score: 59,
      min_topup: "$10",
      cn_direct: false,
      pay: ["usdt"],
      flags: [{ kind: "hidden_tokens", value: 6200, rate: 0.95 }],
      best: { group: "默认分组", in: 6.0, out: 30.0, cny: 1.2 },
      more_count: 0,
      more: [],
      probe: { n24: 24, ok24: 0.92, ttft: 2400 },
    },
  ],
};

test("ai-relay-mcp 通过查询切片跑通全部六个工具并保持 5 分钟缓存", { timeout: 20_000 }, async () => {
  const requests = [];
  const fixture = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://fixture").pathname;
    requests.push({ pathname, ua: req.headers["user-agent"] });
    const bodies = {
      "/api/mcp/relay/index.json": indexFixture,
      "/api/mcp/relay/models.json": modelsFixture,
      "/api/mcp/relay/site/alpha-relay.json": alphaSiteFixture,
      "/api/mcp/relay/model/claude-opus-5-5.json": opusModelFixture,
    };
    const body = bodies[pathname];
    res.writeHead(body ? 200 : 404, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body ?? { error: "not found" }));
  });
  await new Promise((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  const address = fixture.address();
  assert.ok(address && typeof address === "object");

  const child = spawn(process.execPath, ["dist/index.js"], {
    cwd: root,
    env: { ...process.env, AI_RELAY_SITE: `http://127.0.0.1:${address.port}` },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(String(chunk)));
  const lines = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  lines.on("line", (line) => {
    const message = JSON.parse(line);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject, timer } = pending.get(message.id);
    clearTimeout(timer);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  });

  let nextId = 0;
  function rpc(method, params) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} 超时；stderr=${stderr.join("")}`));
      }, 8_000);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  const call = (name, args = {}) => rpc("tools/call", { name, arguments: args });

  try {
    await rpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "ai-relay-mcp-test", version: "1.0.0" },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

    // 1. list_relays（条件筛选）
    const list = await call("list_relays", { cn_direct: true, cn_pay: true, no_hidden: true, max_topup_cny: 10 });
    assert.equal(list.structuredContent.total_matched, 1);
    assert.equal(list.structuredContent.sites[0].slug, "alpha-relay");
    assert.equal(list.structuredContent.sites[0].score, 86);

    // 2. get_relay_detail（模糊匹配站名）
    const detail = await call("get_relay_detail", { site: "Alpha" });
    assert.equal(detail.structuredContent.slug, "alpha-relay");
    assert.equal(detail.structuredContent.otter.tools_ok, true);
    assert.equal(detail.structuredContent.groups.length, 2);

    // 3. compare_model_prices（排除隐藏提示词）
    const cmp = await call("compare_model_prices", { model: "opus", no_hidden: true });
    assert.equal(cmp.structuredContent.model_id, "claude-opus-5-5");
    assert.equal(cmp.structuredContent.total_sites, 1);
    assert.equal(cmp.structuredContent.offers[0].slug, "alpha-relay");
    assert.equal(cmp.structuredContent.offers[0].in_cny, 4.0);

    // 4. list_models
    const models = await call("list_models", { vendor: "claude" });
    assert.equal(models.structuredContent.total, 1);
    assert.equal(models.structuredContent.models[0].id, "claude-opus-5-5");

    // 5. estimate_monthly_cost（复用官方价与关联订阅价）
    const est = await call("estimate_monthly_cost", { model: "claude-opus-5-5", preset: "daily_coding" });
    assert.ok(est.structuredContent.official_monthly_cny > 0);
    assert.equal(est.structuredContent.subscriptions.length, 2);
    assert.equal(est.structuredContent.relay_estimates[0].slug, "alpha-relay");
    assert.ok(est.structuredContent.relay_estimates[0].monthly_cny < est.structuredContent.official_monthly_cny);

    // 6. get_recent_rate_changes（仅看降价）
    const changes = await call("get_recent_rate_changes", { direction: "down" });
    assert.equal(changes.structuredContent.stats.sites, 2);
    assert.equal(changes.structuredContent.changes.length, 1);
    assert.equal(changes.structuredContent.changes[0].direction, "down");

    // 缺失站点报错清晰
    const missing = await call("get_relay_detail", { site: "no-such-relay" });
    assert.equal(missing.isError, true);
    assert.match(missing.content[0].text, /未找到/);

    // 校验切片路径、缓存命中与 UA
    const paths = requests.map((r) => r.pathname);
    assert.ok(paths.every((p) => p.startsWith("/api/mcp/relay/")));
    assert.equal(paths.filter((p) => p === "/api/mcp/relay/index.json").length, 1, "index.json 应走 5 分钟缓存");
    assert.equal(paths.filter((p) => p === "/api/mcp/relay/models.json").length, 1, "models.json 应走 5 分钟缓存");
    assert.equal(paths.filter((p) => p === "/api/mcp/relay/model/claude-opus-5-5.json").length, 1, "单模型切片应走 5 分钟缓存");
    assert.ok(requests.every((r) => r.ua === "shuita-mcp/relay-1.0.0 (+https://shuita.xyz)"));
  } finally {
    lines.close();
    child.kill();
    await new Promise((resolve) => fixture.close(resolve));
    for (const { timer } of pending.values()) clearTimeout(timer);
  }
});
