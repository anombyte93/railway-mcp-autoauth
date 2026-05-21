# Railway MCP Autoauth

Secret-safe Railway MCP launcher and one-command installer for Codex, Claude Code, and Gemini CLI.

## Why use this instead of the normal Railway MCP?

Use the normal Railway MCP directly if you already have one AI client configured, you are comfortable managing Railway auth yourself, and you do not mind putting tokens or manual setup steps in your local config.

Use `railway-mcp-autoauth` when you want the Railway MCP to be easy for other people, new machines, and fresh agent installs:

- **One command per AI client**: install Railway MCP for Codex, Claude Code, or Gemini CLI without hand-editing config files.
- **No tokens in agent config**: the registered MCP command is just `npx -y railway-mcp-autoauth`; Railway credentials are resolved at runtime.
- **Works with Bitwarden**: point it at a Bitwarden item with `RAILWAY_BW_ITEM_ID`, `RAILWAY_BW_ITEM_NAME`, or `RAILWAY_BW_SEARCH`. If `bw-autounlock` exists, it uses that first.
- **Works with Secret Service/keyring**: Linux users can store the token with `secret-tool` and keep secrets out of dotfiles.
- **Interactive fresh-user auth**: if no token/keyring/Bitwarden secret or Railway CLI session exists, it starts `railway login --browserless`.
- **Delegates to Railway's own MCP**: this is not a fork of Railway functionality. After auth is resolved, it runs `railway mcp`, so users keep the normal Railway MCP behavior.
- **Better for public docs and teams**: README/install snippets can be shared publicly because they do not contain account-specific tokens or Bitwarden IDs.
- **Tested clean-room install path**: the included walkthrough tests simulate fresh Codex, Claude, Gemini, and Railway CLIs and prove the install/auth/MCP-start path.

In short: the normal Railway MCP gives the tools; this package makes install and auth reliable, secret-safe, and repeatable across agent CLIs.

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

Recommended Bitwarden pattern:

1. Create a Bitwarden login item whose password is your Railway API token.
2. Give it a clear name, for example `MCP - Railway`.
3. Install with one of the commands above.
4. Launch your MCP client with one of:

```bash
export RAILWAY_BW_ITEM_NAME="MCP - Railway"
export RAILWAY_BW_ITEM_ID="<bitwarden-item-id>"
```

For public guides, prefer the item-name example and tell users to create their own Bitwarden item. Do not publish your real item ID unless it is only useful inside your own vault.

## When should I still use the normal Railway MCP directly?

Use the normal Railway MCP directly when:

- you only need Railway in one local client;
- you are already logged into Railway CLI and the client config is working;
- you want the smallest possible dependency surface;
- your organization already has its own secret-injection wrapper.

This package is most useful for agent-heavy setups, public onboarding instructions, CI-like local automation, and teams that want a consistent install command without copying tokens into config files.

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
