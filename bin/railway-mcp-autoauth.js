#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename } from "node:path";

const PACKAGE_SPEC = process.env.RAILWAY_MCP_AUTOAUTH_PACKAGE || "railway-mcp-autoauth";

function isTruthy(value) {
  return /^(1|true|yes|on)$/i.test(String(value ?? "").trim());
}

function isFalsey(value) {
  return /^(0|false|no|off)$/i.test(String(value ?? "").trim());
}

function commandExists(command) {
  const result = spawnSync("sh", ["-lc", `command -v ${quoteShell(command)}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return result.status === 0 && result.stdout.trim().length > 0;
}

function quoteShell(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: "utf8",
    stdio: options.stdio ?? ["ignore", "pipe", "pipe"],
    env: options.env ?? process.env,
  });
}

function readStdout(command, args, env = process.env) {
  const result = run(command, args, { env });
  if (result.status !== 0) return "";
  return String(result.stdout ?? "").trim();
}

function lookupSecretTool() {
  if (!commandExists("secret-tool")) return "";

  const attempts = [];
  const project = process.env.RAILWAY_KEYRING_PROJECT;
  const purpose = process.env.RAILWAY_KEYRING_PURPOSE;
  const account = process.env.RAILWAY_KEYRING_ACCOUNT;
  const tokenName = process.env.RAILWAY_KEYRING_TOKEN || "RAILWAY_API_TOKEN";

  if (project || purpose || account) {
    const scoped = ["service", "railway", "token", tokenName];
    if (project) scoped.push("project", project);
    if (purpose) scoped.push("purpose", purpose);
    if (account) scoped.push("account", account);
    attempts.push(scoped);
  }

  attempts.push(["service", "railway", "token", tokenName]);
  attempts.push(["service", "railway", "account", "default", "token", tokenName]);

  for (const args of attempts) {
    const token = readStdout("secret-tool", ["lookup", ...args]);
    if (token) return token;
  }

  return "";
}

function lookupBitwarden() {
  const item = process.env.RAILWAY_BW_ITEM_ID || process.env.RAILWAY_BW_ITEM_NAME || process.env.RAILWAY_BW_SEARCH;
  if (!item) return "";

  const command = commandExists("bw-autounlock")
    ? "bw-autounlock"
    : commandExists("bw")
      ? "bw"
      : "";

  if (!command) return "";

  return readStdout(command, ["get", "password", item]);
}

function resolveToken() {
  return (
    process.env.RAILWAY_API_TOKEN ||
    process.env.RAILWAY_TOKEN ||
    lookupSecretTool() ||
    lookupBitwarden() ||
    ""
  ).trim();
}

function railwayCommand() {
  if (process.env.RAILWAY_CLI) return process.env.RAILWAY_CLI;
  if (commandExists("railway")) return "railway";
  return "npx";
}

function railwayArgs(args) {
  if (railwayCommand() === "npx") return ["-y", "@railway/cli", ...args];
  return args;
}

function ensureRailwayAuth({ interactive = process.stdin.isTTY && process.stderr.isTTY } = {}) {
  const token = resolveToken();
  if (token) return { token, mode: "token" };

  const whoami = run(railwayCommand(), railwayArgs(["whoami"]), {
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (whoami.status === 0) return { token: "", mode: "railway-cli-session" };

  if (!interactive || isFalsey(process.env.RAILWAY_MCP_INTERACTIVE_AUTH)) {
    return { token: "", mode: "missing" };
  }

  console.error("Railway auth not found. Starting Railway browserless login...");
  const login = run(railwayCommand(), railwayArgs(["login", "--browserless"]), {
    stdio: "inherit",
  });
  if (login.status !== 0) {
    console.error("Railway login failed. Set RAILWAY_API_TOKEN or configure Secret Service/Bitwarden.");
    process.exit(login.status ?? 1);
  }

  return { token: "", mode: "railway-cli-session" };
}

function execRailwayMcp() {
  const auth = ensureRailwayAuth({ interactive: process.stdin.isTTY && process.stderr.isTTY });
  if (auth.mode === "missing") {
    console.error([
      "Railway auth token missing and no Railway CLI session is available.",
      "",
      "Fix one of these:",
      "  export RAILWAY_API_TOKEN=...",
      "  secret-tool store --label='Railway MCP token' service railway token RAILWAY_API_TOKEN",
      "  export RAILWAY_BW_ITEM_ID=<bitwarden-item-id>",
      "  railway login --browserless",
    ].join("\n"));
    process.exit(1);
  }

  const env = { ...process.env };
  if (auth.token) {
    env.RAILWAY_API_TOKEN = auth.token;
  }
  env.NO_UPDATE_NOTIFIER = env.NO_UPDATE_NOTIFIER || "1";
  env.NPM_CONFIG_UPDATE_NOTIFIER = env.NPM_CONFIG_UPDATE_NOTIFIER || "false";
  env.NPM_CONFIG_LOGLEVEL = env.NPM_CONFIG_LOGLEVEL || "error";

  const command = railwayCommand();
  const args = railwayArgs(["mcp"]);
  const child = spawnSync(command, args, {
    stdio: "inherit",
    env,
  });
  process.exit(child.status ?? 1);
}

function installCommand(argv) {
  const options = {
    agent: argv[0] && !argv[0].startsWith("-") ? argv.shift() : "",
    name: "railway",
    scope: "user",
    dryRun: false,
    packageSpec: PACKAGE_SPEC,
    skipAuth: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--name") options.name = argv[++i];
    else if (arg === "--scope") options.scope = argv[++i];
    else if (arg === "--package") options.packageSpec = argv[++i];
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--skip-auth") options.skipAuth = true;
    else if (arg === "--help" || arg === "-h") return printInstallHelp();
    else throw new Error(`Unknown install option: ${arg}`);
  }

  if (!["codex", "claude", "gemini"].includes(options.agent)) {
    throw new Error("Install target must be one of: codex, claude, gemini");
  }

  if (!options.skipAuth) {
    ensureRailwayAuth({ interactive: !options.dryRun });
  }

  const commandArgs = installArgs(options);
  console.error(`Installing Railway MCP for ${options.agent}: ${commandArgs.map(quoteForLog).join(" ")}`);
  if (options.dryRun) return;

  const result = run(commandArgs[0], commandArgs.slice(1), { stdio: "inherit" });
  process.exit(result.status ?? 1);
}

function installArgs({ agent, name, scope, packageSpec }) {
  const serverCommand = ["npx", "-y", packageSpec];
  if (agent === "codex") {
    return ["codex", "mcp", "add", name, "--", ...serverCommand];
  }
  if (agent === "claude") {
    return ["claude", "mcp", "add", "--scope", scope, name, "--", ...serverCommand];
  }
  return ["gemini", "mcp", "add", "--scope", scope === "local" ? "project" : scope, name, ...serverCommand];
}

function quoteForLog(value) {
  return /[\s"'\\]/.test(value) ? JSON.stringify(value) : value;
}

function printHelp() {
  console.log(`railway-mcp-autoauth

Usage:
  railway-mcp-autoauth                  Run Railway MCP with secret-safe auto-auth
  railway-mcp-autoauth install <agent>  Install for codex, claude, or gemini
  railway-mcp-autoauth auth             Run interactive Railway auth check/login
  railway-mcp-autoauth doctor           Check local prerequisites

Auth order:
  1. RAILWAY_API_TOKEN or RAILWAY_TOKEN
  2. Secret Service via secret-tool
  3. Bitwarden via RAILWAY_BW_ITEM_ID / RAILWAY_BW_ITEM_NAME / RAILWAY_BW_SEARCH
  4. Railway CLI session; interactive login when run from a terminal
`);
}

function printInstallHelp() {
  console.log(`Usage:
  railway-mcp-autoauth install codex [--name railway] [--package railway-mcp-autoauth] [--dry-run]
  railway-mcp-autoauth install claude [--scope user|local|project]
  railway-mcp-autoauth install gemini [--scope user|project]
`);
}

function doctor() {
  const token = resolveToken();
  const checks = {
    node: process.version,
    railwayCli: commandExists("railway") ? "present" : "missing; will use npx @railway/cli",
    secretTool: commandExists("secret-tool") ? "present" : "missing",
    bitwarden: commandExists("bw-autounlock") ? "bw-autounlock" : commandExists("bw") ? "bw" : "missing",
    tokenSource: token ? "available" : "not found",
    codex: commandExists("codex") ? "present" : "missing",
    claude: commandExists("claude") ? "present" : "missing",
    gemini: commandExists("gemini") ? "present" : "missing",
  };
  console.log(JSON.stringify(checks, null, 2));
}

function main() {
  const argv = process.argv.slice(2);
  const command = argv.shift();

  try {
    if (!command) return execRailwayMcp();
    if (command === "install") return installCommand(argv);
    if (command === "auth") {
      const auth = ensureRailwayAuth({ interactive: true });
      console.log(`Railway auth mode: ${auth.mode}`);
      return;
    }
    if (command === "doctor") return doctor();
    if (command === "--help" || command === "-h" || command === "help") return printHelp();
    throw new Error(`Unknown command: ${command}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

if (basename(process.argv[1] || "") === "railway-mcp-autoauth.js" || process.argv[1]) {
  main();
}

export { installArgs, resolveToken };
