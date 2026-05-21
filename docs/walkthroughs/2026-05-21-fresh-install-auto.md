# Fresh Install Auto Walkthrough - 2026-05-21

Goal: prove a new Codex, Claude Code, or Gemini CLI user can install Railway MCP with one command, authenticate interactively, and start the MCP server without putting a Railway token in agent config.

## Acceptance

- Codex install command: `npx -y railway-mcp-autoauth install codex`
- Claude install command: `npx -y railway-mcp-autoauth install claude`
- Gemini install command: `npx -y railway-mcp-autoauth install gemini`
- Auth fallback: when no token/session exists, installer runs `railway login --browserless`.
- Registered MCP command uses `npx -y railway-mcp-autoauth`.
- Runtime launcher starts `railway mcp`.
- No token is printed or written into MCP client config.

## Automated Proof

Command:

```bash
npm test
```

Expected:

- mocked fresh Codex install logs `logged-in` then `codex mcp add railway -- npx -y ...`
- mocked fresh Claude install logs `logged-in` then `claude mcp add --scope user railway -- npx -y ...`
- mocked fresh Gemini install logs `logged-in` then `gemini mcp add --scope user railway npx -y ...`
- mocked runtime launcher returns a valid MCP initialize response with `serverInfo`.

## Decision

PASS when `npm test` passes.
