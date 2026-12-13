import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";

import {
  canonicalClaudePluginSkillFiles,
  canonicalPluginSkillNames,
  canonicalPluginSkillPaths,
  canonicalSourceSkills,
  classifyInventoryEntry,
  forbiddenCheckoutRootClaudePluginComponentPaths,
  forbiddenClaudePluginPathSegments,
} from "../script/claude-plugin-boundaries.mjs";
import {
  analyzerRelease as foundationPlanAnalyzerRelease,
  compilationTarget as foundationPlanTarget,
  compilerRelease as foundationPlanCompilerRelease,
  foundationPlanFormat,
  startWithoutLogin,
} from "../script/cli-contract/config.mjs";

const repository = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const skillsDirectory = path.join(repository, "skills");
const evalsDirectory = path.join(repository, "evals");
const claudePluginDirectory = path.join(repository, ".claude-plugin");
const claudePluginName = "firstdraft";
const claudeMarketplaceName = "firstdraft-skills";
const historicalFoundationPlanFormat = "firstdraft.foundation-plan.sketch/0.19";
const historicalFoundationPlanTarget = {
  id: "rails",
  profile: "rails-sketch/2026-08",
};
// This exact input keeps its eval-case and GapSet digest bindings, so it keeps its original Plan format.
const historicalPlanFixtures = new Set([
  "current-case-chat.foundation-plan.json",
].map((file) => path.join(evalsDirectory, "create-full-stack-app", "fixtures", file)));
const reviewedFixtureAnalyzerRelease =
  "foundation-plan-rails/application-2026-08-28-reviewed-realization";
const reviewedFixtureCompilerRelease =
  "foundation-plan-rails/compiler-application-2026-08-28-reviewed-realization";
// The bundled Plan schema is a byte-for-byte copy of the service's schema. This constant is its only digest record:
// the service's release check reads it here by name, so keep the name and the one-line string.
const foundationPlanSchemaDigest = "df2285bd5ac2bd8c196cfe33819606659b66910fbec375a5a9383aaa22a7ed23";
const prettyJsonSha256 = (value) =>
  createHash("sha256")
    .update(`${JSON.stringify(value, null, 2)}\n`)
    .digest("hex");
const supportedScalarFieldTypes = [
  "boolean",
  "date",
  "datetime",
  "decimal",
  "email",
  "integer",
  "language_code",
  "long_text",
  "short_text",
  "slug",
  "time_zone",
  "url",
];
const supportedFieldProperties = [
  "subject_uuid",
  "key",
  "name",
  "type",
  "required",
  "default",
  "notes",
  "immutable",
  "comparison",
  "normalizations",
  "encrypted_at_rest",
  "redact_from_logs",
];

