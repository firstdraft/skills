import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  analysisId,
  compilationId,
  compileArgs,
  projectId,
  revisionId,
  staleAnalysisId,
  storedApiUrl,
  unrelatedId,
} from "./config.mjs";
import {
  publishedRevision,
  analysisProjection,
  artifactFile,
  artifactResponse,
  compilationArtifact,
  compilationProjection,
  gapSetDocument,
  jsonResponse,
  problemResponse,
} from "./fixtures.mjs";
import {
  assertErrorEnvelope,
  initializedProject,
  invokeRunner,
  pinRemoteState,
  planPath,
  progressMessages,
  sequenceFetch,
  sha256,
} from "./harness.mjs";
import { verifyPublications } from "./publications.mjs";

const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const directArgs = [...compileArgs, "--output", "./application"];

export async function verifyPlanJourney(context) {
  const moviePlan = readFileSync(context.moviePlanPath);
  await verifyPublications(context, moviePlan);
  await verifyHappyDirectCompile(context, moviePlan, false);
  await verifyHappyDirectCompile(context, moviePlan, true);
  await verifyHappyRootCompile(context, moviePlan);
  await verifyDirectOutputRecheck(context, moviePlan);
  await verifyReviewedPair(context, moviePlan);
  await verifyStartPreconditions(context, moviePlan);
  await verifySameGenerationDifferentHead(context, moviePlan);
  await verifyStaleLocalBytes(context, moviePlan);
  await verifyAmbiguousPhases(context, moviePlan);
  await verifyDiagnosticsStopCompilation(context, moviePlan);
}

async function publishedProject(context, label, planSource, hasScreens = false) {
  const cwd = await initializedProject(context, label, { planSource });
  const digest = sha256(planSource);
  pinRemoteState(cwd, { etag: `"sha256:${digest}"` });
  if (hasScreens) prepareScreenReview(cwd, digest);
  return cwd;
}

const screenSource = "<h1>Movies</h1>";

function prepareScreenReview(cwd, planDigest) {
  const sources = {
    "movies.html": screenSource,
    "board.json": JSON.stringify({
      assets: [],
      screens: [{ id: "movies", name: "Movies", source: "movies.html" }],
    }),
  };
  mkdirSync(path.join(cwd, "screens"));
  const files = {};
  for (const [name, content] of Object.entries(sources)) {
    writeFileSync(path.join(cwd, "screens", name), content);
    files[name] = sha256(Buffer.from(content));
  }
  writeFileSync(
    path.join(cwd, ".firstdraft", "screen-review.json"),
    JSON.stringify({ id: revisionId, plan_sha256: planDigest, files }),
  );
}

