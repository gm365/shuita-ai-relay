<p align="center">
  <img src="https://raw.githubusercontent.com/gm365/shuita-ai-relay/main/assets/logo-400.png" alt="水獭 AI 中转站实测比价 (shuita.xyz/relay)" width="96" />
</p>

<h1 align="center">ai-relay-mcp — 水獭 AI API 中转站实测比价 MCP &amp; Skill</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/ai-relay-mcp"><img src="https://img.shields.io/npm/v/ai-relay-mcp?color=2e7d32" alt="npm version" /></a>
  <a href="https://registry.modelcontextprotocol.io/v0/servers?search=xyz.shuita/ai-relay"><img src="https://img.shields.io/badge/MCP_Registry-xyz.shuita%2Fai--relay-111827" alt="MCP Registry" /></a>
  <a href="https://glama.ai/mcp/servers/gm365/shuita-ai-relay"><img src="https://glama.ai/mcp/servers/gm365/shuita-ai-relay/badges/score.svg" alt="Glama MCP Server" /></a>
  <a href="https://shuita.xyz/relay"><img src="https://img.shields.io/badge/Live_Benchmark-shuita.xyz%2Frelay-0f766e" alt="Live Benchmark" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748b" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="#中文">中文说明</a> ·
  <a href="#english">English</a> ·
  <a href="https://shuita.xyz/relay">在线实测榜</a> ·
  <a href="https://shuita.xyz/mcp#relay">接入文档</a> ·
  <a href="https://shuita.xyz/bench">在线自测工具</a>
</p>

---

<a id="中文"></a>
## 中文说明