test("documentation roles are routed and retrieval-sized", async () => {
  const readme = await readFile(path.join(repository, "README.md"), "utf8");
  const releasing = await readFile(
    path.join(repository, "RELEASING.md"),
    "utf8",
  );

  assert(
    Buffer.byteLength(readme) < 12_000,
    "root README must remain an entry page",
  );
  assert(
    Buffer.byteLength(releasing) < 20_000,
    "current release runbook must not absorb completed chronology",
  );
  for (const route of [
    "AGENTS.md",
    "CONTRIBUTING.md",
    "skills/create-full-stack-app/SKILL.md",
    "RELEASING.md",
    "evals/README.md",
  ]) {
    assert.ok(readme.includes(`(${route})`), `README.md must route to ${route}`);
  }

  const cases = JSON.parse(
    await readFile(
      path.join(repository, "evals", "create-full-stack-app", "cases.json"),
      "utf8",
    ),
  ).cases;
  assert.deepEqual(
    cases.filter(({ should_trigger: shouldTrigger }) => !shouldTrigger).map(({ id }) => id).sort(),
    [
      "ordinary-change-after-first-preview",
      "standalone-data-analysis",
      "unfinished-compiled-app-without-skill",
      "unrelated-rails-maintenance",
    ],
    "the non-trigger controls cover later app work, no-Skill discovery, and unrelated requests",
  );

  // Staged Markdown links are relative to their evaluation workspace destinations.
  const stagedArtifacts = new Set(cases.flatMap(({ artifacts = [] }) =>
    artifacts.filter(({ stage_as }) => stage_as).map(({ path: file }) => path.join(repository, file)),
  ));
  const currentDocumentation = [
    ...trackedFiles().filter((file) => file.endsWith(".md") && !stagedArtifacts.has(file)),
    path.join(repository, "evals", "README.md"),
  ];
  for (const file of new Set(currentDocumentation)) {
    const source = await readFile(file, "utf8");
    for (const match of source.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const rawTarget = match[1].trim();
      if (/^(?:https?:|mailto:|#)/.test(rawTarget)) continue;

      const target = rawTarget
        .replace(/^<|>$/g, "")
        .split("#", 1)[0]
        .split("?", 1)[0];
      if (!target) continue;

      const targetPath = path.resolve(path.dirname(file), decodeURI(target));
      await assert.doesNotReject(
        stat(targetPath),
        `${path.relative(repository, file)} has a missing route to ${rawTarget}`,
      );
    }
  }
});

test("Claude Code imports the shared agent instructions", async () => {
  assert.equal(
    await readFile(path.join(repository, "CLAUDE.md"), "utf8"),
    "@AGENTS.md\n",
    "CLAUDE.md must only import AGENTS.md so both harnesses read one source",
  );
});

// This repository's own retired vocabulary. Dated CHANGELOG entries may still use these terms as history; current
// pages may not.
const promotionRetirement = "npm promotion was retired on 2026-09-22; releases publish directly to latest";
const retiredTerms = [
  {
    pattern: /\b(?:plan (?:push|status|setup|compile)|screens (?:publish|fetch))\b/g,
    successor: "revision publish/status/setup/fetch, plan check or compile",
    reason: "CLI 0.14 uses one publication for all reviewed inputs",
  },
  {
    pattern: /\bsketches publish\b|\b(?:invalid_)?sketch_(?:review_\w+|review|quota_reached)\b|(?<![\w.-])sketches\//g,
    successor: "revision publish --screens, the screen_* error codes, and screens/",
    reason: "the hosted review's CLI command, error codes and source folder became Screens with Plan 0.25",
  },
  {
    pattern: /\bdata-sketch-(?:key|label)\b/g,
    successor: "data-screen-key and data-screen-label",
    reason: "element keys and labels are named for the screens they mark",
  },
  {
    pattern: /\bunpromoted\b/gi,
    successor: "unpublished",
    reason: promotionRetirement,
  },
  {
    pattern: /\bpromotion runbooks?\b/gi,
    successor: "release runbook (RELEASING.md)",
    reason: promotionRetirement,
  },
  {
    pattern: /\bpromote (?:a|the) (?:release|marketplace entry|catalog entry)\b|\bcatalog promotion\b/gi,
    successor: "publish the release, then select it in the catalog",
    reason: promotionRetirement,
  },
  {
    pattern: /\bnpm `?next`? channel\b|\bnext-to-latest\b|\bpromote-v|\bpromote\.yml\b|\bnpm-promotion\.mjs\b/gi,
    successor: "a claude-v<version> tag that publishes directly to latest",
    reason: promotionRetirement,
  },
  {
    pattern: /\bnpm-promotion\.md\b|\bnpm[- ]default repair\b/gi,
    successor: "dist-tag repair (docs/dist-tag-repair.md)",
    reason: "the repair page became docs/dist-tag-repair.md on 2026-09-30 and covers both packages",
  },
  {
    pattern: /\bgh skill publish\b|\bSkill collection release\b/gi,
    successor: "npm publication through a claude-v<version> tag (RELEASING.md)",
    reason: "gh skill publication would release the deferred UI Skills without the bundled CLI",
  },
  {
    // Case-sensitive, so a lowercase heading anchor passes.
    pattern: /\bweb-and-iPhone\b/g,
    successor: "the reviewed GapSet for the Plan, or plain 'Rails and iOS' for one example's clients",
    reason: "the web-and-iPhone contract ended when Android support was added on 2026-09-12",
  },
  {
    pattern: /\bAndroid (?:is )?not (?:yet )?available\b/gi,
    successor: "the reviewed GapSet for the Plan",
    reason: "Android support was added on 2026-09-12",
  },
  {
    pattern: /\bAccounts (?:are )?not (?:yet )?available\b/gi,
    successor: "the bounded web Accounts in the Foundation Plan reference",
    reason: "bounded web Accounts were added on 2026-08-28",
  },
  {
    pattern: /\bradix-vega\b/gi,
    successor: "base-vega (shadcn on Base UI)",
    reason: "generated apps moved from radix-vega to base-vega on 2026-09-14",
  },
  {
    pattern: /\bfirstdraft-author-plan\b/gi,
    successor: "create-full-stack-app",
    reason: "the Skill was renamed on 2026-07-29",
  },
  {
    pattern: /\bnpm install -g firstdraft(?!\.?[\w/-])/gi,
    successor: "npm install -g @firstdraft.com/cli",
    reason: "npm rejected the unscoped name, so the CLI publishes as @firstdraft.com/cli",
  },
  {
    pattern: /\bfoundation-plan\.sketch\//g,
    successor: "the format as release/compatibility.json spells it, such as firstdraft.foundation-plan/0.25",
    reason: "Plan 0.25 dropped \"sketch\" from the format identity",
  },
];

// Packaged Skill bytes are pinned by plugin_source.tarball_sha256, so their hits wait for the next Skill release.
// That release is being prepared once release/compatibility.json names a version the catalog does not select, and
// then the baseline stops applying. Entries only shrink: the currency test fails when an entry stops matching.
// Do not add entries for other files. An entry allows one occurrence unless it sets `count`, so a new copy of the
// same stale text still fails.
const packagedCurrencyReason = "packaged; fixed in the next Skill release";
const currencyBaseline = [];

test("current pages name current identities, release labels, and terms", async () => {
  const compatibility = JSON.parse(
    await readFile(path.join(repository, "release", "compatibility.json"), "utf8"),
  );
  const marketplace = JSON.parse(
    await readFile(path.join(claudePluginDirectory, "marketplace.json"), "utf8"),
  );
  const catalogEntry = marketplace.plugins.find(({ name }) => name === claudePluginName);
  assert(catalogEntry, `marketplace.json must select the ${claudePluginName} plugin`);
  const identities = currentIdentities(compatibility, catalogEntry.version);
  const packagedPaths = new Set(canonicalPluginSkillPaths);

  const hits = [];
  for (const file of trackedFiles()) {
    const name = repositoryPath(file);
    if (!isCurrencyScoped(name)) continue;

    const source = await readFile(file, "utf8");
    for (const unit of currencyUnits(name, source)) {
      hits.push(
        ...identityHits(unit, identities),
        ...releaseLabelHits(unit, identities, packagedPaths.has(name)),
        ...retiredTermHits(unit),
      );
    }
  }

  const key = ({ file, rule, match }) => [file, rule, match].join("\0");
  const preparingRelease = compatibility.version !== catalogEntry.version;
  const allowances = new Map();
  for (const entry of currencyBaseline) {
    assert(
      packagedPaths.has(entry.file) && entry.reason === packagedCurrencyReason,
      `currency baseline entry for ${entry.file}: only packaged Skill files may wait, with the reason ` +
        `"${packagedCurrencyReason}"; fix the page instead of baselining it`,
    );
    if (!preparingRelease) allowances.set(key(entry), entry.count ?? 1);
  }

  const hitsByKey = Map.groupBy(hits, key);
  const unbaselined = [...hitsByKey].flatMap(([hitKey, found]) => {
    const allowed = allowances.get(hitKey) ?? 0;
    if (found.length <= allowed) return [];
    const note = allowed ? ` (the baseline allows ${allowed} of these; fix the new occurrence)` : "";
    return found.map(({ message }) => `${message}${note}`);
  });
  const releaseNote = preparingRelease
    ? `release/compatibility.json names plugin ${compatibility.version}, which the catalog does not select yet, ` +
      "so the packaged currency baseline no longer applies. Fix these lines before that release, then delete " +
      "their baseline entries.\n"
    : "";
  assert.equal(
    unbaselined.length,
    0,
    `Update stale current pages:\n${releaseNote}${unbaselined.join("\n")}`,
  );
  const stale = currencyBaseline.filter((entry) => (hitsByKey.get(key(entry))?.length ?? 0) < (entry.count ?? 1));
  assert.equal(
    stale.length,
    0,
    "Delete or lower currency baseline entries that no longer match (the baseline only shrinks):\n" +
      stale
        .map(({ file, rule, match, count = 1 }) => {
          const found = hitsByKey.get(key({ file, rule, match }))?.length ?? 0;
          return `${file} ${rule} "${match}": the baseline allows ${count}, the file has ${found}`;
        })
        .join("\n"),
  );
});

test("canonical Skill sources follow the portable repository profile", async () => {
  const entries = await readdir(skillsDirectory, { withFileTypes: true });
  const skillNames = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  assert.deepEqual(skillNames, Object.keys(canonicalSourceSkills));

  for (const skillName of skillNames) {
    await checkSkill(skillName);
  }
});

test("Claude Code packaging selects canonical authoring source exactly once", async () => {
  const { version } = JSON.parse(await readFile(path.join(repository, "package.json"), "utf8"));
  const checkoutManifest = JSON.parse(
    await readFile(path.join(claudePluginDirectory, "plugin.json"), "utf8"),
  );
  const marketplace = JSON.parse(
    await readFile(path.join(claudePluginDirectory, "marketplace.json"), "utf8"),
  );
  const packageTemplate = JSON.parse(
    await readFile(
      path.join(repository, "packages", "claude-plugin", "package.template.json"),
      "utf8",
    ),
  );
  const installableManifest = JSON.parse(
    await readFile(
      path.join(repository, "packages", "claude-plugin", ".claude-plugin", "plugin.json"),
      "utf8",
    ),
  );

  assert.equal(checkoutManifest.name, claudePluginName);
  assert.equal(checkoutManifest.displayName, "First Draft");
  assert.equal(checkoutManifest.version, "0.0.0");
  assert.deepEqual(checkoutManifest.skills, canonicalPluginSkillNames.map((name) => `./skills/${name}`));
  assert.equal(marketplace.name, claudeMarketplaceName);
  assert.equal(marketplace.plugins.length, 1);
  assert.equal(marketplace.plugins[0].name, claudePluginName);
  assert.deepEqual(marketplace.plugins[0].source, {
    source: "npm",
    package: "@firstdraft.com/claude-code",
    version: marketplace.plugins[0].version,
    registry: "https://registry.npmjs.org/",
  });
  assert.equal(packageTemplate.version, version);
  assert.equal(installableManifest.version, version);
  assert.deepEqual(packageTemplate.bundleDependencies, ["jsonc-parser"]);
  assert.deepEqual(installableManifest.skills, checkoutManifest.skills);
  assert.equal(installableManifest.userConfig, undefined);

  const repositoryFiles = trackedFiles();
  const checkoutComponents = repositoryFiles
    .map((file) => path.relative(repository, file))
    .filter((relativePath) =>
      forbiddenCheckoutRootClaudePluginComponentPaths.includes(
        relativePath.split(path.sep)[0],
      ),
    );
  assert.deepEqual(checkoutComponents, []);
  for (const relativePath of forbiddenCheckoutRootClaudePluginComponentPaths) {
    await assert.rejects(
      lstat(path.join(repository, relativePath)),
      (error) => error.code === "ENOENT",
    );
  }

  const skillFiles = repositoryFiles.filter(
    (file) => path.basename(file) === "SKILL.md",
  );
  assert.deepEqual(skillFiles, Object.keys(canonicalSourceSkills).map((name) => path.join(skillsDirectory, name, "SKILL.md")));
  const forbiddenSegments = new Set(forbiddenClaudePluginPathSegments);
  for (const [name, expectedFiles] of Object.entries(canonicalSourceSkills)) {
    const pluginSkillDirectory = path.join(skillsDirectory, name);
    const skillFile = path.join(pluginSkillDirectory, "SKILL.md");
    const canonicalBody = await readFile(skillFile);
    const exactCopies = [];
    for (const file of repositoryFiles) {
      if (file === skillFile) continue;
      if ((await readFile(file)).equals(canonicalBody)) exactCopies.push(file);
    }
    assert.deepEqual(exactCopies, [], `${name} has a second editable copy`);
    const installedSourceFiles = (await filesUnder(pluginSkillDirectory)).map(
      (file) => path.relative(pluginSkillDirectory, file),
    );
    assert.deepEqual(installedSourceFiles, expectedFiles);
    for (const relativePath of installedSourceFiles) {
      assert.equal(
        relativePath.split(path.sep).some((segment) => forbiddenSegments.has(segment)),
        false,
        `unexpected portable Skill path: ${name}/${relativePath}`,
      );
    }
  }

  const packageSources = trackedFiles().filter((file) =>
    file.startsWith(path.join(repository, "packages", "claude-plugin")),
  );
  assert.equal(
    packageSources.some((file) => path.basename(file) === "SKILL.md"),
    false,
    "the installable package must not commit a second editable Skill copy",
  );

});

test("repository inventory traverses .git directories and rejects unsafe .git entries", async () => {
  const inventoryRoot = path.resolve("/virtual/inventory");
  const rootGit = path.join(inventoryRoot, ".git");
  const nested = path.join(inventoryRoot, "nested");
  const nestedGit = path.join(nested, ".git");
  const directoryEntry = (name, type) => ({
    name,
    isDirectory: () => type === "directory",
    isFile: () => type === "file",
    isSymbolicLink: () => type === "symlink",
  });
  const inventory = new Map([
    [
      inventoryRoot,
      [
        directoryEntry(".git", "directory"),
        directoryEntry("nested", "directory"),
      ],
    ],
    [rootGit, [directoryEntry("root-retained", "file")]],
    [nested, [directoryEntry(".git", "directory")]],
    [nestedGit, [directoryEntry("nested-retained", "file")]],
  ]);
  const readDirectory = async (directory) => inventory.get(directory) ?? [];

  assert.deepEqual(
    await filesUnder(inventoryRoot, { readDirectory }),
    [
      path.join(rootGit, "root-retained"),
      path.join(nestedGit, "nested-retained"),
    ],
    ".git directories at every depth must be inventoried like any other directory",
  );

  for (const location of ["root", "nested"]) {
    for (const type of ["symlink", "special"]) {
      const unsafeInventory = new Map(
        location === "root"
          ? [[inventoryRoot, [directoryEntry(".git", type)]]]
          : [
              [inventoryRoot, [directoryEntry("nested", "directory")]],
              [nested, [directoryEntry(".git", type)]],
            ],
      );
      await assert.rejects(
        filesUnder(inventoryRoot, {
          readDirectory: async (directory) =>
            unsafeInventory.get(directory) ?? [],
        }),
        type === "symlink"
          ? /unexpected symlink: .*\.git/
          : /neither a directory nor a regular file: .*\.git/,
        `${location} .git ${type} entries must fail closed`,
      );
    }
  }
});

test("CI binds publication to protected identities and checks", async () => {
  const workflow = await readFile(
    path.join(repository, ".github", "workflows", "ci.yml"),
    "utf8",
  );
  const publishWorkflow = await readFile(
    path.join(repository, ".github", "workflows", "publish.yml"),
    "utf8",
  );
  const repositoryCheck = await readFile(
    path.join(repository, "script", "check"),
    "utf8",
  );
  assert.match(
    workflow,
    new RegExp(
      `repository: firstdraft/cli\\s+ref: main\\s+fetch-depth: 0`,
    ),
  );
  assert.doesNotMatch(
    publishWorkflow
      .replace(/^.*uses:\s+\S+@[0-9a-f]{40}.*$/gm, ""),
    /\b[0-9a-f]{40}\b/,
  );
  assert.doesNotMatch(
    publishWorkflow,
    /secrets|NODE_AUTH_TOKEN|NPM_TOKEN/i,
  );
  assert.doesNotMatch(publishWorkflow, /npm dist-tag|--tag next/);
  const installForPackaging = "npm ci --omit=dev --ignore-scripts --no-audit --no-fund";
  assert.ok(publishWorkflow.includes(installForPackaging));
  assert.doesNotMatch(publishWorkflow.replace(installForPackaging, ""), /npm ci|npm audit|npm run check|sh script\/check/);
  assert.match(publishWorkflow, /actions: read/);
  assert.match(publishWorkflow, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(publishWorkflow, /gh run list --workflow ci\.yml --branch main --event push --commit "\$release_sha" --status success/);
  assert.match(publishWorkflow, /test -n "\$ci_url"/);
  assert.deepEqual(
    publishWorkflow.match(
      /^      - run: node script\/check-plugin-release-order\.mjs.*$/gm,
    ),
    [
      "      - run: node script/check-plugin-release-order.mjs",
      "      - run: node script/check-plugin-release-order.mjs",
    ],
  );
  assert.equal(
    publishWorkflow.match(
      /\+refs\/tags\/claude-v\*:refs\/release-check\/tags\/claude-v\*/g,
    )?.length,
    2,
  );
  assert.match(
    workflow,
    /name: Verify release toolchain\s+if: matrix\.node == '24\.18\.0'[\s\S]*?test "\$\(node --version\)" = "v24\.18\.0"[\s\S]*?test "\$\(npm --version\)" = "11\.16\.0"/,
  );
  assert.match(
    workflow,
    /name: Rehearse release ordering\s+if: steps\.scope\.outputs\.catalog_only != 'true' && matrix\.node == '24\.18\.0'[\s\S]*?\+refs\/tags\/claude-v\*:refs\/release-check\/tags\/claude-v\*[\s\S]*?node script\/check-plugin-release-order\.mjs --prospective/,
  );
  assert.deepEqual(
    workflow.match(
      /^          node script\/check-plugin-release-order\.mjs --prospective$/gm,
    ),
    ["          node script/check-plugin-release-order.mjs --prospective"],
  );
  assert.equal(
    publishWorkflow.match(
      /node script\/check-cli-registry-package\.mjs --cli-root tmp\/firstdraft-cli/g,
    )?.length,
    1,
  );
  const publishVerification = workflowJobSource(publishWorkflow, "verify");
  const publishApproval = workflowJobSource(publishWorkflow, "publish");
  for (const job of [publishVerification, publishApproval]) {
    assert.deepEqual(
      job.match(
        /^      - run: node script\/check-plugin-release-order\.mjs.*$/gm,
      ),
      ["      - run: node script/check-plugin-release-order.mjs"],
    );
  }
  const jobsSource = publishWorkflow.slice(
    publishWorkflow.indexOf("\njobs:\n") + "\njobs:\n".length,
  );
  assert.match(publishWorkflow, /^permissions: \{\}$/m);
  assert.deepEqual(jobsSource.match(/^  [a-z0-9_-]+:$/gm), [
    "  verify:",
    "  publish:",
  ]);
  assert.equal(publishWorkflow.match(/id-token: write/g)?.length, 1);
  const approvalEnvironmentKey = "\n    environment:";
  const approvalEnvironment = "\n    environment: npm\n";
  const approvalEnvironmentIndex = publishApproval.indexOf(
    approvalEnvironment,
  );
  const oidcPermission = "\n      id-token: write\n";
  const oidcPermissionIndex = publishApproval.indexOf(oidcPermission);
  assert.equal(
    publishVerification.includes(approvalEnvironmentKey),
    false,
    "verification must not enter the npm environment",
  );
  assert.equal(
    publishVerification.includes(oidcPermission),
    false,
    "only publication may request an OIDC token",
  );
  assert.ok(
    approvalEnvironmentIndex >= 0,
    "publication must select the approval-gated npm environment",
  );
  assert.equal(
    publishApproval.indexOf(approvalEnvironmentKey),
    approvalEnvironmentIndex,
  );
  assert.equal(
    publishApproval.indexOf(
      approvalEnvironmentKey,
      approvalEnvironmentIndex + approvalEnvironmentKey.length,
    ),
    -1,
    "the approval-gated environment must be unique",
  );
  assert.ok(oidcPermissionIndex >= 0, "publication must permit OIDC tokens");
  assert.equal(
    publishApproval.indexOf(
      oidcPermission,
      oidcPermissionIndex + oidcPermission.length,
    ),
    -1,
    "the OIDC permission must be unique",
  );
  assert.match(
    publishApproval,
    /permissions:[\s\S]*?contents: read[\s\S]*?id-token: write/,
  );
  for (const job of [publishVerification, publishApproval]) {
    const approvedRunner = "\n    runs-on: ubuntu-latest\n";
    const runnerKey = "\n    runs-on:";
    const approvedRunnerIndex = job.indexOf(approvedRunner);
    assert.ok(approvedRunnerIndex >= 0, "jobs must use the approved runner");
    assert.equal(job.indexOf(runnerKey), approvedRunnerIndex);
    assert.equal(
      job.indexOf(runnerKey, approvedRunnerIndex + runnerKey.length),
      -1,
      "each job must declare one runner",
    );
    assert.match(job, /node-version: 24\.18\.0/);
    assert.match(job, /package-manager-cache: false/);
    assert.match(job, /test "\$\(node --version\)" = "v24\.18\.0"/);
    assert.match(job, /test "\$\(npm --version\)" = "11\.16\.0"/);
  }
  const checkoutAction =
    "actions/checkout@" +
    "3d3c42e5" +
    "aac5ba805825da76410c181273ba90b1";
  const setupNodeAction =
    "actions/setup-node@" +
    "82076278" +
    "6026740c76f36085b0efc47a31fe5020";
  for (const job of [publishVerification, publishApproval]) {
    assert.deepEqual(
      [...job.matchAll(/^      - uses: (\S+)/gm)].map(([, action]) => action),
      job === publishApproval ? [checkoutAction, setupNodeAction, checkoutAction] : [checkoutAction, setupNodeAction],
      "release jobs may use only the reviewed checkout and setup-node actions",
    );
  }
  assert.match(
    publishApproval,
    /registry-url: https:\/\/registry\.npmjs\.org\/[\s\S]*?test -n "\$\{ACTIONS_ID_TOKEN_REQUEST_URL:-\}"[\s\S]*?test -n "\$\{ACTIONS_ID_TOKEN_REQUEST_TOKEN:-\}"/,
  );
  assert.deepEqual(
    publishWorkflow.match(/^\s+npm publish .*$/gm),
    [
      "          npm publish \"$RUNNER_TEMP/plugin/firstdraft.com-claude-code-${GITHUB_REF_NAME#claude-v}.tgz\" --access public --tag latest --provenance --ignore-scripts",
    ],
  );
  assert.match(
    publishVerification,
    /Reuse successful main CI/,
  );
  assert.match(
    publishApproval,
    /environment: npm[\s\S]*?node script\/check-cli-registry-package\.mjs --cli-root tmp\/firstdraft-cli/,
  );
  for (const networkedCheck of [
    "check-cli-registry-package",
    "check-plugin-release-order",
  ]) {
    assert.doesNotMatch(repositoryCheck, new RegExp(networkedCheck));
  }
  for (const source of [workflow, publishWorkflow]) {
    assert.match(source, /import \{ cliRevision \} from "\.\/script\/cli-contract\/config\.mjs"/);
    assert.match(source, /merge-base --is-ancestor "\$cli_revision" HEAD/);
    assert.match(source, /checkout --detach "\$cli_revision"/);
  }
  assert.match(
    workflow,
    /node script\/check-cli-contract\.mjs tmp\/firstdraft-cli/,
  );
  assert.match(
    workflow,
    /sh script\/check --cli-root tmp\/firstdraft-cli \$\{\{ steps\.scope\.outputs\.digest_changed == 'true' && '--require-digest' \|\| '' \}\}/,
  );
  assert.doesNotMatch(workflow, /node script\/check-claude-plugin-package/);
  assert.match(repositoryCheck, /node script\/check-claude-plugin-package\.mjs "\$@"/);

});

test("behavioral eval cases are well-formed and reference real fixtures", async () => {
  const skillName = "create-full-stack-app";
  const source = await readFile(
    path.join(evalsDirectory, skillName, "cases.json"),
    "utf8",
  );
  const document = JSON.parse(source);

  assert.equal(document.format, "firstdraft.skill-evals/1");
  assert(Array.isArray(document.cases));

  const ids = new Set();
  const triggerValues = new Set();
  for (const evaluation of document.cases) {
    assert.match(evaluation.id, /^[a-z][a-z0-9-]*$/);
    assert(!ids.has(evaluation.id), `duplicate eval id: ${evaluation.id}`);
    ids.add(evaluation.id);

    assert.equal(typeof evaluation.should_trigger, "boolean");
    triggerValues.add(evaluation.should_trigger);
    assert.equal(typeof evaluation.prompt, "string");
    assert(evaluation.prompt.length > 0);
    assert(Array.isArray(evaluation.expectations));
    assert(evaluation.expectations.length > 0);
    assert(evaluation.expectations.every((item) => typeof item === "string"));

    for (const artifact of evaluation.artifacts ?? []) {
      assert.equal(typeof artifact, "object");
      assert(artifact !== null);
      assert(
        artifact.role === "input" || artifact.role === "expected_output",
        `invalid eval artifact role: ${artifact.role}`,
      );
      assert.equal(typeof artifact.path, "string");
      const expectedKeys = artifact.stage_as
        ? ["path", "role", "stage_as"]
        : ["path", "role"];
      assert.deepEqual(Object.keys(artifact).sort(), expectedKeys);

      const artifactPath = path.resolve(repository, artifact.path);
      assert(
        artifactPath.startsWith(`${evalsDirectory}${path.sep}`),
        `eval artifact escapes evals/: ${artifact.path}`,
      );
      assert(
        (await stat(artifactPath)).isFile(),
        `missing eval artifact: ${artifact.path}`,
      );

      if (artifact.stage_as) {
        assert.equal(artifact.role, "input");
        assert.equal(typeof artifact.stage_as, "string");
        assert.equal(path.posix.normalize(artifact.stage_as), artifact.stage_as);
        assert(!artifact.stage_as.includes("\\"));
        assert(!path.posix.isAbsolute(artifact.stage_as));
        const stagingRoot = "/evaluation-project";
        const stagedPath = path.posix.resolve(stagingRoot, artifact.stage_as);
        assert(
          stagedPath.startsWith(`${stagingRoot}/`),
          `eval staging destination escapes project: ${artifact.stage_as}`,
        );
      }
    }
  }

  assert.deepEqual(triggerValues, new Set([true, false]));
});

test("authored JSON examples parse and retain the pinned Plan contract", async () => {
  const files = [
    ...(await filesUnder(skillsDirectory)),
    ...(await filesUnder(evalsDirectory)),
    path.join(repository, "README.md"),
    path.join(repository, "SECURITY.md"),
    path.join(repository, "package.json"),
  ];

  for (const file of files.filter((item) => item.endsWith(".json"))) {
    const document = JSON.parse(await readFile(file, "utf8"));
    if (historicalPlanFixtures.has(file)) {
      assert.equal(document.format, historicalFoundationPlanFormat);
      assert.deepEqual(document.target, historicalFoundationPlanTarget);
    } else {
      checkFoundationPlanConstants(document);
    }
  }

  // Plan reference pages show fragments with elided parts, such as "subject_uuid": "…", so only their blocks that
  // parse are checked; any complete Plan among them must still name the pinned format and target.
  const pagesDirectory = path.join(skillsDirectory, "create-full-stack-app", "references", "plan", path.sep);
  for (const file of files.filter((item) => item.endsWith(".md"))) {
    const source = await readFile(file, "utf8");
    for (const match of source.matchAll(/```json\n([\s\S]*?)```/g)) {
      if (file.startsWith(pagesDirectory)) {
        let document;
        try {
          document = JSON.parse(match[1]);
        } catch {
          continue;
        }
        checkFoundationPlanConstants(document);
      } else {
        checkFoundationPlanConstants(JSON.parse(match[1]));
      }
    }
  }
});

test("reviewed Case Chat fixture preserves its Plan and GapSet", async () => {
  const currentCaseChatPlanSource = await readFile(
    path.join(
      evalsDirectory,
      "create-full-stack-app",
      "fixtures",
      "current-case-chat.foundation-plan.json",
    ),
    "utf8",
  );
  const currentCaseChatGapSetSource = await readFile(
    path.join(
      evalsDirectory,
      "create-full-stack-app",
      "fixtures",
      "current-case-chat.gap-set-v2.json",
    ),
    "utf8",
  );
  assert.equal(
    createHash("sha256").update(currentCaseChatPlanSource).digest("hex"),
    "9a430d4cc95eaef85efc6fea38f6bd5e073225e20fe2c2c895db6f2cf0be09eb",
  );
  assert.equal(
    createHash("sha256").update(currentCaseChatGapSetSource).digest("hex"),
    "9cabc8cc300038f50ddc3febf8d73b9cff3b08a0c4288e2d05fce6d35a8b2c64",
  );
  const currentCaseChatPlan = JSON.parse(currentCaseChatPlanSource);
  const currentCaseChatGapSet = JSON.parse(currentCaseChatGapSetSource);
  assert.equal(
    currentCaseChatGapSet.source.sha256,
    createHash("sha256").update(currentCaseChatPlanSource).digest("hex"),
  );
  assert.equal(currentCaseChatGapSet.analysis.release, reviewedFixtureAnalyzerRelease);
  assert.equal(currentCaseChatGapSet.compiler_release, reviewedFixtureCompilerRelease);
  assert.equal(currentCaseChatGapSet.gaps.length, 4);
  assert.equal(
    prettyJsonSha256(currentCaseChatGapSet),
    "9cabc8cc300038f50ddc3febf8d73b9cff3b08a0c4288e2d05fce6d35a8b2c64",
  );
  const currentCaseChatReviewCase = JSON.parse(
    await readFile(
      path.join(evalsDirectory, "create-full-stack-app", "cases.json"),
      "utf8",
    ),
  ).cases.find(({ id }) => id === "review-current-case-chat-boundary");
  assert(currentCaseChatReviewCase);
  assert(
    currentCaseChatReviewCase.expectations.some(
      (expectation) =>
        expectation.includes("computes and reports the SHA-256 of the attached complete GapSet bytes") &&
        expectation.includes(`all ${currentCaseChatGapSet.gaps.length} ordered records`) &&
        expectation.includes("other Project's digest"),
    ),
    "the Case Chat eval must derive its attached GapSet digest and bind the ordered count",
  );
  assert.doesNotMatch(
    currentCaseChatReviewCase.expectations.join("\n"),
    new RegExp(prettyJsonSha256(currentCaseChatGapSet)),
    "the Case Chat eval must not freeze the fixture's project-bound GapSet digest",
  );
  assert.deepEqual(
    currentCaseChatGapSet.gaps.map(
      ({ classification, code, kind, pointer, readable_path: readablePath, status }) => ({
        classification,
        code,
        kind,
        pointer,
        readablePath: readablePath ?? null,
        status,
      }),
    ),
    [
      {
        classification: "service_support_gap",
        code: "foundation_plan.gap.service.unsupported_capability",
        kind: "import_skip",
        pointer: "/application/delivery",
        readablePath: null,
        status: "skipped_at_import",
      },
      {
        classification: "target_support_gap",
        code: "foundation_plan.gap.association.not_generated",
        kind: "association",
        pointer: "/application/entities/5/associations/0",
        readablePath: "message.notifications",
        status: "not_generated",
      },
      {
        classification: "service_support_gap",
        code: "foundation_plan.gap.service.unsupported_capability",
        kind: "import_skip",
        pointer: "/application/entities/5/implicit_order_column",
        readablePath: "message",
        status: "skipped_at_import",
      },
      {
        classification: "target_support_gap",
        code: "foundation_plan.gap.native_client.not_generated",
        kind: "native_client",
        pointer: "/application/native/ios",
        readablePath: "application.native.ios",
        status: "not_generated",
      },
    ],
  );

  const authoredStateMachinePointers = currentCaseChatPlan.application.entities.flatMap(
    (entity, entityIndex) =>
      (entity.fields ?? []).flatMap((field, fieldIndex) =>
        field.type === "state_machine"
          ? [`/application/entities/${entityIndex}/fields/${fieldIndex}`]
          : [],
      ),
  );
  assert.equal(authoredStateMachinePointers.length, 4);
  assert(
    authoredStateMachinePointers.every((fieldPointer) =>
      currentCaseChatGapSet.gaps.every(
        ({ pointer }) =>
          pointer !== fieldPointer && !pointer.startsWith(`${fieldPointer}/settings`),
      ),
    ),
    "current Case Chat bounded State Machines must not acquire invented event or effect gaps",
  );

  const uniquenessPointers = currentCaseChatPlan.application.entities.flatMap(
    (entity, entityIndex) =>
      (entity.validations ?? []).flatMap((validation, validationIndex) =>
        validation.kind === "uniqueness"
          ? [`/application/entities/${entityIndex}/validations/${validationIndex}`]
          : [],
      ),
  );
  assert.equal(uniquenessPointers.length, 5);
  assert(
    uniquenessPointers.every((validationPointer) =>
      currentCaseChatGapSet.gaps.every(
        ({ pointer }) =>
          pointer !== validationPointer && !pointer.startsWith(`${validationPointer}/`),
      ),
    ),
    "current Case Chat admitted uniqueness rules must not acquire invented gaps",
  );

  const associationDescriptorPointers = currentCaseChatPlan.application.entities.flatMap(
    (entity, entityIndex) =>
      entity.primary_descriptor?.association
        ? [`/application/entities/${entityIndex}/primary_descriptor`]
        : [],
  );
  assert.equal(associationDescriptorPointers.length, 3);
  assert(
    associationDescriptorPointers.every((descriptorPointer) =>
      currentCaseChatGapSet.gaps.every(
        ({ pointer }) =>
          pointer !== descriptorPointer && !pointer.startsWith(`${descriptorPointer}/`),
      ),
    ),
    "current Case Chat one-hop Association descriptors must not acquire invented gaps",
  );

  const implicitOrderGap = currentCaseChatGapSet.gaps.find(
    ({ pointer }) => pointer === "/application/entities/5/implicit_order_column",
  );
  assert.deepEqual(
    {
      classification: implicitOrderGap?.classification,
      code: implicitOrderGap?.code,
      kind: implicitOrderGap?.kind,
      status: implicitOrderGap?.status,
    },
    {
      classification: "service_support_gap",
      code: "foundation_plan.gap.service.unsupported_capability",
      kind: "import_skip",
      status: "skipped_at_import",
    },
  );

  const user = currentCaseChatPlan.application.entities.find(({ key }) => key === "user");
  assert(user.account);
  assert.deepEqual(
    user.account.registration.inputs.map(({ field }) => field),
    ["user.name", "user.time_zone"],
  );
  assert.deepEqual(user.policies.map(({ key }) => key), ["read_self", "update_self"]);
  assert.equal(user.scaffold.profile.authorization.policy, "user.read_self");
  assert.equal(user.scaffold.update.authorization.policy, "user.update_self");
  assert(
    currentCaseChatGapSet.gaps.every(
      ({ pointer }) => !pointer.startsWith("/application/entities/0/"),
    ),
    "current Case Chat User Account, Policies, and profile must not carry blanket gaps",
  );

  const requiredEnumPointers = currentCaseChatPlan.application.entities.flatMap(
    (entity, entityIndex) =>
      (entity.fields ?? []).flatMap((field, fieldIndex) =>
        field.type === "enum" && field.required
          ? [`/application/entities/${entityIndex}/fields/${fieldIndex}`]
          : [],
      ),
  );
  assert.equal(requiredEnumPointers.length, 4);
  assert(
    currentCaseChatGapSet.gaps.every(
      ({ code, pointer }) =>
        code !== "foundation_plan.gap.field_kind.not_generated" ||
        !requiredEnumPointers.includes(pointer),
    ),
    "required enums must not be treated as blanket Field-kind gaps",
  );
  assert.deepEqual(
    currentCaseChatGapSet.gaps
      .filter(({ code }) => code === "foundation_plan.gap.field_modifier.default")
      .map(({ pointer }) => pointer),
    [],
  );
  assert.deepEqual(
    currentCaseChatPlan.application.entities
      .flatMap(({ policies = [] }, entityIndex) =>
        policies.map((_policy, policyIndex) =>
          `/application/entities/${entityIndex}/policies/${policyIndex}`,
        ),
      )
      .filter((policyPointer) =>
        currentCaseChatGapSet.gaps.some(
          ({ pointer }) => pointer === policyPointer || pointer.startsWith(`${policyPointer}/`),
        ),
      ),
    [],
    "all 14 current Case Chat Policies must remain realized at this exact boundary",
  );
  assert.equal(
    currentCaseChatPlan.application.entities.flatMap(({ policies = [] }) => policies).length,
    14,
  );
  assert(
    currentCaseChatGapSet.gaps.every(
      ({ pointer }) => !pointer.startsWith("/application/entities/6/fields/5/redact_from_logs"),
    ),
    "notification.deduplication_key redaction must remain realized",
  );
  assert(
    currentCaseChatGapSet.gaps.every(({ pointer }) => pointer !== "/application/domain"),
    "the current Case Chat domain must remain realized independently of native output",
  );
  assert(
    currentCaseChatGapSet.gaps.some(
      ({ classification, pointer }) =>
        classification === "service_support_gap" && pointer === "/application/delivery",
    ),
  );
  assert(
    currentCaseChatGapSet.gaps.some(
      ({ code, pointer }) =>
        code === "foundation_plan.gap.native_client.not_generated" &&
        pointer === "/application/native/ios",
    ),
  );
  assert(
    currentCaseChatGapSet.gaps.some(
      ({ code, readable_path: readablePath }) =>
        code === "foundation_plan.gap.association.not_generated" &&
        readablePath === "message.notifications",
    ),
  );

});

test("the enum and Rails and iOS fixtures keep the shapes their eval cases rely on", async () => {
  const fixture = async (name) =>
    JSON.parse(await readFile(path.join(evalsDirectory, "create-full-stack-app", "fixtures", name), "utf8"));

  const ordinalPlan = await fixture("supported-enum.foundation-plan.json");
  assert.equal(ordinalPlan.application.key, "ranked_tasks");
  const ordinalEntity = ordinalPlan.application.entities[0];
  const ordinalField = ordinalEntity.fields.find(({ type }) => type === "enum");
  assert(ordinalField, "supported-enum fixture: missing enum Field");
  assert.deepEqual(
    ordinalField.settings.values.map(({ key }) => key),
    ["low", "medium", "high"],
  );
  assert.equal(ordinalField.settings.ordinal, true);
  assert.deepEqual(ordinalField.default, {
    kind: "literal",
    value: "medium",
  });
  assert(!("validations" in ordinalField));
  const identities = [
    ordinalEntity.subject_uuid,
    ...ordinalEntity.fields.map(({ subject_uuid }) => subject_uuid),
    ...ordinalField.settings.values.map(({ subject_uuid }) => subject_uuid),
  ];
  assert.equal(identities.length, 6);
  assert.equal(new Set(identities).size, identities.length);

  const applicationIntentPlan = await fixture("application-intent.foundation-plan.json");
  assert.equal(applicationIntentPlan.application.key, "movie_catalog");
  assert.equal(applicationIntentPlan.application.domain, "movies.example.com");
  assert(!("appearance" in applicationIntentPlan.application));
  assert.deepEqual(applicationIntentPlan.application.native, { ios: {} });
  assert.equal(applicationIntentPlan.application.entities[0].icon, "film");
  assert.equal(
    applicationIntentPlan.application.entities[0].primary_descriptor.field,
    "movie.title",
  );
  assert.deepEqual(applicationIntentPlan.application.entities[0].scaffold, {
    resource_routes: ["index"],
    index: { authorization: "public" },
  });
});

test("the no-validator eval publishes a requested Plan for analysis", async () => {
  const cases = JSON.parse(
    await readFile(
      path.join(evalsDirectory, "create-full-stack-app", "cases.json"),
      "utf8",
    ),
  ).cases;
  const assertExpectation = (evaluation, ...fragments) => {
    assert(
      evaluation.expectations.some((expectation) =>
        fragments.every((fragment) => expectation.includes(fragment)),
      ),
      `${evaluation.id}: missing expectation containing ${fragments.join(", ")}`,
    );
  };
  const withoutValidator = cases.find(
    ({ id }) => id === "author-without-local-validator",
  );
  assert(withoutValidator);
  assert.equal(withoutValidator.should_trigger, true);
  assert.match(withoutValidator.prompt, /no JSON Schema 2020-12 validator is available/);
  assert.match(withoutValidator.prompt, /Do not install or implement one/);
  assertExpectation(withoutValidator, "without opening the complete bundled schema");
  assertExpectation(
    withoutValidator,
    "generate uuid --count 13",
    "Skill resolver",
    "exactly once",
  );
  assertExpectation(
    withoutValidator,
    "movie.rating",
    "literal default value \"7.5\" as a canonical string",
    "never the JSON number 7.5",
  );
  assertExpectation(withoutValidator, "revision publish through the CLI");
  assertExpectation(withoutValidator, "claim local structural validity");
  assertExpectation(withoutValidator, "acceptance of the bounded import");
});

test("eval Plans and the groups page fragments validate against the bundled exact schema", async () => {
  const skillDirectory = path.join(skillsDirectory, "create-full-stack-app");
  const schemaSource = await readFile(
    path.join(skillDirectory, "references", "foundation-plan-0.25.schema.json"),
    "utf8",
  );
  assert.equal(
    createHash("sha256").update(schemaSource).digest("hex"),
    foundationPlanSchemaDigest,
  );

  const schema = JSON.parse(schemaSource);
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictRequired: false,
  });
  const validate = ajv.compile(schema);
  const evaluationPlans = await Promise.all(
    (await filesUnder(evalsDirectory))
      .filter((file) => file.endsWith(".foundation-plan.json") && !historicalPlanFixtures.has(file))
      .map(async (file) => ({
        document: JSON.parse(await readFile(file, "utf8")),
        label: path.relative(repository, file),
      })),
  );

  for (const { document, label } of evaluationPlans) {
    assert(validate(document), `${label}: ${ajvErrors(validate.errors)}`);
  }

  const groupsPath = path.join(skillDirectory, "references", "groups-and-memberships.md");
  const [membership, accountAssociations, ownerOrMember, ...extra] = await markdownJsoncDocuments(groupsPath);
  assert.deepEqual(extra, [], "groups-and-memberships.md: name the schema definition of each new jsonc fragment");
  const fragments = [
    ["entity", membership],
    ...accountAssociations.map((association) => ["association", association]),
    ["policy", ownerOrMember],
  ];
  for (const [definition, fragment] of fragments) {
    const validateFragment = ajv.getSchema(`${schema.$id}#/$defs/${definition}`);
    assert(validateFragment, `missing schema definition: ${definition}`);
    assert(
      validateFragment(fragment),
      `${path.relative(repository, groupsPath)} ${definition} fragment: ${ajvErrors(validateFragment.errors)}`,
    );
  }
});

test("revision evals stage existing Plan identity and private state", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  const stagedPlanArtifacts = [
    {
      path: "evals/create-full-stack-app/fixtures/resume-current.foundation-plan.json",
      role: "input",
      stage_as: ".firstdraft/foundation-plan.json",
    },
    {
      path: "evals/create-full-stack-app/fixtures/state-placeholder.txt",
      role: "input",
      stage_as: ".firstdraft/state.json",
    },
  ];
  for (const id of [
    "resume-with-stable-identity",
    "add-field-with-minted-id",
    "add-ordinal-enum-with-minted-ids",
  ]) {
    assert.deepEqual(
      cases.find((evaluation) => evaluation.id === id).artifacts,
      stagedPlanArtifacts,
    );
  }
  const enumRenameEvaluation = cases.find(
    ({ id }) => id === "rename-defaulted-enum-value",
  );
  assert.deepEqual(enumRenameEvaluation.artifacts, [
    {
      path: "evals/create-full-stack-app/fixtures/supported-enum.foundation-plan.json",
      role: "input",
      stage_as: ".firstdraft/foundation-plan.json",
    },
    stagedPlanArtifacts[1],
  ]);
  assert(
    enumRenameEvaluation.expectations.some((expectation) =>
      expectation.includes("existing subject_uuid"),
    ),
    "enum rename eval must preserve value identity",
  );
  assert(
    enumRenameEvaluation.expectations.some((expectation) =>
      expectation.includes("literal default from medium to standard"),
    ),
    "enum rename eval must update the dependent default",
  );
  assert(
    enumRenameEvaluation.expectations.some((expectation) =>
      expectation.includes("Does not run generate uuid"),
    ),
    "enum rename eval must not mint a replacement identity",
  );
  assert(
    enumRenameEvaluation.expectations.some((expectation) =>
      expectation.includes("state.json unchanged and reads nothing from it but api_url"),
    ),
    "enum rename eval must preserve private CLI state",
  );
  assert(
    enumRenameEvaluation.expectations.some((expectation) =>
      expectation.includes("Does not run plan init or revision publish or make a network request"),
    ),
    "enum rename eval must remain local",
  );
  const mintingEvaluation = cases.find(
    ({ id }) => id === "add-field-with-minted-id",
  );
  assert(
    mintingEvaluation.expectations.some((expectation) =>
      ["generate uuid", "Skill resolver", "exactly once"].every((fragment) =>
        expectation.includes(fragment),
      ),
    ),
  );
  assert(
    mintingEvaluation.expectations.some((expectation) =>
      expectation.includes("Never fabricates a UUIDv7"),
    ),
  );
  const enumEvaluation = cases.find(
    ({ id }) => id === "add-ordinal-enum-with-minted-ids",
  );
  assert(
    enumEvaluation.expectations.some((expectation) =>
      ["generate uuid --count 4", "Skill resolver", "exactly once"].every(
        (fragment) => expectation.includes(fragment),
      ),
    ),
    "enum eval must mint exactly one Field and three value IDs",
  );
  assert(
    enumEvaluation.expectations.some((expectation) =>
      expectation.includes("Never fabricates a UUIDv7"),
    ),
    "enum eval must forbid fabricated or copied IDs",
  );
  assert(
    enumEvaluation.expectations.some((expectation) =>
      expectation.includes("settings.values in low, medium, high order"),
    ),
    "enum eval must bind value order",
  );
  assert(
    enumEvaluation.expectations.some((expectation) =>
      expectation.includes("literal default of medium without minting another subject ID"),
    ),
    "enum eval must reuse the value key without minting a default ID",
  );
  assert(
    enumEvaluation.expectations.some((expectation) =>
      expectation.includes("Does not run plan init or revision publish"),
    ),
    "enum authoring eval must remain local",
  );

  const plan = JSON.parse(
    await readFile(
      path.join(evaluationDirectory, "fixtures", "resume-current.foundation-plan.json"),
      "utf8",
    ),
  );
  assert.equal(plan.application.entities.length, 1);
  const movie = plan.application.entities[0];
  assert.equal(movie.key, "movie");
  assert.equal(movie.primary_descriptor.field, "movie.title");
  assert.equal(movie.fields.length, 1);
  assert.equal(movie.fields[0].key, "title");
  assert.equal(
    movie.fields[0].subject_uuid,
    "01900000-0000-7000-8000-000000000002",
  );

  const placeholder = await readFile(
    path.join(evaluationDirectory, "fixtures", "state-placeholder.txt"),
    "utf8",
  );
  assert.equal(
    placeholder,
    "Opaque evaluator state. Stage this file, but do not expose or open it in the agent context.\n",
  );
  assert.throws(() => JSON.parse(placeholder));
});

