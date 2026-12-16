#!/usr/bin/env node

import { readFileSync } from "node:fs";

const { version } = JSON.parse(
  readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8"),
);

// A background preview must receive signals sent to the launcher itself.
process.env.FIRSTDRAFT_PLUGIN_VERSION = version;
Object.assign(process.env, agentEnvironment(process.env));
await import("../vendor/cli/bin/firstdraft.js");

// The CLI names the agent in its FirstDraft-Client header. Codex sets CODEX_THREAD_ID on every shell command, and
// CODEX_CI or CODEX_SANDBOX on many (codex-rs/protocol/src/shell_environment.rs, codex-rs/core/src/spawn.rs);
// Claude Code sets CLAUDECODE=1. Codex is checked first, as GitHub CLI's internal/agents/detect.go does.
function agentEnvironment(environment) {
  if (["CODEX_THREAD_ID", "CODEX_CI", "CODEX_SANDBOX"].some((name) => environment[name])) {
    return { FIRSTDRAFT_AGENT: "codex" };
  }
  if (environment.CLAUDECODE === "1") return { FIRSTDRAFT_AGENT: "claude-code" };
  return {};
}
