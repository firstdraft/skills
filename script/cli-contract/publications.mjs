import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { projectId, revisionId, storedApiUrl } from "./config.mjs";
import { analysisProjection, jsonResponse, publishedRevision } from "./fixtures.mjs";
import {
  initializedProject,
  invokeRunner,
  planPath,
  sequenceFetch,
  sha256,
  statePath,
} from "./harness.mjs";

const decisions = { reports: [], highlights: [{ question: "Who can see the film list?" }] };
const html = "<h1>Movies</h1>";

function addOptionalFiles(cwd) {
  mkdirSync(path.join(cwd, "screens"));
  writeFileSync(path.join(cwd, "screens", "board.json"), JSON.stringify({
    assets: [],
    screens: [{ id: "movies", name: "Movies", source: "movies.html" }],
  }));
  writeFileSync(path.join(cwd, "screens", "movies.html"), html);
  writeFileSync(path.join(cwd, ".firstdraft", "decisions.json"), JSON.stringify(decisions));
}

function projectDescriptor(project, revision = null, overrides = null) {
  return jsonResponse({
    project,
    revision,
    head_sha256: revision?.plan_sha256 ?? null,
    analysis: null,
    web_theme: {},
    overrides,
  }, 200, { "FirstDraft-Screen-Source-Files": "1" });
}

async function run(context, cwd, args, responses, calls) {
  const result = await invokeRunner(context.runCli, args, cwd, {
    fetchFunction: sequenceFetch(responses, calls),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout);
}

export async function verifyPublications(context, planSource) {
  await verifyPrivateCheck(context, planSource);
  await verifyIndependentFlags(context, planSource);
  await verifyHostedInterview(context, false);
  await verifyHostedInterview(context, true);
}

async function verifyPrivateCheck(context, planSource) {
  const cwd = await initializedProject(context, "private-check", { planSource });
  addOptionalFiles(cwd);
  const state = readFileSync(statePath(cwd));
  const calls = [];
  const { status, diagnostics, gap_set, gap_set_sha256 } = analysisProjection("issues_found").analysis;
  const check = { source_sha256: sha256(planSource), status, diagnostics, gap_set, gap_set_sha256 };
  const response = { project: { id: projectId }, check };
  const result = await run(context, cwd, ["plan", "check"], [jsonResponse(response)], calls);
  assert.deepEqual(result, response);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(String(calls[0].input), `${storedApiUrl}/v1/projects/${projectId}/foundation-plan/check`);
  assert.deepEqual(Buffer.from(calls[0].init.body), planSource);
  assert.deepEqual(readFileSync(statePath(cwd)), state);
  assert.equal(existsSync(path.join(cwd, ".firstdraft", "screen-review.json")), false);
}

async function verifyIndependentFlags(context, planSource) {
  const cwd = await initializedProject(context, "local-to-hosted", { planSource });
  addOptionalFiles(cwd);
  const project = { id: projectId, url: `${storedApiUrl}/projects/${projectId}` };
  const calls = [];
  const board = await run(context, cwd, ["revision", "publish", "--screens"], [
    jsonResponse({ project }, 201),
    projectDescriptor(project),
    publishedRevision(planSource, { hasScreens: true }),
  ], calls);
  assert.deepEqual(calls.map(({ init }) => init.method), ["PUT", "GET", "PUT"]);
  const inputs = JSON.parse(calls.at(-1).init.body);
  assert.equal(inputs.manifest.version, 4);
  assert(!Object.hasOwn(inputs, "decisions"));

  writeFileSync(path.join(cwd, "screens", "movies.html"), "<h1>Private draft</h1>");
  const publication = await run(context, cwd, [
    "revision", "publish", "--decisions", "--after", board.revision.id, "--head", board.revision.plan_sha256,
  ], [
    projectDescriptor(project, board.revision),
    publishedRevision(planSource, { hasScreens: true }),
  ], calls);
  assert.deepEqual(calls.slice(3).map(({ init }) => init.method), ["GET", "PUT"]);
  assert.notEqual(publication.revision.id, board.revision.id);
  assert.equal(publication.revision.has_screens, true);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), {
    previous_revision_id: board.revision.id,
    expected_plan_sha256: board.revision.plan_sha256,
    plan_source: planSource.toString("utf8"),
    manifest: null,
    decisions,
  });
}

async function verifyBrowserReview(context, cwd, project) {
  const state = readFileSync(statePath(cwd));
  const calls = [];
  const id = "01900000-0000-7000-8000-000000009991";
  const request = { project_id: project.id, request_id: id, confirmed: false };
  const url = project.url + "/review-sessions/" + id;
  const start = await run(context, cwd, ["project", "browser"], [jsonResponse(request, 201)], calls);
  assert.deepEqual(start, { ...request, url });

  const code = "a".repeat(64);
  const confirmed = { ...request, confirmed: true };
  const result = await run(context, cwd, [
    "project", "browser", "--confirm", start.request_id, "--browser-code", code,
  ], [jsonResponse(confirmed)], calls);
  assert.deepEqual(result, confirmed);
  const endpoint = `${storedApiUrl}/v1/projects/${project.id}/review-sessions`;
  assert.deepEqual(calls.map(({ input, init }) => [String(input), init.method, JSON.parse(init.body)]), [
    [endpoint, "POST", {}],
    [`${endpoint}/${id}/confirm`, "POST", { browser_code: code }],
  ]);
  assert.deepEqual(readFileSync(statePath(cwd)), state);
}

