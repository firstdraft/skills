import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import Ajv2020 from "ajv/dist/2020.js";

import {
  apiToken,
  compilationTarget,
  compileArgs,
  configuredApiUrl,
  foundationPlanFormat,
  storedApiUrl,
} from "./config.mjs";
import { publishedRevision } from "./fixtures.mjs";
import {
  assertErrorEnvelope,
  assertPrivateValuesAbsent,
  initializedProject,
  invokeRunner,
  pinRemoteState,
  planPath,
  sequenceFetch,
  statePath,
} from "./harness.mjs";

const planSchema = JSON.parse(
  readFileSync(
    new URL("../../skills/create-full-stack-app/references/foundation-plan-0.25.schema.json", import.meta.url),
    "utf8",
  ),
);
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const validatePlan = ajv.compile(planSchema);

export async function verifyLocalCommands(context) {
  await verifyLocalFailureBoundaries(context);
  await verifyStagingCredentials(context);
  await verifySavedLoginOrigins(context);

  const rootHelp = await invokeRunner(
    context.runCli,
    ["--help"],
    context.temporaryDirectory,
  );
  assert.equal(rootHelp.status, 0);
  assert.match(rootHelp.stdout, /compilation\s+Inspect, download, and cancel Compilations/);
  for (const command of ["project", "revision", "compile"]) {
    assert.match(rootHelp.stdout, new RegExp(`^  ${command}\\s`, "m"));
  }
  const publicationHelp = await invokeRunner(
    context.runCli,
    ["revision", "publish", "--help"],
    context.temporaryDirectory,
  );
  assert.equal(publicationHelp.status, 0);
  assert.match(publicationHelp.stdout, /revision publish \[--screens\] \[--decisions\]/);
  assert.match(publicationHelp.stdout, /--after <revision\|none> --head <sha256\|none>/);
  assert.match(rootHelp.stdout, /generate\s+Generate local values/);
  assert.match(rootHelp.stdout, /login\s+Log in to First Draft and save a token/);
  assert.match(rootHelp.stdout, /logout\s+Revoke and remove the saved token/);
  assert.match(rootHelp.stdout, /note\s+Send a note about a problem with First Draft/);
  assert.match(rootHelp.stdout, /plan\s+Work with Foundation Plans/);
  assert.match(rootHelp.stdout, /start\s+Check versions, login, and reports before other work/);

  const planHelp = await invokeRunner(
    context.runCli,
    ["plan", "--help"],
    context.temporaryDirectory,
  );
  assert.equal(planHelp.status, 0);
  for (const command of ["init", "fetch", "migrate", "check"]) {
    assert.match(planHelp.stdout, new RegExp(`^  ${command}\\s`, "m"));
  }
  assert.doesNotMatch(planHelp.stdout, /^  (?:subject-id|publish|push|status|setup|compile)\s/m);

  const compilationHelp = await invokeRunner(
    context.runCli,
    ["compilation", "--help"],
    context.temporaryDirectory,
  );
  assert.equal(compilationHelp.status, 0);
  assert.match(compilationHelp.stdout, /^  status\s/m);
  assert.match(compilationHelp.stdout, /^  download\s/m);
  assert.match(compilationHelp.stdout, /^  cancel\s/m);

  const compileHelp = await invokeRunner(
    context.runCli,
    ["compile", "--help"],
    context.temporaryDirectory,
  );
  assert.equal(compileHelp.status, 0);
  assert.match(compileHelp.stdout, /project\.revision\.id and analysis\.id/);
  assert.match(compileHelp.stdout, /checks the local Plan and any selected Screens/);
  assert.match(
    compileHelp.stdout,
    /firstdraft compile --revision <uuid> --analysis <uuid> \[--output <absent-directory\|\.>\]/,
  );
  assert.match(
    compileHelp.stdout,
    /--output <absent-directory\|\.>\s+Materialize here \(default: \.\)/,
  );

  const uuids = await invokeRunner(
    context.runCli,
    ["generate", "uuid", "--count", "2"],
    context.temporaryDirectory,
  );
  assert.equal(uuids.status, 0);
  assert.equal(uuids.stderr, "");
  assert.match(
    uuids.stdout,
    /^(?:[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\n){2}$/,
  );
  const generatedUuids = uuids.stdout.trimEnd().split("\n");
  assert.equal(new Set(generatedUuids).size, generatedUuids.length);

  const key = await invokeRunner(
    context.runCli,
    ["generate", "application-key", "--name", "Café Planner"],
    context.temporaryDirectory,
  );
  assert.deepEqual(key, { status: 0, stdout: "cafe_planner\n", stderr: "" });

  const nameOnly = await initializedProject(context, "local-name-only", {
    arguments_: ["--name", "Movie Catalog"],
  });
  assertPlanIdentity(nameOnly, "movie_catalog", "Movie Catalog");

  const keyOnly = await initializedProject(context, "local-key-only", {
    arguments_: ["--application-key", "movie___catalog___"],
  });
  assertPlanIdentity(keyOnly, "movie___catalog___", "Movie Catalog");

  const removedSubjectId = await invokeRunner(
    context.runCli,
    ["plan", "subject-id"],
    context.temporaryDirectory,
  );
  assert.equal(removedSubjectId.status, 2);
  assert.equal(removedSubjectId.stdout, "");
  assert.match(removedSubjectId.stderr, /^Unknown command\./);

  const removedPublish = await invokeRunner(
    context.runCli,
    ["plan", "publish"],
    context.temporaryDirectory,
  );
  assert.equal(removedPublish.status, 2);
  assert.equal(removedPublish.stdout, "");
  assert.match(removedPublish.stderr, /^Unknown command\./);

  const existingOutput = path.join(
    context.temporaryDirectory,
    "existing-direct-output",
  );
  mkdirSync(existingOutput);
  const protectedOutput = await invokeRunner(
    context.runCli,
    [...compileArgs, "--output", existingOutput],
    context.temporaryDirectory,
  );
  assertErrorEnvelope(protectedOutput, "invalid_output_path", { status: 2 });
}

async function verifyStagingCredentials(context) {
  const cwd = await initializedProject(context, "staging-credentials");
  const apiUrl = "https://staging.firstdraft.com";
  const stagingApiToken = "canary-private-staging-token";
  const missing = await invokeRunner(
    context.runCli,
    ["--staging", "revision", "publish"],
    cwd,
    {
      apiUrl,
      stagingApiToken: "",
      fetchFunction: async () => assert.fail("production credentials must not reach staging"),
    },
  );
  assertErrorEnvelope(missing, "authentication_required", {
    privateValues: [apiToken, stagingApiToken],
  });

  const calls = [];
  const result = await invokeRunner(
    context.runCli,
    ["--staging", "revision", "publish"],
    cwd,
    {
      apiUrl,
      stagingApiToken,
      fetchFunction: sequenceFetch([publishedRevision(readFileSync(planPath(cwd)))], calls),
    },
  );
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert(!result.stdout.includes(stagingApiToken));
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].input).origin, apiUrl);
  assert.equal(new Headers(calls[0].init.headers).get("authorization"), `Bearer ${stagingApiToken}`);
  assert.equal(JSON.parse(readFileSync(statePath(cwd), "utf8")).api_url, apiUrl);
}

