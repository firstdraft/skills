import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  cliPackageVersion,
  compilationId,
  compilationTarget,
  compileArgs,
  configuredApiUrl,
  foundationPlanFormat,
  projectId,
  rootOutputRecovery,
  startWithoutLogin,
  storedApiUrl,
} from "./config.mjs";
import {
  artifactFile,
  artifactResponse,
  compilationArtifact,
  compilationProjection,
  gapSetDocument,
  jsonResponse,
} from "./fixtures.mjs";
import {
  assertErrorEnvelope,
  invokeExecutable,
  invokeExecutableAsync,
  pinRemoteState,
} from "./harness.mjs";

export async function verifyPackedExecutable(context) {
  await verifyPackedRootContract(context);
  const preview = invokeExecutable(
    context.executable,
    ["preview", "--help"],
    context.installationDirectory,
  );
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /firstdraft preview stop/);
  assert.match(preview.stdout, /Anyone with the link/);
  assert.match(preview.stdout, /Rails keeps running locally/);
  assert(existsSync(path.join(path.dirname(context.executable), "../src/preview.ru")));

  const invalidInit = invokeExecutable(
    context.executable,
    ["plan", "init", "--canary-private-argument"],
    context.installationDirectory,
  );
  assertErrorEnvelope(invalidInit, "invalid_arguments", {
    status: 2,
    privateValues: ["canary-private-argument"],
  });

  const incomplete = path.join(context.installationDirectory, "incomplete");
  const incompleteState = path.join(incomplete, ".firstdraft");
  const incompletePlan = path.join(incompleteState, "foundation-plan.json");
  mkdirSync(incompleteState, { recursive: true });
  writeFileSync(incompletePlan, "canary-private-plan-bytes");
  const failedInit = invokeExecutable(
    context.executable,
    ["plan", "init", "--name", "Movie Catalog"],
    incomplete,
  );
  assertErrorEnvelope(failedInit, "local_initialization_failed", {
    privateValues: [incomplete, "canary-private-plan-bytes"],
  });
  assert.equal(
    readFileSync(incompletePlan, "utf8"),
    "canary-private-plan-bytes",
  );

  const version = invokeExecutable(
    context.executable,
    ["--version"],
    context.installationDirectory,
  );
  assert.deepEqual(
    { status: version.status, stdout: version.stdout, stderr: version.stderr },
    { status: 0, stdout: `${cliPackageVersion}\n`, stderr: "" },
  );

  const start = invokeExecutable(
    context.executable,
    ["start"],
    context.installationDirectory,
    { FIRSTDRAFT_API_TOKEN: undefined },
  );
  assert.equal(start.stdout, startWithoutLogin(null));
  assertErrorEnvelope({ ...start, stdout: "" }, "authentication_required");

  const planHelp = invokeExecutable(
    context.executable,
    ["plan", "--help"],
    context.installationDirectory,
  );
  assert.equal(planHelp.status, 0);
  assert.match(planHelp.stdout, /^  check\s/m);
  assert.doesNotMatch(planHelp.stdout, /^  (?:subject-id|publish|push|status|setup|compile)\s/m);

  const compileHelp = invokeExecutable(
    context.executable,
    ["compile", "--help"],
    context.installationDirectory,
  );
  assert.equal(compileHelp.status, 0);
  assert.match(
    compileHelp.stdout,
    /firstdraft compile --revision <uuid> --analysis <uuid> \[--output <absent-directory\|\.>\]/,
  );
  assert.match(
    compileHelp.stdout,
    /--output <absent-directory\|\.>\s+Materialize here \(default: \.\)/,
  );


  const generated = invokeExecutable(
    context.executable,
    ["generate", "application-key", "--name", "Café Planner"],
    context.installationDirectory,
  );
  assert.deepEqual(
    {
      status: generated.status,
      stdout: generated.stdout,
      stderr: generated.stderr,
    },
    { status: 0, stdout: "cafe_planner\n", stderr: "" },
  );

  const project = path.join(context.installationDirectory, "packed-project");
  mkdirSync(project);
  const initialized = invokeExecutable(
    context.executable,
    ["plan", "init", "--name", "Movie Catalog"],
    project,
  );
  assert.equal(initialized.status, 0);
  assert.equal(initialized.stderr, "");
  const plan = JSON.parse(
    readFileSync(
      path.join(project, ".firstdraft", "foundation-plan.json"),
      "utf8",
    ),
  );
  assert.deepEqual(
    {
      format: plan.format,
      key: plan.application.key,
      name: plan.application.name,
      target: plan.target,
    },
    {
      format: foundationPlanFormat,
      key: "movie_catalog",
      name: "Movie Catalog",
      target: compilationTarget,
    },
  );

  pinRemoteState(project, { apiUrl: storedApiUrl });
  const invalidConfiguration = invokeExecutable(
    context.executable,
    ["revision", "publish"],
    project,
    { FIRSTDRAFT_API_URL: configuredApiUrl },
  );
  assertErrorEnvelope(invalidConfiguration, "invalid_configuration", {
    status: 2,
    privateValues: [project, configuredApiUrl],
  });

  for (const command of ["subject-id", "publish", "push", "status", "setup", "compile"]) {
    const removed = invokeExecutable(
      context.executable,
      ["plan", command],
      context.installationDirectory,
    );
    assert.equal(removed.status, 2);
    assert.equal(removed.stdout, "");
    assert.match(removed.stderr, /^Unknown command\./);
  }

  const existingOutput = path.join(
    context.installationDirectory,
    "existing-direct-output",
  );
  mkdirSync(existingOutput);
  const protectedOutput = invokeExecutable(
    context.executable,
    [...compileArgs, "--output", existingOutput],
    context.installationDirectory,
  );
  assertErrorEnvelope(protectedOutput, "invalid_output_path", { status: 2 });
  assert.equal(existsSync(existingOutput), true);

  const invalidCompilation = invokeExecutable(
    context.executable,
    ["compilation", "status", "not-a-uuid"],
    context.installationDirectory,
  );
  assertErrorEnvelope(invalidCompilation, "invalid_arguments", { status: 2 });

  await verifyPackedSetup(context);
  await verifyPackedDownload(context, project);
}

