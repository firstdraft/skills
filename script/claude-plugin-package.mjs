import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  lstat,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { canonicalPluginSkillNames } from "./claude-plugin-boundaries.mjs";

const repository = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packageSource = path.join(repository, "packages", "claude-plugin");

export async function stageClaudePlugin(destination, cliRoot) {
  assert(cliRoot, "the exact CLI checkout is required");
  const target = path.resolve(destination);
  await mkdir(target, {recursive: true});
  const template = JSON.parse(await readFile(path.join(packageSource, "package.template.json"), "utf8"));
  for (const [name, version] of Object.entries(template.dependencies)) {
    const dependency = path.join(repository, "node_modules", name);
    const bundled = path.join(target, "node_modules", name);
    assert((await lstat(dependency)).isDirectory(), `${name} must be an installed directory`);
    const installed = JSON.parse(await readFile(path.join(dependency, "package.json"), "utf8"));
    assert.equal(installed.version, version, "install the locked packaging dependencies with npm ci");
    await cp(dependency, bundled, {recursive: true});
    await normalizePackageModes(bundled, async (item) => (await lstat(item)).mode & 0o111);
  }
  await Promise.all([
    cp(
      path.join(packageSource, ".claude-plugin"),
      path.join(target, ".claude-plugin"),
      {recursive: true},
    ),
    cp(path.join(packageSource, "bin"), path.join(target, "bin"), {
      recursive: true,
    }),
    ...canonicalPluginSkillNames.map((name) => cp(
      path.join(repository, "skills", name),
      path.join(target, "skills", name),
      {recursive: true},
    )),
    cp(path.join(repository, "LICENSE"), path.join(target, "LICENSE")),
    cp(
      path.join(packageSource, "package.template.json"),
      path.join(target, "package.json"),
    ),
  ]);
  await stagePortableManifests(target);
  await stageCli(path.resolve(cliRoot), path.join(target, "vendor", "cli"));
  await chmod(path.join(target, "bin", "firstdraft.js"), 0o644);
  await chmod(path.join(target, "bin", "firstdraft"), 0o755);
  return target;
}

async function stagePortableManifests(target) {
  const { $schema, displayName, skills, ...identity } = JSON.parse(
    await readFile(path.join(target, ".claude-plugin", "plugin.json"), "utf8"),
  );
  const codexManifest = {
    ...identity,
    skills: "./skills/",
    interface: {
      displayName,
      shortDescription: "Author and compile an application with First Draft",
      longDescription: identity.description,
      developerName: identity.author.name,
      category: "Developer Tools",
      capabilities: ["Read", "Write"],
      websiteURL: identity.homepage,
      defaultPrompt: ["Help me plan and build an app with First Draft."],
    },
  };
  await mkdir(path.join(target, ".codex-plugin"), {recursive: true});
  await Promise.all([
    writeFile(
      path.join(target, "plugin.json"),
      `${JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        ...identity,
      }, null, 2)}\n`,
    ),
    writeFile(
      path.join(target, ".codex-plugin", "plugin.json"),
      `${JSON.stringify(codexManifest, null, 2)}\n`,
    ),
  ]);
  await Promise.all([
    chmod(path.join(target, "plugin.json"), 0o644),
    chmod(path.join(target, ".codex-plugin", "plugin.json"), 0o644),
  ]);
}

export async function packClaudePlugin(destination, cliRoot) {
  const staging = await mkdtemp(path.join(tmpdir(), "firstdraft-claude-plugin-"));
  try {
    await stageClaudePlugin(staging, cliRoot);
    await mkdir(destination, {recursive: true});
    const result = spawnSync(
      process.env.npm_execpath || "npm",
      [
        "pack",
        "--json",
        "--ignore-scripts",
        "--pack-destination",
        path.resolve(destination),
      ],
      {cwd: staging, encoding: "utf8"},
    );
    assert.equal(
      result.status,
      0,
      [result.error?.message, result.stderr].filter(Boolean).join("; "),
    );
    const [manifest] = JSON.parse(result.stdout);
    assert(manifest, "npm pack did not return a package manifest");
    const tarball = path.join(path.resolve(destination), manifest.filename);
    return {
      manifest,
      sha256: createHash("sha256")
        .update(await readFile(tarball))
        .digest("hex"),
      tarball,
    };
  } finally {
    await rm(staging, {recursive: true, force: true});
  }
}

async function main() {
  const [command, argument, option, cliRoot] = process.argv.slice(2);
  assert(
    command === "stage" || command === "pack",
    "usage: claude-plugin-package.mjs <stage|pack> <destination>",
  );
  assert(argument, "a destination directory is required");
  assert.equal(option, "--cli-root", "--cli-root <path> is required");
  assert(cliRoot, "--cli-root <path> is required");

  if (command === "stage") {
    await stageClaudePlugin(argument, cliRoot);
    process.stdout.write(`${path.resolve(argument)}\n`);
    return;
  }

  const packed = await packClaudePlugin(argument, cliRoot);
  await writeFile(
    `${packed.tarball}.sha256`,
    `${packed.sha256}  ${path.basename(packed.tarball)}\n`,
  );
  process.stdout.write(
    `${JSON.stringify({sha256: packed.sha256, tarball: packed.tarball})}\n`,
  );
}

async function stageCli(cliRoot, destination) {
  const packedDirectory = await mkdtemp(
    path.join(tmpdir(), "firstdraft-cli-package-"),
  );
  try {
    const packed = spawnSync(
      process.env.npm_execpath || "npm",
      [
        "pack",
        "--json",
        "--ignore-scripts",
        "--pack-destination",
        packedDirectory,
      ],
      {cwd: cliRoot, encoding: "utf8"},
    );
    assert.equal(
      packed.status,
      0,
      [packed.error?.message, packed.stderr].filter(Boolean).join("; "),
    );
    const [manifest] = JSON.parse(packed.stdout);
    assert(manifest, "npm pack did not return a CLI package manifest");
    await mkdir(destination, {recursive: true});
    const extracted = spawnSync(
      "tar",
      [
        "-xzf",
        path.join(packedDirectory, manifest.filename),
        "--strip-components=1",
        "-C",
        destination,
      ],
      {encoding: "utf8"},
    );
    assert.equal(
      extracted.status,
      0,
      [extracted.error?.message, extracted.stderr].filter(Boolean).join("; "),
    );
    await normalizePackageModes(destination, (item) => item === path.join(destination, "bin", "firstdraft.js"));
  } finally {
    await rm(packedDirectory, {recursive: true, force: true});
  }
}

async function normalizePackageModes(current, isExecutable) {
  for (const entry of await readdir(current, {withFileTypes: true})) {
    const item = path.join(current, entry.name);
    assert.equal(entry.isSymbolicLink(), false, `unexpected package symlink: ${item}`);
    if (entry.isDirectory()) {
      await chmod(item, 0o755);
      await normalizePackageModes(item, isExecutable);
      continue;
    }
    assert(entry.isFile(), `unexpected package entry: ${item}`);
    await chmod(item, (await isExecutable(item)) ? 0o755 : 0o644);
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