async function verifyHappyRootCompile(context, planSource) {
  if (process.platform === "win32") return;
  const cwd = await publishedProject(context, "compile-root-happy", planSource);
  writeFileSync(path.join(cwd, "product-notes.md"), "Design notes\n");
  const digest = sha256(planSource);
  const gapsSource = `${JSON.stringify(gapSetDocument({ headSourceSha256: digest }), null, 2)}\n`;
  const artifact = compilationArtifact(digest, {
    foundationPlanSha256: digest,
    provenanceGraphVersion: 1,
    provenanceAnalysisId: analysisId,
    additionalFiles: [
      artifactFile(".firstdraft/submitted-foundation-plan.json", planSource, "compiler:context"),
      artifactFile(".firstdraft/gaps.json", gapsSource, "compiler:context"),
    ],
  });
  const queued = compilationProjection("queued", {
    headSourceSha256: digest,
    graphVersion: 1,
    analysisRunId: analysisId,
  });
  const succeeded = compilationProjection("succeeded", {
    headSourceSha256: digest,
    artifact,
    graphVersion: 1,
    analysisRunId: analysisId,
  });
  const calls = [];
  const result = await invokeRunner(
    context.runCli,
    compileArgs,
    cwd,
    {
      fetchFunction: sequenceFetch(
        [
          jsonResponse(analysisProjection("valid", { headSourceSha256: digest })),
          jsonResponse(queued, 202, {
            Location: queued.compilation.status_path,
          }),
          jsonResponse(succeeded),
          artifactResponse(artifact),
        ],
        calls,
      ),
      compilationSleep: async () => {},
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    project: succeeded.project,
    compilation: succeeded.compilation,
    output: {
      path: realpathSync(cwd),
      file_count: 4,
      manifest_sha256: artifact.manifestSha256,
      root_adoption: {
        design_path: path.join(realpathSync(cwd), ".firstdraft", "design"),
        moved_entry_count: 2,
        git_repository_preserved: false,
        git_index_replaced: false,
      },
    },
  });
  assert.deepEqual(progressMessages(result), [
    "First Draft: Checking the approved Revision and Analysis...",
    "First Draft: Foundation Plan analysis valid.",
    "First Draft: Compiling application...",
    "First Draft: Application compiled.",
  ]);
  assert.equal(
    readFileSync(path.join(cwd, "app", "models", "movie.rb"), "utf8"),
    "class Movie < ApplicationRecord\nend\n",
  );
  assert.equal(
    readFileSync(path.join(cwd, ".firstdraft", "design", "product-notes.md"), "utf8"),
    "Design notes\n",
  );
  assert.equal(
    readFileSync(
      path.join(cwd, ".firstdraft", "design", ".firstdraft", "foundation-plan.json"),
    ).equals(planSource),
    true,
  );
  assert.deepEqual(
    readFileSync(path.join(cwd, ".firstdraft", "submitted-foundation-plan.json")),
    planSource,
  );
  assert.equal(readFileSync(path.join(cwd, ".firstdraft", "gaps.json"), "utf8"), gapsSource);
  assert.equal(existsSync(path.join(cwd, ".firstdraft", "design", ".firstdraft", "state.json")), true);
  assert.equal(existsSync(path.join(cwd, "design")), false);
  assert.equal(existsSync(path.join(cwd, ".firstdraft-root-output")), false);
  assert.equal(existsSync(path.join(cwd, ".git")), false);
  assert.deepEqual(
    calls.map(({ init }) => init?.method),
    ["GET", "POST", "GET", "GET"],
  );
}

