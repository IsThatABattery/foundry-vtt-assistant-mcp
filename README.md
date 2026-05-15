# Foundry VTT Assistant MCP Server

Local stdio MCP server for the Foundry DM Assistant. It starts a localhost HTTP/WebSocket bridge on `127.0.0.1:31131`, accepts an outbound WebSocket from the Foundry module, and exposes Foundry tools to MCP clients.

## What MCP requires

MCP does **not** have a Foundry-style manifest URL. Local MCP servers are incorporated by MCP clients through configuration that says which executable to run, usually:

```json
{
  "mcpServers": {
    "foundry": {
      "command": "npx",
      "args": ["-y", "github:IsThatABattery/foundry-vtt-assistant-mcp"],
      "env": {
        "FOUNDRY_ASSISTANT_TOKEN": "replace-with-shared-token",
        "FOUNDRY_ASSISTANT_URL": "http://127.0.0.1:31131",
        "CAMPAIGN_DB_PATH": "/absolute/path/to/campaign.db"
      }
    }
  }
}
```

For published npm packages, the args can become:

```json
["-y", "foundry-vtt-assistant-mcp"]
```

For local development, use Node directly:

```json
{
  "command": "node",
  "args": ["/absolute/path/to/foundry-vtt-assistant-mcp/dist/index.js"]
}
```

## Hermes Agent config

Add this to `~/.hermes/config.yaml`, then restart Hermes:

```yaml
mcp_servers:
  foundry:
    command: "npx"
    args: ["-y", "github:IsThatABattery/foundry-vtt-assistant-mcp"]
    env:
      FOUNDRY_ASSISTANT_TOKEN: "replace-with-shared-token"
      FOUNDRY_ASSISTANT_URL: "http://127.0.0.1:31131"
      CAMPAIGN_DB_PATH: "/home/ubuntu/.hermes/foundry-assistant/campaign.db"
    timeout: 120
    connect_timeout: 60
```

Hermes will discover tools as `mcp_foundry_*`.

## Claude Desktop-style config

Most stdio MCP clients use the same shape:

```json
{
  "mcpServers": {
    "foundry": {
      "command": "npx",
      "args": ["-y", "github:IsThatABattery/foundry-vtt-assistant-mcp"],
      "env": {
        "FOUNDRY_ASSISTANT_TOKEN": "replace-with-shared-token",
        "FOUNDRY_ASSISTANT_URL": "http://127.0.0.1:31131",
        "CAMPAIGN_DB_PATH": "/Users/you/.foundry-assistant/campaign.db"
      }
    }
  }
}
```


## Optional Claude Desktop MCP Bundle (`.mcpb`)

Claude Desktop also supports MCP Bundles/Desktop Extensions for one-click install. This repo can build one locally:

```bash
npm ci
npm run package:mcpb
```

That creates:

```text
foundry-vtt-assistant-mcp.mcpb
```

The bundle contains a root `manifest.json`, the built server under `server/dist`, and production `node_modules`. The bundle asks the user for the shared Foundry token during installation.

## Local development

```bash
npm ci
npm test
npm run build
node dist/index.js
```

The server logs to stderr only, because stdio MCP servers must reserve stdout for JSON-RPC protocol messages.

## Environment variables

- `FOUNDRY_ASSISTANT_TOKEN` — required shared bearer token. Must match the Foundry module setting.
- `FOUNDRY_ASSISTANT_URL` — optional bridge URL. Default: `http://127.0.0.1:31131`.
- `CAMPAIGN_DB_PATH` — optional local campaign index path. Default: `./data/campaign.db`.

## Tools

- `foundry_search`
- `foundry_get_document`
- `foundry_get_current_context`
- `foundry_show_journal_to_players`
- `foundry_post_chat_message`
- `foundry_activate_scene`
- `foundry_create_session_note`
- `foundry_append_session_note`
- `foundry_reindex_campaign`
- `foundry_get_related_entries`
- `foundry_get_next_hooks`
- `foundry_mark_known_to_players`

## Pairing flow

1. Start this MCP server from your MCP client.
2. In Foundry, enable the companion module.
3. Configure the same shared token in both places.
4. The Foundry module opens `ws://127.0.0.1:31131/ws` to the bridge.
5. MCP tool calls go through stdio → local bridge → Foundry WebSocket → Foundry adapter.