// The Skill tells users to run `firstdraft login` for the environment they
// work in, so a saved login must authenticate only its exact origin.
async function verifySavedLoginOrigins(context) {
  const cwd = await initializedProject(context, "saved-login");
  const configHome = path.join(context.temporaryDirectory, "saved-login-config");
  const productionOrigin = "https://firstdraft.com";
  const stagingOrigin = "https://staging.firstdraft.com";
  const productionToken = "canary-private-saved-production-token";
  const stagingToken = "canary-private-saved-staging-token";
  const saveLogins = (origins) => {
    mkdirSync(path.join(configHome, "firstdraft"), { recursive: true });
    writeFileSync(
      path.join(configHome, "firstdraft", "credentials.json"),
      JSON.stringify({ format: "firstdraft.cli-credentials/1", origins }),
    );
  };
  const savedLogin = (token) => ({
    access_token: token,
    token_type: "Bearer",
    created_at: "2026-10-01T00:00:00.000Z",
  });
  const publish = (fetchFunction) =>
    invokeRunner(context.runCli, ["--staging", "revision", "publish"], cwd, {
      apiUrl: stagingOrigin,
      apiToken: "",
      stagingApiToken: "",
      env: { XDG_CONFIG_HOME: configHome },
      fetchFunction,
    });

  saveLogins({ [productionOrigin]: savedLogin(productionToken) });
  const missing = await publish(async () =>
    assert.fail("a production login must not reach staging"),
  );
  assertErrorEnvelope(missing, "authentication_required", {
    privateValues: [productionToken],
  });

  saveLogins({
    [productionOrigin]: savedLogin(productionToken),
    [stagingOrigin]: savedLogin(stagingToken),
  });
  const calls = [];
  const result = await publish(
    sequenceFetch([publishedRevision(readFileSync(planPath(cwd)))], calls),
  );
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assertPrivateValuesAbsent(result, [productionToken, stagingToken]);
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].input).origin, stagingOrigin);
  assert.equal(new Headers(calls[0].init.headers).get("authorization"), `Bearer ${stagingToken}`);
}

