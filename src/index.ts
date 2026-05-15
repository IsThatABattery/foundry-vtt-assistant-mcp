#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { FoundryClient } from './foundryClient.js';
import { JsonCampaignRepository } from './campaignRepository.js';
import { createToolHandlers, toolDefinitions } from './tools.js';
import { startFoundryBridgeServer } from './bridgeServer.js';

export function createServer() {
  const server = new McpServer({ name: 'foundry-vtt-assistant', version: '0.1.0' });
  const foundry = new FoundryClient();
  const repository = new JsonCampaignRepository(process.env.CAMPAIGN_DB_PATH ?? './data/campaign.db');
  const handlers = createToolHandlers({ foundry: foundry as unknown as Record<string, (...args: any[]) => Promise<any>>, repository });

  for (const tool of toolDefinitions) {
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: tool.inputSchema
    }, async (args: Record<string, unknown>) => {
      const result = await handlers[tool.name](args ?? {});
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    });
  }
  return server;
}

async function main() {
  const token = process.env.FOUNDRY_ASSISTANT_TOKEN;
  if (!token) throw new Error('FOUNDRY_ASSISTANT_TOKEN is required');
  const bridgeUrl = new URL(process.env.FOUNDRY_ASSISTANT_URL ?? 'http://127.0.0.1:31131');
  await startFoundryBridgeServer({
    host: bridgeUrl.hostname,
    port: Number(bridgeUrl.port || 31131),
    token
  });
  console.error(`Foundry assistant bridge listening on ${bridgeUrl.origin}; connect the Foundry module websocket to ${bridgeUrl.origin.replace(/^http/, 'ws')}/ws?token=<token>`);
  const transport = new StdioServerTransport();
  await createServer().connect(transport);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Foundry VTT assistant MCP server failed:', error);
    process.exit(1);
  });
}
