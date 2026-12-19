# Installing `ai-relay-mcp` for AI Coding Assistants

This document is written for AI agents (Claude Code, Cursor, Windsurf, Cline, Codex) helping a user install the Shuita AI API Relay comparison MCP server (`ai-relay-mcp`).

## Prerequisites

- Node.js 18 or newer (`node -v`).
- No API key or registration is required.

## Configuration

### Claude Code

```bash
claude mcp add ai-relay -- npx -y ai-relay-mcp
```

### Claude Desktop / Cursor / Windsurf

Add the following entry under `mcpServers`:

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

## Verification

After restarting or reloading MCP servers, verify by calling `get_recent_rate_changes` or `list_relays` with `limit: 5`.
All tools are read-only and read query-style JSON slices under `https://shuita.xyz/api/mcp/relay/` with a 5-minute local cache.