async function verifyPackedSetup(context) {
  const clone = path.join(context.installationDirectory, "packed-app-setup");
  const metadata = path.join(clone, ".firstdraft");
  mkdirSync(metadata, { recursive: true });
  const compiledPlanSha256 = "b".repeat(64);
  const compiledRevision = "01900000-0000-7000-8000-000000000994";
  writeFileSync(
    path.join(metadata, "gaps.json"),
    JSON.stringify(gapSetDocument({ headSourceSha256: compiledPlanSha256 })),
  );

  const newerPlanSha256 = "a".repeat(64);
  const newerRevision = "01900000-0000-7000-8000-000000000995";
  const reads = [
    { args: [], revision: newerRevision, planSha256: newerPlanSha256, analysis: "preliminary" },
    {
      args: ["--revision", newerRevision],
      revision: newerRevision,
      planSha256: newerPlanSha256,
      analysis: "valid",
    },
    {
      args: ["--revision", compiledRevision],
      revision: compiledRevision,
      planSha256: compiledPlanSha256,
      analysis: "valid",
    },
  ];
  const requests = [];
  const server = createServer(async (request, response) => {
    const { revision, planSha256, analysis } = reads[requests.length];
    requests.push([request.method, request.url]);
    await writeResponse(response, jsonResponse({
      review: { id: revision, plan_sha256: planSha256 },
      context: "workshop",
      analysis,
      steps: [],
    }));
  });
  const apiUrl = await listen(server);

  try {
    for (const { args, revision, planSha256, analysis } of reads) {
      const result = await invokeExecutableAsync(
        context.executable,
        ["revision", "setup", "--workshop", ...args],
        clone,
        { FIRSTDRAFT_API_URL: apiUrl },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stderr, "");
      const body = JSON.parse(result.stdout);
      assert.equal(body.analysis, analysis);
      assert.deepEqual(body.review, { id: revision, plan_sha256: planSha256 });
      assert.equal(body.project.url, `${apiUrl}/projects/${projectId}?document=setup&review=${revision}&context=workshop`);
    }
    const setupPath = `/v1/projects/${projectId}/setup`;
    assert.deepEqual(requests, [
      ["GET", `${setupPath}?context=workshop`],
      ["GET", `${setupPath}?review=${newerRevision}&context=workshop`],
      ["GET", `${setupPath}?review=${compiledRevision}&context=workshop`],
    ]);
  } finally {
    server.close();
  }
}

