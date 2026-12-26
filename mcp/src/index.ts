#!/usr/bin/env node

/**
 * ai-relay-mcp — 水獭 AI API 中转站实测比价 MCP Server
 *
 * 在本地运行，从 shuita.xyz 读取公开中转站行情摘要（前排站点榜、模型目录、单模型 Top 3 精选报价与月度费用估算），
 * 本地缓存 5 分钟，无需 API Key。完整实时榜单与 7 天实测明细请访问 https://shuita.xyz/relay。
 *
 * 用法：
 *   npx -y ai-relay-mcp
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

const VERSION = "1.1.0";
// 测试可用 AI_RELAY_SITE 指向本地 fixture；生产缺省始终为官方站点。
const SITE = (process.env.AI_RELAY_SITE || "https://shuita.xyz").replace(/\/$/, "");
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 分钟本地缓存（站点每小时更新）
const FETCH_TIMEOUT_MS = 10_000;
const USER_AGENT = `shuita-mcp/relay-${VERSION} (+https://shuita.xyz)`;

// ---------------------------------------------------------------------------
// 数据结构（与 shuita.xyz /api/mcp/relay/* 严格同构）
// ---------------------------------------------------------------------------

interface ScoreParts {
  ok?: number;
  price?: number;
  ttft?: number;
  clean?: number;
  exp?: number;
}

interface TestedInfo {
  group: string;
  vendor: string | null;
  cny: number | null;
  nominal: number | null;
  src: string | null;
}

interface PaidInfo {
  group: string;
  vendor: string | null;
  cny: number | null;
  nominal: number | null;
  rate: number | null;
  mult: number | null;
  diff: number | null;
  model?: string;
}

interface ProbeSummary {
  n24: number;
  ok24: number | null;
  n7d: number | null;
  ok7d: number | null;
  ttft: number | null;
  ttft7d: number | null;
  ttft7d_p90: number | null;
  tps: number | null;
  fail_streak: number | null;
  good_days: number | null;
  in_tokens: number | null;
  hidden_rate?: number;
  hidden_tokens?: number;
  severe_rate?: number;
  paused?: string;
  model?: string;
  days?: Array<[string, number, number]>;
}

interface OtterSummary {
  model?: string;
  tools_ok?: boolean;
  ttft_ms?: number;
  total_ms?: number;
  out_tokens?: number;
  tps?: number;
  tested_at?: string;
}

interface SiteFlag {
  kind: string;
  value?: number;
  rate?: number;
  group?: string;
  model?: string;
}

interface RelaySiteSummary {
  rank: number;
  slug: string;
  name: string;
  url_host?: string;
  engine?: string;
  tier: string;
  watch?: string;
  score: number | null;
  score_parts?: ScoreParts;
  score_cap?: string;
  recharge: number | null;
  min_topup: string | null;
  listed: string | null;
  stale?: boolean;
  reverse?: boolean;
  models_n: number | null;
  groups_n: number;
  cn_direct: boolean | null;
  pay: string[];
  invoice: boolean | string | null;
  refund: boolean | string | null;
  prices: Record<string, number>;
  tested: TestedInfo | null;
  paid: PaidInfo | null;
  probe: ProbeSummary | null;
  otter: OtterSummary | null;
  flags: SiteFlag[];
  changes_n: number;
  disclosure?: Record<string, unknown>;
}

interface RateChange {
  slug?: string;
  site_name?: string;
  grp?: string;
  group?: string;
  at: string;
  old_rate?: number | null;
  old?: number | null;
  new_rate?: number | null;
  new?: number | null;
}

interface RelayIndexData {
  schema_version: number;
  generated_at: string | null;
  updated: string | null;
  usd_cny: number | null;
  stats: {
    sites: number;
    probed_sites: number;
    top_sites: number;
    models: number;
    changes_14d: number;
    updated: string | null;
  };
  sites: RelaySiteSummary[];
  recent_changes: RateChange[];
}

interface OfficialPrice {
  in: number;
  cache: number | null;
  out: number;
  w5m?: number;
  usd: [number, number] | null;
  note?: string;
  source?: string;
  checked?: string;
}

interface ModelCatalogItem {
  id: string;
  slug: string;
  name: string;
  vendor: string;
  official: OfficialPrice | null;
  sites_count: number;
  min_in: number;
  min_out: number;
  min_site: {
    slug: string;
    name: string;
    group: string;
    tier: string;
    score: number | null;
  };
}

interface SubscriptionRef {
  sku: string;
  label: string;
  price: number;
}

interface RelayModelsData {
  schema_version: number;
  generated_at: string | null;
  updated: string | null;
  usd_cny: number | null;
  models: ModelCatalogItem[];
  subscriptions: Record<string, SubscriptionRef[]>;
}

interface GroupProbe {
  n24: number;
  ok24: number | null;
  n7d: number | null;
  ok7d: number | null;
  ttft: number | null;
  tps: number | null;
  mult: number | null;
  in_tokens: number | null;
  hidden_rate?: number;
  hidden_tokens?: number;
  severe_rate?: number;
  model?: string;
}

interface RelayGroup {
  name: string;
  vendor: string;
  cny: number | null;
  n: number | null;
  promo?: boolean;
  peak?: unknown;
  note?: string;
  ok?: number;
  cache?: number;
  req?: number;
  rate?: number | null;
  probe?: GroupProbe;
}

interface RelaySiteDetail {
  schema_version: number;
  generated_at: string | null;
  updated: string | null;
  usd_cny: number | null;
  site: RelaySiteSummary;
  groups: RelayGroup[];
  models: Array<{ id: string; slug: string; name: string; vendor: string; in: number; out: number; group: string }>;
  changes: RateChange[];
}

interface ModelOffer {
  slug: string;
  name: string;
  tier: string;
  watch?: string;
  score: number | null;
  score_cap?: string;
  min_topup: string | null;
  cn_direct: boolean | null;
  pay: string[];
  flags: SiteFlag[];
  best: {
    group: string;
    in: number;
    out: number;
    cny: number | null;
    paid_in?: number;
    probe?: { ok24: number | null; ttft: number | null; tps: number | null; mult: number | null; rate: number | null };
  };
  more_count: number;
  more: Array<{ group: string; in: number; out: number; cny: number | null }>;
  probe: { n24: number; ok24: number | null; ttft: number | null; paused?: string; model?: string } | null;
}

interface RelayModelDetail {
  schema_version: number;
  generated_at: string | null;
  updated: string | null;
  usd_cny: number | null;
  id: string;
  slug: string;
  name: string;
  vendor: string;
  official: OfficialPrice | null;
  offers: ModelOffer[];
}

// ---------------------------------------------------------------------------
// 常量与工具函数
// ---------------------------------------------------------------------------

const TIER_LABELS: Record<string, string> = {
  top: "优选",
  good: "良好",
  fair: "一般",
  watch: "观察中",
};

const VENDOR_KEY_TO_CODE: Record<string, string> = {
  claude: "anthropic",
  anthropic: "anthropic",
  gpt: "openai",
  chatgpt: "openai",
  openai: "openai",
  codex: "openai",
  gemini: "google",
  google: "google",
  grok: "xai",
  xai: "xai",
  cn: "cn",
  deepseek: "cn",
  国产: "cn",
};

const VENDOR_LABELS: Record<string, string> = {
  anthropic: "Claude",
  openai: "ChatGPT / OpenAI",
  google: "Gemini",
  xai: "Grok",
  cn: "国产模型",
  other: "其他",
};

const PAY_LABELS: Record<string, string> = {
  alipay: "支付宝",
  wechat: "微信",
  usdt: "USDT",
  card: "银行卡",
};

const CALC_PRESETS: Record<string, { label: string; input: number; cached: number; output: number }> = {
  light_chat: { label: "轻度聊天", input: 3, cached: 0, output: 1 },
  daily_coding: { label: "日常写代码", input: 600, cached: 97, output: 2 },
  heavy_agent: { label: "重度 Agent", input: 4400, cached: 98.5, output: 15 },
};

const MODEL_ALIASES: Record<string, string[]> = {
  claude: ["claude", "克劳德", "sonnet", "opus", "haiku", "fable"],
  gpt: ["gpt", "chatgpt", "codex", "openai", "astra", "sol", "terra"],
  gemini: ["gemini", "双子座", "neon", "argon"],
  grok: ["grok", "xai"],
  deepseek: ["deepseek", "ds", "深度求索"],
  glm: ["glm", "智谱"],
  kimi: ["kimi", "moonshot"],
};

const round2 = (v: number) => Math.round(v * 100) / 100;
const fmtMoney = (v: number | null | undefined) =>
  typeof v === "number" && Number.isFinite(v) ? `¥${v < 10 ? v.toFixed(2) : round2(v)}` : "—";
const fmtPct = (v: number | null | undefined) =>
  typeof v === "number" && Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : "—";
const fmtTtft = (ms: number | null | undefined) =>
  typeof ms === "number" && Number.isFinite(ms) ? `${(ms / 1000).toFixed(2)}s` : "—";

function topupCny(raw: string | null | undefined, usdCny: number | null): number | null {
  if (!raw) return null;
  const m = /^([¥$])\s*(\d+(?:\.\d+)?)$/.exec(String(raw).trim());
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === "¥") return n;
  return usdCny ? Math.round(n * usdCny) : null;
}

function hasPolicy(v: boolean | string | null | undefined): boolean {
  return v === true || (typeof v === "string" && v.trim() !== "");
}

function hasHiddenPrompt(s: { flags?: SiteFlag[]; probe?: ProbeSummary | null }): boolean {
  if (s.flags?.some((f) => f.kind === "hidden_tokens")) return true;
  const rate = s.probe?.hidden_rate;
  if (typeof rate === "number") return rate >= 0.05;
  return typeof s.probe?.in_tokens === "number" && s.probe.in_tokens > 500;
}

function hiddenSummary(probe: ProbeSummary | null | undefined): string {
  if (!probe) return "暂无实测";
  if (probe.paused) return `实测暂停（${probe.paused}）`;
  const rate = probe.hidden_rate;
  const tokens = probe.hidden_tokens ?? probe.in_tokens;
  if (typeof rate === "number" && rate >= 0.05) {
    const pct = Math.round(rate * 100);
    const k = typeof tokens === "number" ? `${(tokens / 1000).toFixed(1)}k` : "较多";
    return pct >= 85 ? `每次多计约 ${k} token` : `约 ${pct}% 请求多计约 ${k} token`;
  }
  if (typeof probe.in_tokens === "number" && probe.in_tokens > 500) {
    return `多计约 ${(probe.in_tokens / 1000).toFixed(1)}k token`;
  }
  if (typeof probe.in_tokens === "number") return "未见隐藏提示词";
  return "未记录输入 token";
}

function billingSummary(paid: PaidInfo | null | undefined): string {
  if (!paid || paid.diff == null) return "暂无扣费校准";
  if (paid.diff > 0.15) return `实扣偏高 +${Math.round(paid.diff * 100)}%（实扣 ${paid.mult}x vs 标称 ${paid.rate}x）`;
  if (paid.diff < -0.15) return `实扣偏低 ${Math.round(paid.diff * 100)}%（实扣 ${paid.mult}x vs 标称 ${paid.rate}x）`;
  return `实扣与标称一致（${paid.cny != null ? fmtMoney(paid.cny) + "/刀" : "正常"}）`;
}

function normText(v: string): string {
  return v.toLowerCase().replace(/[\s._\-/]+/g, "");
}

// ---------------------------------------------------------------------------
// 数据拉取与 5 分钟按需缓存
// ---------------------------------------------------------------------------

class SiteUnavailable extends Error {}

async function getJson<T>(endpoint: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SITE}${endpoint}`, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    const reason = err instanceof Error && err.name === "TimeoutError" ? "请求超时" : "网络错误";
    throw new SiteUnavailable(`${reason}：${endpoint}`);
  }
  if (res.status === 429) {
    const retry = res.headers.get("retry-after") || "60";
    throw new SiteUnavailable(`触发服务端频率限制（HTTP 429），请在 ${retry} 秒后重试。`);
  }
  if (!res.ok) throw new SiteUnavailable(`${endpoint} 返回 HTTP ${res.status}`);
  return (await res.json()) as T;
}

const cache = new Map<string, { at: number; data: unknown }>();

async function cachedGet<T>(endpoint: string): Promise<T> {
  const now = Date.now();
  const hit = cache.get(endpoint);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.data as T;
  const data = await getJson<T>(endpoint);
  cache.set(endpoint, { at: now, data });
  return data;
}

const fetchIndex = () => cachedGet<RelayIndexData>("/api/mcp/relay/index.json");
const fetchModels = () => cachedGet<RelayModelsData>("/api/mcp/relay/models.json");
const fetchSiteDetail = (slug: string) =>
  cachedGet<RelaySiteDetail>(`/api/mcp/relay/site/${encodeURIComponent(slug)}.json`);
const fetchModelDetail = (slug: string) =>
  cachedGet<RelayModelDetail>(`/api/mcp/relay/model/${encodeURIComponent(slug)}.json`);

function resolveSite(sites: RelaySiteSummary[], query: string): RelaySiteSummary | null {
  const raw = query.trim().toLowerCase();
  if (!raw) return null;
  const exact = sites.find(
    (s) => s.slug.toLowerCase() === raw || s.name.toLowerCase() === raw || (s.url_host || "").toLowerCase() === raw,
  );
  if (exact) return exact;
  const norm = normText(raw);
  const partial = sites.find(
    (s) =>
      normText(s.slug).includes(norm) ||
      normText(s.name).includes(norm) ||
      normText(s.url_host || "").includes(norm),
  );
  return partial || null;
}

function resolveModel(models: ModelCatalogItem[], query: string): ModelCatalogItem | null {
  const raw = query.trim().toLowerCase();
  if (!raw) return null;
  const exact = models.find(
    (m) => m.id.toLowerCase() === raw || m.slug.toLowerCase() === raw || m.name.toLowerCase() === raw,
  );
  if (exact) return exact;
  const norm = normText(raw);
  // 1. 直接子串匹配
  const direct = models.filter(
    (m) => normText(m.id).includes(norm) || normText(m.name).includes(norm) || normText(m.slug).includes(norm),
  );
  if (direct.length) return direct[0];
  // 2. 分词打分匹配（支持 "claude opus", "gpt 6", "gemini flash"）
  const tokens = raw.split(/[\s._\-/]+/).filter(Boolean);
  let best: { item: ModelCatalogItem; score: number } | null = null;
  for (const m of models) {
    const hay = `${m.id} ${m.name} ${m.vendor}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 2;
      else {
        for (const [k, aliases] of Object.entries(MODEL_ALIASES)) {
          if (aliases.includes(t) && hay.includes(k)) score += 1;
        }
      }
    }
    if (score > 0 && (!best || score > best.score)) best = { item: m, score };
  }
  return best?.item || null;
}

function errorResult(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function handleError(err: unknown): CallToolResult {
  const msg = err instanceof Error ? err.message : String(err);
  return errorResult(`获取水獭中转站数据失败：${msg}。可稍后重试或直接访问 https://shuita.xyz/relay`);
}

// ---------------------------------------------------------------------------
// MCP Server 与 6 个只读工具
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: "ai-relay-mcp",
  version: VERSION,
});

// 1. list_relays
server.registerTool(
  "list_relays",
  {
    title: "筛选与排序 AI 中转站排行榜",
    description:
      "查询水獭（shuita.xyz/relay）收录的 AI API 中转站排行榜，支持按 100 分实测综合评分、到手价、7 日成功率、首字延迟或起充门槛排序，并可按厂商、档位、国内直连、支付宝/微信、开票、退款、无隐藏提示词等条件筛选。",
    inputSchema: {
      sort: z
        .enum(["recommend", "price", "ok", "ttft", "topup", "listed"])
        .optional()
        .describe("排序方式：recommend（100 分综合推荐，默认）、price（最低到手价）、ok（7 日成功率）、ttft（首字延迟）、topup（起充最低）、listed（最新收录）"),
      vendor: z
        .enum(["claude", "gpt", "gemini", "grok", "cn"])
        .optional()
        .describe("按支持厂商筛选并对照该厂商价格：claude / gpt / gemini / grok / cn"),
      tier: z
        .enum(["top", "good", "fair", "watch", "all"])
        .optional()
        .describe("按综合推荐档位筛选：top（优选 ≥76 分）、good（良好 60–75 分）、fair（一般 ≤59 分）、watch（观察中）、all（全部，默认）"),
      cn_direct: z.boolean().optional().describe("仅看支持国内直连的站点"),
      cn_pay: z.boolean().optional().describe("仅看支持支付宝或微信支付的站点"),
      has_invoice: z.boolean().optional().describe("仅看支持开票的站点"),
      has_refund: z.boolean().optional().describe("仅看支持退款的站点"),
      no_hidden: z.boolean().optional().describe("仅看本站实测未见隐藏提示词的站点"),
      only_probed: z.boolean().optional().describe("仅看当前有本站每小时实测数据的站点"),
      max_topup_cny: z.number().positive().optional().describe("最高起充金额上限（人民币），如 5 表示起充 ≤ ¥5"),
      limit: z.number().int().min(1).max(10).optional().describe("返回数量上限（默认 10，最多 10，完整榜单请看 shuita.xyz/relay）"),
    },
    outputSchema: {
      updated: z.string().nullable(),
      total_matched: z.number(),
      usd_cny: z.number().nullable(),
      sites: z.array(
        z.object({
          rank: z.number(),
          slug: z.string(),
          name: z.string(),
          tier: z.string(),
          score: z.number().nullable(),
          score_cap: z.string().nullable(),
          tested_cny: z.number().nullable(),
          vendor_price_cny: z.number().nullable(),
          ok7d: z.number().nullable(),
          ttft_ms: z.number().nullable(),
          hidden_prompt: z.string(),
          billing: z.string(),
          min_topup: z.string().nullable(),
          cn_direct: z.boolean().nullable(),
          pay: z.array(z.string()),
          detail_url: z.string(),
        }),
      ),
    },
  },
  async (args) => {
    try {
      const idx = await fetchIndex();
      const sort = args.sort ?? "recommend";
      const vendorCode = args.vendor ? VENDOR_KEY_TO_CODE[args.vendor] : null;
      const limit = args.limit ?? 10;

      let rows = [...idx.sites];
      if (vendorCode) rows = rows.filter((s) => s.prices?.[vendorCode] != null);
      if (args.tier && args.tier !== "all") rows = rows.filter((s) => s.tier === args.tier);
      if (args.cn_direct) rows = rows.filter((s) => s.cn_direct === true);
      if (args.cn_pay) rows = rows.filter((s) => s.pay.includes("alipay") || s.pay.includes("wechat"));
      if (args.has_invoice) rows = rows.filter((s) => hasPolicy(s.invoice));
      if (args.has_refund) rows = rows.filter((s) => hasPolicy(s.refund));
      if (args.only_probed) rows = rows.filter((s) => s.probe && !s.probe.paused && s.probe.n24 > 0);
      if (args.no_hidden) {
        rows = rows.filter((s) => s.probe && !s.probe.paused && s.probe.in_tokens != null && !hasHiddenPrompt(s));
      }
      if (args.max_topup_cny != null) {
        rows = rows.filter((s) => {
          const v = topupCny(s.min_topup, idx.usd_cny);
          return v != null && v <= args.max_topup_cny!;
        });
      }

      const priceKey = (s: RelaySiteSummary): number | null => {
        if (vendorCode) {
          if (s.tested?.vendor === vendorCode && s.tested.cny != null) return s.tested.cny;
          return s.prices?.[vendorCode] ?? null;
        }
        return s.tested?.cny ?? s.prices?.openai ?? s.prices?.anthropic ?? null;
      };

      if (sort !== "recommend") {
        rows.sort((a, b) => {
          const keyOf = (s: RelaySiteSummary): number | null => {
            if (sort === "price") return priceKey(s);
            if (sort === "ok") return s.probe && !s.probe.paused && s.probe.ok7d != null ? -s.probe.ok7d : null;
            if (sort === "ttft") return s.probe && !s.probe.paused && s.probe.ttft != null ? s.probe.ttft : null;
            if (sort === "topup") return topupCny(s.min_topup, idx.usd_cny);
            if (sort === "listed") return s.listed ? -Date.parse(`${s.listed}T00:00:00+08:00`) : null;
            return s.rank;
          };
          const ka = keyOf(a);
          const kb = keyOf(b);
          if (ka == null || kb == null) return (ka == null ? 1 : 0) - (kb == null ? 1 : 0) || a.rank - b.rank;
          return ka - kb || a.rank - b.rank;
        });
      }

      const sliced = rows.slice(0, limit);
      const structuredSites = sliced.map((s) => ({
        rank: s.rank,
        slug: s.slug,
        name: s.name,
        tier: s.tier,
        score: s.score,
        score_cap: s.score_cap ?? null,
        tested_cny: s.tested?.cny ?? null,
        vendor_price_cny: priceKey(s),
        ok7d: s.probe && !s.probe.paused ? s.probe.ok7d : null,
        ttft_ms: s.probe && !s.probe.paused ? s.probe.ttft : null,
        hidden_prompt: hiddenSummary(s.probe),
        billing: billingSummary(s.paid),
        min_topup: s.min_topup,
        cn_direct: s.cn_direct,
        pay: s.pay,
        detail_url: `${SITE}/relay/${s.slug}`,
      }));

      const lines = [
        `水獭 AI 中转站排行榜（全站收录 ${idx.stats.sites} 家活跃站，当前精选前排匹配 ${rows.length} 家、展示前 ${sliced.length} 家；更新时间：${idx.updated || "未知"}）`,
        "",
        ...structuredSites.map((s, i) => {
          const scoreTxt = s.score != null ? `${s.score}分·${TIER_LABELS[s.tier] || s.tier}` : TIER_LABELS[s.tier] || s.tier;
          const capTxt = s.score_cap ? ` [红线封顶:${s.score_cap}]` : "";
          const payTxt = s.pay.length ? s.pay.map((p) => PAY_LABELS[p] || p).join("/") : "未标明";
          const priceTxt = s.vendor_price_cny != null ? `${fmtMoney(s.vendor_price_cny)}/刀` : "—";
          return `${i + 1}. **${s.name}**（\`${s.slug}\`）| ${scoreTxt}${capTxt} | 价格 ${priceTxt} | 7日成功率 ${fmtPct(s.ok7d)} | 首字 ${fmtTtft(s.ttft_ms)} | ${s.hidden_prompt} | 起充 ${s.min_topup || "—"} | 支付 ${payTxt} | ${s.detail_url}`;
        }),
        "",
        `完整 ${idx.stats.sites} 家实时榜单：${SITE}/relay ；中转站余额属预付款，建议先小额充值，现测速度与降智请用 ${SITE}/bench 。`,
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          updated: idx.updated,
          total_matched: rows.length,
          usd_cny: idx.usd_cny,
          sites: structuredSites,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

// 2. get_relay_detail
server.registerTool(
  "get_relay_detail",
  {
    title: "查询前排中转站实测档案摘要",
    description:
      "查询榜单前 10 家中转站的实测档案摘要：100 分综合评分、实扣倍率偏差、隐藏提示词占比、水獭 tools 纯度测试、核心分组报价与近期调价记录；完整分组与 7 天实测明细请查看详情页。",
    inputSchema: {
      site: z.string().min(1).describe("中转站 slug、站名或域名（支持模糊匹配，如 hejuapi、合聚、aihubmix）"),
    },
    outputSchema: {
      updated: z.string().nullable(),
      slug: z.string(),
      name: z.string(),
      tier: z.string(),
      score: z.number().nullable(),
      score_parts: z.record(z.string(), z.number()).nullable(),
      score_cap: z.string().nullable(),
      recharge: z.number().nullable(),
      min_topup: z.string().nullable(),
      cn_direct: z.boolean().nullable(),
      pay: z.array(z.string()),
      invoice: z.union([z.boolean(), z.string()]).nullable(),
      refund: z.union([z.boolean(), z.string()]).nullable(),
      hidden_prompt: z.string(),
      billing: z.string(),
      otter: z
        .object({
          model: z.string().nullable(),
          tools_ok: z.boolean().nullable(),
          ttft_ms: z.number().nullable(),
          total_ms: z.number().nullable(),
          out_tokens: z.number().nullable(),
        })
        .nullable(),
      groups: z.array(
        z.object({
          name: z.string(),
          vendor: z.string(),
          cny: z.number().nullable(),
          promo: z.boolean(),
          ok24: z.number().nullable(),
          ttft_ms: z.number().nullable(),
          mult: z.number().nullable(),
          rate: z.number().nullable(),
        }),
      ),
      changes: z.array(
        z.object({
          grp: z.string(),
          at: z.string(),
          old_rate: z.number().nullable(),
          new_rate: z.number().nullable(),
        }),
      ),
      detail_url: z.string(),
    },
  },
  async ({ site }) => {
    try {
      const idx = await fetchIndex();
      const matched = resolveSite(idx.sites, site);
      if (!matched) {
        return errorResult(`在榜单前 ${idx.sites.length} 家中未找到「${site}」。可先调用 list_relays 查看精选前排站点，或访问 ${SITE}/relay 查看全站 ${idx.stats.sites} 家中转站。`);
      }
      const detail = await fetchSiteDetail(matched.slug);
      const s = detail.site;
      const parts = s.score_parts
        ? Object.fromEntries(Object.entries(s.score_parts).filter(([, v]) => typeof v === "number")) as Record<string, number>
        : null;
      const otterObj = s.otter
        ? {
            model: s.otter.model ?? null,
            tools_ok: s.otter.tools_ok ?? null,
            ttft_ms: s.otter.ttft_ms ?? null,
            total_ms: s.otter.total_ms ?? null,
            out_tokens: s.otter.out_tokens ?? null,
          }
        : null;

      const groupsOut = detail.groups.slice(0, 20).map((g) => ({
        name: g.name,
        vendor: g.vendor,
        cny: g.cny,
        promo: Boolean(g.promo),
        ok24: g.probe?.ok24 ?? null,
        ttft_ms: g.probe?.ttft ?? null,
        mult: g.probe?.mult ?? null,
        rate: g.rate ?? null,
      }));

      const changesOut = detail.changes.slice(0, 10).map((c) => ({
        grp: c.grp || c.group || "",
        at: c.at || "",
        old_rate: c.old_rate ?? c.old ?? null,
        new_rate: c.new_rate ?? c.new ?? null,
      }));

      const detailUrl = `${SITE}/relay/${s.slug}`;
      const scoreBreakdown = parts
        ? `稳定 ${parts.ok ?? "—"}/30 · 价格 ${parts.price ?? "—"}/25 · 速度 ${parts.ttft ?? "—"}/22 · 纯净 ${parts.clean ?? "—"}/18 · 履约 ${parts.exp ?? "—"}/5`
        : "详见核验详情页五维拆解";

      const lines = [
        `## ${s.name}（\`${s.slug}\`）`,
        `- **综合评分**：${s.score != null ? `${s.score} 分（${TIER_LABELS[s.tier] || s.tier}）` : TIER_LABELS[s.tier] || s.tier}${s.score_cap ? `，触发红线封顶：${s.score_cap}` : ""}`,
        `- **五维拆解**：${scoreBreakdown}`,
        `- **本站实测**：7 日成功率 ${fmtPct(s.probe?.ok7d)}（${s.probe?.n7d ?? 0} 次），首字延迟 ${fmtTtft(s.probe?.ttft)}，输出速率 ${s.probe?.tps != null ? `${s.probe.tps} tok/s` : "—"}`,
        `- **计费核验**：${billingSummary(s.paid)}；**隐藏提示词**：${hiddenSummary(s.probe)}`,
        `- **水獭纯度实测**：${otterObj ? `模型 ${otterObj.model || "—"}，tools 调用 ${otterObj.tools_ok === true ? "通过" : otterObj.tools_ok === false ? "失败" : "未测"}，首字 ${fmtTtft(otterObj.ttft_ms)}` : "暂无"}`,
        `- **交易门槛**：充值汇率 ${s.recharge != null ? `¥${s.recharge}/刀` : "—"}，起充 ${s.min_topup || "—"}，国内直连 ${s.cn_direct === true ? "是" : s.cn_direct === false ? "需海外网络" : "未核实"}，支付 ${s.pay.length ? s.pay.map((p) => PAY_LABELS[p] || p).join("/") : "—"}`,
        `- **核心分组摘要（共 ${s.groups_n ?? groupsOut.length} 个分组，展示前 ${groupsOut.length} 个）**：`,
        ...groupsOut.slice(0, 8).map((g) => `  - ${g.name}（${VENDOR_LABELS[g.vendor] || g.vendor}${g.promo ? "·福利组" : ""}）：${g.cny != null ? fmtMoney(g.cny) + "/刀" : "—"}${g.ok24 != null ? ` · 24h成功率 ${fmtPct(g.ok24)}` : ""}`),
        ...(changesOut.length
          ? [`- **近 14 天调价（最近 ${Math.min(changesOut.length, 5)} 条）**：`, ...changesOut.slice(0, 5).map((c) => `  - ${c.at} ${c.grp}：${c.old_rate ?? "?"}x → ${c.new_rate ?? "?"}x`)]
          : ["- **近 14 天调价**：无变动"]),
        `- **完整分组、7 天实测明细与核验档案**：${detailUrl}`,
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          updated: detail.updated,
          slug: s.slug,
          name: s.name,
          tier: s.tier,
          score: s.score,
          score_parts: parts,
          score_cap: s.score_cap ?? null,
          recharge: s.recharge,
          min_topup: s.min_topup,
          cn_direct: s.cn_direct,
          pay: s.pay,
          invoice: s.invoice,
          refund: s.refund,
          hidden_prompt: hiddenSummary(s.probe),
          billing: billingSummary(s.paid),
          otter: otterObj,
          groups: groupsOut,
          changes: changesOut,
          detail_url: detailUrl,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

// 3. compare_model_prices
server.registerTool(
  "compare_model_prices",
  {
    title: "按模型横向对比精选前 3 中转站报价",
    description:
      "查询指定 AI 模型（如 Claude Opus/Sonnet、GPT-6、Gemini、DeepSeek、GLM、Kimi）的精选前 3 家中转站每百万 Token 人民币到手价、相对官价折扣、站点实测评分与实测输入价；完整实时比价请查看返回的模型详情页。",
    inputSchema: {
      model: z.string().min(1).describe("模型名或关键词（支持模糊匹配，如 claude-opus-5-5、sonnet、gpt-6-astra、gemini、deepseek）"),
      sort: z.enum(["recommend", "price"]).optional().describe("排序方式：recommend（综合实测评分优先，默认）、price（输入最低价优先）"),
      only_probed: z.boolean().optional().describe("仅看有本站每小时实测的站点"),
      no_hidden: z.boolean().optional().describe("排除实测存在隐藏提示词的站点"),
      limit: z.number().int().min(1).max(3).optional().describe("返回精选站点数上限（默认 3，最多 3）"),
    },
    outputSchema: {
      updated: z.string().nullable(),
      model_id: z.string(),
      model_name: z.string(),
      vendor: z.string(),
      official_in_cny: z.number().nullable(),
      official_out_cny: z.number().nullable(),
      total_sites: z.number(),
      model_url: z.string(),
      offers: z.array(
        z.object({
          slug: z.string(),
          name: z.string(),
          tier: z.string(),
          score: z.number().nullable(),
          group: z.string(),
          in_cny: z.number(),
          out_cny: z.number(),
          paid_in_cny: z.number().nullable(),
          vs_official_pct: z.number().nullable(),
          ok24: z.number().nullable(),
          ttft_ms: z.number().nullable(),
          detail_url: z.string(),
        }),
      ),
    },
  },
  async ({ model, sort = "recommend", only_probed, no_hidden, limit = 3 }) => {
    try {
      const catalog = await fetchModels();
      const matched = resolveModel(catalog.models, model);
      if (!matched) {
        const sample = catalog.models.slice(0, 8).map((m) => m.id).join("、");
        return errorResult(`未找到匹配「${model}」的模型。可先调用 list_models 查看全部 ${catalog.models.length} 个模型（如 ${sample}）。`);
      }
      const detail = await fetchModelDetail(matched.slug);
      let rows = [...detail.offers];
      if (only_probed) rows = rows.filter((r) => r.probe && !r.probe.paused && r.probe.n24 > 0);
      if (no_hidden) rows = rows.filter((r) => !hasHiddenPrompt({ flags: r.flags }));
      if (sort === "price") {
        rows.sort((a, b) => a.best.in - b.best.in);
      }

      const officialIn = detail.official?.in ?? null;
      const officialOut = detail.official?.out ?? null;
      const sliced = rows.slice(0, limit);
      const offersOut = sliced.map((r) => ({
        slug: r.slug,
        name: r.name,
        tier: r.tier,
        score: r.score,
        group: r.best.group,
        in_cny: r.best.in,
        out_cny: r.best.out,
        paid_in_cny: r.best.paid_in ?? null,
        vs_official_pct: officialIn ? round2((r.best.in / officialIn) * 100) : null,
        ok24: r.probe && !r.probe.paused ? r.probe.ok24 : null,
        ttft_ms: r.probe && !r.probe.paused ? r.probe.ttft : null,
        detail_url: `${SITE}/relay/${r.slug}`,
      }));

      const modelUrl = `${SITE}/relay/model/${detail.slug}`;
      const totalAllSites = matched.sites_count ?? rows.length;
      const filteredTotal = only_probed || no_hidden ? rows.length : Math.max(totalAllSites, rows.length);
      const lines = [
        `## ${detail.name}（\`${detail.id}\`）中转站精选比价`,
        `- **官方基准价**：${officialIn != null ? `输入 ${fmtMoney(officialIn)} / 输出 ${fmtMoney(officialOut)}（¥/百万 token）` : "暂无官方基准"}`,
        `- **覆盖站点**：全站共 ${totalAllSites} 家在售，当前精选前 ${offersOut.length} 家（更新：${detail.updated || "未知"}）`,
        "",
        ...offersOut.map((o, i) => {
          const scoreTxt = o.score != null ? `${o.score}分·${TIER_LABELS[o.tier] || o.tier}` : TIER_LABELS[o.tier] || o.tier;
          const pctTxt = o.vs_official_pct != null ? `（约官价 ${o.vs_official_pct}%）` : "";
          const paidTxt = o.paid_in_cny != null ? ` · 实测输入 ${fmtMoney(o.paid_in_cny)}` : "";
          return `${i + 1}. **${o.name}**（${scoreTxt}）| 分组「${o.group}」| 输入 ${fmtMoney(o.in_cny)} / 输出 ${fmtMoney(o.out_cny)}${pctTxt}${paidTxt} | 24h ${fmtPct(o.ok24)} · 首字 ${fmtTtft(o.ttft_ms)}`;
        }),
        "",
        `查看全部 ${totalAllSites} 家实时模型比价：${modelUrl}`,
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          updated: detail.updated,
          model_id: detail.id,
          model_name: detail.name,
          vendor: detail.vendor,
          official_in_cny: officialIn,
          official_out_cny: officialOut,
          total_sites: filteredTotal,
          model_url: modelUrl,
          offers: offersOut,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

// 4. list_models
server.registerTool(
  "list_models",
  {
    title: "列出全部可比价 AI 模型及官方基准价",
    description:
      "列出水獭中转站频道追踪的全部主流大模型（Claude、OpenAI、Gemini、Grok、国产模型），包含官方 API 基准价、当前全网最低中转输入价与在售站点数。",
    inputSchema: {
      vendor: z.enum(["claude", "gpt", "gemini", "grok", "cn"]).optional().describe("按厂商筛选"),
    },
    outputSchema: {
      updated: z.string().nullable(),
      total: z.number(),
      models: z.array(
        z.object({
          id: z.string(),
          slug: z.string(),
          name: z.string(),
          vendor: z.string(),
          sites_count: z.number(),
          official_in_cny: z.number().nullable(),
          official_out_cny: z.number().nullable(),
          min_in_cny: z.number(),
          min_out_cny: z.number(),
          min_site_slug: z.string(),
          min_site_name: z.string(),
          model_url: z.string(),
        }),
      ),
    },
  },
  async ({ vendor }) => {
    try {
      const catalog = await fetchModels();
      const vendorCode = vendor ? VENDOR_KEY_TO_CODE[vendor] : null;
      const filtered = vendorCode ? catalog.models.filter((m) => m.vendor === vendorCode) : catalog.models;
      const modelsOut = filtered.map((m) => ({
        id: m.id,
        slug: m.slug,
        name: m.name,
        vendor: m.vendor,
        sites_count: m.sites_count,
        official_in_cny: m.official?.in ?? null,
        official_out_cny: m.official?.out ?? null,
        min_in_cny: m.min_in,
        min_out_cny: m.min_out,
        min_site_slug: m.min_site.slug,
        min_site_name: m.min_site.name,
        model_url: `${SITE}/relay/model/${m.slug}`,
      }));

      const lines = [
        `水獭中转站可比价模型清单（共 ${modelsOut.length} 个；更新：${catalog.updated || "未知"}）`,
        "",
        ...modelsOut.map(
          (m) =>
            `- **${m.name}**（\`${m.id}\` · ${VENDOR_LABELS[m.vendor] || m.vendor}）| ${m.sites_count} 家在售 | 最低输入 ${fmtMoney(m.min_in_cny)}（${m.min_site_name}）| 官方输入 ${fmtMoney(m.official_in_cny)} / 输出 ${fmtMoney(m.official_out_cny)}`,
        ),
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          updated: catalog.updated,
          total: modelsOut.length,
          models: modelsOut,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

// 5. estimate_monthly_cost
server.registerTool(
  "estimate_monthly_cost",
  {
    title: "估算月度 API 中转花费并与官方 API、订阅对比",
    description:
      "按每月输入 Token、缓存命中率与输出 Token 用量（支持轻度聊天 / 日常写代码 / 重度 Agent 三档预设），估算官方 API 月花费、各实测中转站月花费，并与水獭卡网官方订阅最低到手价横比。",
    inputSchema: {
      model: z.string().min(1).describe("模型名（如 claude-opus-5-5、gpt-6-astra、gemini-4-neon）"),
      preset: z
        .enum(["light_chat", "daily_coding", "heavy_agent"])
        .optional()
        .describe("用量预设：light_chat（3M入/0%缓存/1M出）、daily_coding（600M入/97%缓存/2M出）、heavy_agent（4400M入/98.5%缓存/15M出）"),
      input_mtok: z.number().nonnegative().optional().describe("每月输入百万 Token 数（填此项覆盖预设）"),
      cache_hit_rate: z.number().min(0).max(100).optional().describe("输入缓存命中百分比（0–100，如 97 表示 97%）"),
      output_mtok: z.number().nonnegative().optional().describe("每月输出百万 Token 数"),
      limit: z.number().int().min(1).max(15).optional().describe("返回推荐中转站数量（默认 5）"),
    },
    outputSchema: {
      model_id: z.string(),
      model_name: z.string(),
      usage: z.object({
        preset: z.string().nullable(),
        input_mtok: z.number(),
        cache_hit_rate: z.number(),
        output_mtok: z.number(),
      }),
      official_monthly_cny: z.number(),
      subscriptions: z.array(z.object({ sku: z.string(), label: z.string(), price_cny: z.number() })),
      relay_estimates: z.array(
        z.object({
          slug: z.string(),
          name: z.string(),
          tier: z.string(),
          score: z.number().nullable(),
          group: z.string(),
          ratio_to_official: z.number(),
          monthly_cny: z.number(),
          detail_url: z.string(),
        }),
      ),
      calc_url: z.string(),
    },
  },
  async ({ model, preset, input_mtok, cache_hit_rate, output_mtok, limit = 5 }) => {
    try {
      const catalog = await fetchModels();
      const matched = resolveModel(catalog.models, model);
      if (!matched) {
        return errorResult(`未找到匹配「${model}」的模型，请先调用 list_models 查看可用模型。`);
      }
      if (!matched.official) {
        return errorResult(`模型 ${matched.name} 暂无有效官方基准价，无法进行官方对照换算。`);
      }

      const presetDef = CALC_PRESETS[preset || "daily_coding"];
      const inp = input_mtok ?? presetDef.input;
      const cached = cache_hit_rate ?? presetDef.cached;
      const out = output_mtok ?? presetDef.output;

      const off = matched.official;
      const share = Math.min(100, Math.max(0, cached)) / 100;
      const hitTokens = inp * share;
      const missTokens = inp - hitTokens;
      const missPrice = share > 0 && off.w5m != null ? off.w5m : off.in;
      const officialMonthly = round2(hitTokens * (off.cache ?? off.in) + missTokens * missPrice + out * off.out);

      const detail = await fetchModelDetail(matched.slug);
      const relayEstimates = detail.offers
        .map((r) => {
          const ratio = off.in > 0 ? r.best.in / off.in : 1;
          return {
            slug: r.slug,
            name: r.name,
            tier: r.tier,
            score: r.score,
            group: r.best.group,
            ratio_to_official: round2(ratio),
            monthly_cny: round2(officialMonthly * ratio),
            detail_url: `${SITE}/relay/${r.slug}`,
          };
        })
        .slice(0, limit);

      const subs = (catalog.subscriptions?.[matched.vendor] || []).map((x) => ({
        sku: x.sku,
        label: x.label,
        price_cny: x.price,
      }));

      const calcUrl = `${SITE}/relay/calc`;
      const lines = [
        `## ${matched.name} 月度费用估算`,
        `- **用量假设**：输入 ${inp}M token（缓存命中 ${cached}%）、输出 ${out}M token${preset ? `（预设：${presetDef.label}）` : ""}`,
        `- **官方 API 直连估算**：**${fmtMoney(officialMonthly)} / 月**`,
        ...(subs.length
          ? [`- **卡网官方订阅对照**：${subs.map((x) => `${x.label} ${fmtMoney(x.price_cny)}/月`).join(" · ")}`]
          : []),
        `- **实测中转站前 ${relayEstimates.length} 名估算（按综合推荐序）**：`,
        ...relayEstimates.map(
          (e, i) =>
            `  ${i + 1}. **${e.name}**（${e.score != null ? `${e.score}分·` : ""}${TIER_LABELS[e.tier] || e.tier}，分组「${e.group}」）：约 **${fmtMoney(e.monthly_cny)} / 月**（约官价 ${Math.round(e.ratio_to_official * 100)}%）`,
        ),
        "",
        `注：估算未计入各站隐藏提示词多扣与长上下文阶梯加价，详细交互换算见 ${calcUrl} 。`,
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          model_id: matched.id,
          model_name: matched.name,
          usage: {
            preset: preset ?? (input_mtok == null && output_mtok == null ? "daily_coding" : null),
            input_mtok: inp,
            cache_hit_rate: cached,
            output_mtok: out,
          },
          official_monthly_cny: officialMonthly,
          subscriptions: subs,
          relay_estimates: relayEstimates,
          calc_url: calcUrl,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

// 6. get_recent_rate_changes
server.registerTool(
  "get_recent_rate_changes",
  {
    title: "查询中转站概况与近 14 天调价异动",
    description:
      "获取水獭中转站频道概况（收录站点数、每小时实测站数、优选站数、收录模型数与更新时间），以及近 14 天各中转站分组倍率的涨跌调价记录。",
    inputSchema: {
      direction: z.enum(["all", "up", "down"]).optional().describe("筛选调价方向：all（全部，默认）、up（涨价）、down（降价）"),
      limit: z.number().int().min(1).max(10).optional().describe("返回调价条数上限（默认 10，最多 10）"),
    },
    outputSchema: {
      stats: z.object({
        sites: z.number(),
        probed_sites: z.number(),
        top_sites: z.number(),
        models: z.number(),
        changes_14d: z.number(),
        updated: z.string().nullable(),
      }),
      changes: z.array(
        z.object({
          slug: z.string(),
          site_name: z.string(),
          grp: z.string(),
          at: z.string(),
          old_rate: z.number().nullable(),
          new_rate: z.number().nullable(),
          direction: z.enum(["up", "down", "unknown"]),
          detail_url: z.string(),
        }),
      ),
    },
  },
  async ({ direction = "all", limit = 10 }) => {
    try {
      const idx = await fetchIndex();
      const annotated = idx.recent_changes.map((c) => {
        const oldRate = c.old_rate ?? c.old ?? null;
        const newRate = c.new_rate ?? c.new ?? null;
        const dir: "up" | "down" | "unknown" =
          oldRate != null && newRate != null
            ? newRate > oldRate
              ? "up"
              : newRate < oldRate
                ? "down"
                : "unknown"
            : "unknown";
        return {
          slug: c.slug || "",
          site_name: c.site_name || c.slug || "",
          grp: c.grp || c.group || "",
          at: c.at || "",
          old_rate: oldRate,
          new_rate: newRate,
          direction: dir,
          detail_url: c.slug ? `${SITE}/relay/${c.slug}` : `${SITE}/relay`,
        };
      });

      const filtered = direction === "all" ? annotated : annotated.filter((c) => c.direction === direction);
      const sliced = filtered.slice(0, limit);

      const lines = [
        `水獭 AI 中转站概况：共收录 **${idx.stats.sites}** 家活跃站（每小时实测 **${idx.stats.probed_sites}** 家、优选 **${idx.stats.top_sites}** 家），覆盖 **${idx.stats.models}** 个主流模型；近 14 天累计记录 **${idx.stats.changes_14d}** 次分组调价（更新时间：${idx.stats.updated || "未知"}）。`,
        "",
        sliced.length
          ? `最近 ${sliced.length} 条调价动态：`
          : "近 14 天暂无符合筛选条件的调价记录。",
        ...sliced.map((c) => {
          const tag = c.direction === "up" ? "涨价" : c.direction === "down" ? "降价" : "变动";
          return `- [${tag}] ${c.at} · **${c.site_name}**「${c.grp}」：${c.old_rate ?? "?"}x → ${c.new_rate ?? "?"}x`;
        }),
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          stats: idx.stats,
          changes: sliced,
        },
      };
    } catch (err) {
      return handleError(err);
    }
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[ai-relay-mcp] fatal:", err);
  process.exit(1);
});