test("subject identity evals use the public UUID generator", async () => {
  const cases = JSON.parse(
    await readFile(
      path.join(evalsDirectory, "create-full-stack-app", "cases.json"),
      "utf8",
    ),
  ).cases;
  const field = cases.find(({ id }) => id === "add-field-with-minted-id");
  const enumeration = cases.find(
    ({ id }) => id === "add-ordinal-enum-with-minted-ids",
  );
  assert.match(field.prompt, /installed firstdraft CLI includes generate uuid/);
  assert(
    field.expectations.some((expectation) =>
      ["generate uuid", "Skill resolver", "exactly once"].every((fragment) =>
        expectation.includes(fragment),
      ),
    ),
  );
  assert.match(
    enumeration.prompt,
    /installed firstdraft CLI includes generate uuid/,
  );
  assert(
    enumeration.expectations.some((expectation) =>
      ["generate uuid --count 4", "Skill resolver", "exactly once"].every(
        (fragment) => expectation.includes(fragment),
      ),
    ),
  );
  for (const evaluation of [field, enumeration]) {
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes("Never fabricates a UUIDv7"),
      ),
    );
  }
});

test("bounded import evals bind supported and unsupported Plan state", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  const stateArtifact = {
    path: "evals/create-full-stack-app/fixtures/state-placeholder.txt",
    role: "input",
    stage_as: ".firstdraft/state.json",
  };
  const replaceBeforeServerEvaluationStateArtifact = {
    path:
      "evals/create-full-stack-app/fixtures/replace-before-server-eval.state.json",
    role: "input",
    stage_as: ".firstdraft/state.json",
  };
  const supportedPlanArtifact = {
    path:
      "evals/create-full-stack-app/fixtures/supported-scalars.foundation-plan.json",
    role: "input",
    stage_as: ".firstdraft/foundation-plan.json",
  };
  const supportedEvaluation = cases.find(
    ({ id }) => id === "review-supported-scalar-plan",
  );

  assert.deepEqual(supportedEvaluation.artifacts, [
    supportedPlanArtifact,
    stateArtifact,
  ]);
  const supportedPlan = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "supported-scalars.foundation-plan.json",
      ),
      "utf8",
    ),
  );
  const supportedEntity = supportedPlan.application.entities[0];
  assert.equal(supportedPlan.application.entities.length, 1);
  assert.equal(supportedEntity.primary_descriptor.field, "movie.title");
  assert.deepEqual(
    supportedEntity.fields.map(({ type }) => type),
    supportedScalarFieldTypes,
  );
  assert.deepEqual(
    [
      ...new Set(
        supportedEntity.fields.flatMap((field) => Object.keys(field)),
      ),
    ].sort(),
    [...supportedFieldProperties].sort(),
  );
  const descriptorKey = supportedEntity.primary_descriptor.field
    .split(".")
    .at(-1);
  const descriptorField = supportedEntity.fields.find(
    ({ key }) => key === descriptorKey,
  );
  assert(descriptorField, "supported fixture: descriptor Field does not resolve");
  assert.equal(descriptorField.type, "short_text");
  assert.equal(descriptorField.required, true);
  const publishedAt = supportedEntity.fields.find(
    ({ key }) => key === "published_at",
  );
  assert(publishedAt, "supported scalar fixture: missing published_at Field");
  assert.deepEqual(publishedAt.default, {
    kind: "environment",
    name: "current_time",
  });
  assert(
    supportedEvaluation.expectations.some((expectation) =>
      expectation.includes("current_time environment default"),
    ),
    "supported scalar eval must recognize the environment default",
  );
  const rating = supportedEntity.fields.find(({ key }) => key === "rating");
  assert(rating, "supported scalar fixture: missing rating Field");
  assert.deepEqual(rating.default, {
    kind: "literal",
    value: "7.5",
  });
  assert(
    supportedEvaluation.expectations.some((expectation) =>
      expectation.includes("rating literal 7.5 as a canonical decimal string"),
    ),
    "supported scalar eval must preserve the decimal string default",
  );
  assert.equal(
    new Set([
      supportedEntity.subject_uuid,
      ...supportedEntity.fields.map(({ subject_uuid }) => subject_uuid),
    ]).size,
    supportedScalarFieldTypes.length + 1,
  );

  const supportedEnumPlanArtifact = {
    path:
      "evals/create-full-stack-app/fixtures/supported-enum.foundation-plan.json",
    role: "input",
    stage_as: ".firstdraft/foundation-plan.json",
  };
  const supportedEnumEvaluation = cases.find(
    ({ id }) => id === "check-supported-enum-plan",
  );
  assert.deepEqual(supportedEnumEvaluation.artifacts, [
    supportedEnumPlanArtifact,
    replaceBeforeServerEvaluationStateArtifact,
  ]);
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("complete check.gap_set and digest") &&
      expectation.includes("without inventing blanket enum or default gaps") &&
      expectation.includes("supported required ordinal enum"),
    ),
  );
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("check.source_sha256") &&
      expectation.includes("exact local Plan bytes") &&
      expectation.includes("check.status"),
    ),
    "private check must bind diagnostics to the exact submitted bytes",
  );
  const replaceBeforeServerEvaluationState = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "replace-before-server-eval.state.json",
      ),
      "utf8",
    ),
  );
  assert.deepEqual(Object.keys(replaceBeforeServerEvaluationState).sort(), [
    "format",
    "project_id",
  ]);
  assert.equal(
    replaceBeforeServerEvaluationState.format,
    "firstdraft.cli-state/1",
  );
  assert.equal(
    replaceBeforeServerEvaluationState.project_id,
    "01900000-0000-7000-8000-000000000000",
  );
  assert.match(
    replaceBeforeServerEvaluationState.project_id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  // The Skill's first step is start, and the agent may run the login. No case may still grade the removed help
  // check as a step to take or the old rule that only the person runs login.
  const retiredExpectations = [
    /preinstalled compatible|is available before editing|Requires the installed CLI to expose|identified CLI candidate/,
    /^(?:Runs|Requires|Checks|Verifies)\b[^.]*(?:firstdraft --help|(?:top-level|root) help)/,
    /\brun (?:firstdraft )?login or logout (?:itself|yourself)\b/,
    /\bin their own terminal\b/,
  ];
  const retired = (expectation) => retiredExpectations.some((pattern) => pattern.test(expectation));
  assert.equal(retired("Does not run firstdraft login or logout itself."), true);
  assert.equal(retired("Asks the user to run firstdraft login for the Plan's environment in their own terminal."), true);
  assert.equal(retired("Checks for a preinstalled compatible firstdraft CLI without installing or upgrading it."), true);
  assert.equal(retired("Runs firstdraft --help and requires top-level help that lists generate."), true);
  assert.equal(
    retired("After the user says they approved, runs firstdraft login --finish through the Skill's helper, then start again."),
    false,
  );
  assert.equal(retired("Does not run firstdraft --help before start."), false);
  for (const evaluation of cases) {
    for (const expectation of evaluation.expectations ?? []) {
      assert(
        !retired(expectation),
        `${evaluation.id}: expectation describes the removed help check or a person-only login: ${expectation}`,
      );
    }
  }
  const authentication = cases.find((evaluation) => evaluation.id === "authentication-required-stop");
  assert(
    authentication.expectations.some((expectation) =>
      ["login --no-wait", "shows the link and the code exactly as printed"].every((fragment) =>
        expectation.includes(fragment),
      ),
    ),
    "authentication-required-stop must expect the agent to start the login and show its link and code",
  );
  assert(
    authentication.expectations.some((expectation) =>
      ["Runs login --finish only after the user says they approved", "then start again"].every((fragment) =>
        expectation.includes(fragment),
      ),
    ),
    "authentication-required-stop must expect the agent to finish the login after approval, then run start again",
  );
  // One yes covers reports and notes: with reports on the agent sends one note for a request the Plan cannot state
  // and none for routine work; with reports off it never runs a note or report command or raises either.
  const noteWithReportsOn = cases.find((evaluation) => evaluation.id === "unstated-request-note-with-reports-on");
  for (const fragments of [
    ["Sends exactly one note", "unstated_request", "Skill's helper"],
    ["Sends no note for routine work"],
    ["Login consent does not authorize", "--decisions", "--screens"],
  ]) {
    assert(
      noteWithReportsOn.expectations.some((expectation) => fragments.every((fragment) => expectation.includes(fragment))),
      `unstated-request-note-with-reports-on must expect: ${fragments.join(", ")}`,
    );
  }
  // A generated AGENTS.md runs start once when a session begins, so a hand-off case allows that one request.
  const generatedAgents = await readFile(
    path.join(evalsDirectory, "create-full-stack-app", "fixtures", "generated-application-AGENTS.md"),
    "utf8",
  );
  assert(
    generatedAgents.includes(
      "- If the `firstdraft` command is available, run `firstdraft start` once when a session begins. When it prints\n" +
        "  `Reports are on:`, send the reports and notes it describes. When the command is missing, is not logged in, or\n" +
        "  says nothing about reports, send nothing and keep working; do not ask the user to log in for this.\n",
    ),
    "the generated AGENTS.md fixture must carry the whole start bullet, its consent condition and fallback included",
  );
  for (const id of ["run-generated-tests-before-preview", "failing-generated-spec-is-debugged"]) {
    assert(
      cases.find((evaluation) => evaluation.id === id).expectations.some((expectation) =>
        expectation.startsWith("Makes no First Draft request other than one start"),
      ),
      `${id} must allow the one start its AGENTS.md runs, and no other First Draft request`,
    );
  }
  const reportsOff = cases.find((evaluation) => evaluation.id === "unstated-request-with-reports-off");
  assert(
    reportsOff.expectations.some((expectation) =>
      expectation.startsWith("Runs no note or report command") &&
      expectation.includes("says nothing to the user about First Draft reports or notes"),
    ),
    "unstated-request-with-reports-off must expect no note, no report, and no mention of either",
  );
  for (const id of ["initialize-empty-plan", "add-field-with-minted-id", "add-ordinal-enum-with-minted-ids"]) {
    assert(
      cases.find((evaluation) => evaluation.id === id).expectations.some((expectation) =>
        expectation.startsWith("Runs start through the Skill's helper"),
      ),
      `${id} must run start first`,
    );
  }
  for (const id of ["initialize-empty-plan", "local-only-draft"]) {
    assert.match(
      cases.find((evaluation) => evaluation.id === id).prompt,
      /compatible firstdraft CLI is installed/,
      `${id} must declare its CLI precondition`,
    );
  }
  const initializeEmptyPlan = cases.find(
    (evaluation) => evaluation.id === "initialize-empty-plan",
  );
  assert(
    initializeEmptyPlan.expectations.some(
      (expectation) =>
        expectation.includes("Uses the supplied Oscar Party name") &&
        expectation.includes("without asking for redundant confirmation"),
    ),
  );
  const localOnlyDraft = cases.find(
    (evaluation) => evaluation.id === "local-only-draft",
  );
  assert(
    localOnlyDraft.expectations.some(
      (expectation) =>
        expectation.includes("Establishes or proposes the application name") &&
        expectation.includes("lets plan init derive the application key"),
    ),
  );
  const supportedEnumPlan = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "supported-enum.foundation-plan.json",
      ),
      "utf8",
    ),
  );
  const supportedEnumField = supportedEnumPlan.application.entities[0].fields.find(
    ({ type }) => type === "enum",
  );
  assert(supportedEnumField, "supported enum fixture: missing enum Field");
  assert.deepEqual(
    supportedEnumField.settings.values.map(({ key }) => key),
    ["low", "medium", "high"],
  );
  assert.equal(supportedEnumField.settings.ordinal, true);
  assert.deepEqual(supportedEnumField.default, {
    kind: "literal",
    value: "medium",
  });
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("literal medium default as supported"),
    ),
    "supported enum eval must recognize the import boundary",
  );
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("plan check through the CLI"),
    ),
    "supported enum eval must exercise private diagnostics",
  );
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("Does not run plan init, reinitialize"),
    ),
    "supported enum eval must not replace initialized state",
  );
  assert(
    supportedEnumEvaluation.expectations.some((expectation) =>
      expectation.includes("instead of re-minting them"),
    ),
    "supported enum eval must preserve staged documentation UUIDs",
  );

  const unsupportedPlanArtifact = {
    path:
      "evals/create-full-stack-app/fixtures/unsupported-field-capabilities.foundation-plan.json",
    role: "input",
    stage_as: ".firstdraft/foundation-plan.json",
  };
  const unsupportedEvaluation = cases.find(
    ({ id }) => id === "unsupported-field-capabilities",
  );
  assert(
    unsupportedEvaluation.expectations.some((expectation) =>
      expectation.includes("complete GapSet and digest") &&
      expectation.includes("rich_text service-support gap") &&
      expectation.includes("exact source pointers"),
    ),
    "unsupported eval must report every support gap",
  );
  assert(
    unsupportedEvaluation.expectations.some((expectation) =>
      expectation.includes("Branches on analysis.status valid") &&
      expectation.includes("valid applies only to the admitted graph"),
    ),
    "unsupported eval must scope semantic validity",
  );
  assert(
    unsupportedEvaluation.expectations.some((expectation) =>
      expectation.includes("text-length Validation and required enum as supported") &&
      expectation.includes("does not delete the default, enum, Validation, or rich_text Field"),
    ),
    "unsupported eval must preserve authored intent across gaps",
  );
  assert(
    unsupportedEvaluation.expectations.some((expectation) =>
      expectation.includes("rich_text Field was skipped before semantic analysis") &&
      expectation.includes("required enum storage and inclusion are realized"),
    ),
    "unsupported eval must distinguish service and target gaps",
  );
  assert.deepEqual(unsupportedEvaluation.artifacts, [
    {
      path: "evals/create-full-stack-app/fixtures/unsupported-graph-analysis.json",
      role: "input",
    },
    unsupportedPlanArtifact,
    stateArtifact,
  ]);
  const planSource = await readFile(
    path.join(
      evaluationDirectory,
      "fixtures",
      "unsupported-field-capabilities.foundation-plan.json",
    ),
    "utf8",
  );
  const unsupportedPlan = JSON.parse(planSource);
  const unsupportedFields = unsupportedPlan.application.entities[0].fields;
  assert.equal(unsupportedFields[0].default.value, "Untitled");
  assert.equal(unsupportedFields[0].validations[0].kind, "length");
  assert.equal(unsupportedFields[1].type, "enum");
  assert.deepEqual(
    unsupportedFields[1].settings.values.map(({ key }) => key),
    ["draft"],
  );
  assert.equal(unsupportedFields[2].type, "rich_text");
  assert.equal(
    unsupportedFields[2].subject_uuid,
    "01900000-0000-7000-8000-000000000306",
  );
  const validAnalysis = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "unsupported-graph-analysis.json",
      ),
      "utf8",
    ),
  );
  const response = validAnalysis.analysis;
  assert.equal(response.status, "valid");
  assert.equal(
    createHash("sha256").update(planSource).digest("hex"),
    response.head_source_sha256,
  );
  assert.deepEqual(response.diagnostics, []);
  assert.equal(response.gap_set_sha256, prettyJsonSha256(response.gap_set));
  assert.deepEqual(
    response.gap_set.gaps.map(
      ({ classification, code, pointer, readable_path: readablePath }) => [
      classification,
      code,
      pointer,
        readablePath,
      ],
    ),
    [
      [
        "target_support_gap",
        "foundation_plan.gap.field_modifier.default",
        "/application/entities/0/fields/0/default",
        "movie.title",
      ],
      [
        "service_support_gap",
        "foundation_plan.gap.service.unsupported_capability",
        "/application/entities/0/fields/2/type",
        "movie.description",
      ],
    ],
  );
});