async function verifyLocalFailureBoundaries(context) {
  const invalid = await invokeRunner(
    context.runCli,
    ["plan", "init", "--canary-private-argument"],
    context.temporaryDirectory,
  );
  assertErrorEnvelope(invalid, "invalid_arguments", {
    status: 2,
    privateValues: ["canary-private-argument"],
  });

  const incomplete = path.join(context.temporaryDirectory, "incomplete-init");
  const incompleteState = path.join(incomplete, ".firstdraft");
  const incompletePlan = path.join(incompleteState, "foundation-plan.json");
  mkdirSync(incompleteState, { recursive: true });
  writeFileSync(incompletePlan, "canary-private-plan-bytes");
  const initialization = await invokeRunner(
    context.runCli,
    ["plan", "init", "--name", "Movie Catalog"],
    incomplete,
  );
  assertErrorEnvelope(initialization, "local_initialization_failed", {
    privateValues: [incomplete, "canary-private-plan-bytes"],
  });
  assert.equal(readFileSync(incompletePlan, "utf8"), "canary-private-plan-bytes");

  const uninitialized = path.join(context.temporaryDirectory, "uninitialized");
  mkdirSync(uninitialized);
  const unreadable = await invokeRunner(
    context.runCli,
    ["revision", "publish"],
    uninitialized,
  );
  assertErrorEnvelope(unreadable, "revision_failed", {
    privateValues: [uninitialized],
  });

  const pinned = await initializedProject(context, "pinned-origin");
  pinRemoteState(pinned, { apiUrl: storedApiUrl });
  let requests = 0;
  const invalidConfiguration = await invokeRunner(
    context.runCli,
    ["revision", "publish"],
    pinned,
    {
      apiUrl: configuredApiUrl,
      fetchFunction: async () => {
        requests += 1;
        throw new Error("network must remain inaccessible");
      },
    },
  );
  assertErrorEnvelope(invalidConfiguration, "invalid_configuration", {
    status: 2,
    privateValues: [pinned, configuredApiUrl],
  });
  assert.equal(requests, 0);

  const unauthenticated = await initializedProject(
    context,
    "missing-authentication",
  );
  const authentication = await invokeRunner(
    context.runCli,
    ["revision", "publish"],
    unauthenticated,
    { apiToken: "", fetchFunction: async () => assert.fail("unexpected request") },
  );
  assertErrorEnvelope(authentication, "authentication_required");
}

function assertPlanIdentity(directory, key, name) {
  const plan = JSON.parse(
    readFileSync(
      path.join(directory, ".firstdraft", "foundation-plan.json"),
      "utf8",
    ),
  );
  assert.equal(plan.format, foundationPlanFormat);
  assert.deepEqual(plan.target, compilationTarget);
  assert(validatePlan(plan), ajv.errorsText(validatePlan.errors));
  assert.deepEqual(
    { key: plan.application.key, name: plan.application.name },
    { key, name },
  );
}
