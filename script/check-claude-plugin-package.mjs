import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { canonicalPluginSkillNames, canonicalPluginSkillPaths } from "./claude-plugin-boundaries.mjs";
import { packClaudePlugin } from "./claude-plugin-package.mjs";
import { cliPackageVersion } from "./cli-contract/config.mjs";

const repository = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packageTemplate = readJson(
  path.join(repository, "packages", "claude-plugin", "package.template.json"),
);
const pluginManifest = readJson(
  path.join(
    repository,
    "packages",
    "claude-plugin",
    ".claude-plugin",
    "plugin.json",
  ),
);
const compatibility = readJson(
  path.join(repository, "release", "compatibility.json"),
);
const cliRootIndex = process.argv.indexOf("--cli-root");
const cliRoot =
  cliRootIndex === -1
    ? undefined
    : path.resolve(process.argv[cliRootIndex + 1] || "");
// Content changes leave plugin_source.tarball_sha256 alone; the release records it in a commit that changes only it.
const requireDigest = process.argv.includes("--require-digest");
assert(!requireDigest || cliRoot, "--require-digest needs --cli-root with the exact CLI");

assert.equal(packageTemplate.name, "@firstdraft.com/claude-code");
assert.equal(packageTemplate.version, compatibility.version);
assert.equal(pluginManifest.name, "firstdraft");
assert.equal(pluginManifest.version, compatibility.version);
assert.deepEqual(packageTemplate.bundleDependencies, Object.keys(packageTemplate.dependencies));
assert.equal(pluginManifest.userConfig, undefined);
assert.doesNotMatch(
  readFileSync(
    path.join(repository, "packages", "claude-plugin", "bin", "firstdraft.js"),
    "utf8",
  ),
  /CLAUDE_PLUGIN_OPTION_/,
);

const temporaryDirectory = mkdtempSync(
  path.join(tmpdir(), "firstdraft-claude-plugin-check-"),
);
// The launcher reads the agent from the environment, so a check run inside Claude Code or Codex must not see its own.
const cleanEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) =>
      !/^(?:FIRSTDRAFT_|CLAUDE_PLUGIN_OPTION_|CLAUDE_CODE_|CODEX_)/.test(name) &&
      !["CLAUDECODE", "AI_AGENT"].includes(name),
  ),
);
// A credentials file saved by `firstdraft login` on this machine must not
// reach the bundled CLI.
cleanEnvironment.XDG_CONFIG_HOME = path.join(temporaryDirectory, "config");

