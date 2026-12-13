import { readFileSync } from "node:fs";

import {
  analysisId,
  analyzerRelease,
  artifactMediaType,
  compilationAnalysisId,
  compilationId,
  compilationTarget,
  compilerRelease,
  foundationPlanFormat,
  projectId,
  revisionId,
} from "./config.mjs";
import { sha256 } from "./harness.mjs";

// The Plan the journeys publish. An analysis binds to its exact bytes, so the default digest follows the fixture.
const moviePlanSha256 = sha256(
  readFileSync(
    new URL("../../evals/create-full-stack-app/fixtures/application-intent.foundation-plan.json", import.meta.url),
  ),
);

const startedAt = "2026-08-04T12:00:01.000000Z";
const completedAt = "2026-08-04T12:00:02.000000Z";

export function publishedRevision(
  planSource,
  { hasScreens = false, status = 201, projectIdentifier = projectId } = {},
) {
  const digest = sha256(planSource);
  return (input) => {
    const url = new URL(input);
    const id = url.pathname.split("/").at(-1);
    return jsonResponse({
      project: { id: projectIdentifier, url: `${url.origin}/projects/${projectIdentifier}` },
      revision: { id, plan_sha256: digest, has_screens: hasScreens },
      foundation_plan: { source_sha256: digest },
    }, status, {
      ETag: `"sha256:${digest}"`,
      "Content-Encoding": "identity",
    });
  };
}

export function analysisProjection(
  status,
  {
    graphVersion = 1,
    identifier = analysisId,
    revision = { id: revisionId, has_screens: false },
    headSourceSha256 = moviePlanSha256,
    gaps = [],
  } = {},
) {
  const terminal = status !== "processing";
  const gapSet =
    status === "valid"
      ? gapSetDocument({ graphVersion, headSourceSha256, gaps })
      : null;
  return {
    project: { id: projectId, graph_version: graphVersion, revision },
    analysis: {
      id: identifier,
      graph_version: graphVersion,
      head_source_sha256: headSourceSha256,
      analyzer_release: analyzerRelease,
      compiler_release: compilerRelease,
      target: compilationTarget,
      status,
      diagnostics:
        status === "issues_found"
          ? [
              {
                code: "foundation_plan.reference.missing",
                severity: "error",
                message: "Resolve the referenced subject.",
                location: { source_pointer: "/application/entities/0" },
                subject: null,
                related_locations: [],
                suggestions: [],
              },
            ]
          : [],
      gap_set: gapSet,
      gap_set_sha256: gapSet
        ? sha256(Buffer.from(`${JSON.stringify(gapSet, null, 2)}\n`))
        : null,
      started_at: terminal ? startedAt : null,
      completed_at: terminal ? completedAt : null,
    },
  };
}

export function gapSetDocument({
  graphVersion = 1,
  headSourceSha256,
  gaps = [],
} = {}) {
  return {
    format: "firstdraft.foundation-gaps/2",
    source: { sha256: headSourceSha256 },
    project: { id: projectId, graph_version: graphVersion },
    analysis: { release: analyzerRelease },
    compiler_release: compilerRelease,
    target: compilationTarget,
    gaps,
  };
}