async function verifyHappyDirectCompile(context, planSource, hasScreens) {
  const label = hasScreens ? "compile-direct-screens" : "compile-direct-plan";
  const cwd = await publishedProject(context, label, planSource, hasScreens);
  const digest = sha256(planSource);
  const revision = { id: revisionId, has_screens: hasScreens };
  const changes = hasScreens ? { screen_revision_id: revisionId } : {};
  const output = path.join(cwd, "application");
  const artifact = compilationArtifact(digest, {
    foundationPlanSha256: digest,
    provenanceGraphVersion: 1,
    provenanceAnalysisId: analysisId,
  });
  const queued = compilationProjection("queued", {
    headSourceSha256: digest,
    graphVersion: 1,
    analysisRunId: analysisId,
    changes,
  });
  const succeeded = compilationProjection("succeeded", {
    headSourceSha256: digest,
    artifact,
    graphVersion: 1,
    analysisRunId: analysisId,
    changes,
  });
  const calls = [];
  const result = await invokeRunner(
    context.runCli,
    directArgs,
    cwd,
    {
      fetchFunction: sequenceFetch(
        [
          jsonResponse(analysisProjection("valid", { headSourceSha256: digest, revision })),
          jsonResponse(queued, 202, {
            Location: queued.compilation.status_path,
          }),
          jsonResponse(succeeded),
          artifactResponse(artifact),
        ],
        calls,
      ),
      compilationSleep: async () => {},
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    project: succeeded.project,
    compilation: succeeded.compilation,
    output: {
      path: output,
      file_count: 2,
      manifest_sha256: artifact.manifestSha256,
    },
  });
  assert.deepEqual(progressMessages(result), [
    "First Draft: Checking the approved Revision and Analysis...",
    "First Draft: Foundation Plan analysis valid.",
    "First Draft: Compiling application...",
    "First Draft: Application compiled.",
  ]);
  assert.deepEqual(
    calls.map(({ input, init }) => [init?.method, String(input)]),
    [
      ["GET", `${storedApiUrl}/v1/projects/${projectId}/analysis`],
      ["POST", `${storedApiUrl}/v1/projects/${projectId}/compilations`],
      [
        "GET",
        `${storedApiUrl}/v1/projects/${projectId}/compilations/${compilationId}`,
      ],
      [
        "GET",
        `${storedApiUrl}/v1/projects/${projectId}/compilations/${compilationId}/artifact`,
      ],
    ],
  );
  assert.equal(calls[1].init.body, undefined);
  const headers = new Headers(calls[1].init.headers);
  assert.equal(headers.get("If-Match"), `"sha256:${digest}"`);
  assert.equal(headers.get("FirstDraft-Revision"), revisionId);
  assert.equal(headers.get("FirstDraft-Analysis-Run"), analysisId);
  assert.equal(headers.has("FirstDraft-Screen-Revision"), false);
  assert.match(headers.get("FirstDraft-Request-Id"), uuidV7);
  if (hasScreens) {
    assert.equal(
      readFileSync(path.join(output, ".firstdraft", "design", "screens", "movies.html"), "utf8"),
      screenSource,
    );
  }
  assert.equal(existsSync(path.join(output, ".git")), false);
  assert.equal(
    readFileSync(path.join(output, "app", "models", "movie.rb"), "utf8"),
    "class Movie < ApplicationRecord\nend\n",
  );
  if (process.platform !== "win32") {
    assert.equal(statSync(path.join(output, "ios", "bin", "ios")).mode & 0o777, 0o755);
  }
}

async function verifyDirectOutputRecheck(context, planSource) {
  const cwd = await publishedProject(context, "compile-direct-output-race", planSource);
  const output = path.join(cwd, "application");
  const marker = path.join(output, "owner.txt");
  const calls = [];
  const result = await invokeRunner(
    context.runCli,
    directArgs,
    cwd,
    {
      fetchFunction: sequenceFetch(
        [
          () => {
            mkdirSync(output);
            writeFileSync(marker, "preserve\n");
            return jsonResponse(
              analysisProjection("valid", {
                headSourceSha256: sha256(planSource),
              }),
            );
          },
        ],
        calls,
      ),
    },
  );

  assertErrorEnvelope(result, "invalid_output_path", { status: 2 });
  assert.deepEqual(
    calls.map(({ init }) => init?.method),
    ["GET"],
  );
  assert.equal(readFileSync(marker, "utf8"), "preserve\n");
}

async function verifySameGenerationDifferentHead(context, planSource) {
  const cwd = await publishedProject(context, "compile-replaced-head", planSource);
  const replacementHeadSourceSha256 = "f".repeat(64);
  const calls = [];
  const result = await invokeRunner(context.runCli, directArgs, cwd, {
    fetchFunction: sequenceFetch(
      [
        jsonResponse(
          analysisProjection("valid", {
            headSourceSha256: replacementHeadSourceSha256,
          }),
        ),
      ],
      calls,
    ),
  });

  const envelope = assertErrorEnvelope(result, "analysis_changed");
  assert.equal(
    envelope.current.analysis.head_source_sha256,
    replacementHeadSourceSha256,
  );
  assert.deepEqual(
    calls.map(({ init }) => init?.method),
    ["GET"],
  );
}