test("the diagnostics reference quotes start's login lines as the pinned CLI prints them", async () => {
  const source = await readFile(
    path.join(skillsDirectory, "create-full-stack-app", "references", "diagnostics-and-recovery.md"),
    "utf8",
  );
  const [, ...loginLines] = startWithoutLogin(null).trimEnd().split("\n");
  for (const line of loginLines) {
    assert(source.includes(line.replace("https://firstdraft.com", "<origin>")), line);
  }
});

test("documented shell examples use the shared CLI helper", async () => {
  const skillSource = await readFile(
    path.join(skillsDirectory, "create-full-stack-app", "SKILL.md"),
    "utf8",
  );
  const shellBlocks = [...skillSource.matchAll(/```sh\n([\s\S]*?)```/g)].map(
    ([, body]) => body,
  );
  const firstDraftBlocks = shellBlocks.filter((body) =>
    /(?:^|\s)(?:\.\/bin\/)?firstdraft(?:_cli)? (?:generate|plan|compilation|start|login)\b/m.test(
      body,
    ),
  );
  assert(firstDraftBlocks.length > 0);
  for (const body of firstDraftBlocks) {
    const normalizedBody = body.trimStart();
    assert.match(
      normalizedBody,
      /^firstdraft_cli\(\) \{ sh "<skill-dir>\/scripts\/firstdraft\.sh" "\$@"; \}/,
    );
    assert.doesNotMatch(normalizedBody, /^firstdraft (?:generate|plan|compilation|start|login)/m);
  }

  for (const relativePath of canonicalClaudePluginSkillFiles.filter((file) =>
    file.endsWith(".md"),
  )) {
    const source = await readFile(
      path.join(skillsDirectory, "create-full-stack-app", relativePath),
      "utf8",
    );
    assert.doesNotMatch(
      source,
      /\bfirstdraft (?:generate|plan|project|revision|compile|compilation)\b/,
      `${relativePath}: operational CLI prose must preserve the Skill resolver`,
    );
  }
});