`ai-relay-mcp` 是 [水獭中转站频道（shuita.xyz/relay）](https://shuita.xyz/relay) 官方开源的 **Model Context Protocol (MCP) Server** 与配套 **Agent Skill**，专注于 **AI API 中转站价格比较、每小时独立实测延迟/可用率监测、计费核验与月度成本核算**。

接入 Claude Code、Claude Desktop、Cursor、Windsurf、Cline 或 Codex 后，**无需注册、无需 API Key**，即可直接检索 30+ 家主流中转站对 Claude、OpenAI (GPT / Codex)、Gemini、Grok、DeepSeek、GLM、Kimi 等 **29 个主流模型** 的实盘报价与独立实测指标。

### 为什么用它，而不是只看站方标称倍率？

- **拆穿低倍率背后的隐形账**：部分渠道虽然挂出极低分组倍率，但会在每次请求中偷偷附加 4k–18k Token 隐藏系统提示词，或者实际扣费倍率高出标称 15% 以上。`ai-relay-mcp` 直接下发每小时真金白银实测出的**实扣倍率偏差**与**隐藏提示词占比**。
- **100 分固定锚点综合评分**：按**稳定与抗宕机（30）+ 抗操控价格（25）+ 7 日首字与 P90 尾延迟（22）+ 计费纯净度（18）+ 长期稳态履约（5）**打分，屏蔽福利/降智低价分组刷榜，触及红线自动封顶 59 分。
- **一次算清「中转 vs 官方 API vs 官方订阅」月账**：内置基于真实 Claude Code / Codex 用量日志推算的月度估算模型（含 Prompt Cache 命中率与缓存写入价），直接对比官方直连、中转站与卡网官方订阅谁更划算。
- **只读且零隐私风险**：本服务只读公开实测行情，**绝不读取或索要你的 API Key**。

---

### 快速接入（需 Node.js 18+）

#### Claude Code CLI（推荐）

```bash
claude mcp add ai-relay -- npx -y ai-relay-mcp
```

#### Claude Desktop / Cursor / Windsurf

写入 `claude_desktop_config.json` 或 `~/.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "ai-relay": {
      "command": "npx",
      "args": ["-y", "ai-relay-mcp"]
    }
  }
}
```

#### 标准 stdio / Docker

```bash
# 直接运行
npx -y ai-relay-mcp

# 或本地构建 Docker 镜像
docker build -t ai-relay-mcp ./mcp
docker run --rm -i ai-relay-mcp
```

#### 安装配套 Agent Skill

让 AI 助手在回答中转站选型时自动交代实测档位、隐藏提示词风险、小额充值提醒与核验链接：

```bash
npx skills add gm365/shuita-ai-relay
```

---

### 提供的 6 个结构化只读工具

所有工具均返回可读中文摘要与带严格 `outputSchema` 的 `structuredContent`，方便 Agent 与脚本直接消费：

| 工具名 | 核心参数 | 功能说明 | 典型提问示例 |
| --- | --- | --- | --- |
| `list_relays` | `sort`, `vendor`, `tier`, `cn_direct`, `cn_pay`, `has_invoice`, `has_refund`, `no_hidden`, `max_topup_cny`, `limit` | 按 100 分综合评分、到手价、7 日成功率、首字延迟或交易门槛筛选精选前 10 家中转站榜单 | 「推荐 5 家支持支付宝、起充不超过 ¥5、没有隐藏提示词的 Claude 中转站」 |
| `get_relay_detail` | `site`（slug / 站名 / 域名模糊匹配） | 查询榜单前排单站的实测档案摘要：综合评分、实扣倍率偏差、隐藏提示词占比、水獭 `tools` 纯度实测、核心分组报价与近期调价 | 「查一下这家站最近 7 天稳不稳，有没有暗扣或隐藏提示词？」 |
| `compare_model_prices` | `model`, `sort`, `only_probed`, `no_hidden`, `limit` | 按模型横比精选前 3 家中转站的每百万 Token 人民币到手价、相对官方价折扣、实测输入价与站点评分 | 「Claude Opus / GPT-6 / Gemini 哪家中转站最划算且稳？」 |
| `list_models` | `vendor` | 列出收录的 29 个主流模型、官方 API 基准价、当前中转最低价与覆盖站数 | 「收录了哪些 DeepSeek、GLM 和 Gemini 模型？」 |
| `estimate_monthly_cost` | `model`, `preset`, `input_mtok`, `cache_hit_rate`, `output_mtok`, `limit` | 按月度用量与缓存命中率估算官方 API、中转站与卡网官方订阅月花费（预设：`light_chat` / `daily_coding` / `heavy_agent`） | 「每天重度写代码用 Claude Opus，买中转还是买 Max 订阅省钱？」 |
| `get_recent_rate_changes` | `direction`, `limit` | 获取中转站频道概况与近 14 天各站分组倍率涨跌调价动态 | 「最近两周哪些中转站涨价或降价了？」 |

---

### 数据口径与安全边界

- **同源精选摘要（1.1.0+）**：客户端按需拉取水獭公开行情摘要（榜单前 10 家站、单模型前 3 家报价与近 14 天近期调价），本地缓存 5 分钟；完整实时榜单与 7 天实测明细可直达 [shuita.xyz/relay](https://shuita.xyz/relay)。
- **客观中立**：所有评分与排序均按固定公开算法自动计算，赞助位与返佣均不参与评分，规则详见 [shuita.xyz/disclosure](https://shuita.xyz/disclosure) 与 [shuita.xyz/relay](https://shuita.xyz/relay)。
- **需要用自己的 Key 现测某家中转站？** 请勿把 API Key 发进 AI 对话，请使用本机直连的 [VS Code / Cursor 插件 RelayBench](https://github.com/gm365/relay-bench-vscode) 或网页版 [shuita.xyz/bench](https://shuita.xyz/bench)。

---

### 水獭开源工具矩阵

| 项目 | 定位 | 入口 |
| --- | --- | --- |
| **[ai-relay-mcp](https://github.com/gm365/shuita-ai-relay)** | AI API 中转站实测比价 MCP &amp; Skill（本仓库） | [在线榜单](https://shuita.xyz/relay) · [npm](https://www.npmjs.com/package/ai-relay-mcp) |
| **[RelayBench](https://github.com/gm365/relay-bench-vscode)** | VS Code / Cursor 本机直连中转站测速、隐藏提示词与纯度体检插件 | [Open VSX](https://open-vsx.org/extension/gm365/relay-bench) · [网页版 /bench](https://shuita.xyz/bench) |
| **[ai-price-mcp](https://github.com/gm365/shuita-ai-price)** | AI 订阅卡网（ChatGPT / Claude / Gemini / Grok / Cursor）现货比价 MCP &amp; Skill | [水獭主站](https://shuita.xyz) · [npm](https://www.npmjs.com/package/ai-price-mcp) |
| **[ClaudeCheck](https://github.com/gm365/ClaudeCheck)** | Claude 出口 IP 纯净度、机房属性与浏览器指纹自检工具 | [在线自检](https://shuita.xyz/check) |

---

<a id="english"></a>
## English

`ai-relay-mcp` is the official open-source **Model Context Protocol (MCP) server** and **Agent Skill** from [shuita.xyz/relay](https://shuita.xyz/relay) for **AI API relay / LLM proxy price comparison, independent hourly availability & latency benchmarks, billing accuracy verification, and monthly cost estimation**.

Works out of the box with Claude Code, Claude Desktop, Cursor, Windsurf, Cline, and Codex — **no signup, no API key required**.

### Highlights

- **Independent 100-Point Scoring**: Evaluates 30+ AI API relays across stability & outage resilience (30), anti-bait effective pricing (25), 7-day P50/P90 TTFT latency (22), billing purity (18), and 30-day fulfillment consistency (5).
- **Hidden Prompt & Billing Deviation Checks**: Detects relays that silently inject 4k–18k hidden system-prompt tokens or overcharge beyond their advertised group multipliers.
- **29 Tracked LLMs + Monthly Cost Estimator**: Compare per-million-token pricing across Claude, OpenAI (GPT / Codex), Gemini, Grok, DeepSeek, GLM, and Kimi, and estimate monthly spend (including prompt cache hit rates) against official APIs and subscription tiers.
- **Read-Only & Privacy-First**: Never asks for or handles your API keys. For live local diagnostics with your own key, use [RelayBench for VS Code / Cursor](https://github.com/gm365/relay-bench-vscode) or [shuita.xyz/bench](https://shuita.xyz/bench).

### Quick Start (Node.js 18+)

```bash
# Claude Code
claude mcp add ai-relay -- npx -y ai-relay-mcp

# Agent Skill
npx skills add gm365/shuita-ai-relay
```

MCP client configuration (`claude_desktop_config.json` / `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "ai-relay": {
      "command": "npx",
      "args": ["-y", "ai-relay-mcp"]
    }
  }
}
```

### Tools (All Read-Only with `outputSchema`)

1. `list_relays` — Filter and rank AI API relays by 100-point score, effective price, 7-day success rate, TTFT, payment methods, direct CN access, invoice/refund policy, and hidden prompt status.
2. `get_relay_detail` — Full diagnostic profile for one relay: 5-dimension score breakdown, billing deviation, hidden token ratio, native `tools` calling test, group pricing, and 14-day rate changes.
3. `compare_model_prices` — Compare per-million-token pricing (CNY) and discount vs. official API rates across relays for any tracked model.
4. `list_models` — List all 29 tracked models with official baseline prices and lowest relay prices.
5. `estimate_monthly_cost` — Estimate monthly cost for custom or preset workloads (`light_chat`, `daily_coding`, `heavy_agent`) comparing official API, top relays, and subscriptions.
6. `get_recent_rate_changes` — Overview stats and recent 14-day group rate adjustments.

### Links & Ecosystem

- Live Relay Benchmark: <https://shuita.xyz/relay>
- MCP Documentation: <https://shuita.xyz/mcp#relay>
- npm Package: <https://www.npmjs.com/package/ai-relay-mcp>
- Official MCP Registry: `xyz.shuita/ai-relay`
- Sister MCP (AI Subscription Price Comparison): <https://github.com/gm365/shuita-ai-price>
- Local Relay Diagnostics Extension (VS Code / Cursor): <https://github.com/gm365/relay-bench-vscode>

### License

MIT © 2026 [shuita.xyz](https://shuita.xyz). Site benchmark data and articles are © shuita.xyz; citing with attribution is welcome, bulk automated scraping is prohibited.