async function verifyReviewedPair(context, planSource) {
  const cwd = await initializedProject(context, "compile-unpublished", { planSource });
  const calls = [];
  for (const args of [
    ["compile"],
    ["compile", "--revision", revisionId],
    ["compile", "--analysis", analysisId],
    ["compile", "--revision", "bad", "--analysis", analysisId],
    ["compile", "--revision", revisionId, "--analysis", "bad"],
  ]) {
    const result = await invokeRunner(context.runCli, args, cwd, {
      fetchFunction: sequenceFetch([], calls),
    });
    assertErrorEnvelope(result, "invalid_arguments", { status: 2 });
  }
  const unpublished = await invokeRunner(context.runCli, directArgs, cwd, {
    fetchFunction: sequenceFetch([], calls),
  });
  assertErrorEnvelope(unpublished, "project_not_pushed");
  assert.deepEqual(calls, []);

  const published = await publishedProject(context, "compile-review-changed", planSource);
  for (const changes of [
    { identifier: staleAnalysisId },
    { revision: { id: unrelatedId, has_screens: false } },
    { revision: { id: unrelatedId, has_screens: true } },
    { revision: null },
  ]) {
    const status = analysisProjection("valid", changes);
    const reads = [];
    const result = await invokeRunner(context.runCli, directArgs, published, {
      fetchFunction: sequenceFetch([jsonResponse(status)], reads),
    });
    const error = assertErrorEnvelope(result, "analysis_changed");
    assert.deepEqual(error.current, status);
    assert.deepEqual(reads.map(({ init }) => init.method), ["GET"]);
  }
  assert.equal(existsSync(path.join(published, "application")), false);
}

async function verifyStartPreconditions(context, planSource) {
  const planCwd = await publishedProject(context, "compile-preconditions", planSource);
  const screenCwd = await publishedProject(context, "compile-screen-preconditions", planSource, true);
  const planStatus = analysisProjection("valid");
  const screenStatus = analysisProjection("valid", { revision: { id: revisionId, has_screens: true } });
  for (const [status, code] of [
    [400, "invalid_precondition"],
    [428, "precondition_required"],
    [412, "precondition_failed"],
    [412, "screen_review_changed"],
    [409, "request_id_conflict"],
  ]) {
    const board = code === "screen_review_changed";
    const cwd = board ? screenCwd : planCwd;
    const calls = [];
    const result = await invokeRunner(context.runCli, directArgs, cwd, {
      fetchFunction: sequenceFetch([
        jsonResponse(board ? screenStatus : planStatus),
        problemResponse(status, code),
      ], calls),
    });
    const error = assertErrorEnvelope(result, "compilation_start_rejected");
    assert.equal(error.status, status);
    assert.equal(error.response.code, code);
    assert.deepEqual(calls.map(({ init }) => init.method), ["GET", "POST"]);
  }
  const screen = path.join(screenCwd, "screens", "movies.html");
  writeFileSync(screen, "<h1>Unpublished changes</h1>");
  const calls = [];
  const result = await invokeRunner(context.runCli, directArgs, screenCwd, {
    fetchFunction: sequenceFetch([jsonResponse(screenStatus)], calls),
  });
  assertErrorEnvelope(result, "screen_review_failed");
  assert.deepEqual(calls.map(({ init }) => init.method), ["GET"]);
  assert.equal(readFileSync(screen, "utf8"), "<h1>Unpublished changes</h1>");
  assert.equal(existsSync(path.join(screenCwd, "application")), false);
  assert.equal(existsSync(path.join(planCwd, "application")), false);
}

async function verifyStaleLocalBytes(context, planSource) {
  const cwd = await publishedProject(context, "compile-stale-local", planSource);
  const calls = [];
  const result = await invokeRunner(context.runCli, directArgs, cwd, {
    fetchFunction: sequenceFetch(
      [
        () => {
          writeFileSync(planPath(cwd), Buffer.concat([planSource, Buffer.from(" ")]));
          return jsonResponse(analysisProjection("valid"));
        },
      ],
      calls,
    ),
  });
  assertErrorEnvelope(result, "local_plan_changed");
  assert.deepEqual(calls.map(({ init }) => init.method), ["GET"]);
  assert.deepEqual(readFileSync(planPath(cwd)), Buffer.concat([planSource, Buffer.from(" ")]));
}