async function verifyPackedDownload(context, project) {
  const retainedHead = "1".repeat(64);
  const submittedPlan = readFileSync(path.join(project, ".firstdraft", "foundation-plan.json"));
  const gapsSource = `${JSON.stringify(gapSetDocument({ headSourceSha256: retainedHead, graphVersion: 7 }), null, 2)}\n`;
  const artifact = compilationArtifact(retainedHead, {
    additionalFiles: [
      artifactFile(".firstdraft/submitted-foundation-plan.json", submittedPlan, "compiler:context"),
      artifactFile(".firstdraft/gaps.json", gapsSource, "compiler:context"),
    ],
  });
  const envelope = JSON.parse(artifact.source.toString("utf8"));
  assert.equal(envelope.provenance.head_source_sha256, retainedHead);
  assert.notEqual(envelope.provenance.foundation_plan.sha256, retainedHead);
  const succeeded = compilationProjection("succeeded", {
    headSourceSha256: retainedHead,
    artifact,
  });
  const requests = [];
  const server = createServer(async (request, response) => {
    requests.push([request.method, request.url]);
    const next = request.url?.endsWith("/artifact")
      ? artifactResponse(artifact)
      : jsonResponse(succeeded);
    await writeResponse(response, next);
  });
  const apiUrl = await listen(server);
  const output = path.join(project, "packed-download");

  try {
    pinRemoteState(project, { apiUrl, projectIdentifier: projectId });
    const result = await invokeExecutableAsync(
      context.executable,
      ["compilation", "download", compilationId, "--output", output],
      project,
    );
    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.equal(
      readFileSync(path.join(output, "app", "models", "movie.rb"), "utf8"),
      "class Movie < ApplicationRecord\nend\n",
    );
    assert.equal(
      JSON.parse(result.stdout).compilation.head_source_sha256,
      retainedHead,
    );
    assert.deepEqual(requests, [
      ["GET", `/v1/projects/${projectId}/compilations/${compilationId}`],
      [
        "GET",
        `/v1/projects/${projectId}/compilations/${compilationId}/artifact`,
      ],
    ]);

    if (process.platform !== "win32") {
      const rootProject = path.join(
        context.installationDirectory,
        "packed-root-download",
      );
      mkdirSync(rootProject);
      const initialized = invokeExecutable(
        context.executable,
        ["plan", "init", "--name", "Movie Catalog"],
        rootProject,
      );
      assert.equal(initialized.status, 0);
      pinRemoteState(rootProject, { apiUrl, projectIdentifier: projectId });
      writeFileSync(
        path.join(rootProject, "product-notes.md"),
        "Design notes\n",
      );

      const rootResult = await invokeExecutableAsync(
        context.executable,
        ["compilation", "download", compilationId, "--output", "."],
        rootProject,
      );
      assert.equal(rootResult.status, 0, rootResult.stderr);
      assert.equal(rootResult.stderr, "");
      assert.equal(
        readFileSync(
          path.join(rootProject, "app", "models", "movie.rb"),
          "utf8",
        ),
        "class Movie < ApplicationRecord\nend\n",
      );
      assert.equal(
        readFileSync(
          path.join(rootProject, ".firstdraft", "design", "product-notes.md"),
          "utf8",
        ),
        "Design notes\n",
      );
      const rootBody = JSON.parse(rootResult.stdout);
      assert.equal(rootBody.output.path, realpathSync(rootProject));
      assert.deepEqual(rootBody.output.root_adoption, {
        design_path: path.join(realpathSync(rootProject), ".firstdraft", "design"),
        moved_entry_count: 2,
        git_repository_preserved: false,
        git_index_replaced: false,
      });
      assert.deepEqual(
        readFileSync(path.join(rootProject, ".firstdraft", "submitted-foundation-plan.json")),
        submittedPlan,
      );
      assert.equal(readFileSync(path.join(rootProject, ".firstdraft", "gaps.json"), "utf8"), gapsSource);
      assert.equal(existsSync(path.join(rootProject, "design")), false);
      assert.deepEqual(requests.slice(2), [
        ["GET", `/v1/projects/${projectId}/compilations/${compilationId}`],
        [
          "GET",
          `/v1/projects/${projectId}/compilations/${compilationId}/artifact`,
        ],
      ]);

      await verifyPackedGitRootDownload({
        apiUrl,
        artifact,
        context,
        requests,
      });
      verifyPackedRootRefusals({ apiUrl, context, requests });
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function verifyPackedRootContract(context) {
  const packageRoot = path.dirname(path.dirname(context.executable));
  const rootOutputPath = path.join(packageRoot, "src", "root-output.js");
  const rootOutput = await import(pathToFileURL(rootOutputPath).href);
  assert.equal(
    rootOutput.ROOT_TRANSACTION_NAME,
    rootOutputRecovery.transactionName,
  );
  assert.match(
    readFileSync(rootOutputPath, "utf8"),
    new RegExp(`\\b${rootOutputRecovery.rollbackIncompleteReason}\\b`),
  );
}

async function verifyPackedGitRootDownload({
  apiUrl,
  artifact,
  context,
  requests,
}) {
  const root = path.join(context.installationDirectory, "packed-git-root");
  mkdirSync(root);
  git(root, ["init", "--quiet", "--template="]);
  git(root, ["config", "user.name", "First Draft Contract"]);
  git(root, ["config", "user.email", "contract@firstdraft.test"]);
  const originalRemote = "https://github.com/firstdraft-contract/planning.git";
  git(root, ["remote", "add", "origin", originalRemote]);
  const initialized = invokeExecutable(
    context.executable,
    ["plan", "init", "--name", "Movie Catalog"],
    root,
  );
  assert.equal(initialized.status, 0);
  pinRemoteState(root, { apiUrl, projectIdentifier: projectId });
  const originalState = readFileSync(path.join(root, ".firstdraft", "state.json"));
  writeFileSync(path.join(root, ".gitignore"), ".env\n");
  writeFileSync(path.join(root, "README.md"), "Design README\n");
  writeFileSync(path.join(root, ".env"), "SECRET=value\n");
  writeFileSync(path.join(root, "notes.md"), "Untracked notes\n");
  mkdirSync(path.join(root, "wireframes"));
  writeFileSync(path.join(root, "wireframes", "home.md"), "Home sketch\n");
  mkdirSync(path.join(root, "design"));
  writeFileSync(path.join(root, "design", "sketch.md"), "Earlier design folder\n");
  git(root, ["add", ".gitignore", "README.md", ".firstdraft", "wireframes", "design"]);
  git(root, ["commit", "--quiet", "-m", "Design application"]);
  const originalHead = git(root, ["rev-parse", "HEAD"]).trim();
  assert.deepEqual(git(root, ["ls-files"]).trim().split("\n").sort(), [
    ".gitignore",
    "README.md",
    "design/sketch.md",
    "wireframes/home.md",
  ]);
  const requestCount = requests.length;

  const result = await invokeExecutableAsync(
    context.executable,
    ["compilation", "download", compilationId, "--output", realpathSync(root)],
    root,
  );
  assert.equal(result.status, 0, result.stderr);
  const body = JSON.parse(result.stdout);
  assert.deepEqual(body.output.root_adoption, {
    design_path: path.join(realpathSync(root), ".firstdraft", "design"),
    moved_entry_count: 7,
    git_repository_preserved: true,
    git_index_replaced: true,
  });
  assert.equal(git(root, ["rev-parse", "HEAD"]).trim(), originalHead);
  assert.equal(git(root, ["remote", "get-url", "origin"]).trim(), originalRemote);
  assert.deepEqual(git(root, ["ls-files"]).trim().split("\n").sort(), [
    ".firstdraft/design/.gitignore",
    ".firstdraft/design/README.md",
    ".firstdraft/design/design/sketch.md",
    ".firstdraft/design/wireframes/home.md",
    ".firstdraft/gaps.json",
    ".firstdraft/submitted-foundation-plan.json",
    "app/models/movie.rb",
    "ios/bin/ios",
  ]);
  assert.equal(gitStatus(root, ["check-ignore", ".firstdraft/design/.env"]), 0);
  assert.equal(
    gitStatus(root, ["check-ignore", ".firstdraft/design/.firstdraft/state.json"]),
    0,
  );
  assert.equal(
    gitStatus(root, ["ls-files", "--error-unmatch", ".firstdraft/design/.firstdraft"]),
    1,
  );
  assert.equal(
    gitStatus(root, ["ls-files", "--error-unmatch", ".firstdraft/design/.env"]),
    1,
  );
  assert.equal(
    gitStatus(root, ["ls-files", "--error-unmatch", ".firstdraft/design/notes.md"]),
    1,
  );
  assert.equal(
    existsSync(path.join(root, rootOutputRecovery.transactionName)),
    false,
  );
  assert.equal(requests.length, requestCount + 2);
  assert.deepEqual(
    readFileSync(path.join(root, ".firstdraft", "design", ".firstdraft", "state.json")),
    originalState,
  );
  assert.equal(
    readFileSync(path.join(root, "app", "models", "movie.rb"), "utf8"),
    "class Movie < ApplicationRecord\nend\n",
  );
  for (const file of JSON.parse(artifact.source).files) {
    assert.deepEqual(readFileSync(path.join(root, file.path)), Buffer.from(file.contents_base64, "base64"));
  }
  assert.equal(existsSync(path.join(root, "design")), false);
  assert.equal(JSON.parse(artifact.source).files.length, 4);
}

function verifyPackedRootRefusals({ apiUrl, context, requests }) {
  const reserved = path.join(
    context.installationDirectory,
    "packed-root-reserved",
  );
  mkdirSync(reserved);
  assert.equal(
    invokeExecutable(
      context.executable,
      ["plan", "init", "--name", "Movie Catalog"],
      reserved,
    ).status,
    0,
  );
  pinRemoteState(reserved, { apiUrl, projectIdentifier: projectId });
  mkdirSync(path.join(reserved, ".firstdraft", "design"));
  const reservedRequests = requests.length;
  const reservedResult = invokeExecutable(
    context.executable,
    ["compilation", "download", compilationId, "--output", "."],
    reserved,
  );
  assert.equal(
    assertErrorEnvelope(reservedResult, "invalid_output_path", { status: 2 })
      .reason,
    "root_reserved_path",
  );
  assert.equal(requests.length, reservedRequests);

  const dirty = path.join(context.installationDirectory, "packed-root-dirty");
  mkdirSync(dirty);
  git(dirty, ["init", "--quiet", "--template="]);
  git(dirty, ["config", "user.name", "First Draft Contract"]);
  git(dirty, ["config", "user.email", "contract@firstdraft.test"]);
  assert.equal(
    invokeExecutable(
      context.executable,
      ["plan", "init", "--name", "Movie Catalog"],
      dirty,
    ).status,
    0,
  );
  pinRemoteState(dirty, { apiUrl, projectIdentifier: projectId });
  writeFileSync(path.join(dirty, "tracked.txt"), "before\n");
  git(dirty, ["add", ".firstdraft", "tracked.txt"]);
  git(dirty, ["commit", "--quiet", "-m", "Tracked root"]);
  writeFileSync(path.join(dirty, "tracked.txt"), "after\n");
  const dirtyRequests = requests.length;
  const dirtyResult = invokeExecutable(
    context.executable,
    ["compilation", "download", compilationId, "--output", "."],
    dirty,
  );
  assert.equal(
    assertErrorEnvelope(dirtyResult, "invalid_output_path", { status: 2 })
      .reason,
    "root_git_dirty",
  );
  assert.equal(requests.length, dirtyRequests);
}

function git(cwd, arguments_) {
  const result = spawnSync("git", arguments_, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function gitStatus(cwd, arguments_) {
  return spawnSync("git", arguments_, { cwd }).status;
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert(address && typeof address === "object");
  return `http://127.0.0.1:${address.port}`;
}

async function writeResponse(response, sourceResponse) {
  const body = Buffer.from(await sourceResponse.arrayBuffer());
  response.writeHead(
    sourceResponse.status,
    Object.fromEntries(sourceResponse.headers.entries()),
  );
  response.end(body);
}