try {
  const fakeCliRoot = createFakeCli(temporaryDirectory);
  const packageCliRoot = cliRoot || fakeCliRoot;
  const first = await packClaudePlugin(
    path.join(temporaryDirectory, "first"),
    packageCliRoot,
  );
  const previousUmask = process.umask(0o077);
  let second;
  try {
    second = await packClaudePlugin(
      path.join(temporaryDirectory, "second"),
      packageCliRoot,
    );
  } finally {
    process.umask(previousUmask);
  }
  assert.equal(first.sha256, second.sha256, "plugin tarballs must be independent of the process umask");
  if (cliRoot) process.stdout.write(`Packed plugin sha256 ${first.sha256}\n`);
  if (requireDigest) {
    assert.equal(
      first.sha256,
      compatibility.plugin_source.tarball_sha256,
      "plugin tarball must match its release compatibility digest",
    );
  }

  const expectedFiles = [
    ".claude-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    "LICENSE",
    "bin/firstdraft",
    "bin/firstdraft.js",
    "package.json",
    "plugin.json",
    ...canonicalPluginSkillPaths,
  ].sort();
  const packagedFiles = first.manifest.files.map(({path: file}) => file).sort();
  const isBundledDependency = (file) => packageTemplate.bundleDependencies.some((name) => file.startsWith(`node_modules/${name}/`));
  assert.deepEqual(
    packagedFiles.filter((file) => !file.startsWith("vendor/cli/") && !isBundledDependency(file)),
    expectedFiles,
  );
  assert(packagedFiles.includes("vendor/cli/package.json"));
  assert(packagedFiles.includes("vendor/cli/bin/firstdraft.js"));
  assert.deepEqual(first.manifest.bundled.toSorted(), packageTemplate.bundleDependencies.toSorted());
  for (const file of first.manifest.files) {
    const executable =
      file.path === "bin/firstdraft" ||
      file.path === "vendor/cli/bin/firstdraft.js" ||
      (isBundledDependency(file.path) && (statSync(path.join(repository, file.path)).mode & 0o111));
    assert.equal(
      file.mode,
      executable ? 0o755 : 0o644,
      `${file.path} has an unexpected package mode`,
    );
  }

  const fakePlugin = await packClaudePlugin(
    path.join(temporaryDirectory, "fake-plugin"),
    fakeCliRoot,
  );
  const fakeInstallation = installPackages({
    directory: path.join(temporaryDirectory, "fake-installation"),
    packages: [fakePlugin.tarball],
  });
  const installedRoot = path.dirname(path.dirname(pluginExecutable(fakeInstallation)));
  const dependencyPath = "node_modules/playwright-core";
  const licenseSidecars = readdirSync(path.join(repository, dependencyPath, "lib"))
    .filter((file) => file.endsWith(".LICENSE"))
    .map((file) => `lib/${file}`);
  const notices = ["LICENSE", "NOTICE", "ThirdPartyNotices.txt", ...licenseSidecars].map((notice) => `${dependencyPath}/${notice}`);
  for (const file of [...notices, "node_modules/jsonc-parser/LICENSE.md"]) {
    assert(packagedFiles.includes(file), `missing bundled notice: ${file}`);
    assert.deepEqual(readFileSync(path.join(installedRoot, file)), readFileSync(path.join(repository, file)));
  }
  const cliRequire = createRequire(path.join(installedRoot, "vendor", "cli", "package.json"));
  assert.equal(cliRequire("jsonc-parser/package.json").version, packageTemplate.dependencies["jsonc-parser"]);
  assert.equal(typeof cliRequire("jsonc-parser").modify, "function");
  assert.equal(cliRequire("playwright-core/package.json").version, packageTemplate.dependencies["playwright-core"]);
  assert.equal(typeof cliRequire("playwright-core").chromium.launch, "function");
  const installedClaude = readJson(path.join(installedRoot, ".claude-plugin", "plugin.json"));
  const installedCodex = readJson(path.join(installedRoot, ".codex-plugin", "plugin.json"));
  const installedPortable = readJson(path.join(installedRoot, "plugin.json"));
  assert.equal(installedPortable.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  for (const key of ["name", "version", "description", "author", "homepage", "repository", "license", "keywords"]) {
    assert.deepEqual(installedCodex[key], installedClaude[key], `Codex ${key} must match Claude`);
    assert.deepEqual(installedPortable[key], installedClaude[key], `portable ${key} must match Claude`);
  }
  assert.equal(installedCodex.skills, "./skills/");
  assert.deepEqual(installedClaude.skills, canonicalPluginSkillNames.map((name) => `./skills/${name}`));
  assert.equal(installedCodex.interface.displayName, installedClaude.displayName);
  assert.equal(installedCodex.apps, undefined);
  assert.equal(installedCodex.mcpServers, undefined);
  for (const file of canonicalPluginSkillPaths) {
    assert.deepEqual(
      readFileSync(path.join(installedRoot, file)),
      readFileSync(path.join(repository, file)),
      `both clients must receive the canonical ${file}`,
    );
  }
  const canaryToken = `fd_${"a".repeat(43)}`;
  const stagingCanaryToken = `fd_${"s".repeat(43)}`;
  const execution = run(
    pluginExecutable(fakeInstallation),
    ["--staging", "probe"],
    fakeInstallation,
    {
      ...cleanEnvironment,
      CLAUDE_PLUGIN_OPTION_API_URL: "https://wrong.example.com",
      CLAUDE_PLUGIN_OPTION_API_TOKEN: `fd_${"b".repeat(43)}`,
      FIRSTDRAFT_API_TOKEN: canaryToken,
      FIRSTDRAFT_STAGING_API_TOKEN: stagingCanaryToken,
    },
  );
  assert.deepEqual(JSON.parse(execution.stdout), {
    apiToken: canaryToken,
    stagingApiToken: stagingCanaryToken,
    arguments: ["--staging", "probe"],
    lowercasePluginApiTokenPresent: false,
    lowercasePluginApiUrlPresent: false,
    pluginVersion: compatibility.version,
    uppercasePluginApiTokenPresent: true,
    uppercasePluginApiUrlPresent: true,
  });
  assert.equal(execution.stderr, "");

  const pluginOptionsOnly = run(
    pluginExecutable(fakeInstallation),
    ["probe"],
    fakeInstallation,
    {
      ...cleanEnvironment,
      CLAUDE_PLUGIN_OPTION_API_URL: "https://staging.firstdraft.com",
      CLAUDE_PLUGIN_OPTION_API_TOKEN: canaryToken,
    },
  );
  assert.deepEqual(JSON.parse(pluginOptionsOnly.stdout), {
    arguments: ["probe"],
    lowercasePluginApiTokenPresent: false,
    lowercasePluginApiUrlPresent: false,
    pluginVersion: compatibility.version,
    uppercasePluginApiTokenPresent: true,
    uppercasePluginApiUrlPresent: true,
  });

  const cleanPluginExecution = run(
    pluginExecutable(fakeInstallation),
    ["probe"],
    fakeInstallation,
    cleanEnvironment,
  );
  assert.deepEqual(JSON.parse(cleanPluginExecution.stdout), {
    arguments: ["probe"],
    lowercasePluginApiTokenPresent: false,
    lowercasePluginApiUrlPresent: false,
    pluginVersion: compatibility.version,
    uppercasePluginApiTokenPresent: false,
    uppercasePluginApiUrlPresent: false,
  });

  for (const [environment, agent] of [
    [{CLAUDECODE: "1"}, "claude-code"],
    [{CODEX_THREAD_ID: "019a0000-0000-7000-8000-000000000001"}, "codex"],
    [{CODEX_CI: "1"}, "codex"],
    [{CODEX_SANDBOX: "seatbelt"}, "codex"],
    [{CLAUDECODE: "1", CODEX_THREAD_ID: "019a0000-0000-7000-8000-000000000001"}, "codex"],
    [{CLAUDECODE: "0"}, undefined],
    [{FIRSTDRAFT_AGENT: "cursor"}, "cursor"],
  ]) {
    const execution = run(
      pluginExecutable(fakeInstallation),
      ["probe"],
      fakeInstallation,
      {...cleanEnvironment, FIRSTDRAFT_PLUGIN_VERSION: "0.0.1", ...environment},
    );
    const reported = JSON.parse(execution.stdout);
    assert.equal(reported.agent, agent, `agent for ${JSON.stringify(environment)}`);
    assert.equal(reported.pluginVersion, compatibility.version, "the launcher names its own plugin version");
  }

  // On Windows the laptop kit installs this npm package and links its Skill folder into ~/.claude/skills. The helper
  // resolves the Skill's physical directory, so through that link it still runs the package's own CLI.
  const linkedSkill = path.join(temporaryDirectory, "home", ".claude", "skills", "create-full-stack-app");
  mkdirSync(path.dirname(linkedSkill), {recursive: true});
  symlinkSync(path.join(installedRoot, "skills", "create-full-stack-app"), linkedSkill);
  const throughLink = run(
    "/bin/sh",
    [path.join(linkedSkill, "scripts", "firstdraft.sh"), "probe"],
    temporaryDirectory,
    cleanEnvironment,
  );
  const linkedReport = JSON.parse(throughLink.stdout);
  assert.deepEqual(linkedReport.arguments, ["probe"]);
  assert.equal(linkedReport.pluginVersion, compatibility.version, "the linked Skill runs the package's own CLI");
  assert.equal(throughLink.stderr, "");

  if (cliRoot) {
    const cliPackage = readJson(path.join(cliRoot, "package.json"));
    assert.equal(cliPackage.name, "@firstdraft.com/cli");
    assert.equal(cliPackage.version, cliPackageVersion);
    const actualInstallation = installPackages({
      directory: path.join(temporaryDirectory, "actual-installation"),
      packages: [first.tarball],
    });
    const version = run(
      pluginExecutable(actualInstallation),
      ["--version"],
      actualInstallation,
    );
    assert.equal(version.stdout, `${cliPackageVersion}\n`);
    assert.equal(version.stderr, "");

    const project = path.join(actualInstallation, "environment-check");
    mkdirSync(project);
    run(
      pluginExecutable(actualInstallation),
      ["plan", "init", "--name", "Environment check"],
      project,
      cleanEnvironment,
    );
    const conflictingEnvironment = spawnSync(
      pluginExecutable(actualInstallation),
      ["--staging", "plan", "push"],
      {
        cwd: project,
        encoding: "utf8",
        env: {
          ...cleanEnvironment,
          FIRSTDRAFT_API_URL: "http://127.0.0.1:1",
          FIRSTDRAFT_API_TOKEN: canaryToken,
          FIRSTDRAFT_STAGING_API_TOKEN: stagingCanaryToken,
        },
      },
    );
    assert.equal(conflictingEnvironment.status, 2);
    assert.equal(conflictingEnvironment.stdout, "");
    assert.equal(JSON.parse(conflictingEnvironment.stderr).error, "invalid_configuration");
    for (const token of [canaryToken, stagingCanaryToken]) {
      assert(!`${conflictingEnvironment.stdout}${conflictingEnvironment.stderr}`.includes(token));
    }
  }
} finally {
  rmSync(temporaryDirectory, {recursive: true, force: true});
}

process.stdout.write("Shared Claude and Codex plugin package is deterministic and valid.\n");

function createFakeCli(directory) {
  const source = path.join(directory, "fake-cli");
  mkdirSync(path.join(source, "bin"), {recursive: true});
  writeFileSync(
    path.join(source, "package.json"),
    `${JSON.stringify({
      name: "@firstdraft.com/cli",
      version: cliPackageVersion,
      type: "module",
      bin: {firstdraft: "bin/firstdraft.js"},
    })}\n`,
  );
  const executable = path.join(source, "bin", "firstdraft.js");
  writeFileSync(
    executable,
    `#!/usr/bin/env node
process.stdout.write(JSON.stringify({
  apiToken: process.env.FIRSTDRAFT_API_TOKEN,
  stagingApiToken: process.env.FIRSTDRAFT_STAGING_API_TOKEN,
  apiUrl: process.env.FIRSTDRAFT_API_URL,
  arguments: process.argv.slice(2),
  pluginVersion: process.env.FIRSTDRAFT_PLUGIN_VERSION,
  agent: process.env.FIRSTDRAFT_AGENT,
  lowercasePluginApiTokenPresent: Object.hasOwn(process.env, "CLAUDE_PLUGIN_OPTION_api_token"),
  lowercasePluginApiUrlPresent: Object.hasOwn(process.env, "CLAUDE_PLUGIN_OPTION_api_url"),
  uppercasePluginApiTokenPresent: Object.hasOwn(process.env, "CLAUDE_PLUGIN_OPTION_API_TOKEN"),
  uppercasePluginApiUrlPresent: Object.hasOwn(process.env, "CLAUDE_PLUGIN_OPTION_API_URL"),
}) + "\\n");
`,
  );
  chmodSync(executable, 0o755);
  return source;
}

function installPackages({directory, packages}) {
  mkdirSync(directory, {recursive: true});
  writeFileSync(
    path.join(directory, "package.json"),
    '{"name":"firstdraft-claude-plugin-smoke","private":true}\n',
  );
  run(
    process.env.npm_execpath || "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--offline",
      "--no-save",
      ...packages,
    ],
    directory,
  );
  return directory;
}

function pluginExecutable(installation) {
  return path.join(
    installation,
    "node_modules",
    "@firstdraft.com",
    "claude-code",
    "bin",
    "firstdraft",
  );
}

function run(command, arguments_, directory, environment = process.env) {
  const result = spawnSync(command, arguments_, {
    cwd: directory,
    encoding: "utf8",
    env: environment,
  });
  assert.equal(
    result.status,
    0,
    [result.error?.message, `command exited ${result.status}; output suppressed`]
      .filter(Boolean)
      .join("; "),
  );
  return result;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}