async function verifyAmbiguousPhases(context, planSource) {
  const cwd = await initializedProject(context, "publish-ambiguous", { planSource });
  const calls = [];
  const decisions = path.join(cwd, ".firstdraft", "decisions.json");
  const document = { reports: [], highlights: [{ question: "Who sees the list?" }] };
  writeFileSync(decisions, JSON.stringify(document));
  const interrupted = await invokeRunner(context.runCli, ["revision", "publish", "--decisions"], cwd, {
    fetchFunction: sequenceFetch([() => {
      throw new TypeError("canary-private-network-detail");
    }], calls),
  });
  assertErrorEnvelope(interrupted, "revision_failed", {
    privateValues: ["canary-private-network-detail"],
  });
  const draft = Buffer.concat([planSource, Buffer.from(" ")]);
  writeFileSync(planPath(cwd), draft);
  writeFileSync(decisions, JSON.stringify({ reports: [], highlights: [] }));
  const replay = await invokeRunner(context.runCli, ["revision", "publish"], cwd, {
    fetchFunction: sequenceFetch([publishedRevision(planSource, { status: 200 })], calls),
  });
  assert.equal(replay.status, 0, replay.stderr);
  const receipt = JSON.parse(replay.stdout);
  const url = `${storedApiUrl}/v1/projects/${projectId}/revisions/${receipt.revision.id}`;
  assert.deepEqual(calls.map(({ input, init }) => [init.method, String(input)]), [
    ["PUT", url], ["PUT", url],
  ]);
  assert.equal(calls[0].init.body, calls[1].init.body);
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    previous_revision_id: null,
    expected_plan_sha256: null,
    plan_source: planSource.toString("utf8"),
    manifest: null,
    decisions: document,
  });
  assert.deepEqual(readFileSync(planPath(cwd)), draft);
  assert.deepEqual(JSON.parse(readFileSync(decisions)), { reports: [], highlights: [] });

  const directCwd = await publishedProject(context, "compile-ambiguous-direct", planSource);
  const directOutput = path.join(directCwd, "application");
  const directCalls = [];
  const direct = await invokeRunner(
    context.runCli,
    directArgs,
    directCwd,
    {
      fetchFunction: sequenceFetch(
        [
          jsonResponse(
            analysisProjection("valid", {
              headSourceSha256: sha256(planSource),
            }),
          ),
          () => {
            throw new TypeError("ambiguous direct Compilation");
          },
        ],
        directCalls,
      ),
    },
  );
  const directEnvelope = assertErrorEnvelope(
    direct,
    "request_outcome_unknown",
    { privateValues: ["ambiguous direct Compilation"] },
  );
  assert.equal(directEnvelope.phase, "compilation");
  assert.deepEqual(
    directCalls.map(({ init }) => init?.method),
    ["GET", "POST"],
  );
  assert.equal(existsSync(directOutput), false);

  const requestId = new Headers(directCalls[1].init.headers).get("FirstDraft-Request-Id");
  assert.match(requestId, uuidV7);
  for (const changes of [{ revision_id: null }, { analysis_run_id: staleAnalysisId }]) {
    const unverified = compilationProjection("queued", {
      headSourceSha256: sha256(planSource),
      graphVersion: 1,
      analysisRunId: analysisId,
      changes,
    });
    const calls = [];
    const result = await invokeRunner(context.runCli, directArgs, directCwd, {
      fetchFunction: sequenceFetch([
        jsonResponse(analysisProjection("valid")),
        jsonResponse(unverified, 202, { Location: unverified.compilation.status_path }),
      ], calls),
    });
    const error = assertErrorEnvelope(result, "request_outcome_unknown");
    assert.equal(error.phase, "compilation");
    assert.equal(new Headers(calls[1].init.headers).get("FirstDraft-Request-Id"), requestId);
    assert.deepEqual(calls.map(({ init }) => init.method), ["GET", "POST"]);
    assert.equal(existsSync(directOutput), false);
  }

  const retainedCwd = await publishedProject(context, "compile-direct-retained-recovery", planSource);
  const digest = sha256(planSource);
  const retained = compilationProjection("queued", {
    headSourceSha256: digest,
    graphVersion: 1,
    analysisRunId: analysisId,
  });
  const retainedCalls = [];
  const retainedFailure = await invokeRunner(
    context.runCli,
    directArgs,
    retainedCwd,
    {
      fetchFunction: sequenceFetch(
        [
          jsonResponse(
            analysisProjection("valid", { headSourceSha256: digest }),
          ),
          jsonResponse(retained, 202, {
            Location: retained.compilation.status_path,
          }),
          problemResponse(503, "status_unavailable"),
        ],
        retainedCalls,
      ),
      compilationSleep: async () => {},
    },
  );
  const retainedEnvelope = assertErrorEnvelope(
    retainedFailure,
    "compilation_status_unavailable",
  );
  assert.equal(retainedEnvelope.current.compilation.id, compilationId);
  assert.equal(retainedEnvelope.current.compilation.status, "queued");
  assert.deepEqual(
    retainedCalls.map(({ init }) => init?.method),
    ["GET", "POST", "GET"],
  );
}

