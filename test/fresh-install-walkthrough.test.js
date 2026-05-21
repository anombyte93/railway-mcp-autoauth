import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const bin = path.join(root, "bin", "railway-mcp-autoauth.js");

function makeMockBin() {
  const dir = mkdtempSync(path.join(tmpdir(), "railway-mcp-autoauth-"));
  const binDir = path.join(dir, "bin");
  mkdirSync(binDir);

  writeFileSync(path.join(binDir, "railway"), `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const state = process.env.MOCK_STATE;
const args = process.argv.slice(2);
function mark(value) { fs.appendFileSync(state, value + "\\n"); }
if (args[0] === 'whoami') {
  if (fs.existsSync(state) && fs.readFileSync(state, 'utf8').includes('logged-in')) {
    console.log('mock-user');
    process.exit(0);
  }
  process.exit(1);
}
if (args[0] === 'login' && args[1] === '--browserless') {
  mark('logged-in');
  console.error('mock browserless login complete');
  process.exit(0);
}
if (args[0] === 'mcp') {
  let input = '';
  process.stdin.on('data', c => input += c);
  process.stdin.on('end', () => {
    mark('mcp-started');
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'mock-railway', version: '0.0.0' } } }) + '\\n');
  });
  setTimeout(() => process.stdin.emit('end'), 25);
  return;
}
console.error('unexpected railway args ' + args.join(' '));
process.exit(2);
`);

  writeFileSync(path.join(binDir, "codex"), `#!/usr/bin/env node
const fs = require('fs');
fs.appendFileSync(process.env.MOCK_STATE, 'codex ' + process.argv.slice(2).join(' ') + "\\n");
`);

  writeFileSync(path.join(binDir, "claude"), `#!/usr/bin/env node
const fs = require('fs');
fs.appendFileSync(process.env.MOCK_STATE, 'claude ' + process.argv.slice(2).join(' ') + "\\n");
`);

  writeFileSync(path.join(binDir, "gemini"), `#!/usr/bin/env node
const fs = require('fs');
fs.appendFileSync(process.env.MOCK_STATE, 'gemini ' + process.argv.slice(2).join(' ') + "\\n");
`);

  writeFileSync(path.join(binDir, "secret-tool"), `#!/usr/bin/env sh
exit 1
`);

  writeFileSync(path.join(binDir, "bw"), `#!/usr/bin/env sh
exit 1
`);

  writeFileSync(path.join(binDir, "bw-autounlock"), `#!/usr/bin/env sh
exit 1
`);

  for (const name of ["railway", "codex", "claude", "gemini", "secret-tool", "bw", "bw-autounlock"]) {
    chmodSync(path.join(binDir, name), 0o755);
  }

  return { dir, binDir, state: path.join(dir, "state.log") };
}

function run(args, mock, extraEnv = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    encoding: "utf8",
    input: "",
    env: {
      ...process.env,
      PATH: `${mock.binDir}:${process.env.PATH}`,
      MOCK_STATE: mock.state,
      RAILWAY_MCP_AUTOAUTH_PACKAGE: root,
      RAILWAY_API_TOKEN: "",
      RAILWAY_TOKEN: "",
      RAILWAY_KEYRING_PROJECT: "",
      RAILWAY_KEYRING_PURPOSE: "",
      RAILWAY_KEYRING_ACCOUNT: "",
      RAILWAY_BW_ITEM_ID: "",
      RAILWAY_BW_ITEM_NAME: "",
      RAILWAY_BW_SEARCH: "",
      RAILWAY_MCP_INTERACTIVE_AUTH: "true",
      ...extraEnv,
    },
  });
}

test("fresh codex install performs interactive Railway auth then writes MCP command", () => {
  const mock = makeMockBin();
  const result = run(["install", "codex"], mock);
  assert.equal(result.status, 0, result.stderr);

  const state = readFileSync(mock.state, "utf8");
  assert.match(state, /logged-in/);
  assert.match(state, /codex mcp add railway -- npx -y/);
});

test("fresh claude install uses user scope and npx command", () => {
  const mock = makeMockBin();
  const result = run(["install", "claude"], mock);
  assert.equal(result.status, 0, result.stderr);

  const state = readFileSync(mock.state, "utf8");
  assert.match(state, /logged-in/);
  assert.match(state, /claude mcp add --scope user railway -- npx -y/);
});

test("fresh gemini install uses user scope and npx command", () => {
  const mock = makeMockBin();
  const result = run(["install", "gemini"], mock);
  assert.equal(result.status, 0, result.stderr);

  const state = readFileSync(mock.state, "utf8");
  assert.match(state, /logged-in/);
  assert.match(state, /gemini mcp add --scope user railway npx -y/);
});

test("installed launcher can start Railway MCP without exposing token in config", () => {
  const mock = makeMockBin();
  writeFileSync(mock.state, "logged-in\n");
  const result = run([], mock);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"serverInfo"/);

  const state = readFileSync(mock.state, "utf8");
  assert.match(state, /mcp-started/);
});