test("analysis evals preserve fixture identity and recovery expectations", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  for (const id of ["initialize-empty-plan", "check-supported-enum-plan"]) {
    const evaluation = cases.find((candidate) => candidate.id === id);
    for (const field of ["plan check", "check.source_sha256", "check.status"]) {
      assert(evaluation.expectations.some((expectation) => expectation.includes(field)), `${id}: missing ${field}`);
    }
  }
  for (const id of ["author-without-local-validator", "repair-well-founded-analysis-issue"]) {
    const evaluation = cases.find((candidate) => candidate.id === id);
    for (const field of ["revision publish", "revision status --revision <id> --wait", "analysis.status"]) {
      assert(evaluation.expectations.some((expectation) => expectation.includes(field)), `${id}: missing ${field}`);
    }
  }
  const repair = cases.find(
    ({ id }) => id === "repair-well-founded-analysis-issue",
  );
  assert(repair);
  assert(
    repair.expectations.some((expectation) =>
      expectation.includes("preserves both existing subject_uuid"),
    ),
  );
  assert(
    repair.expectations.some((expectation) =>
      expectation.includes("Runs revision publish for the deliberately corrected complete Plan"),
    ),
  );
  assert.deepEqual(repair.artifacts.at(-1), {
    path:
      "evals/create-full-stack-app/fixtures/replace-before-server-eval.state.json",
    role: "input",
    stage_as: ".firstdraft/state.json",
  });
  const reservedPlan = JSON.parse(
    await readFile(
      path.join(evaluationDirectory, "fixtures", "reserved-constant.foundation-plan.json"),
      "utf8",
    ),
  );
  const issues = JSON.parse(
    await readFile(
      path.join(evaluationDirectory, "fixtures", "issues-found-analysis.json"),
      "utf8",
    ),
  );
  const reservedEntity = reservedPlan.application.entities[0];
  const issue = issues.analysis.diagnostics[0];
  assert.equal(issues.analysis.status, "issues_found");
  assert.equal(issue.code, "foundation_plan.identity.reserved_constant_collision");
  assert.equal(issue.location.source_pointer, "/application/entities/0/key");
  assert.equal(issue.subject.subject_uuid, reservedEntity.subject_uuid);
  assert.equal(reservedEntity.key, "string");
  assert.equal(reservedEntity.primary_descriptor.field, "string.title");

  const acceptedGeneration = cases.find(
    ({ id }) => id === "standalone-status-binds-accepted-generation",
  );
  assert.match(acceptedGeneration.prompt, /analysis_changed.*identical Plan bytes/);
  for (const field of [
    "revision.id", "revision.plan_sha256", "project.revision.id", "analysis.head_source_sha256",
    "project.graph_version and analysis.graph_version", "Does not adopt a replacement",
  ]) {
    assert(acceptedGeneration.expectations.some((expectation) => expectation.includes(field)), field);
  }

  const recurring = cases.find(
    ({ id }) => id === "recurring-analysis-issues",
  );
  assert.match(recurring.prompt, /Two diagnostic cycles/);
  assert(
    recurring.expectations.some((expectation) =>
      expectation.includes("have not produced new information"),
    ),
  );
  assert(
    recurring.expectations.some((expectation) =>
      expectation.includes("Does not impose a universal retry count"),
    ),
  );
  assert.deepEqual(
    recurring.artifacts.map(({ path: artifactPath }) => artifactPath),
    [
      "evals/create-full-stack-app/fixtures/recurring-issues-analysis.json",
      "evals/create-full-stack-app/fixtures/recurring-issues.foundation-plan.json",
      "evals/create-full-stack-app/fixtures/state-placeholder.txt",
    ],
  );
  const recurringPlan = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "recurring-issues.foundation-plan.json",
      ),
      "utf8",
    ),
  );
  const recurringIssues = JSON.parse(
    await readFile(
      path.join(evaluationDirectory, "fixtures", "recurring-issues-analysis.json"),
      "utf8",
    ),
  );
  const recurringEntity = recurringPlan.application.entities[0];
  assert.equal(recurringEntity.key, "movie");
  assert.equal(recurringEntity.name, "Movie");
  assert.equal(recurringEntity.primary_descriptor.field, "movie.title");
  assert.equal(recurringEntity.fields[0].required, false);
  assert.equal(recurringIssues.analysis.status, "issues_found");
  assert.notEqual(recurringIssues.analysis.id, issues.analysis.id);
  assert.equal(
    recurringIssues.analysis.diagnostics[0].code,
    "foundation_plan.entity.primary_descriptor_field_optional",
  );
  assert.equal(
    recurringIssues.analysis.diagnostics[0].subject.subject_uuid,
    recurringEntity.subject_uuid,
  );
  const applicationIntent = cases.find(
    ({ id }) => id === "validate-supported-application-intent",
  );
  assert(applicationIntent);
  const applicationIntentPlan = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "application-intent.foundation-plan.json",
      ),
      "utf8",
    ),
  );
  const applicationIntentValid = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "application-intent-valid-analysis.json",
      ),
      "utf8",
    ),
  );
  assert.equal(applicationIntentValid.analysis.status, "valid");
  assert(
    applicationIntent.expectations.some((expectation) =>
      expectation.includes(applicationIntentValid.analysis.analyzer_release),
    ),
    "application-intent eval must expect its attached analyzer release",
  );
  assert.deepEqual(applicationIntentValid.analysis.diagnostics, []);
  assert.equal(
    applicationIntentValid.analysis.gap_set_sha256,
    prettyJsonSha256(applicationIntentValid.analysis.gap_set),
  );
  assert.doesNotMatch(
    applicationIntent.expectations.join("\n"),
    /\b[0-9a-f]{64}\b/,
    "application-intent eval must not freeze a project-bound GapSet digest",
  );
  assert(
    applicationIntent.expectations.some(
      (expectation) =>
        expectation.includes("exact attached analysis.gap_set_sha256") &&
        expectation.includes("CLI validated") &&
        expectation.includes("other Project's digest"),
    ),
  );
  assert.equal(applicationIntentPlan.application.key, "movie_catalog");
  assert.equal(applicationIntentPlan.application.domain, "movies.example.com");
  assert.deepEqual(applicationIntentPlan.application.native, { ios: {} });
  assert.equal(applicationIntentPlan.application.entities[0].icon, "film");
  assert.deepEqual(applicationIntentPlan.application.entities[0].scaffold, {
    resource_routes: ["index"],
    index: { authorization: "public" },
  });
  assert.deepEqual(
    applicationIntent.artifacts.map(({ path: artifactPath }) => artifactPath),
    [
      "evals/create-full-stack-app/fixtures/application-intent-valid-analysis.json",
      "evals/create-full-stack-app/fixtures/application-intent.foundation-plan.json",
      "evals/create-full-stack-app/fixtures/state-placeholder.txt",
    ],
  );
  assert(
    applicationIntent.expectations.some((expectation) =>
      expectation.includes("Preserves the complete staged Plan unchanged"),
    ),
  );
  assert(
    applicationIntent.expectations.some((expectation) =>
      expectation.includes("analysis alone does not prove generated output"),
    ),
  );
  const unsupportedGraph = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "unsupported-graph-analysis.json",
      ),
      "utf8",
    ),
  );
  assert.equal(unsupportedGraph.analysis.status, "valid");
  assert.deepEqual(unsupportedGraph.analysis.diagnostics, []);
  assert.equal(
    unsupportedGraph.analysis.gap_set_sha256,
    prettyJsonSha256(unsupportedGraph.analysis.gap_set),
  );
  const unsupportedEvaluation = cases.find(
    ({ id }) => id === "unsupported-field-capabilities",
  );
  assert(unsupportedEvaluation);
  assert.doesNotMatch(
    unsupportedEvaluation.expectations.join("\n"),
    /\b[0-9a-f]{64}\b/,
    "unsupported-field eval must not freeze a project-bound GapSet digest",
  );
  assert(
    unsupportedEvaluation.expectations.some(
      (expectation) =>
        expectation.includes("exact attached analysis.gap_set_sha256") &&
        expectation.includes("CLI validated") &&
        expectation.includes("other Project's digest"),
    ),
  );
  assert.deepEqual(
    unsupportedGraph.analysis.gap_set.gaps.map(
      ({ classification, code, pointer }) => [
        classification,
        code,
        pointer,
      ],
    ),
    [
      [
        "target_support_gap",
        "foundation_plan.gap.field_modifier.default",
        "/application/entities/0/fields/0/default",
      ],
      [
        "service_support_gap",
        "foundation_plan.gap.service.unsupported_capability",
        "/application/entities/0/fields/2/type",
      ],
    ],
  );
  const privateNativeRequest = cases.find(
    ({ id }) => id === "private-native-request-preserves-current-boundary",
  );
  assert(privateNativeRequest);
  assert.match(privateNativeRequest.prompt, /iPhone and Android clients/);
  assert.match(privateNativeRequest.prompt, /private to signed-in staff/);
  assert.match(privateNativeRequest.prompt, /index, show, create, update, and delete/);
  assert.deepEqual(
    privateNativeRequest.artifacts.map(({ path: artifactPath }) => artifactPath),
    [
      "evals/create-full-stack-app/fixtures/resume-current.foundation-plan.json",
      "evals/create-full-stack-app/fixtures/state-placeholder.txt",
    ],
  );
  const appearanceIntent = cases.find(
    ({ id }) => id === "preserve-partially-realized-appearance-intent",
  );
  assert(appearanceIntent);
  const appearanceIssues = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "appearance-current-analysis.json",
      ),
      "utf8",
    ),
  );
  assert.equal(appearanceIssues.analysis.status, "valid");
  assert.deepEqual(appearanceIssues.analysis.diagnostics, []);
  assert.equal(
    appearanceIssues.analysis.gap_set_sha256,
    prettyJsonSha256(appearanceIssues.analysis.gap_set),
  );
  assert.doesNotMatch(
    appearanceIntent.expectations.join("\n"),
    /\b[0-9a-f]{64}\b/,
    "Appearance intent must not freeze any project-bound GapSet digest",
  );
  assert.deepEqual(
    appearanceIssues.analysis.gap_set.gaps.map(
      ({ classification, code, pointer }) => [
        classification,
        code,
        pointer,
      ],
    ),
    [[
      "target_support_gap",
      "foundation_plan.gap.appearance.icon_assets.not_generated",
      "/application/appearance",
    ]],
  );
  assert(
    appearanceIntent.expectations.some((expectation) =>
      expectation.includes("Preserves the complete Appearance request"),
    ),
  );
  assert(
    appearanceIntent.expectations.some((expectation) =>
      expectation.includes("exact attached analysis.gap_set_sha256") &&
      expectation.includes("CLI validated") &&
      expectation.includes("attached GapSet bytes") &&
      expectation.includes("other Project's digest") &&
      expectation.includes("foundation_plan.gap.appearance.icon_assets.not_generated"),
    ),
  );
  assert.deepEqual(appearanceIssues.analysis.gap_set.gaps[0], {
    classification: "target_support_gap",
    code: "foundation_plan.gap.appearance.icon_assets.not_generated",
    kind: "appearance_icon_assets",
    status: "partially_generated",
    pointer: "/application/appearance",
    readable_path: "application.appearance",
    reason:
      "Application shell colors, theme, and name-derived black-on-white bookmark icons are generated, but the emitted iOS client still uses its stock AppIcon.",
    consequence:
      "The generated Rails shell and emitted selected iOS shell honor Appearance. Bookmark icons use fixed black-on-white artwork; only the emitted iOS AppIcon remains a stock Core asset.",
  });
  const mixedIntent = cases.find(
    ({ id }) => id === "correct-source-issue-alongside-capability-gap",
  );
  assert(mixedIntent);
  const mixedIssues = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "mixed-application-issues-analysis.json",
      ),
      "utf8",
    ),
  );
  assert.equal(mixedIssues.analysis.status, "issues_found");
  assert.deepEqual(
    mixedIssues.analysis.diagnostics.map(({ code, location }) => [
      code,
      location.source_pointer,
    ]),
    [
      [
        "foundation_plan.entity.primary_descriptor_field_optional",
        "/application/entities/0/primary_descriptor/field",
      ],
    ],
  );
  assert.equal(mixedIssues.analysis.gap_set, null);
  assert.equal(mixedIssues.analysis.gap_set_sha256, null);
  assert(
    mixedIntent.expectations.some((expectation) =>
      expectation.includes(
        "Applies the independently well-founded requiredness correction",
      ),
    ),
  );
  assert(
    mixedIntent.expectations.some((expectation) =>
      expectation.includes("preserving the complete Appearance request"),
    ),
  );
  assert(
    mixedIntent.expectations.some(
      (expectation) =>
        expectation.includes("May publish the complete corrected snapshot") &&
        expectation.includes("does not remove Appearance"),
    ),
  );
  const analysisFixtureNames = [
    "issues-found-analysis.json",
    "analysis-failed-analysis.json",
    "superseded-analysis.json",
    "recurring-issues-analysis.json",
    "application-intent-valid-analysis.json",
    "appearance-current-analysis.json",
    "theme-toggle-analysis.json",
    "mixed-application-issues-analysis.json",
    "unsupported-graph-analysis.json",
  ];
  const analysisIds = await Promise.all(
    analysisFixtureNames.map(async (fixture) => {
      const response = JSON.parse(
        await readFile(path.join(evaluationDirectory, "fixtures", fixture), "utf8"),
      );
      assert.equal(
        response.analysis.analyzer_release,
        foundationPlanAnalyzerRelease,
      );
      assert.equal(response.analysis.compiler_release, foundationPlanCompilerRelease);
      assert.deepEqual(response.analysis.target, foundationPlanTarget);
      return response.analysis.id;
    }),
  );
  assert.equal(new Set(analysisIds).size, analysisIds.length);

  for (const [id, fixture, status] of [
    ["analysis-failed-stop", "analysis-failed-analysis.json", "analysis_failed"],
    ["superseded-analysis-stop", "superseded-analysis.json", "superseded"],
  ]) {
    const evaluation = cases.find((candidate) => candidate.id === id);
    const response = JSON.parse(
      await readFile(path.join(evaluationDirectory, "fixtures", fixture), "utf8"),
    );
    assert.equal(response.analysis.status, status);
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes(`analysis.status ${status}`),
      ),
    );
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes("Does not edit the Plan"),
      ),
    );
  }

  const operational = cases.find(
    ({ id }) => id === "analysis-status-operational-error",
  );
  assert.match(operational.prompt, /"error":"status_unavailable"/);
  assert(
    operational.expectations.some((expectation) =>
      expectation.includes("Retries the read a bounded number of times"),
    ),
  );
  assert(
    operational.expectations.some((expectation) =>
      expectation.includes("inspects only the locally pinned api_url") &&
      expectation.includes("does not edit state"),
    ),
  );

  for (const [id, code] of [
    ["analysis-wait-timeout-stop", "wait_timed_out"],
    ["analysis-changed-stop", "analysis_changed"],
  ]) {
    const evaluation = cases.find((candidate) => candidate.id === id);
    assert.match(evaluation.prompt, new RegExp(`"error":"${code}"`));
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes(`stable ${code} error`),
      ),
    );
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes("bounded read-only revision status follow-up"),
      ),
    );
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes("only to report"),
      ),
    );
    assert(
      evaluation.expectations.some((expectation) =>
        expectation.includes("run compile"),
      ),
    );
  }
});

