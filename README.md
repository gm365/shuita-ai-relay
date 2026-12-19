# 水獭 AI 中转站实测比价 MCP & Skill (`ai-relay-mcp`)

[English](#english) | [中文](#中文)

---

<a id="中文"></a>
## 中文

`ai-relay-mcp` 是水獭（[shuita.xyz/relay](https://shuita.xyz/relay)）官方开源的 Model Context Protocol (MCP) 服务与配套 Agent Skill，用于**AI API 中转站的价格比较、实测延迟监测与月度费用核算**。

接入 Claude Code、Claude Desktop、Cursor、Windsurf 或任意兼容 MCP 的客户端后，无需注册、无需 API Key，即可实时调取 30+ 家主流中转站的 100 分独立实测评分、7 日成功率与首字延迟、实扣倍率偏差、隐藏提示词多计 Token 检测、29 个主流模型每百万 Token 到手价以及月度费用换算结果。

- **网站排行榜**：https://shuita.xyz/relay
- **MCP 接入文档**：https://shuita.xyz/mcp#relay
- **npm 包**：[`ai-relay-mcp`](https://www.npmjs.com/package/ai-relay-mcp)
- **官方 MCP Registry ID**：`xyz.shuita/ai-relay`
- **订阅卡网比价兄弟项目**：[gm365/shuita-ai-price](https://github.com/gm365/shuita-ai-price)

### 快速接入

需 Node.js 18+。

**Claude Code CLI：**

```bash
claude mcp add ai-relay -- npx -y ai-relay-mcp
```

**Claude Desktop / Cursor / Windsurf（写入 `claude_desktop_config.json` 或 `~/.cursor/mcp.json`）：**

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

**安装配套 Agent Skill：**

```bash
npx skills add gm365/shuita-ai-relay
```

### 提供的 6 个只读工具

所有工具均返回可读摘要与带 `outputSchema` 的 `structuredContent`：

| 工具名 | 作用 | 示例提问 |
| --- | --- | --- |
| `list_relays` | 按 100 分综合评分、价格、7 日成功率、首字延迟或交易条件（国内直连、支付宝/微信、开票、退款、起充、无隐藏提示词）筛选榜单 | 「国内直连、支持支付宝、没有隐藏提示词的 Claude 中转站有哪些？」 |
| `get_relay_detail` | 查询单家中转站完整档案：五维分项、实扣倍率偏差、隐藏提示词占比、水獭 `tools` 纯度测试、分组报价与近 14 天调价 | 「查一下这家站稳不稳，有没有暗扣或隐藏提示词？」 |
| `compare_model_prices` | 按模型横比各中转站每百万 Token 人民币到手价、相对官价折扣与实测输入价 | 「Claude Opus 哪家中转站最划算？」 |
| `list_models` | 列出收录的 29 个主流模型、官方 API 基准价、当前中转最低价与覆盖站数 | 「收录了哪些 Gemini 和 DeepSeek 模型？」 |
| `estimate_monthly_cost` | 按月度 Token 用量与缓存命中率，一次性算清官方 API、中转站与官方订阅谁更省钱 | 「日常写代码用 Claude Opus，买中转还是买订阅划算？」 |
| `get_recent_rate_changes` | 查看中转站频道概况与近 14 天各站分组倍率调价动态 | 「最近两周哪些中转站涨价或降价了？」 |

### 数据来源与边界

- **同源实时**：每小时采集各中转站公开定价，并由海外节点每小时用真实 API Key 发起流式探测与扣费核验，本地切片缓存 5 分钟。
- **只读与安全**：全部工具为只读行情查询，绝不索要或处理用户 API Key。如需用自己的 Key 现测中转站速度与降智，请使用 [shuita.xyz/bench](https://shuita.xyz/bench) 或 VS Code 插件 [RelayBench](https://github.com/gm365/relay-bench-vscode)。

---

<a id="english"></a>
## English

`ai-relay-mcp` is the official open-source Model Context Protocol (MCP) server and Agent Skill from [shuita.xyz/relay](https://shuita.xyz/relay) for **AI API relay price comparison, independent latency/availability benchmarks, and monthly cost estimation**.

No signup or API key required. Works out of the box with Claude Code, Claude Desktop, Cursor, Windsurf, and any stdio MCP client.

### Quick Start

Requires Node.js 18+.

```bash
# Claude Code
claude mcp add ai-relay -- npx -y ai-relay-mcp

# Or run directly via stdio
npx -y ai-relay-mcp
```

MCP JSON configuration:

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

### Tools

- `list_relays` — Filter and rank AI API relays by 100-point independent score, effective price (CNY per $1 official quota), 7-day success rate, TTFT, payment methods, direct CN access, invoice/refund policy, and hidden system-prompt status.
- `get_relay_detail` — Full diagnostic profile for a single relay: 5-dimension score breakdown, real billing multiplier deviation, hidden input-token rate, native `tools` calling test, group pricing, and 14-day rate changes.
- `compare_model_prices` — Compare per-million-token pricing (CNY) and discount vs. official API pricing across relays for any tracked model.
- `list_models` — List all 29 tracked models (Claude, OpenAI, Gemini, Grok, DeepSeek, GLM, Kimi) with official baseline pricing.
- `estimate_monthly_cost` — Estimate monthly spend for given input/cache-hit/output token usage and compare official API vs. top relays vs. monthly subscriptions.
- `get_recent_rate_changes` — Overview stats and recent 14-day group rate adjustments.

### License

MIT © 2026 [shuita.xyz](https://shuita.xyz)