async function verifyDiagnosticsStopCompilation(context, planSource) {
  const malformedSource = readFileSync(
    `${context.fixtureDirectory}/malformed.foundation-plan.txt`,
  );
  const malformedEnvelope = JSON.parse(
    readFileSync(
      `${context.fixtureDirectory}/malformed-json-diagnostics.json`,
      "utf8",
    ),
  );
  assert.equal(
    malformedEnvelope.response.source_sha256,
    sha256(malformedSource),
  );
  const rejectedCwd = await initializedProject(context, "check-invalid-json", {
    planSource: malformedSource,
  });
  const rejectedCalls = [];
  const rejected = await invokeRunner(
    context.runCli,
    ["plan", "check"],
    rejectedCwd,
    {
      fetchFunction: sequenceFetch(
        [
          jsonResponse(
            {
              ...malformedEnvelope.response,
            },
            422,
          ),
        ],
        rejectedCalls,
      ),
    },
  );
  assert.deepEqual(
    assertErrorEnvelope(rejected, "plan_check_failed"),
    malformedEnvelope,
  );
  assert.equal(rejectedCalls.length, 1);
  assert.equal(rejectedCalls[0].init.method, "POST");
  assert.equal(String(rejectedCalls[0].input), `${storedApiUrl}/v1/projects/${projectId}/foundation-plan/check`);
  assert(Buffer.from(rejectedCalls[0].init.body).equals(malformedSource));

  const publication = await invokeRunner(context.runCli, ["revision", "publish"], rejectedCwd, {
    fetchFunction: sequenceFetch([jsonResponse(malformedEnvelope.response, 422)]),
  });
  const problem = assertErrorEnvelope(publication, "revision_failed");
  assert.equal(problem.status, 422);
  assert.deepEqual(problem.response.diagnostics, malformedEnvelope.response.diagnostics);

  const cwd = await publishedProject(context, "compile-not-valid", planSource);
  for (const status of ["issues_found", "analysis_failed", "processing", "superseded"]) {
    const calls = [];
    const result = await invokeRunner(context.runCli, directArgs, cwd, {
      fetchFunction: sequenceFetch([jsonResponse(analysisProjection(status))], calls),
    });
    const error = assertErrorEnvelope(result, "plan_not_valid");
    assert.equal(error.current.analysis.status, status);
    assert.deepEqual(calls.map(({ init }) => init.method), ["GET"]);
  }
}