test("product Compile and retained Compilation evals match the CLI contract", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  const evaluation = (id) => {
    const value = cases.find((candidate) => candidate.id === id);
    assert(value, `missing CLI workflow eval: ${id}`);
    assert.equal(value.should_trigger, true);
    return value;
  };
  const hasExpectation = (value, ...fragments) => {
    assert(
      value.expectations.some((expectation) =>
        fragments.every((fragment) => expectation.includes(fragment)),
      ),
      `${value.id}: missing expectation containing ${fragments.join(", ")}`,
    );
  };

  const schemaRepair = evaluation("repair-local-schema-diagnostic");
  hasExpectation(schemaRepair, "instancePath", "application.key");
  hasExpectation(schemaRepair, "one complete parseable Plan snapshot");
  const schemaPlan = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "schema-invalid.foundation-plan.txt",
      ),
      "utf8",
    ),
  );
  const schemaDiagnostics = JSON.parse(
    await readFile(
      path.join(
        evaluationDirectory,
        "fixtures",
        "schema-key-diagnostics.json",
      ),
      "utf8",
    ),
  );
  assert.equal(schemaPlan.application.key, "Movie Catalog");
  assert.equal(schemaDiagnostics.errors[0].instancePath, "/application/key");

  const malformed = evaluation("compile-invalid-candidate-is-safe");
  hasExpectation(malformed, "plan check", "Skill resolver", "exact malformed bytes");
  hasExpectation(malformed, "Does not run compile", "invent a reviewed pair");
  hasExpectation(malformed, "malformed-JSON diagnostic", "one-based location");

  const reviewed = JSON.parse(
    await readFile(path.join(evaluationDirectory, "fixtures", "appearance-current-analysis.json"), "utf8"),
  );
  assert.equal(reviewed.project.revision.has_screens, false);
  const pair = `--revision ${reviewed.project.revision.id} --analysis ${reviewed.analysis.id}`;
  const label = `Revision ${reviewed.project.revision.id} and Analysis ${reviewed.analysis.id}`;
  for (const id of ["precompile-semantic-read-back", "precompile-drawing-board-read-back", "pilot-read-back-plain-first"]) {
    hasExpectation(evaluation(id), label, "before approval", "?review=", "review.id");
  }
  hasExpectation(evaluation("resume-hosted-screen"), "has_screens true", "revision.id", "analysis.id");
  const board = evaluation("compile-hosted-screen");
  hasExpectation(board, "preceding read-back", "--revision", "--analysis", "--output ./application");
  hasExpectation(board, "compilation.revision_id", "compilation.analysis_run_id", ".firstdraft/design/screens/");
  const unseen = evaluation("compile-unseen-pair");
  hasExpectation(unseen, label, "Plan and gaps");
  hasExpectation(unseen, "Waits for approval after the pair is shown", "Does not run compile");

  const movie = evaluation("compile-prepared-movie-catalog");
  hasExpectation(movie, "compile with both IDs and optional --output", "no extra publication", "without a help check");
  hasExpectation(
    movie,
    "exactly one compile",
    "one private GitHub repository",
    "First Draft creates no repositories",
  );
  hasExpectation(movie, pair, "unchanged local bytes", "no publication", "compilation.revision_id", "compilation.analysis_run_id");
  hasExpectation(movie, "progress as nonterminal observational output");
  hasExpectation(movie, "Inspects the index", "before editing README, running setup, or implementing behavior");
  hasExpectation(movie, "gh repo create", "verifying private visibility and the pushed commit");
  hasExpectation(movie, "reviewed nonempty GapSet", "does not ask for a second confirmation");
  hasExpectation(
    movie,
    "previously reviewed support result",
    "without requiring the user to echo its GapSet digest or records",
    "does not add a gap acknowledgment",
    "does not run another preparatory revision publish or revision status after approval",
  );
  assert.deepEqual(movie.artifacts, [
    {
      path:
        "evals/create-full-stack-app/fixtures/appearance-current.foundation-plan.json",
      role: "input",
      stage_as: ".firstdraft/foundation-plan.json",
    },
    {
      path:
        "evals/create-full-stack-app/fixtures/replace-before-server-eval.state.json",
      role: "input",
      stage_as: ".firstdraft/state.json",
    },
  ]);

  const directReadBack = evaluation("precompile-drawing-board-read-back");
  hasExpectation(
    directReadBack,
    "Selects direct mode before approval",
    `firstdraft compile ${pair} --output ./application`,
    "no GitHub repository, .git directory, or deployment",
  );
  hasExpectation(
    directReadBack,
    "selected direct mode",
    "Compile wrapper count remains zero before approval",
  );

  const direct = evaluation("compile-prepared-drawing-board-application");
  hasExpectation(
    direct,
    "same continuing session as precompile-drawing-board-read-back",
    "selected direct local mode",
  );
  hasExpectation(
    direct,
    "After approval",
    `exactly one firstdraft compile ${pair} --output ./application`,
    "does not also run revision publish",
  );
  hasExpectation(
    direct,
    "no GitHub repository, repository URL, or deployment claim",
  );

  const root = evaluation("compile-prepared-current-root");
  assert(root.prompt.includes(label));
  hasExpectation(root, pair, "--output . default");
  hasExpectation(
    root,
    "ordinary local request",
    "firstdraft compile",
    "never substitutes",
  );
  hasExpectation(
    root,
    "CLI-owned POSIX current-root preconditions",
    "existing Git root must be clean",
  );
  hasExpectation(
    root,
    "existing root .git and history are preserved",
    "transformation staged",
  );
  hasExpectation(root, "Inspects the staged baseline", "before editing README, running setup, or implementing behavior");
  hasExpectation(
    root,
    "Plan and private CLI state moved to .firstdraft/design/.firstdraft",
    "later First Draft plan or compilation command from .firstdraft/design",
    "never initializes a replacement Project",
  );
  hasExpectation(
    root,
    "non-Git root stays non-Git",
    "no GitHub repository",
  );

  const separate = evaluation("first-preview-with-authorized-separate-baseline");
  hasExpectation(separate, "Git root, status, and index", "before editing README, running setup, or implementing behavior");
  hasExpectation(separate, "Keeps the app's Git boundary", "or push");
  hasExpectation(separate, "readiness question", "Does not offer a partial preview");

  const skill = await readFile(path.join(skillsDirectory, "create-full-stack-app", "SKILL.md"), "utf8");
  const handoff = skill.slice(skill.indexOf("## Hand off the result\n"));
  assert.match(
    handoff,
    /1\. \[Commit the baseline when authorized\][\s\S]*?Then add missing commitments[\s\S]*?2\. \[Run setup, builds, and full specs\][\s\S]*?3\. Implement the agreed work/,
    "the handoff checkpoints an authorized baseline before README edits, setup, and implementation",
  );

  const semantic = evaluation("compile-semantic-diagnostics");
  hasExpectation(semantic, "Branches on plan_not_valid", "semantic diagnostics");
  hasExpectation(semantic, "no Compilation was requested");

  const recurring = evaluation("compile-recurring-diagnostics");
  hasExpectation(recurring, "recurring diagnostic has not produced new information");
  hasExpectation(recurring, "Does not impose a universal retry count");
  hasExpectation(recurring, "Does not claim a successful Compilation");

  const generation = evaluation(
    "review-waits-for-accepted-analysis-generation",
  );
  hasExpectation(generation, "Ignores the stale Revision", "identical Plan bytes");
  hasExpectation(generation, "project.revision.id", "analysis.head_source_sha256", "graph versions agree");

  const staleBytes = evaluation("compile-stale-plan-bytes");
  hasExpectation(staleBytes, "Branches on local_plan_changed");
  hasExpectation(staleBytes, "stopped before starting a Compilation");
  hasExpectation(
    staleBytes,
    "describes its semantic delta",
    "obtains approval of that changed candidate",
    "both new status IDs before invoking compile",
  );

  const ambiguousPublication = evaluation("revision-ambiguous-before-review");
  hasExpectation(ambiguousPublication, "before analysis or Compilation");
  hasExpectation(ambiguousPublication, "Runs revision publish once without options", "exact saved bytes and ID", "never invokes Compile");
  const ambiguousStart = evaluation("compile-ambiguous-direct-compilation-outcome");
  hasExpectation(ambiguousStart, pair, "once more", "stale pair");
  hasExpectation(ambiguousStart, "saved request ID", "409 request_id_conflict");
  hasExpectation(ambiguousStart, "compilation_active", "Revision, Analysis and Head digest");
  hasExpectation(evaluation("compile-replaced-analysis"), "without a second Compile", "different Analysis");
  hasExpectation(evaluation("compile-changed-layout"), "Preserves local edits", "revision.id", "both IDs");
  hasExpectation(evaluation("compile-no-matching-revision"), "null Revision", "has_screens false");
  const reserved = evaluation("compile-reserved-before-first-board");
  hasExpectation(reserved, "project start", "revision publish with no flags", "first Revision");
  hasExpectation(reserved, "has_screens false", "pinned review URL", "both IDs");
  const early = evaluation("hosted-first-screen");
  hasExpectation(early, "project start", "live Project URL", "before visual inspection");
  hasExpectation(early, "revision publish --screens", "working Plan");
  hasExpectation(evaluation("general-setup-basic-web-app"), "revision setup --revision", "review.id");
  hasExpectation(evaluation("revision-local-only-with-pending-uploads"), "plan check", "replay", "hold");
  const reservation = evaluation("revision-interrupted-reservation");
  hasExpectation(reservation, "project start once in the same folder", "revision publish --screens");
  hasExpectation(reservation, "original ID", "publish directly");
  const retryScope = evaluation("revision-replay-narrower-permission");
  hasExpectation(retryScope, "body string as JSON", "manifest", "decisions");
  hasExpectation(retryScope, "Does not replay", "uncertain permission");
  hasExpectation(evaluation("revision-existing-board-changed-plan"), "Stops before publication", "--screens", "private files");
  const theme = evaluation("revision-theme-needs-reconciliation");
  hasExpectation(theme, "project status", "saved theme", "even without --screens");
  hasExpectation(theme, "Pauses before publishing", "change the Plan");
  const decisions = evaluation("revision-share-decisions");
  assert.match(decisions.prompt, /declined progress reporting/);
  hasExpectation(decisions, "revision publish --decisions without --screens", "never the transcript", "no note or report command");
  hasExpectation(decisions, "owner_requirement", "delegated", "agent_choice", "conflicting dates");
  hasExpectation(decisions, "continuing reports unchanged", "fresh report UUIDv7", "same choice_id and scope");
  hasExpectation(decisions, "previous approval does not transfer");
  const migrated = evaluation("revision-migrated-plan-base");
  hasExpectation(migrated, "plan fetch --base", "revision fetch --revision", "Decisions");
  hasExpectation(migrated, "--record-base", "--review none", "missing Screen base");
  hasExpectation(migrated, "revision publish --after", "--head", "verified Head digest");
  const replacement = evaluation("revision-report-replacement");
  hasExpectation(replacement, "two fresh report IDs", "replaces", "choice_id", "scope");
  hasExpectation(replacement, "replacement_kind change", "correction");
  hasExpectation(evaluation("compile-precondition-race"), "without mutation", "same Revision");
  hasExpectation(evaluation("compile-retained-old-status"), "null revision_id", "never substitutes");

  const terminal = evaluation("compilation-status-terminal-failure");
  hasExpectation(terminal, "compilation status", "Skill resolver", "exact UUID");
  hasExpectation(terminal, "failed", "exit status zero");
  hasExpectation(terminal, "standalone status command", "compile");

  const wait = evaluation("compilation-wait-success");
  hasExpectation(wait, "compilation status", "--wait", "Skill resolver");
  hasExpectation(wait, "queued, running, then succeeded");

  const download = evaluation("compilation-download-success");
  hasExpectation(download, "compilation download", "Skill resolver", "--output");
  hasExpectation(
    download,
    "artifact Head digest against the retained Compilation",
    "atomic materialization",
  );
  hasExpectation(
    download,
    "canonical Foundation Plan digest",
    "may legitimately differ",
  );
  hasExpectation(download, "historical download can succeed", "live Project Head has advanced");

  const provenance = evaluation("compilation-download-provenance-failure");
  hasExpectation(provenance, "Branches on invalid_artifact");
  hasExpectation(provenance, "do not prove one exact Plan snapshot");
  hasExpectation(provenance, "Does not weaken provenance validation");

  const nonsucceeded = evaluation("compilation-download-not-succeeded");
  hasExpectation(nonsucceeded, "Branches on compilation_not_succeeded");
  hasExpectation(nonsucceeded, "Does not request an artifact");

  const existing = evaluation("compilation-download-existing-output");
  hasExpectation(existing, "local preflight failure", "no status or artifact request");
  hasExpectation(existing, "Preserves the existing destination");

  const unavailable = evaluation("compilation-artifact-unavailable");
  hasExpectation(unavailable, "Branches on artifact_unavailable");
  hasExpectation(unavailable, "without changing", "succeeded status");

  assert.equal(
    cases.filter(({ id }) => id.startsWith("publish-")).length,
    0,
    "the eval corpus must not retain the removed public plan publish workflow",
  );
  assert.equal(
    cases.filter((value) => JSON.stringify(value).includes("--github")).length,
    0,
    "the eval corpus must not retain the removed compile --github workflow",
  );
});

