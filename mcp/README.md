# ai-relay-mcp

Official MCP server from [shuita.xyz/relay](https://shuita.xyz/relay) for **AI API relay price comparison, independent benchmark scores, billing accuracy monitoring, and monthly token cost estimation**.

- **Registry ID**: `xyz.shuita/ai-relay`
- **Transport**: stdio (`npx -y ai-relay-mcp`)
- **Auth**: None required (read-only public slices, 5-minute local cache)
- **Docs**: https://shuita.xyz/mcp#relay

## Install

```bash
claude mcp add ai-relay -- npx -y ai-relay-mcp
```

Or add to `claude_desktop_config.json` / `~/.cursor/mcp.json`:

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

## Tools

1. `list_relays` — Rank and filter top-10 API relays by 100-point benchmark score, price, 7-day availability, TTFT, payment options, invoice/refund policy, and hidden prompt checks.
2. `get_relay_detail` — Inspect a top-ranked relay's benchmark summary: score, billing accuracy, hidden token ratio, `tools` calling check, top groups, and recent rate changes.
3. `compare_model_prices` — Compare top-3 relays' per-million-token pricing for a specific model against official API rates.
4. `list_models` — List all tracked models with official baseline prices and lowest relay prices.
5. `estimate_monthly_cost` — Estimate monthly cost for custom or preset token workloads across official API, top relays, and subscriptions.
6. `get_recent_rate_changes` — Get relay directory stats and recent group rate changes.

## Local Development

```bash
npm install
npm test
```