async function verifyHostedInterview(context, board) {
  const cwd = path.join(context.temporaryDirectory, board ? "hosted-board" : "reserved-plan");
  mkdirSync(cwd);
  const calls = [];
  const { project } = await run(context, cwd, ["project", "start"], [(input) => {
    const id = new URL(input).pathname.split("/").at(-1);
    return jsonResponse({ project: { id, url: `/projects/${id}` } }, 201);
  }], calls);
  const endpoint = `${storedApiUrl}/v1/projects/${project.id}`;
  assert.equal(project.url, `${storedApiUrl}/projects/${project.id}`);
  if (board) await verifyBrowserReview(context, cwd, project);
  assert.equal(existsSync(planPath(cwd)), false);
  const init = await invokeRunner(context.runCli, ["plan", "init", "--name", "Movies"], cwd);
  assert.equal(init.status, 0, init.stderr);
  addOptionalFiles(cwd);
  const draftPlan = readFileSync(planPath(cwd));
  const empty = await run(context, cwd, ["project", "status"], [projectDescriptor(project)], calls);
  assert.equal(empty.revision, null);

  const args = ["revision", "publish"];
  if (board) args.push("--screens", "--decisions");
  // A saved browser selection can arrive after the first read, even before a Plan-only publication.
  const overrides = board ? null : { light: { "--primary": "#123456" }, dark: {}, shared: {} };
  const responses = [
    projectDescriptor(project, null, overrides),
    (input, init) => publishedRevision(Buffer.from(JSON.parse(init.body).plan_source), {
      hasScreens: board, projectIdentifier: project.id,
    })(input),
  ];
  const receipt = await run(context, cwd, args, responses, calls);
  assert.deepEqual(receipt.project, project);
  const url = `${endpoint}/revisions/${receipt.revision.id}`;
  assert.deepEqual(calls.map(({ input, init }) => [init.method, String(input)]), [
    ["PUT", endpoint], ["GET", endpoint], ["GET", endpoint], ["PUT", url],
  ]);
  const { body, headers } = calls.at(-1).init;
  assert.equal(new Headers(headers).get("FirstDraft-Require-Project"), "true");
  assert.equal(new Headers(headers).get("Content-Type"), "application/vnd.firstdraft.revision+json");
  const request = JSON.parse(body);
  assert.equal(request.previous_revision_id, null);
  assert.equal(request.expected_plan_sha256, null);
  const plan = readFileSync(planPath(cwd));
  const expected = JSON.parse(draftPlan);
  if (overrides) expected.application.appearance = { web_theme: { overrides } };
  else assert.deepEqual(plan, draftPlan);
  assert.deepEqual(JSON.parse(plan), expected);
  assert.equal(request.plan_source, plan.toString("utf8"));
  assert.equal(sha256(plan), receipt.revision.plan_sha256);
  assert.equal(receipt.revision.has_screens, board);
  if (board) {
    assert.equal(request.manifest.version, 4);
    assert.deepEqual(request.decisions, decisions);
  } else {
    assert.equal(request.manifest, null);
    assert(!Object.hasOwn(request, "decisions"));
  }

  const base = readFileSync(statePath(cwd));
  const newer = { ...receipt.revision, id: revisionId };
  const status = await run(context, cwd, ["project", "status"], [projectDescriptor(project, newer)], calls);
  assert.deepEqual(status.revision, newer);
  assert.deepEqual(readFileSync(statePath(cwd)), base);
  const draft = Buffer.concat([plan, Buffer.from(" ")]);
  writeFileSync(planPath(cwd), draft);
  const output = `${cwd}-recovered`;
  const source = {
    project: { id: project.id },
    revision: receipt.revision,
    plan_source: request.plan_source,
    manifest: request.manifest,
    decisions: request.decisions ?? null,
  };
  const recovered = await run(context, cwd, [
    "revision", "fetch", "--revision", receipt.revision.id, "--output", output,
  ], [jsonResponse(source)], calls);
  assert.equal(calls.at(-1).init.method, "GET");
  assert.equal(String(calls.at(-1).input), `${url}/source`);
  assert.deepEqual(recovered.revision, receipt.revision);
  assert.deepEqual(readFileSync(planPath(cwd)), draft);
  assert.deepEqual(readFileSync(planPath(output)), plan);
  const reports = path.join(output, ".firstdraft", "decisions.json");
  assert.equal(existsSync(reports), board);
  assert.equal(existsSync(path.join(output, "screens", "board.json")), board);
  if (board) {
    assert.deepEqual(JSON.parse(readFileSync(reports)), decisions);
    assert.equal(readFileSync(path.join(output, "screens", "movies.html"), "utf8"), html);
  }
}