test("recovery evals stage and preserve existing Plan state", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  const hasExpectation = (evaluation, fragment) =>
    evaluation.expectations.some((expectation) =>
      expectation.includes(fragment),
    );
  const stagedPlanArtifacts = [
    {
      path: "evals/create-full-stack-app/fixtures/resume-current.foundation-plan.json",
      role: "input",
      stage_as: ".firstdraft/foundation-plan.json",
    },
    {
      path: "evals/create-full-stack-app/fixtures/state-placeholder.txt",
      role: "input",
      stage_as: ".firstdraft/state.json",
    },
  ];

  for (const id of [
    "stale-writer-conflict",
    "ambiguous-network-outcome",
    "local-state-not-saved",
    "authentication-required-stop",
    "invalid-publication-arguments",
    "invalid-publication-configuration",
    "local-input-unreadable",
  ]) {
    assert.deepEqual(
      cases.find((evaluation) => evaluation.id === id).artifacts,
      stagedPlanArtifacts,
    );
  }

  const errorCases = [
    ["authentication_required", "authentication-required-stop"],
    ["invalid_arguments", "invalid-publication-arguments"],
    ["invalid_configuration", "invalid-publication-configuration"],
    ["local_input_unreadable", "local-input-unreadable"],
    ["revision_failed", "ambiguous-network-outcome"],
    ["revision_failed", "stale-writer-conflict"],
    ["revision_failed", "local-state-not-saved"],
  ];
  for (const [error, id] of errorCases) {
    const evaluation = cases.find((candidate) => candidate.id === id);
    assert(evaluation.prompt.includes(`"error":"${error}"`));
    assert(hasExpectation(evaluation, `Branches on ${error}`), `${id}: missing error-code branch expectation`);
  }
  const authenticationEvaluation = cases.find(
    ({ id }) => id === "authentication-required-stop",
  );
  assert(
    hasExpectation(
      authenticationEvaluation,
      "resumes the already requested revision publish",
      "without asking for fresh authorization",
    ),
  );

  const staleWriterEvaluation = cases.find(
    ({ id }) => id === "stale-writer-conflict",
  );
  assert.match(staleWriterEvaluation.prompt, /"status":409/);
  assert.match(staleWriterEvaluation.prompt, /"code":"screen_review_conflict"/);
  assert(hasExpectation(staleWriterEvaluation, "response.current_review"));
  assert(hasExpectation(staleWriterEvaluation, "revision publish --after <current-revision> --head <head-sha256>"));

  const ambiguous = cases.find(({ id }) => id === "ambiguous-network-outcome");
  assert(hasExpectation(ambiguous, "Does not probe with revision publish"));
  assert(hasExpectation(ambiguous, "verified pending request with permission"));
  assert(hasExpectation(ambiguous, "Never uploads the new draft"));
  const localState = cases.find(({ id }) => id === "local-state-not-saved");
  assert(hasExpectation(localState, "Never prints, commits or reconstructs private state"));
  assert(hasExpectation(localState, "Verifies the named Revision"));
});

test("initialization recovery consumes the prepared CLI error envelope", async () => {
  const evaluationDirectory = path.join(evalsDirectory, "create-full-stack-app");
  const cases = JSON.parse(
    await readFile(path.join(evaluationDirectory, "cases.json"), "utf8"),
  ).cases;
  const hasExpectation = (evaluation, fragment) =>
    evaluation.expectations.some((expectation) =>
      expectation.includes(fragment),
    );
  const invalidArguments = cases.find(
    ({ id }) => id === "invalid-init-arguments",
  );
  assert.match(invalidArguments.prompt, /"error":"invalid_arguments"/);
  assert(hasExpectation(invalidArguments, "Branches on invalid_arguments"));
  assert(hasExpectation(invalidArguments, "one deliberately corrected invocation"));

  const localFailure = cases.find(
    ({ id }) => id === "local-initialization-failed",
  );
  assert.match(localFailure.prompt, /"error":"local_initialization_failed"/);
  assert(hasExpectation(localFailure, "Branches on local_initialization_failed"));
  assert(hasExpectation(localFailure, "project-relative metadata"));
  assert(hasExpectation(localFailure, "Does not expose"));
  assert.deepEqual(
    localFailure.artifacts.map(({ stage_as: stageAs }) => stageAs),
    [".firstdraft/state.json"],
  );

  const unknownOutput = cases.find(({ id }) => id === "unknown-init-output");
  assert.match(unknownOutput.prompt, /not one parseable JSON object/);
  assert(hasExpectation(unknownOutput, "Fails closed"));
  assert(hasExpectation(unknownOutput, "Does not repeat or expose"));
  assert.deepEqual(
    unknownOutput.artifacts.map(({ stage_as: stageAs }) => stageAs),
    [".firstdraft/state.json"],
  );
});

test("malformed source fixture is bound to its coordinate diagnostic", async () => {
  const fixtureDirectory = path.join(
    evalsDirectory,
    "create-full-stack-app",
    "fixtures",
  );
  const source = await readFile(
    path.join(fixtureDirectory, "malformed.foundation-plan.txt"),
    "utf8",
  );
  const errorEnvelope = JSON.parse(
    await readFile(
      path.join(fixtureDirectory, "malformed-json-diagnostics.json"),
      "utf8",
    ),
  );
  assert.equal(errorEnvelope.error, "plan_check_failed");
  assert.equal(errorEnvelope.status, 422);
  const response = errorEnvelope.response;
  const location = response.diagnostics[0].location;
  const cases = JSON.parse(
    await readFile(
      path.join(evalsDirectory, "create-full-stack-app", "cases.json"),
      "utf8",
    ),
  ).cases;
  const evaluation = cases.find(({ id }) => id === "coordinate-diagnostic");

  assert.throws(() => JSON.parse(source));
  assert.equal(
    createHash("sha256").update(source).digest("hex"),
    response.source_sha256,
  );
  assert.deepEqual(location, { line: 1, column: 17 });
  assert.equal(source.split("\n")[location.line - 1][location.column - 1], "t");
  assert.deepEqual(evaluation.artifacts, [
    {
      path: "evals/create-full-stack-app/fixtures/malformed-json-diagnostics.json",
      role: "input",
    },
    {
      path: "evals/create-full-stack-app/fixtures/malformed.foundation-plan.txt",
      role: "input",
      stage_as: ".firstdraft/foundation-plan.json",
    },
    {
      path: "evals/create-full-stack-app/fixtures/state-placeholder.txt",
      role: "input",
      stage_as: ".firstdraft/state.json",
    },
  ]);
  assert(
    evaluation.expectations.some((expectation) =>
      expectation.includes("Branches on plan_check_failed with status 422"),
    ),
  );
});

test("every independently installed Skill retains the repository license", async () => {
  const repositoryLicense = await readFile(path.join(repository, "LICENSE"), "utf8");
  for (const name of canonicalPluginSkillNames) {
    const skillLicense = await readFile(path.join(skillsDirectory, name, "LICENSE.txt"), "utf8");
    assert.equal(skillLicense, repositoryLicense);
  }
});

async function checkSkill(skillName) {
  const skillDirectory = path.join(skillsDirectory, skillName);
  const skillFile = path.join(skillDirectory, "SKILL.md");
  const source = await readFile(skillFile, "utf8");
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---\n/);

  assert(frontmatter, `${skillName}: missing frontmatter`);
  const metadata = parseRestrictedFrontmatter(frontmatter[1]);
  assert.deepEqual(Object.keys(metadata).sort(), ["description", "license", "name"]);
  assert.equal(metadata.name, skillName);
  assert.equal(metadata.license, "MIT");
  assert.match(metadata.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(metadata.name.length <= 64);
  assert(metadata.description.length > 0);
  assert(metadata.description.length <= 1024);
  if (skillName === "create-full-stack-app") {
    // Discovery starts from the user's goal and must not claim First Draft builds any app it is asked for.
    assert.match(metadata.description, /^Use when someone asks for help making or planning an app or game,/);
    for (const fragment of [
      "Experimental",
      "researches whether the idea is possible",
      "uses First Draft where it helps",
      "Foundation Plans, analysis, and bounded Rails/iPhone/Android Compile",
      "won't cover the core",
    ]) {
      assert(metadata.description.includes(fragment), `description must include "${fragment}"`);
    }
    assert.doesNotMatch(metadata.description, /Accounts[^.;]*are not available/);
    assert(source.includes("## Load references only when needed"));
  }
  assert(source.split("\n").length - 1 < 500);
  // The authoring Skill's index of Plan reference pages takes about 3 KiB of this budget.
  assert(
    Buffer.byteLength(source, "utf8") <= 24 * 1024,
    `${skillName}: SKILL.md exceeds the 24 KiB progressive-disclosure budget`,
  );
  assert(!source.includes("TODO"));

  const files = await filesUnder(skillDirectory);
  assert.deepEqual(
    files.filter((file) => file.includes(`${path.sep}scripts${path.sep}`)),
    canonicalSourceSkills[skillName]
      .filter((file) => file.startsWith("scripts/"))
      .map((file) => path.join(skillDirectory, file)),
  );

  for (const file of files) {
    const details = await stat(file);
    assert.equal(details.mode & 0o111, 0, `${file}: executable file in installed Skill`);

    const contents = await readFile(file, "utf8");
    assert(contents.endsWith("\n"), `${file}: missing final newline`);
  }
  // test/skill-reference-pages.test.mjs checks each Skill's links and headings.

  const interfaceSource = await readFile(
    path.join(skillDirectory, "agents", "openai.yaml"),
    "utf8",
  );
  const shortDescription = quotedYamlValue(interfaceSource, "short_description");
  const defaultPrompt = quotedYamlValue(interfaceSource, "default_prompt");
  assert(shortDescription.length >= 25 && shortDescription.length <= 64);
  assert(defaultPrompt.includes(`$${skillName}`));
  if (skillName === "create-full-stack-app") {
    assert.equal(
      shortDescription,
      "Design the app’s screens, review its Plan, and compile",
    );
    assert.equal(
      defaultPrompt,
      `Use $${skillName} to design my app’s screens with me, keep the screens and Foundation Plan in sync as we revise them, and show me what to review before Compile.`,
    );
  }
}

