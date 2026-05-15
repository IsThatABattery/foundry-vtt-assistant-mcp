import { createWriteStream } from 'node:fs';
import { mkdirSync, cpSync, rmSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import yazl from 'yazl';
import rootPackage from '../package.json' with { type: 'json' };

const bundle = 'mcpb-package';
rmSync(bundle, { recursive: true, force: true });
mkdirSync(`${bundle}/server`, { recursive: true });
cpSync('dist', `${bundle}/server/dist`, { recursive: true });
for (const path of ['README.md', 'LICENSE']) cpSync(path, join(bundle, path));
const serverPackage = {
  type: 'module',
  dependencies: rootPackage.dependencies,
  engines: rootPackage.engines
};
writeFileSync(`${bundle}/server/package.json`, JSON.stringify(serverPackage, null, 2) + '\n');
execFileSync('npm', ['install', '--omit=dev', '--ignore-scripts'], { cwd: `${bundle}/server`, stdio: 'inherit' });
const manifest = {
  dxt_version: '0.1',
  name: 'foundry-vtt-assistant-mcp',
  version: rootPackage.version,
  display_name: 'Foundry VTT Assistant MCP',
  description: rootPackage.description,
  author: { name: 'Francis / IsThatABattery' },
  server: {
    type: 'node',
    entry_point: 'server/dist/index.js',
    mcp_config: {
      command: 'node',
      args: ['${__dirname}/server/dist/index.js'],
      env: {
        FOUNDRY_ASSISTANT_TOKEN: '${user_config.foundry_assistant_token}',
        FOUNDRY_ASSISTANT_URL: 'http://127.0.0.1:31131',
        CAMPAIGN_DB_PATH: '${__dirname}/data/campaign.db'
      }
    }
  },
  user_config: {
    foundry_assistant_token: {
      type: 'string',
      title: 'Foundry Assistant Token',
      description: 'Shared bearer token. Use the same value in the Foundry module settings.',
      required: true,
      sensitive: true
    }
  }
};
writeFileSync(`${bundle}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
rmSync('foundry-vtt-assistant-mcp.mcpb', { force: true });
const zipfile = new yazl.ZipFile();
function addDirectory(dir) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const archivePath = relative(bundle, fullPath).replaceAll('\\', '/');
    const stat = statSync(fullPath);
    if (stat.isDirectory()) addDirectory(fullPath);
    else zipfile.addFile(fullPath, archivePath);
  }
}
addDirectory(bundle);
zipfile.end();
await new Promise((resolve, reject) => {
  zipfile.outputStream.pipe(createWriteStream('foundry-vtt-assistant-mcp.mcpb')).on('close', resolve).on('error', reject);
});
console.log('Created foundry-vtt-assistant-mcp.mcpb');