export function compilationProjection(
  status,
  {
    headSourceSha256,
    artifact = null,
    changes = {},
    projectIdentifier = projectId,
    graphVersion = 7,
    analysisRunId = compilationAnalysisId,
  } = {},
) {
  const retainedHead = headSourceSha256 ?? "1".repeat(64);
  const terminal = ["succeeded", "failed", "cancelled"].includes(status);
  const statusPath =
    `/v1/projects/${projectIdentifier}/compilations/${compilationId}`;
  return {
    project: { id: projectIdentifier, graph_version: graphVersion },
    compilation: {
      id: compilationId,
      revision_id: revisionId,
      analysis_run_id: analysisRunId,
      graph_version: graphVersion,
      head_source_sha256: retainedHead,
      status,
      compiler_release: compilerRelease,
      target: compilationTarget,
      status_path: statusPath,
      cancel_path: `${statusPath}/cancel`,
      artifact:
        status === "succeeded" && artifact
          ? {
              path: `${statusPath}/artifact`,
              sha256: artifact.sha256,
              media_type: artifactMediaType,
              byte_size: artifact.source.byteLength,
            }
          : null,
      failure:
        status === "failed"
          ? {
              phase: "render",
              code: "render_failed",
              message: "Rendering failed.",
            }
          : null,
      created_at: "2026-08-04T12:00:00.000000Z",
      started_at: status === "queued" ? null : startedAt,
      completed_at: terminal ? completedAt : null,
      ...changes,
    },
  };
}

export function compilationArtifact(
  headSourceSha256,
  {
    foundationPlanSha256 = "7".repeat(64),
    filePath = "app/models/movie.rb",
    fileMode = 0o644,
    fileDigest,
    manifestDigest,
    provenanceProjectId = projectId,
    provenanceCompilationId = compilationId,
    provenanceGraphVersion = 7,
    provenanceHeadSourceSha256 = headSourceSha256,
    provenanceAnalysisId = compilationAnalysisId,
    provenanceCompilerRelease = compilerRelease,
    provenanceTarget = compilationTarget,
    additionalFiles = [],
  } = {},
) {
  const modelFile = artifactFile(
    filePath,
    "class Movie < ApplicationRecord\nend\n",
    "renderer:model",
    fileMode,
  );
  if (fileDigest !== undefined) modelFile.sha256 = fileDigest;
  const files = [
    modelFile,
    artifactFile("ios/bin/ios", "#!/bin/sh\nexit 0\n", "core:ios", 0o755),
    ...additionalFiles,
  ].sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const metadata = {
    files: files.map(
      ({ path, sha256, mode, owner, source_subject_uuids }) => ({
        path,
        sha256,
        mode,
        owner,
        source_subject_uuids,
      }),
    ),
  };
  const body = {
    format: "firstdraft.compilation-artifact/1",
    provenance: {
      compilation_id: provenanceCompilationId,
      project_id: provenanceProjectId,
      graph_version: provenanceGraphVersion,
      head_source_sha256: provenanceHeadSourceSha256,
      foundation_plan: {
        format: foundationPlanFormat,
        sha256: foundationPlanSha256,
      },
      analysis: {
        id: provenanceAnalysisId,
        release: analyzerRelease,
      },
      compiler_release: provenanceCompilerRelease,
      target: provenanceTarget,
      core: {
        repository: "firstdraft/foundation-rails-core",
        revision: "5".repeat(40),
        sha256: "6".repeat(64),
      },
    },
    manifest_sha256:
      manifestDigest ?? sha256(Buffer.from(JSON.stringify(metadata))),
    files,
  };
  const source = Buffer.from(JSON.stringify(body));
  return {
    source,
    sha256: sha256(source),
    manifestSha256: body.manifest_sha256,
  };
}

export function artifactResponse(artifact, changes = {}) {
  return new Response(artifact.source, {
    status: 200,
    headers: {
      "Content-Type": artifactMediaType,
      "Content-Length": String(artifact.source.byteLength),
      "Cache-Control": "no-store, no-transform",
      ETag: `"sha256:${artifact.sha256}"`,
      ...changes,
    },
  });
}

export function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export function problemResponse(
  status,
  code,
  detail = "Try again later.",
  changes = {},
) {
  return new Response(
    JSON.stringify({
      type: "about:blank",
      title: "Request failed",
      status,
      code,
      detail,
      ...changes,
    }),
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

export function artifactFile(path, contents, owner, mode = 0o644) {
  const source = Buffer.from(contents);
  return {
    path,
    sha256: sha256(source),
    mode,
    owner,
    source_subject_uuids: [],
    contents_base64: source.toString("base64"),
  };
}