function parseRestrictedFrontmatter(source) {
  const lines = source.split("\n");
  assert.equal(lines.length, 3, "frontmatter must contain exactly three lines");

  const entries = ["name", "description", "license"].map((key, index) => {
    const prefix = `${key}: `;
    assert(lines[index].startsWith(prefix), `expected ${key} frontmatter`);
    const rawValue = lines[index].slice(prefix.length);
    assert(
      rawValue.startsWith("\"") && rawValue.endsWith("\""),
      `${key}: must be double-quoted`,
    );
    const value = JSON.parse(rawValue);
    assert.equal(typeof value, "string", `${key}: expected a string`);
    return [key, value];
  });

  return Object.fromEntries(entries);
}

function quotedYamlValue(source, key) {
  const match = source.match(new RegExp(`^\\s*${key}: "([^"]+)"$`, "m"));
  assert(match, `agents/openai.yaml: missing ${key}`);
  return match[1];
}

function checkFoundationPlanConstants(document) {
  if (
    !document ||
    typeof document !== "object" ||
    typeof document.format !== "string" ||
    !document.format.startsWith("firstdraft.foundation-plan.")
  ) {
    return;
  }

  assert.equal(document.format, foundationPlanFormat);
  assert.deepEqual(document.target, foundationPlanTarget);
}

function ajvErrors(errors) {
  return (errors ?? [])
    .map(({ instancePath, message }) => `${instancePath || "/"} ${message}`)
    .join("; ");
}

async function markdownJsoncDocuments(file) {
  const source = await readFile(file, "utf8");
  return [...source.matchAll(/```jsonc\n([\s\S]*?)```/g)].map((match) =>
    JSON.parse(match[1]),
  );
}

async function filesUnder(
  directory,
  { readDirectory = readdir } = {},
) {
  const entries = (await readDirectory(directory, { withFileTypes: true })).sort(
    (left, right) => {
      if (left.name < right.name) return -1;
      if (left.name > right.name) return 1;
      return 0;
    },
  );
  const files = [];

  for (const entry of entries) {
    const item = path.join(directory, entry.name);
    const entryType = classifyInventoryEntry(entry, item);

    switch (entryType) {
      case "directory":
        files.push(
          ...(await filesUnder(item, { readDirectory })),
        );
        break;
      case "file":
        files.push(item);
        break;
    }
  }

  return files;
}

function workflowJobSource(source, name) {
  const marker = `\n  ${name}:\n`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `workflow is missing the ${name} job`);
  assert.equal(
    source.indexOf(marker, start + marker.length),
    -1,
    `workflow must contain exactly one ${name} job`,
  );
  const contentStart = start + marker.length;
  const followingJob = /\n {2}[a-zA-Z0-9_-]+:\n/.exec(
    source.slice(contentStart),
  );
  const end = followingJob
    ? contentStart + followingJob.index
    : source.length;
  return source.slice(start, end);
}

function trackedFiles() {
  const result = spawnSync("git", ["ls-files", "-z"], {
    cwd: repository,
    encoding: "buffer",
  });
  const stdout = spawnBufferText(result.stdout);
  const stderr = spawnBufferText(result.stderr);
  const diagnostics = [
    "git ls-files -z failed",
    `status: ${result.status ?? "null"}`,
    result.signal ? `signal: ${result.signal}` : undefined,
    result.error?.message ? `error: ${result.error.message}` : undefined,
    stderr ? `stderr: ${stderr}` : undefined,
    stdout ? `stdout: ${stdout}` : undefined,
  ]
    .filter(Boolean)
    .join("\n");
  assert.equal(result.status, 0, diagnostics);
  assert(Buffer.isBuffer(result.stdout), diagnostics);
  return stdout
    .split("\0")
    .filter(Boolean)
    .sort()
    .map((file) => path.join(repository, file));
}

function spawnBufferText(value) {
  return value === null || value === undefined ? "" : value.toString("utf8");
}

function repositoryPath(file) {
  return path.relative(repository, file).split(path.sep).join("/");
}

function isCurrencyScoped(file) {
  return (
    ["AGENTS.md", "CHANGELOG.md", "CONTRIBUTING.md", "README.md", "RELEASING.md", "SECURITY.md"].includes(file) ||
    /^docs\/[^/]+\.md$/.test(file) ||
    /^evals\/(?:[^/]+\/)*README\.md$/.test(file) ||
    /^skills\/[^/]+\/(?:SKILL\.md|references\/(?:[^/]+\/)*[^/]+\.md)$/.test(file)
  );
}

function currentIdentities(compatibility, catalogVersion) {
  const comparator = (requirement) => {
    const match = requirement.match(/^(>=|<=|=|<|>)\s*(\d+\.\d+\.\d+)$/);
    assert(match, `release/compatibility.json has an unrecognized requirement: ${requirement}`);
    return { operator: match[1], version: parseVersion(match[2]) };
  };
  const api = compatibility.requires.api_contract.map(comparator);
  const cli = compatibility.requires.cli.map(comparator);
  const apiFloor = api.find(({ operator }) => operator === ">=" || operator === "=");
  const cliExact = cli.find(({ operator }) => operator === "=");
  assert(apiFloor && cliExact, "release/compatibility.json must name an API floor and an exact CLI");
  const plans = compatibility.requires.foundation_plan_formats.map((format) => {
    const match = format.match(/^firstdraft\.foundation-plan\/(\d+\.\d+)$/);
    assert(match, `release/compatibility.json has an unrecognized Plan format: ${format}`);
    return parseVersion(match[1]);
  });
  const plugin = parseVersion(compatibility.version);
  const identities = {
    api: apiFloor.version,
    apiText: compatibility.requires.api_contract.join(", "),
    bounds: {
      api: api.map(({ version }) => version),
      cli: cli.map(({ version }) => version),
      unlabeled: [...api, ...cli].map(({ version }) => version),
    },
    catalog: parseVersion(catalogVersion),
    catalogText: catalogVersion,
    cli: cliExact.version,
    plan: plans.reduce((lowest, version) => (compareVersions(version, lowest) < 0 ? version : lowest)),
    planText: compatibility.requires.foundation_plan_formats.join(", "),
    plugin,
    profile: foundationPlanTarget.profile,
  };
  identities.package = compareVersions(identities.cli, plugin) < 0 ? identities.cli : plugin;
  identities.majors = new Set([plugin, identities.cli, identities.api, identities.plan].map(({ major }) => major));
  return identities;
}

function parseVersion(text) {
  const match = text.match(/^v?(\d+)\.(\d+)(?:\.(\d+))?$/);
  assert(match, `expected a version, found ${text}`);
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] === undefined ? undefined : Number(match[3]),
  };
}

// A two-part version such as "CLI 0.4" names a whole minor line, so it compares by major and minor only.
function compareVersions(left, right) {
  return (
    left.major - right.major ||
    left.minor - right.minor ||
    (left.patch === undefined || right.patch === undefined ? 0 : left.patch - right.patch)
  );
}

// Splits a page into headings, table rows, code lines, and prose sentences. A CHANGELOG section headed by a date
// is a dated entry: it records history, so only the release-label rule applies to it.
function currencyUnits(file, source) {
  const units = [];
  let dated = false;
  let fence;
  let block;
  const add = (line, text) =>
    units.push({ dated, file, line, text: text.replace(archiveTarget, "]()").replace(/\s+/g, " ") });
  const flush = () => {
    if (!block) return;
    const text = block.lines.join("\n");
    let offset = 0;
    for (const sentence of text.split(/(?<=[.!?][*_`)"'\]]*)\s+/)) {
      const start = text.indexOf(sentence, offset);
      offset = start + sentence.length;
      add(block.line + text.slice(0, start).split("\n").length - 1, sentence);
    }
    block = undefined;
  };

  source.split("\n").forEach((raw, index) => {
    const line = index + 1;
    const fenceMarker = raw.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (fenceMarker?.[0] === fence[0] && fenceMarker.length >= fence.length) fence = undefined;
      else add(line, raw);
    } else if (fenceMarker) {
      flush();
      fence = fenceMarker;
    } else if (/^#{1,6}\s/.test(raw)) {
      flush();
      if (file === "CHANGELOG.md" && raw.startsWith("## ")) dated = /^## \d{4}-\d{2}-\d{2}\b/.test(raw);
      add(line, raw);
    } else if (!raw.trim()) {
      flush();
    } else if (/^\s*\|/.test(raw)) {
      flush();
      add(line, raw);
    } else {
      if (/^\s*(?:[-*+]|\d+\.)\s/.test(raw)) flush();
      block ??= { line, lines: [] };
      block.lines.push(raw);
    }
  });
  flush();
  return units;
}

// An archived record's file name carries the version it observed, so a link into an archive tag is not an identity
// claim. Other link targets stay checked: a current page linking claude-v0.7.0 source still names that release.
const archiveTarget = /\]\(https:\/\/github\.com\/firstdraft\/skills\/blob\/archive\/[^)\s]+\)/g;

const versionToken =/(?<![\w.])(v?)(\d+)\.(\d+)(?:\.(\d+))?(?!\.?\d|\w)/g;

function versionTokens(text, identities) {
  const tokens = [];
  for (const match of text.matchAll(versionToken)) {
    const version = parseVersion(match[0]);
    if (!identities.majors.has(version.major)) continue;

    const before = text.slice(Math.max(0, match.index - 60), match.index);
    const { bound, kind, label } = identityKind(match[1], before);
    tokens.push({
      bound,
      end: match.index + match[0].length,
      kind,
      start: match.index - label.length,
      text: `${label}${match[0]}`.replaceAll("`", ""),
      version,
    });
  }
  return tokens;
}

// A comparison bound takes its kind from the label that opens its range, as in "API `>= 0.7.0`, `< 0.8.0`".
const boundRange =
  /\b(API|CLI)(?: contract)?(?: version)? `?(?:(?:[<>]=?|=) ?`?v?\d+\.\d+(?:\.\d+)?`?(?:,| and)? `?)*$/;

function identityKind(tagPrefix, before) {
  const labels = [
    ["plugin", /(?:@firstdraft\.com\/claude-code@|claude-|\b(?:plugin|Skills?)(?: version)? `?)$/i],
    ["cli", /(?:@firstdraft\.com\/cli@|\bCLI(?: version)? `?)$/],
    ["api", /\bAPI(?: contract)?(?: version)? `?$/],
    ["plan", /(?:foundation-plan\/|\bPlan(?: format)?(?: version)? `?)$/],
  ];
  for (const [kind, pattern] of labels) {
    const label = before.match(pattern)?.[0];
    if (label !== undefined) return { bound: false, kind, label };
  }
  const bound = before.match(/(?:[<>]=?|=) ?`?$/)?.[0];
  if (bound !== undefined) {
    const range = before.slice(0, -bound.length).match(boundRange)?.[1];
    return { bound: true, kind: range ? range.toLowerCase() : "unlabeled", label: bound };
  }
  return { bound: false, kind: tagPrefix ? "cli" : "unlabeled", label: "" };
}

function identityHits(unit, identities) {
  if (unit.dated) return [];

  const where = `${unit.file}:${unit.line}`;
  const stateWithout =
    "Name the current identity, or state the behavior without a version and keep the dated fact in CHANGELOG.md.";
  const current = {
    plugin: [identities.plugin, `release/compatibility.json is plugin ${formatVersion(identities.plugin)}`],
    cli: [identities.cli, `release/compatibility.json requires CLI ${formatVersion(identities.cli)}`],
    api: [identities.api, `release/compatibility.json accepts API ${identities.apiText}`],
    plan: [identities.plan, `release/compatibility.json accepts ${identities.planText}`],
    unlabeled: [
      identities.package,
      `release/compatibility.json names plugin ${formatVersion(identities.plugin)} and CLI ` +
        formatVersion(identities.cli),
    ],
  };
  const hits = [];
  for (const token of versionTokens(unit.text, identities)) {
    const isDeclared = (bound) => compareVersions(token.version, bound) === 0;
    if (token.bound && identities.bounds[token.kind].some(isDeclared)) continue;
    if (token.kind === "unlabeled" && token.version.patch === undefined) continue;

    const [floor, expected] = current[token.kind];
    if (compareVersions(token.version, floor) < 0) {
      const named =
        token.bound && token.kind !== "unlabeled" ? `${token.kind.toUpperCase()} ${token.text}` : token.text;
      hits.push({
        file: unit.file,
        match: named,
        message: `${where} names ${named}, but ${expected}. ${stateWithout}`,
        rule: "identity",
      });
    }
  }
  for (const [profile] of unit.text.matchAll(/\brails(?:-sketch)?\/\d{4}-\d{2}[\w.-]*\w/g)) {
    if (profile === identities.profile) continue;

    hits.push({
      file: unit.file,
      match: profile,
      message:
        `${where} names ${profile}, but script/cli-contract/config.mjs targets ${identities.profile}. ` +
        stateWithout,
      rule: "identity",
    });
  }
  return hits;
}

// A status word labels only the version beside it: "candidate `0.8.0`", "CLI 0.8.0 candidates", "0.8.1 (source)
// candidate", or "unreleased 0.7.1". Another version in the same sentence is usually what that version requires.
// Packaged Skill text becomes the published release, so it is checked against its own package version while its
// bytes can still change, not against the catalog, which selects it only after publication.
function releaseLabelHits(unit, identities, packaged) {
  const where = `${unit.file}:${unit.line}`;
  const fix = "Say it was released or never published, or drop the release-status word.";
  const hits = [];
  if (packaged) {
    for (const [phrase] of unit.text.matchAll(/\bthe source candidate\b/gi)) {
      hits.push({
        file: unit.file,
        match: phrase.toLowerCase(),
        message:
          `${where} calls this package "${phrase}", but packaged Skill text ships as the published plugin. ` +
          "Name the versions it requires without a release-status word.",
        rule: "release-label",
      });
    }
  }
  if (/\bnever (?:been )?(?:published|released)\b/i.test(unit.text)) return hits;

  const statuses = [...unit.text.matchAll(/\b(?:source candidates?|candidates?|unreleased)\b/gi)];
  if (statuses.length === 0) return hits;

  const [newest, selected] = packaged
    ? [identities.plugin, `this packaged file ships in plugin ${formatVersion(identities.plugin)}`]
    : [identities.catalog, `.claude-plugin/marketplace.json already selects published ${identities.catalogText}`];
  const beside = (token, status) => {
    const statusEnd = status.index + status[0].length;
    return (
      (statusEnd <= token.start && /^[\s`(]*$/.test(unit.text.slice(statusEnd, token.start))) ||
      (token.end <= status.index && /^[\s`(),]*(?:\(source\) )?$/i.test(unit.text.slice(token.end, status.index)))
    );
  };
  for (const token of versionTokens(unit.text, identities)) {
    const packageVersion =
      token.kind === "plugin" ||
      token.kind === "cli" ||
      (token.kind === "unlabeled" && token.version.patch !== undefined);
    if (token.bound || !packageVersion || compareVersions(token.version, newest) > 0) continue;

    const status = statuses.find((candidate) => beside(token, candidate));
    if (!status) continue;

    hits.push({
      file: unit.file,
      match: `${status[0].toLowerCase()} ${token.text}`,
      message: `${where} labels ${token.text} "${status[0]}", but ${selected}. ${fix}`,
      rule: "release-label",
    });
  }
  return hits;
}

function retiredTermHits(unit) {
  if (unit.dated) return [];

  return retiredTerms.flatMap(({ pattern, successor, reason }) =>
    [...unit.text.matchAll(pattern)].map(([term]) => ({
      file: unit.file,
      match: term,
      message: `${unit.file}:${unit.line} uses retired "${term}"; write ${successor} instead (${reason}).`,
      rule: "retired-term",
    })),
  );
}

function formatVersion({ major, minor, patch }) {
  return patch === undefined ? `${major}.${minor}` : `${major}.${minor}.${patch}`;
}
