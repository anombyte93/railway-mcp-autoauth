# Railway MCP Autoauth

Secret-safe Railway MCP launcher and one-command installer for Codex, Claude Code, and Gemini CLI.

## Install

Use one of these commands on a fresh CLI install:

```bash
npx -y railway-mcp-autoauth install codex
npx -y railway-mcp-autoauth install claude
npx -y railway-mcp-autoauth install gemini
```

The installer checks Railway auth first. If no token or Railway CLI session is available and the command is running interactively, it starts:

```bash
railway login --browserless
```

Then it registers this MCP server as an `npx` stdio command with the selected CLI. No Railway token is written into Codex, Claude, or Gemini config.

## Runtime Auth Order

When the MCP client launches `railway-mcp-autoauth`, it resolves auth in this order:

1. `RAILWAY_API_TOKEN` or `RAILWAY_TOKEN`.
2. Secret Service via `secret-tool`.
3. Bitwarden via `RAILWAY_BW_ITEM_ID`, `RAILWAY_BW_ITEM_NAME`, or `RAILWAY_BW_SEARCH`.
4. Existing Railway CLI login session.
5. Interactive `railway login --browserless` when run from a terminal.

Then it executes:

```bash
railway mcp
```

If the `railway` CLI is not installed, it falls back to:

```bash
npx -y @railway/cli mcp
```

## Secret Service

Store a token without putting it in agent config:

```bash
secret-tool store --label="Railway MCP token" service railway token RAILWAY_API_TOKEN
```

Optional scoped lookup:

```bash
secret-tool store --label="Railway Fleet MCP token" service railway project FleetLeaseFlow purpose mcp token RAILWAY_API_TOKEN
RAILWAY_KEYRING_PROJECT=FleetLeaseFlow RAILWAY_KEYRING_PURPOSE=mcp railway-mcp-autoauth
```

## Bitwarden

Set one of these before launching the MCP client:

```bash
export RAILWAY_BW_ITEM_ID=<item-id>
export RAILWAY_BW_ITEM_NAME="MCP - Railway"
export RAILWAY_BW_SEARCH=railway
```

If `bw-autounlock` is present, it is preferred over raw `bw`.

## Manual MCP Commands

The installer runs the same commands you can run manually:

```bash
codex mcp add railway -- npx -y railway-mcp-autoauth
claude mcp add --scope user railway -- npx -y railway-mcp-autoauth
gemini mcp add --scope user railway npx -y railway-mcp-autoauth
```

## Verification

```bash
npm test
npm run walkthrough
```

The walkthrough uses mocked fresh Codex/Claude/Gemini/Railway CLIs to prove:

- a single install command performs interactive Railway auth when needed;
- the MCP command is registered through `npx`;
- no token is written into the client config command;
- the installed launcher can start an MCP stdio handshake.

## Safety

- Tokens are passed only to the child Railway MCP process environment.
- Tokens are never printed by `doctor` or installer output.
- Public repo defaults contain no project-specific Bitwarden item IDs.
