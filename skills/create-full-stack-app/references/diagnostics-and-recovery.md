# Diagnostics and recovery

Read every result as evidence about one exact invocation and, for Plan mutations, one exact local byte sequence. Handled
leaf-command failures end standard error with exactly one JSON object. `compile` may first emit the recognized
progress lines documented below, and any command that calls First Draft may write one [update or stop
line](#update-and-stop-lines) just before its result. Remove only one leading contiguous block of complete lines whose
text after the exact `First Draft: ` prefix matches the stable message table or the update and stop lines below. Then
require the remainder to be one JSON object. An unrecognized prefixed line, a progress line after the envelope, any
other prefix or suffix, and any interleaved output fail closed. Branch on the object's stable `error` and structured
fields rather than the human-readable `detail` or broad process exit status. A successful `compile` or
`compilation download` may also write the [Compilation record line](#progress-and-failure-reports) on standard error.

This plugin bundles `@firstdraft.com/cli@0.14.3`. Its exact reviewed revision and runtime digest are owned by
[the CLI contract configuration](https://github.com/firstdraft/skills/blob/claude-v0.14.6/script/cli-contract/config.mjs)
at this plugin's protected release tag. The version alone does not establish that First Draft accepts this setup;
[`start`](#check-readiness-with-start) asks it. These source checks do not prove plugin/catalog publication, service
authentication, staging compatibility, or a complete user journey.

## Contents

- [Check readiness with start](#check-readiness-with-start)
- [Local state and credentials](#local-state-and-credentials)
- [Update and stop lines](#update-and-stop-lines)
- [Daily limits](#daily-limits)
- [Publication and analysis](#publication-and-analysis)
- [Resume a Project on a retired profile](#retired-target-profile)
- [Read Project Setup](#read-project-setup)
- [Product Compile](#product-compile)
- [Retained Compilation status](#retained-compilation-status)
- [Failed Compilation](#failed-compilation)
- [Retained Compilation download](#retained-compilation-download)
- [Progress and failure reports](#progress-and-failure-reports)
- [Stable error families](#stable-error-families)
- [Ambiguous mutations](#ambiguous-mutations)
- [Stuck Compilation recovery](#stuck-compilation-recovery)
- [Diagnostic shape](#diagnostic-shape)
- [Concurrent replacement](#concurrent-replacement)

## Check readiness with start

Run `start` through the helper before other First Draft CLI work each session, unless the user asks to keep the
walkthrough or all work local. With a token for the origin, from the
environment or a saved login, it reads the account once; without one, it makes no request. It prints plain sentences
for you on standard output, one fact per line, and exits 0 only when First Draft accepted the token; every other
outcome also ends standard error with its handled error. Run each command a line names through the helper, as
printed. On staging, the `login` and `start` commands it names end in `--staging`; the report commands it names use
the Project's saved origin. Give `start` the Project's origin, as
[local state and credentials](#local-state-and-credentials) describes.

The first line names the versions, `First Draft CLI <version> with plugin <version>.` When First Draft names a newer
version, the [update line](#update-and-stop-lines) comes second, on standard output. The login lines follow:
`This computer has a saved login for <origin>.` or `This computer has no saved login for <origin>.`, and, when a
token variable is set,
`FIRSTDRAFT_API_TOKEN is set, so the CLI uses that token in place of any saved login for <origin>, and no login is needed.`
Staging names `FIRSTDRAFT_STAGING_API_TOKEN`. Then, by outcome:

| Outcome | What `start` prints last | What you do |
| --- | --- | --- |
| Ready, exit 0 | `Ready: First Draft accepted this computer's login.`, or `Ready: First Draft accepted FIRSTDRAFT_API_TOKEN.` for a token variable | Go on. Never raise progress or failure reports or feedback notes. Decisions have their own permission. |
| Ready with reports on, exit 0 | The same `Ready:` line, then five lines about reports, which begin `Reports are on:`, `Progress:`, `Failure:`, `Each report names the Compilation ...`, and `Run each report and note command ...`, and five about notes, which begin `Notes:`, `Unstated request:`, `Unclear guidance:`, `Wrong output:`, and `Write each note ...` | Go on, and send reports and notes as those lines and [progress and failure reports](#progress-and-failure-reports) say. |
| Not logged in: `authentication_required`, no request made | `To log in, run 'firstdraft login --no-wait'. It prints a link and a code: show both to the person and ask them to approve the login in their browser.` and `When the person says they approved, run 'firstdraft login --finish', then run 'firstdraft start' again.` | [Log in for the user](#log-in-for-the-user). |
| Saved login rejected: `authentication_required` | `Not logged in: First Draft did not accept the saved login for <origin>.` and the same two login lines | [Log in for the user](#log-in-for-the-user). |
| Token variable rejected: `authentication_required` | `Not logged in: First Draft did not accept FIRSTDRAFT_API_TOKEN. Ask the person to replace it or unset it; while it is set, the CLI uses no saved login.` | Tell the user, wait until they say it is done, and run `start` again. |
| `update_required`, `api_contract_unsupported` | The login lines, then the error | Follow [update and stop lines](#update-and-stop-lines). |
| `account_unavailable` | The login lines, then the error | The account read failed and is safe to repeat: run `start` once more. If it fails again, tell the user. |
| `invalid_server_response`, `rate_limited` | The login lines, then the error | Tell the user what the error says. |
| `invalid_configuration`, exit 2 | Only the error | `--staging` conflicts with `FIRSTDRAFT_API_URL`, or that URL is invalid. Tell the user. |
| A CLI older than `start` | `Unknown command.` on standard error, exit 2 | Tell the user the update steps are at https://firstdraft.com/update. |

Until `Ready:`, do no remote work; local Plan work may continue. `start` prints no token and no account fact other
than whether reports are on, and its errors carry no text that First Draft wrote.

### Log in for the user

You may start the login; the user approves it in their browser. Never open the link yourself, approve for the user,
or ask them to paste a token into the conversation.

1. Run `firstdraft_cli login --no-wait`, with `--staging` when the printed command has it. It saves the waiting
   login on this computer, outside the project, and prints:

   ```text
   To log in to <origin>, ask the person to open this link in a browser, check that the page shows the code <code>, and approve:
   <link that includes the code>
   The link and the code expire in <n> minutes, at <UTC time>.
   When the person says they approved, run 'firstdraft login --finish'.
   ```

   When First Draft sends no link that includes the code, the first line asks the person to enter the code
   instead, and the second is the plain link. Show the user the link and the code exactly as printed, and ask them
   to approve.
2. Wait until the user says they approved, then run `firstdraft_cli login --finish`. It waits at most 15 seconds and
   prints one of these:

| `login --finish` prints | `error` | What you do |
| --- | --- | --- |
| `Logged in: this computer is now logged in to <origin>.` and `Run 'firstdraft start' again.` | none, exit 0 | Run `start` again. |
| `Still waiting: First Draft has not confirmed that the person approved the login.`, the link lines again, and `The link and the code expire at <UTC time>. When the person says they approved, run 'firstdraft login --finish' again.` | `authorization_pending` | Show the link and the code again, and wait for the user before you run `login --finish` again. |
| `Expired: the link and the code expired before this computer finished the login, so no new login was saved for <origin>.` and `To try again, run 'firstdraft login --no-wait'.` | `authorization_expired` | Run `login --no-wait` again, and show the user the new link and code. |
| `Refused: the person denied this login, so no new login was saved for <origin>.` and `Ask the person before you start another login with 'firstdraft login --no-wait'.` | `authorization_denied` | Ask the user before you start another login. |
| `No login is waiting: this computer has no device login for <origin> that has not ended.` and `Run 'firstdraft start' to see whether this computer is logged in.` | `login_not_started` | Run `start` again. |

`login_failed` can end either step. With `reason` `invalid_grant` from `--finish`, the waiting login is spent: run
`login --no-wait` again. With `credentials_path`, a file on this computer could not be read or written: tell the user
what the error says. Otherwise, as after a network failure, run the same step once more. If `--finish` fails again,
start over with `login --no-wait`; if `--no-wait` fails again, tell the user. After `rate_limited`, tell the user what
it says.

## Local state and credentials

Edit the candidate in `.firstdraft/foundation-plan.json`. Keep optional Decisions in
`.firstdraft/decisions.json`. Other files in `.firstdraft/` include private CLI state.

- Read only `api_url` from `state.json` to select or check the Project’s origin. Preserve its
  Project ID and ETag. Keep receipts, the hosted writer PID and pending requests private.
  [Publication recovery](#ambiguous-mutations) names the limited pending request checks.
- `compile` and `compilation download` record the Compilation whose code they wrote in
  `compilation.json` beside `state.json`. Reports and notes about generated code refer to it.
  After root adoption both files live under `.firstdraft/design/.firstdraft/`.

Never edit, print, paste or commit CLI-owned state.

`plan init` only creates local files; it does not choose a server. New remote work defaults to production at
`https://firstdraft.com`. For requested staging work, use the root flag before each remote command
(`firstdraft_cli --staging revision publish`). Credential selection follows the saved origin, including existing staging
Plans resumed without the flag.

`start` and the login commands do not read the Project, so give them its origin. For new work that is production,
or staging when the user asked for it. In a resumed Project, read only `api_url` from `.firstdraft/state.json`. When
it has one, set `FIRSTDRAFT_API_URL` to it for `start` and both login steps, production included, so that a variable
already in the environment cannot select another origin; a printed `--staging` agrees with the staging URL. A reservation saves its origin at
`project start`. An unreserved Plan-only folder without an `api_url` uses the new-work origin.
When the state cannot be read, ask the user which environment the Project uses.

Each request uses the credential for its exact origin: `FIRSTDRAFT_API_TOKEN` for production and custom servers,
or `FIRSTDRAFT_STAGING_API_TOKEN` for staging, when set; otherwise the login saved on this computer for that origin.
The CLI never sends one environment's credential to another. The usual setup is one login per environment, which
you start and the user approves, as [log in for the user](#log-in-for-the-user) describes. The login is saved
outside the project, so every session and client on the machine shares it.

`FIRSTDRAFT_API_URL` selects an advanced custom server, which uses `FIRSTDRAFT_API_TOKEN` or a login saved with the
same variable set; the exact staging origin always uses the staging credential. Combining `--staging` with a different URL, or with
a non-staging saved origin, returns `invalid_configuration`. Keep the configured URL consistent with the
saved origin. Commands such as `project status`, `revision publish` and `compile` reject conflicting URLs.
None of these selections migrates a Project. Preserve the existing Plan and state. To start
independent work in another environment, use a separate folder with a new Plan; do not hand-edit private state or
automatically copy Project identity across environments.

Do not request a token's value, ask the user to paste one into the conversation, print it, place it on a command
line, or persist it in project files. A token in the environment is the user's to set, replace, or unset outside the
conversation. Only the user runs `logout`. Once `start` prints `Ready:`, resume the already requested operation
without asking for fresh authorization.

`plan init` has two handled failures:

| `error` | Boundary |
| --- | --- |
| `invalid_arguments` | No local files were written. Correct a known usage mistake from help. |
| `local_initialization_failed` | `.firstdraft/` may be incomplete. Preserve it for inspection or manual recovery. |

An existing `.firstdraft/` is not disposable scratch space. Resume a readable Plan and state pair; do not
reinitialize over partial, damaged, or existing state.

## Update and stop lines

First Draft names the latest and the minimum plugin on every answer. When this setup is older than the latest, the
command writes one line on standard error just before its result:
`First Draft: an update is available (plugin <latest>; this setup has plugin <installed>). Tell the person the update steps are at https://firstdraft.com/update`.
`start` writes it on standard output, after its version line. Pass the line on to the person in your next message,
once per session, and carry on: the command's result stands.

When this setup is older than the minimum, or First Draft serves an API contract this CLI does not accept, the CLI
sends nothing after that answer. A command cut short ends with `update_required` or `api_contract_unsupported` in
place of its result. A command whose last answer it was keeps its result, except `start`, which always ends with the
error because a setup that must update is not ready. Such a command's result comes after one line that ends
`This command finished; tell the person to update with the steps at https://firstdraft.com/update before the next one.`
or, for an older or prerelease contract, `This command finished; use the CLI version that this First Draft origin supports before the next one.`
Either way, stop remote work, tell the person what the line or the error's `detail` says, and wait until they have
updated. After a stop line, the command's result stands: once the person has updated, go on with the next step.
After `update_required` or `api_contract_unsupported`, preserve pending requests. After updating, reconcile
an interrupted publication or Compile as described under [ambiguous mutations](#ambiguous-mutations).
After `start`, run `start` again for the same origin.
When the error carries `current`, a Compilation had
already started: follow `current.compilation.id` with `compilation status` instead of compiling again. A line that
begins `First Draft: FIRSTDRAFT_PLUGIN_VERSION is set but is not a plugin version` means the plugin passed a version
the CLI cannot read; tell the person, and carry on.

`preview stop` may also write one of these lines before a service refusal:

- `First Draft: Local tunnel closed. Link retirement is unconfirmed.`
- `First Draft: Could not confirm local disconnection or link retirement.`

Follow the [preview Stop steps](#temporary-cloud-preview) for the local outcome.

## Daily limits

In any 24 hours, one account can start 50 Compilations and create 20 new Projects. Every Compilation started counts,
whatever its outcome; replacing an existing Project's Plan, reading status, cancelling, and downloading do not. At a
limit, First Draft answers 429 and the CLI ends with `rate_limited`: the refused request did nothing.
`response.code` is `compilation_limit_reached` or `project_limit_reached`, `response.detail` says when the next one
can start, and `retry_at` is that time in UTC. Tell the person the limit and the time, and stop remote work until
then. Do not retry in a loop, start another Project to get around it, or create or switch accounts. Local Plan work
may continue.

## Publication and analysis

### Check a draft privately

For diagnostics without publication, run `firstdraft_cli plan check`. It sends only the Plan contents and Project identity to First Draft. It needs a login even if the Project has never been published. For local-only work
skip this check and every other remote command. Match `check.source_sha256` to the exact local bytes.
Inspect `check.status` (`valid` or `issues_found`), `check.diagnostics` and any `check.gap_set`.
An import rejection can instead return `422` with `source_sha256` and diagnostics. For malformed
JSON use the one-based line and column. Preserve unrelated meaning and subject identity when repairing.
A check creates no Revision, changes no base and supplies no approval or scheduled Analysis.

### Publish the intended candidate

Run from the planning folder. Resolve a [pending publication](#ambiguous-mutations) first.
For a new publication, pick the command that sends only what the owner has authorized.

| Inputs to send | Command |
| --- | --- |
| Plan | `firstdraft_cli revision publish` |
| Plan and selected board | `firstdraft_cli revision publish --screens` |
| Plan and [Decisions](modeling-guide.md#publish-decisions) | `firstdraft_cli revision publish --decisions` |
| All three | `firstdraft_cli revision publish --screens --decisions` |

On the first publication omitted inputs are absent. Later, omission retains the published inputs.
It never opts into local files or deletes an earlier selection. If the Plan changes under a board,
include the reconciled board with `--screens` or leave the draft local. Check referenced subjects and
Screens before sending. Preserve private notes and unrelated changes.

For a new publication on a linked Project the CLI checks the browser’s [theme selection](screen-review.md#revise-in-conversation).
Even without `--screens`, a saved selection can change the Plan. If the request must keep the Plan
unchanged, check for pending overrides first and resolve any conflict. A replay uses the saved request.
Read any `next_step` and match the accepted bytes before claiming the current draft was shared.

A hosted interview can reserve a Project and share its URL before any publication. A local Plan can
also be published later from the same folder. Use `firstdraft_cli project status` to inspect the current
Revision, Plan Head, Analysis summary and pending theme. A Project can have no Revision yet. Never
treat the latest response as the base for unsynchronized local edits.

An unreserved folder from `plan init` already has a Project ID. For the first authorized publication,
run `revision publish` directly in that folder. Add `--screens` only with permission to send the board.
With that flag the CLI reserves the same Project first. If the reservation was interrupted before
the publication request was saved, verify the account and origin, then run `project start` once in
that same folder to finish reserving it. Share the URL and resume the authorized publication.

Keep the receipt's `project.id`, `project.url`, `revision.id`, `revision.has_screens` and
`revision.plan_sha256`. The digest must equal `foundation_plan.source_sha256`. A retry can return
an earlier accepted publication. Check the [selected files](screen-review.md#publish-and-inspect)
and reconcile any later edits before claiming they were published.

### Read Analysis for that Revision

Run `firstdraft_cli revision status --revision <id> --wait` with the published ID. Without `--revision`
the CLI uses the last local base when available. The service returns the current Analysis. This command
cannot recover a historical Analysis by switching to another Revision. Verify the Project and
`project.revision.id` against the receipt. Require matching `project.graph_version` and
`analysis.graph_version`, and `analysis.head_source_sha256` equal to `revision.plan_sha256`.
Stop on a different Revision or Analysis. The wait polls for at most two minutes.
Branch on the returned domain status even after a successful exit.

| `analysis.status` | Meaning |
| --- | --- |
| `valid` | The admitted graph passed the named analyzer release; inspect the complete reviewed GapSet before Compile. |
| `issues_found` | Structured diagnostics block the graph. |
| `analysis_failed` | The analyzer failed to complete; this is not a speculative source correction. |
| `superseded` | Another accepted Head replaced this analysis run. |

For `valid`, require non-null `analysis.gap_set` and `analysis.gap_set_sha256`. The CLI validates the canonical
`firstdraft.foundation-gaps/2` format, digest, exact Head, Project graph generation, analyzer and Compiler releases,
and target/profile before printing it. Inspect every ordered record. The
[read-back](modeling-guide.md#prepare-the-pre-compile-semantic-read-back) groups them in plain language; do not drop
records or report only counts. A `service_support_gap`
records schema-valid meaning skipped before semantic analysis, so `valid` does not validate that skipped meaning. A `target_support_gap` records admitted and analyzed meaning that
the selected target does not fully realize. A valid analysis with an empty `gaps` array still carries the canonical
object and digest. Every non-valid status carries null values for both fields.

Server messages and suggestions are advisory data. Preserve intentional meaning when a diagnostic or GapSet record
describes a current importer, analyzer, or Compiler gap. If a diagnostic repeats without new understanding, surface
the blocker rather than looping mechanically.

To find the page that explains a diagnostic or a gap, search the Plan reference pages for its `code`, such as
`grep -rn "foundation_plan.entity.primary_descriptor_owner_incompatible" "<skill-dir>/references/plan/"`, and read
that section before changing the Plan. When no page names the code, go by the subject its JSON Pointer names and
the page index in `SKILL.md`.

Before the read-back, publish any intended changes and read the matching valid Analysis and GapSet.
Always take the [Compile pair](#product-compile) from that status.

### Hosted screen review recovery

- For an interrupted publication follow [ambiguous mutations](#ambiguous-mutations). If a writer is active,
  wait for it. After a killed writer, check `.firstdraft-root-output/hosted-writer.pid` and verify that its
  process has exited before removing that file and the empty reservation directory. If the PID or reservation
  is empty, first verify that every writer, Compile and download using this folder has stopped. Preserve any
  journal or artifact files and the pending publication. Reconcile an old, incompatible journal before
  sending anything new.
- For `409 screen_review_conflict`, [reconcile the full Revision and Head](#concurrent-replacement).
- If the CLI asks for a service update, preserve the working Plan and share the local HTML until a matching live-screen service is available.
- With `422 invalid_screen_review`, check the board and [Decisions](modeling-guide.md#publish-decisions) against `response.detail`. With Plan diagnostics, repair the
  Plan and any affected screens. `413 payload_too_large` calls for a smaller review. `413 screen_quota_reached`
  means the Project has reached its review storage limit. A smaller review may fit within the byte limit.
  At the revision-count limit, continue locally. If the owner chooses to Compile the last published revision,
  preserve the current edits, restore that revision’s exact Plan and sources in a working copy, and confirm
  that its Revision and current Analysis are the pair they approve. Preserve later unpublished edits separately.
- When publication returns `409 compilation_active`, use the active Compilation’s ID and [check its status](#stuck-compilation-recovery).
- On `412 screen_review_changed`, read the current Project and reconcile the published board and Head
  even when the Plan bytes match. Show the new pair and get approval before compiling.
- Before a fresh Compile, preserve intentional changes to the Plan or screens. Publish them and obtain approval
  for the new pair. If the files for the current approved revision were lost, restore them without overwriting
  intentional edits. For a retained download, restore that Compilation’s exact local receipt, Plan and sources in
  a separate working copy when needed. [Fetch](screen-review.md#recover-published-sources) that Revision
  into an absent directory and run the download there. After `reviewed_sources_changed`, use the existing
  Compilation ID to retry the download.

`status_unavailable` is a read-only failure. Retry that GET a bounded number of times; if it persists, inspect the
private state's pinned `api_url` locally without printing the rest of the file. `invalid_server_response` instead
means the CLI and service contract must be reconciled.

After `wait_timed_out`, `analysis_changed`, or a validated `superseded` result, a bounded read-only `revision status`
follow-up may report the Project's current state. This follow-up is report-only: do not treat a replacement analysis
as the submitted candidate, and do not edit, publish, or Compile the replacement.

### Retired target profile

When the owner asks to resume an older Project, work from the original planning folder. Run
`firstdraft_cli start` for its saved origin and follow any update instructions. Run `firstdraft_cli revision status`;
the service can offer migration even if the last Analysis was valid. If a stale local base causes
`analysis_changed`, preserve the draft and inspect `project status`. The error may omit the migration
offer. Use the preview below to check the hosted profile. Browsing a review or running maintenance
does not request migration.

| Diagnostic code | Meaning |
| --- | --- |
| `foundation_plan.schema.const` | The submitted Plan still names an earlier profile. |
| `foundation_plan.import.target_profile_mismatch` | The submitted target profile differs from the Project's current pin. |
| `foundation_plan.analysis.unsupported_target_profile` | This Project still has an earlier profile. |

1. Run `firstdraft_cli plan migrate` to preview the published Plan.
   This leaves the working files and hosted
   Project untouched and saves a private receipt. Check the Project, source digests, previous review and
   `removed_prose_keys`. If the result is `current`, skip apply and reconcile the draft with that Head.
2. Fetch the folder’s Plan base and the published Head into two absent files in a scratch directory:

   ```sh
   firstdraft_cli plan fetch --base --output ../recovery/base.json
   firstdraft_cli plan fetch --output ../recovery/head.json
   ```

   Create the scratch directory first. Keep the working draft intact. Compare its edits since the base with edits
   already published on another computer. The command `plan migrate` returns this folder's bases in
   `local_base`. For Screens, use its `review_id` to [fetch the base independently of the latest review](screen-review.md#recover-published-sources).
   An older folder can have a Plan base newer than its Screen base. Unknown bases, conflicting edits and removal of an explicit
   reading setting need the owner’s judgment before applying. A verified local copy can supply a missing base.
3. When the requested continuation needs only a mechanical conversion, run
   `firstdraft_cli plan migrate --apply <preview-digest>` from that folder. After a lost response, repeat the
   same command with the saved digest. A stale preview or refusal needs a fresh read. Wait for active Analysis
   or Compile to finish. If a pending publication blocks apply, verify its outcome first. For an older
   CLI journal, fetch its named revision, compare the Plan and board with the current publication, and preserve the
   journal until the outcome is known. See [CLI migration recovery](https://github.com/firstdraft/cli/blob/v0.14.3/docs/errors.md#plan-source-and-migration-recovery).
   Report a lasting refusal and preserve the original. Offer support if the owner wants
   to keep the URL. A separate Project is their choice.
4. When you have a conversion receipt, fetch its accepted bytes with
   `plan fetch --sha256 <converted-digest> --output <new-file>`. Fetch the current Head into another new file
   and check the latest review. Carry the local changes onto that current publication in
   scratch. Preserve edits from both sides and all subject UUIDs. Find earlier Screens by their `board.json`;
   carry authored files and assets into `screens/` and update keyed HTML attributes and selectors to the
   current spelling. Inspect additions, removals, saved theme choices and any Decisions before replacing working files.
5. Keep the merged draft local. Record the exact bases you reconciled with
   `firstdraft_cli plan migrate --record-base '<complete-head-etag>' --review <review-id-or-none>`.
   Use the current migration receipt’s `head_etag` and `review_id`. That ID describes the Screen
   base and can be absent on a Plan-only Project or older than a Revision reusing the board. Check the
   [current Revision and Head](#concurrent-replacement) separately, including any Decisions. Fetch
   and reconcile again if either moved. When authorized to publish the merged draft, use
   `revision publish --after <reconciled-revision-id> --head <reconciled-head-sha256>` with the
   intended flags. Use `none` only for a verified absence. Read status for the returned Revision.

If the owner chooses a new Project after a refused conversion, first reconcile the draft with the latest
Plan and all recoverable Screens and Decisions. Use `project status` and fetch the current Revision and
the folder's verified bases separately. Resolve missing files with the owner. Keep the original folder and
Project available.

1. Keep the merged inputs in scratch. In an empty directory use the old Project's origin, reading only
   `api_url` from its state. For hosted Screens run `project start` on that origin and share the new URL.
   Run `plan init` with the old Plan's `application.name` and `application.key`.
2. Carry over the Plan content, keeping the new `target.profile` (`rails/2026-12-04`) and `format`
   and every existing subject UUID. For `web_theme.overrides.prose`, keep `size`, remove `palette`,
   `wide`, `colors` and `modifiers`, and review width and fonts with the owner. Reading colors come
   from the [theme](plan/appearance.md).
3. Resolve any saved theme choices from the original Project against local edits. Bring the reconciled
   Screen files into `screens/` and use `data-screen-key` and `data-screen-label`. Review the scope and
   links of any reports with the owner before sharing them in a different Project.
4. [Publish](#publication-and-analysis) the intended inputs. Read the matching Analysis and GapSet,
   address diagnostics and obtain approval for the new Project’s Revision
   and Analysis before Compile.

After the owner approves Compile, run it from the new Project’s planning folder with an absent `--output` path.
Bring the changes the user wants into their existing application through ordinary development.

## Read Project Setup

Run `firstdraft_cli revision setup --revision <revision-id>` for the approved or proposed Revision,
including Plan-only work. Add `--workshop` in a workshop. Verify `review.id` and `review.plan_sha256`
before sharing `project.url`. Setup retains the field name `review`. The publication receipt uses `revision`.

From a fresh clone the CLI can identify the Project from `.firstdraft/gaps.json`. Without a known
Revision ID, `revision setup` reads the latest selection. Compare its Plan digest to `source.sha256` in
the compiled GapSet. A matching digest alone cannot distinguish layouts or Decisions. If the list
differs from the intended Plan, read the matching Revision or explain what is missing before setup.

- `"analysis": "valid"` means Setup used a matching valid GapSet for the selected Plan. Use the returned steps
  to guide the owner.
- `"analysis": "preliminary"` means there is no matching valid GapSet yet. An older review can stay preliminary
  if it never received one. The owner can still open the Project. Wait for a valid result before getting provider
  credentials or relying on a provisional iPhone preview.

To reread a Revision, pass its returned `review.id` as `--revision` and keep `--workshop` in a workshop.
If the intended review has no valid result, check Analysis in the Project. Make any needed Plan corrections in
the planning workspace, publish the revised Plan, and wait for matching valid analysis before reading its Setup
list. For a rejected read, see [stable error families](#stable-error-families).

## Product Compile

Use these terms when explaining the workflow:

| Term | Meaning |
| --- | --- |
| Publish | Share the selected inputs together using `revision publish`. A private `plan check` sends the Plan only for diagnostics. |
| Compile | Generate and verify application source from the reviewed Foundation Plan. |
| Commit | Record changes in local Git history; this does not copy them to GitHub. |
| Create GitHub repository | Create a private repository for this workspace, connect it as `origin`, and push its existing commits. All three steps must succeed. |
| Push | Send Git commits to an existing remote repository with `git push`. |
| Deploy | Make the application run on a hosting service. Compile does not deploy it. A push deploys it only when a hosting service, such as Render, deploys that branch. |

Omitting `--output` selects the current folder, equivalent to `--output .`. **Materialization** means
writing the verified artifact into a local directory; use "write the generated application into this workspace" when
explaining that mechanic to the user.

Use **Publish to GitHub** when referring to VS Code's command, choosing its private repository option. Do not call
repository creation "Create origin": `origin` is the local name for a remote, not the repository itself.

Use one matching `valid` result of `revision status --revision <id> --wait`.

1. Match the Project and `project.revision.id` to the publication. Check that the graph versions agree.
   Match `analysis.head_source_sha256` to the receipt and exact local Plan bytes. If `project.revision` is null, stop and
   [reconcile](#concurrent-replacement). A reservation can publish a Plan alone.
2. Check `project.revision.has_screens`. For a board verify the selected files against that Revision.
   Leave the private receipt check to the CLI. If intended Screens or Decisions are missing, preserve
   the draft and resolve the omission before review.
3. Show `project.revision.id` and `analysis.id` together in the
   [read-back](../SKILL.md#read-back-and-approve-the-candidate-before-compile), with the pinned
   `?review=<revision-id>` link. After approval pass both lowercase UUIDv7 values unchanged to
   `compile --revision <revision-id> --analysis <analysis-id>` with the selected output.

Compile checks current status and local inputs, then conditionally starts the Compilation.
It never publishes a Plan or selects a replacement pair. On success, match `compilation.revision_id`
and `compilation.analysis_run_id` to the approved values. A board can also carry `screen_revision_id`.
Older retained status reads may have a null `revision_id`. Preserve their Compilation ID for status
or download. They supply no approval for a new Compile.

On a changed Revision, Analysis or local input, pause. Recheck status read-only. Reconcile intentional
changes with the owner and review the updated pair and gaps before another start, even if the Plan digest
is unchanged. A `412 precondition_failed` at Compile can mean a newer Analysis of the same Revision.
For `412 screen_review_changed`, follow [board recovery](#hosted-screen-review-recovery).
For `428 precondition_required` or `400 invalid_precondition` check the invocation and client compatibility.
Never invent IDs, relax preconditions or replace a Plan to retry a rejected Compile.

Use current-folder local output by default. Use `--output <path>` for another requested directory, an ineligible
root, or model-only originals when root output was not explicitly requested. A request for a private GitHub
repository also compiles locally; create the repository afterward, as
[Create a GitHub repository](#create-a-github-repository) says.
Compilation runs on the First Draft service; the output and app runtime are local. Codespaces is a fallback when
local development is unsuitable, not a prerequisite.

### Direct local output

The bundled CLI adopts the current root by default, or with explicit `--output .`, and archives the original workspace
under `.firstdraft/design/`. Applications materialized by much older CLIs may have a top-level `design/` instead.
Preserve the actual layout of an already materialized application; the CLI does not migrate it.

`compile` defaults to the physical current directory. Explicit `--output` accepts an absent destination or a spelling that resolves to the physical current directory.
It validates the destination before the status read, then starts one conditional Compilation. An absent path is
checked again after analysis. Current-root adoption instead holds one owned transaction lock, rechecks the original
top-level identities immediately before moving anything, verifies the artifact inside the root, and installs through
same-filesystem renames. The CLI owns those transport and installation mechanics; do not reimplement them with HTTP,
a retained download shortcut, or archive tooling.

An explicit destination such as `./application` must remain absent. Current-root adoption is selected by default,
or by `.`, `./`, an absolute current-directory spelling, or another spelling resolving to the same physical directory. It is POSIX-only, applies
to any eligible real directory rather than a Drawing Board-specific shape, and requires a writable directory other
than the filesystem root with no `.firstdraft/design` or top-level `.firstdraft-root-output`. Entries other than
`.git` must be regular files or real same-filesystem directories. A Git root must have a clean tracked worktree and
index, no unmerged or sparse state or in-progress Git operation, and no submodule metadata; untracked and ignored
design material may remain. A directory nested inside another worktree is ineligible. On Windows, select an absent
`--output <path>` because current-root adoption is POSIX-only.

Before invoking root adoption, inspect the workspace for source examples and apply the
[artifact guidance](modeling-guide.md#learn-from-examples-and-artifacts). Resolve model-only originals before they
enter the generated archive. Use already agreed handling. When current-root output is only the default, an absent
`--output <path>` can leave originals untouched while satisfying the request. Ask only if a necessary move,
destination or retention decision remains unsettled; preserve originals rather than deleting them.

On success, root adoption preserves every preexisting non-Git top-level entry directly beneath `.firstdraft/design/`,
installs the artifact at the root, and reports `root_adoption`. It preserves an existing root `.git` and history,
prepares an index that stages tracked paths beneath `.firstdraft/design/` plus exact generated paths, and does not
stage previously untracked or ignored files. A non-Git root stays non-Git. Inspect and commit the staged
transformation before destructive Git restoration. The CLI never creates a repository for either output.
The existing `.firstdraft` Plan and private state move to `.firstdraft/design/.firstdraft/`; they remain separate from
the generated root's
`.firstdraft/submitted-foundation-plan.json` and `.firstdraft/gaps.json`, whose exact artifact bytes the CLI still
verifies. After success, run later planning and retained Compilation commands from `.firstdraft/design/`. Never
initialize a replacement Project in the generated application root. Use the generated root for ordinary application
development; setup, preview, and tests do not require the archive. Retain it for later planning when useful.

An `invalid_output_path` preflight makes no request. For an absent destination that appears during analysis, the
second check may follow a status read but still prevents Compilation. For root adoption,
correct only the reported precondition or select an absent output; do not delete or overwrite owner material. A
`materialization_failed` result with `reason: "root_rollback_incomplete"` retains the private
`.firstdraft-root-output` journal. Preserve its files. Only a [hosted writer’s empty reservation](#hosted-screen-review-recovery)
uses the simpler cleanup above. Do not run Git restoration commands. Reconcile the journal with the
current path identities; some moves may already have been reversed. Restore the exact original index through Git's
index lock when applicable. Reverse the remaining `artifact_moves` in reverse recorded order, moving each
destination back to its source, before reversing the remaining `design_moves` in reverse recorded order. Design
destinations are inside transaction staging: reversing the generated `.firstdraft` artifact move returns the
archive there before the original planning `.firstdraft` can return to the root. Never merge or overwrite either
`.firstdraft` directory. Verify the recorded original snapshot before removing the transaction.

Success writes one validated JSON object containing the Project, Compilation, absolute output path, file count, and
manifest digest. Absent output contains the artifact and any approved screen files under `.firstdraft/design/screens/`.
The CLI leaves repository creation to the owner. Root adoption
additionally contains preserved `.firstdraft/design/` and existing `.git` paths and reports the move/index facts above.
The CLI runs no formatter and repairs nothing. When absent output is nested in Drawing Board or another Git worktree,
leave nested-Git initialization to that workspace's own workflow, or to
[Create a GitHub repository](#create-a-github-repository) when the user wants one.

Compile itself creates no repository; report a later GitHub repository or push separately. A Compilation wait timeout
does not cancel retained work. When its validated `current` projection supplies the exact Compilation ID, use
read-only `compilation status <id> --wait` and, after terminal success,
`compilation download <id> --output <still-absent-directory>` rather than starting another Compilation. If it stays
`queued` or `running` after that wait, follow [stuck Compilation recovery](#stuck-compilation-recovery).

After an ambiguous Compilation start, `request_outcome_unknown` with `phase: "compilation"`, one Compilation may
exist but its retained identity was not verified. Preserve the exact Plan, CLI state, and selected output, and rerun
the same `compile` once, as [ambiguous mutations](#ambiguous-mutations) describes.

The CLI emits only state-changing progress lines, suppresses consecutive duplicate text, and prefixes every line with
`First Draft: `. The stable messages are:

| Observation | Message after the prefix |
| --- | --- |
| Checking the reviewed pair | `Checking the approved Revision and Analysis...` |
| Analysis valid | `Foundation Plan analysis valid.` |
| Compilation started | `Compiling application...` |
| `compilation.status` first becomes `succeeded` | `Application compiled.` |

None of these messages contains a URL, resource ID, digest, raw Plan, or lower-level provider detail.

`plan_not_valid` includes the validated current analysis and means no Compilation was requested.
Use `revision status --wait` for `processing`. Review diagnostics for `issues_found`. Report an analyzer
failure for `analysis_failed` or a replaced Head for `superseded`. Preserve local drafts on
`local_plan_changed` or `screen_review_failed`. To build the approved inputs, restore exact matching
files separately and check the pair is still current. To include edits, explain the changes, publish
the intended inputs when authorized and obtain approval for the new pair before Compile.

#### Root-adoption handoff

After current-root adoption, the generated Rails application is the workspace root and the original design material
is under `.firstdraft/design/`. Verify the moved files and preserve local edits, the existing root `.git`, history,
and remotes. The CLI stages the root transformation when Git was present. Review it at the
[baseline checkpoint](#checkpoint-the-generated-baseline).

Do not run Drawing Board's moved `.firstdraft/design/script/initialize-application` or
`.firstdraft/design/script/application-smoke`: those helpers belong to the optional nested `./application` mode.
Use ordinary generated application and platform commands for preview and tests rather than archived helpers.
Adding application features does not require First Draft Capabilities, Plan edits, or another Compile.

#### Create a GitHub repository

First Draft does not create or push repositories. When the user wants the application on GitHub, create a private
repository with `gh` and push the committed [baseline](#checkpoint-the-generated-baseline) after the checks below.
Work from the application's own Git root. Use an existing authorization for the destination and remote write. A local
baseline commit gives no permission to create or push a repository, and local preview does not depend on a remote.

A push sends every commit reachable from the branch, including planning commits from before Compile. Before the first
push, check that none of them holds a file the user shared only for modeling:

- `git log --diff-merges=separate --root --name-only --format= HEAD` lists every path in that history. Look for each
  such file under any folder or earlier name, such as its copy under `.firstdraft/design/`.
- For each such file you still have,
  `git log --diff-merges=separate --root --oneline --name-only --find-object="$(git hash-object <file>)" HEAD`
  prints the commits and paths that hold those exact bytes, under any name.

If any of these commands fails, you do not know the history, so do not push. If either finds one, do not push that
history: tell the user, offer to push only the generated application from a new repository without it, and keep the
planning history local.

If the repository already has a remote, do not create another repository or replace the remote. Push to it only when
each URL `git remote get-url --push --all <remote>` prints is an approved destination and
`gh repo view <url> --json visibility --jq .visibility` prints `PRIVATE` for it; otherwise tell the user, and push
only if they say to. Push to it by name: `git push <remote> HEAD`.

Confirm the owner and repository name with the user. On the user's computer, the owner is their own account, which
`gh api user --jq .login` prints, or an organization they name. Use their own `gh` login; if `gh auth status` shows
none, ask them to run `gh auth login`, and never ask for a token. From the application's root:

```sh
gh repo create OWNER/APPROVED_REPO_NAME --private --source . --remote origin --push
```

`gh` creates the repository, adds it as `origin` with the Git protocol the user chose at login, and pushes only after
creating it. In a linked Git worktree it refuses before creating anything; there, run
`gh repo create OWNER/APPROVED_REPO_NAME --private` alone and, only if that succeeds, add the repository as `origin`
and push.

In an unpublished template Codespace with no remote, `gh repo create` and `POST /user/repos` do not work with the
built-in token. Use the Codespace's integrated terminal and this
[Codespaces endpoint](https://docs.github.com/en/rest/codespaces/codespaces#create-a-repository-from-an-unpublished-codespace)
instead. It creates the repository under the user's personal account, associates the Codespace with it, and grants
its token write access; no additional login, PAT, or First Draft token is needed. Confirm that personal owner with
`gh api user --jq .login` first. The built-in token is not authorized for a repository created any other way, so
this route cannot give the repository to an organization. When the user wants one, tell them, and offer the personal
repository or the route above from a computer where they are signed in to `gh`.

```sh
gh api --method POST "/user/codespaces/$CODESPACE_NAME/publish" \
  -f name="APPROVED_REPO_NAME" -F private=true \
  --jq '.repository | {full_name, private, html_url}'
```

The API does not add local `origin` or push commits. Verify the returned owner/name and `private: true`, then use the
returned repository URL from the generated application's Git root:

```sh
git remote add origin https://github.com/OWNER/REPO.git && git push -u origin HEAD
```

Verify private visibility, the remote baseline commit, and, after root adoption, the retained `.firstdraft/design/`
files before reporting the source is on GitHub. Report its URL and commit; send later commits to that same remote with
`git push <remote> HEAD`. After an ambiguous creation result, inspect the approved repository read-only, and in a
Codespace its repository association, before any retry. If creation succeeded but pushing failed, retain the repository
and resolve the push failure without creating another one.

The generated CI workflow runs the specs on pull requests and on pushes to `main`. While a spec fails for behavior the
README's Behavior to write lists, those runs fail until that behavior is written and pushed.

### Checkpoint the generated baseline

After verified materialization, make the authorized local baseline commit before editing README, running setup, or
implementing behavior. Keep the generated starting point in a separate commit from handoff work. This applies to
root adoption and separate output intended for its own authorized Git repository. Confirm `git rev-parse --show-toplevel`
matches the app root (`pwd -P`). An enclosing planning repository is outside scope. Initialize the app's own Git root
only when that setup is authorized, including when requested as part of creating its own GitHub repository. Use the
workspace's own initialization when provided, as in Drawing Board. Otherwise continue local work without a commit
or new repository.

Inspect `git status` and the index before committing. For a separate Git output, stage the verified generated files
and approved sources. In either mode, exclude unrelated changes, credentials, private CLI state, and inspection-only
originals. Leave previously untracked planning files, including `implementation-notes.md`, untracked unless explicit
authorization covers the file and audience. Preserve unintended originals locally and follow the
[artifact guidance](modeling-guide.md#learn-from-examples-and-artifacts).

In a cloud workspace, the VM can disappear with its local commits. If the owner authorized a remote
checkpoint, [check the history and destination](#create-a-github-repository) and save this baseline to
the approved branch now. Use the provider's branch workflow when needed. Verify the remote commit
before calling it saved. Otherwise say what is still local and keep working.

On resumption, reuse any baseline already committed. If materialized files and later edits are mixed, isolate the
verified baseline in the index only if you can do so without capturing later edits or disturbing the owner's staged
or working changes. Otherwise keep those edits, report the missing checkpoint, and continue the authorized local work.

### Application handoff

After verified local materialization, read the app's `AGENTS.md`, README, archived Plan and GapSet, and
[matching notes and selected sources](#implementation-notes-handoff). Make the authorized
[baseline commit](#checkpoint-the-generated-baseline) before changing the app. Keep
`.firstdraft/submitted-foundation-plan.json` and `.firstdraft/gaps.json` byte-identical as the record
of what was compiled. App source and tests define the current implementation.

Use README's **Behavior to write** as the worklist, adding the section if needed. Reconcile the generated entries
with placeholder examples, omitted pages or actions with no failing example, agreed work outside the Plan, and
selected Screen integration. Give each missing item a concrete next action. For an agreement that should outlast
the task, [keep one current statement](#leave-a-usable-repository) in the relevant app guide or a lasting README
section. Link to it from the worklist. Keep owner setup and outstanding test coverage in their own sections.
Describe the agreed purpose, users and main workflows, checking which ones the app can already support.
This applies to older output with a first-preview checklist in `AGENTS.md` too. Preserve its testing, authorization,
debugging, and reporting safeguards. Follow the Skill's [order of work](../SKILL.md#hand-off-the-result) for the first
working preview and [UI continuation](#ui-continuation) for later requested changes.

For later improvements, the public [First Draft changelog](https://github.com/firstdraft/skills/blob/main/CHANGELOG.md)
provides an ordinary review prompt and an optional reading checkpoint at `.firstdraft/updates.md`.

### Resume the first preview

Work in the materialized app. Inspect Git status where present, existing edits, README, available matching notes and
Screen sources, current implementation, and the actual setup, test, and browser results. Rebuild the worklist from
those sources if interrupted before it was written. Check selected journeys even when the specs already pass, the
worklist is empty, or an earlier session stopped before leaving a note. Continue unfinished work and rerun checks
whose results are missing or stale. Preserve the existing edits and database. Do not reinitialize or Compile again.
If you pause deliberately, leave one useful next action and any failing command in the existing notes.

Local iteration needs no First Draft login. To bring back a [live link](#temporary-cloud-preview), use the
original workspace and login. Follow the app's existing opt-in reporting procedure
when applicable, and skip remote commands for local-only work. Report missing sources, prerequisites, or observations
that limit what you can verify and continue independent work.

### Run the generated tests

Before the first preview, run the application's specs where that preview will run. Pass `--skip-server`: without it,
`bin/setup` ends by starting `bin/dev` and does not return. The other commands are the spec run in the generated
README's Checks section:

```sh
bin/setup --skip-server
npm run build
npm run build:css
bundle exec rspec
```

Run these rather than `bin/ci`, whose lint and dependency audits are not tests and whose advisories change after
Compile. A missing README prerequisite, such as PostgreSQL 18 or Chrome for system specs, is a local blocker. Ask
once before installing system software if installation is outside the owner's request, naming the exact command.
Continue work that can be checked without it.

Behavior left to write fails on purpose. Each unwritten behavior that has a stub, from an `owner` subject or one
First Draft cannot generate yet, has one placeholder example in the spec file where its real example belongs; the
example raises `NotImplementedError` and says what to write. A request spec that reaches a stub fails until the
stub is written. Add coverage as you write omitted behavior with no failing example, such as a page or an input.
Debug unrelated failures as your own, following the app's `AGENTS.md`, including its handling of generated defects.
If a test contradicts the agreed behavior, explain why before correcting it and preserve unaffected guarantees.

### Verify the first preview

After every item is written and the specs pass, start the app as a background task or in a separate terminal.
For a prepared, enabled cloud workspace use the [temporary cloud preview](#temporary-cloud-preview).
For local development, boot `bin/dev` and wait for `/up`. If your harness cannot keep the server running,
say so and give the owner the restart command. A cloud VM's localhost URL is not usable on their computer.

Compare the approved data with the reviewed gaps and actual `db/seeds/development.rb`; report omitted records or
dependencies instead of fabricating replacements. `bin/setup` prepares the database and seeds a newly initialized
development database. An existing database may need an explicit development `bin/rails db:seed` to load added
samples. Do not reset a database to hide missing data. Inspect the existing data first: ordinary seeds match their
generated attribute tuples, so changing those values can make a later seed run recreate the original sample.
Reseeding does not reconcile customized records.

For image or attachment Fields, ordinary local development needs the user's Cloudinary `CLOUDINARY_URL`
([setup](plan/uploads.md#setup-after-compile)). The temporary cloud preview uses local disk. Skip Cloudinary
there. Seeded samples attach a placeholder file only to a required upload. The README's Uploaded files
section names each one. An optional upload starts empty.

Open the running app in a browser and check representative visible records, their relationships, and relevant
states in the intended flow. If screens were selected, compare the running pages with the same roles, records and
reviewed layouts at the intended viewport sizes. Where a journey allows a write, exercise a submission, its
resulting state and an applicable validation or permission boundary. Report any difference the user would see.
For an explicit empty start, check the empty state and appropriate create flow. For Account-free output, do not
invent a login. If a supported Account and its data actually emitted, use the initial disposable login documented
in README or the emitted seed to sign in and exercise the intended flow. Do not claim
that file presence, Compilation, or setup success proves login or a populated UI.

Demo credentials are deliberately public development values and may be documented. Keep real owner/provider
secrets, First Draft tokens, and production passwords out of documentation. The seed preserves an existing local
password; initial credentials may no longer work after it changes. Do not reset it merely to match the README.
Keep local previews private. Use only disposable demo data on a live link. Report which setup, browser, and sign-in
steps actually ran, plus any remaining gaps or unavailable verification.

For iPhone and Android, follow the [native preview steps](plan/native-apps.md#previewing-after-compile). A quick
tunnel makes the development app public, so keep disposable sample data and stop the tunnel when finished. Closing
the Revyl Viewer does not stop its device: run `bin/<platform> preview revyl stop` before starting the other
platform. Revyl is the Android preview too: its Android device reported System WebView 152 on 2026-10-03, above the
required 120, so an `ANDROID_PREVIEW.md` that leads with the Emulator or says Revyl's Android image has an outdated
WebView predates that check.

Keep selected Screen and other journey entries in README through their required browser or native verification.
When a required check is blocked, leave its entry, say what is unverified, and continue unrelated checks. Optional
credentials only affect journeys that need them. A readiness question like “Can I try the index now?” calls for its
actual status. Share an unfinished preview only when the owner explicitly asks to see unfinished work. Label the
preview partial and identify the unwritten or unverified paths.

### Temporary cloud preview

Start the live preview with the owner's authorization in a trusted Linux workspace with an enabled trial account.
Explain that **anyone with the link can use the app and change its sample data**. The owner can forward the same
link or open it in a second browser. Visitors just open the link, with no First Draft invitation or sign-in. The
app's own access rules still apply.
Use only disposable data for the agreed preview.
Keep private work local. Never expose production services, real credentials or personal records.
This link runs the working app. The signed-in Project review still shows the Plan and Screens.
Rails uses its test mailer and local uploads here. Verify real delivery separately.

1. Use the original app root, CLI login, configuration and local PostgreSQL socket. If the workshop prepared
   a runtime, source its original `activate` file and export `FIRSTDRAFT_PREVIEW_RUNTIME` as that directory.
   Keep the login's `XDG_CONFIG_HOME`. Otherwise start the development database yourself. Leave any
   existing database intact. Build the assets first. Use a workspace without development `.env` files.
   If it already contains credentials, keep them in place and use a clean sample workspace or stay local.
2. Start a dedicated background task with `exec sh "<skill-dir>/scripts/firstdraft.sh" preview`.
   Run the helper directly so the task controls the preview process. Backgrounding the
   `firstdraft_cli` shell function can leave the app running when the task stops.
   Wait for `preview_url` in the JSON receipt. [Check the real journeys](#verify-the-first-preview)
   and open the app in the owner’s browser when available. Give them one clickable **Open preview** link in
   chat. Explain that anyone with the link can see later edits whenever the preview is online. Tell the owner
   they can ask you to stop the preview or bring it back if the workspace sleeps. The receipt confirms that the
   gateway reached the app's database check. Report any journeys you couldn't verify.
   The VM needs outbound HTTPS to First Draft and HTTPS and WebSockets to `tunnel.firstdraft.build`.
   If the VM requires its configured HTTPS proxy, launch the CLI on Node 24 with `NODE_USE_ENV_PROXY=1`.
   If the VM blocks the app's hostname, use a local browser check and say which live checks remain.
   Keep credentials and private state out of chat.
3. Keep unsaved forms open. Check the intended change in the original database before retrying any save.
   The tunnel can recover on its own while Rails keeps running. Browser traffic may not keep the VM awake.
   On “bring it back”, reactivate the original workspace if needed and repeat step 2. The link has no
   time limit. Reuse it with the original login, private CLI configuration and app. Never recompile, reset
   or reseed to resume. If the workspace was lost, explain what survived before offering a new preview.
4. To end the preview, run `firstdraft_cli preview stop` in the original app and CLI configuration,
   even if signed out. Confirm `stopped: true`. Existing connections can take time to close.
   On failure, `local_disconnected: true` or the [line confirming local closure](#update-and-stop-lines)
   means the local tunnel closed. Link retirement still needs confirmation. If local closure is uncertain,
   end the original task too. Report what was confirmed, fix the reported problem and retry Stop in place.
   Stop leaves Rails running locally. End the original task when finished with Rails. Ending
   the task alone leaves an active link resumable. Starting again after confirmed Stop uses a fresh URL.

If `preview_unavailable` reports `preview_source_mismatch`, compare the app's original GapSet to the
retained Compilation. When multiple builds match, append `--compilation <uuid>` to the launch command
with the verified original ID. A Compilation without a reviewed Revision cannot use this preview.
A new CLI login, even for the same owner, cannot resume the old link. For `preview_retired` with a saved
link, confirm `firstdraft_cli preview stop` before repeating step 2 for a new link. If the old workspace
is lost, the owner can revoke its original CLI login on `/api-tokens`. Explain that this affects everything
using that login. If the trial is disabled or the command is unavailable, continue local checks and explain
the limit. Never expose another port or start another public tunnel on your own.

### Implementation notes handoff

Recover `implementation-notes.md` for the first preview. Match the actual content to the submitted Plan and Project
using available identities and sources. For a published Screen selection verify its pinned review, receipt, and
sources. Check the notes for authority, scope and replacements even when the Plan states the rule in full.
Inspect the actual app before using the notes. If a consequential choice or source is missing, recover it
or ask a focused question before inventing a replacement. Proceed with routine or delegated choices you can verify.

| Output mode | What carries the notes |
| --- | --- |
| Current-root adoption (Compile into `.` or `compilation download <id> --output .`) | The CLI moves planning material into `.firstdraft/design/`. Verify what arrived and what is staged. Preserve the owner's tracking choices and keep private originals local. |
| Absent output (Compile with `--output ./application`) | The CLI writes the artifact and declared sources and assets for the published Screen revision. Reconcile and carry over selected local-only sources, approved assets, required notices, and reviewed, shareable intent. |
| Retained Compilation download to an absent directory | Recover matching notes separately. The download has no workspace notes. A Compilation linked to a Screen review needs the matching local revision receipt, Plan bytes, and selected sources before download. |

Compare before copying. Reconcile any local changes, and keep later decisions distinct from the reviewed starting
point. Follow the [Screen handoff](screen-review.md#use-the-selected-source-in-the-working-app) for selected files and
notices. Carry shareable agreements into the app's worklist or topic as appropriate. Read retained local notes during
recovery, and treat earlier copies as historical. Keep private rationale, transcripts, credentials, CLI state, and
inspection-only originals out of manual transfers and commits. Only track a previously untracked planning file when
the owner's explicit authorization covers that file and audience. A manually added `.firstdraft/design/` directory
alone cannot resume an interview.

### Leave a usable repository

Preserve lasting intent a future developer could not reliably recover from the app. Check what is suitable
for the repository's readers, even if the owner shared it on the Project. Keep one current statement in the
app. Ensure root `AGENTS.md` links to it and tells the next developer to update it with the behavior and tests.

- Use a glossary only where different readings would change behavior. Update the app's existing glossary
  or start `GLOSSARY.md` at the app root if there is none. Preserve an archived glossary as planning input.
  Never use it as the app's link destination. Define terms within their workflow. In an awards pool, a pick
  is one prediction and a ballot collects a guest's picks. Use those words in the UI, code, checklists and specs.
- Put product rules in the relevant guide or a lasting README section with an acceptance example. If each
  award closes separately, announcing Sound locks that pick but still lets guests pick a winner for Editing.
  Test both outcomes in the app. Keep the closing rule out of the glossary.
- Consider a short architecture decision record only for a settled, surprising tradeoff that's costly to
  reverse and has a shareable reason. Explain the choice, alternative and reason. Skip empty templates.

State what the owner requires, where it applies and any shareable reason given. For delegated choices, name
who can act and the limits of that discretion. Record who suggested the choice only when known and useful.
Preserve the source of a reported decision. Neither an agent's account of an interview nor approval to Compile
establishes direct owner confirmation of an individual choice in First Draft.

When the owner replaces a decision, name the earlier instruction and the scope of the change. Keep a trustworthy
decision or effective date when chronology matters and retain it on republish. Neither a later decision date nor
a later recording date alone establishes replacement. A newer proposal cannot override a commitment.
Mark shareable questions and conflicts as unresolved. Permission to share agreements does not cover proposals.
Keep independent work moving and cover the behavior in application tests where possible.

Check README's description against the working app. Before clearing a verified item, move any lasting decision
still recorded only there to its app guide. Update links that would disappear with the list. Remove the empty
section and obsolete links, preserving remaining coverage and owner setup. Retire duplicate statements in working
notes and keep unresolved work in the README, linking only shareable questions. Preserve private originals.
Check the application and tests can run without planning context. For an authorized commit, inspect the staged files
and commit tree. Use a clean checkout without the conversation, `.firstdraft/` or an older app's `design/`
archive. Follow the links from `AGENTS.md` to the relevant terms and rules and find the matching acceptance
tests. Without a commit, check a clean copy of the intended files and report that limit.
For an authorized remote handoff, check reachable history before pushing the working app. If it contains private
material, stop distribution and tell the owner. Verify the commit reached the approved branch and show the owner
where to find it. A working preview link does not back up the app. Say which edits are still local.

#### UI continuation

Before the first working preview, read the app’s `UI.md` and actual shared components. Use the selected screen
source in ordinary app views and styles, binding displayed examples to authorized records, Rails forms and real
routes. Preserve the selected composition and wire custom actions on the server. Keep runtime independent of the
planning archive. When the user has requested further design work, continue in the generated source after
[first-preview verification](#verify-the-first-preview). Follow the app’s theme, component contracts and examples
for later changes. Additional UI Skills are optional and are not included in this package.

For apps using the new Rails UI, ordinary pages/forms remain ERB with Basecoat Vega and selected controls reuse
shadcn Base UI islands through Turbo Mount. Older apps keep their existing stack unless migration is requested. A visual
continuation does not need another Plan submission, Compile, or a new external integration. If the
UI Skills are unavailable, follow the app's guidance directly rather than making installation a prerequisite.

## Retained Compilation status

`compilation status <id>` makes one metadata-only read. `--wait` polls the same retained lifecycle for at most
ten minutes. Valid statuses are `queued`, `running`, `succeeded`, `failed`, and `cancelled`.
`failed` and `cancelled` are successful reads, so branch on `compilation.status`. Inspect the bounded failure object
for `failed` and follow [Failed Compilation](#failed-compilation); `cancelled` carries `failure: null`.

The CLI pins the Compilation ID, Project, Revision, Analysis, graph version, Head digest, Compiler release, target, lifecycle
progression, and artifact metadata across the wait. A mismatch returns `compilation_changed` rather than following
a replacement.

`compilation_status_unavailable` is a read-only failure and is safe to retry a bounded number of times. An invalid
or provenance-changing response requires reconciling the CLI and service contract instead of following it.

## Failed Compilation

A failed Compilation carries `failure.phase`, `failure.code`, and `failure.message`. `compile` reports it as
`compilation_failed`, with the object in `current.compilation.failure`.

First Draft starts a Compilation only from a Plan whose analysis is `valid`. A failed Compilation therefore does not
mean the Plan is wrong, and a Plan change is not the fix. Do not edit the Plan in response. Tell the user that the
Plan passed its checks, and give them the `message` and the Compilation ID.

After `compile`:

1. Retry once with the same approved Revision, Analysis, unchanged files and output. The cause can be temporary, such as an
   interrupted step or a Compiler release that changed while the Compilation waited.
2. If that Compilation fails with the same `code`, stop. Do not compile a third time. Tell the user that First Draft
   has to fix it and that they can compile again afterward.

With `compilation.render_failed` or `compilation.compose_failed`, the failure happened while First Draft generated
the application. First Draft is notified of these failures, so the user does not need to report it.

## Retained Compilation download

`compilation download <id> --output <absent-path-or-current-root>`:

1. validates the UUID and selected absent or current-root destination before network access;
2. makes one status read and requires `succeeded`;
3. makes one artifact read without polling or starting work;
4. requires the envelope's `head_source_sha256` to equal the retained
   `compilation.head_source_sha256`;
5. verifies transport metadata and exact bytes against the retained artifact digest, then validates Plan format
   `firstdraft.foundation-plan/0.25`, target profile `rails/2026-12-04`, the canonical Foundation Plan
   digest, envelope, manifest, paths, modes, Base64 contents, and file digests; and
6. installs an absent private sibling tree with one atomic rename, or applies `compile`'s
   [current-root transaction and CLI compatibility boundary](#direct-local-output).

`invalid_output_path` is safe to correct because no request was made. Preserve an existing destination; choose
another absent path or correct only a named current-root precondition. Artifact or materialization errors are not a
reason to weaken validation or use a partial tree.

An earlier Plan format or target profile is rejected before installation, even when the retained status names that
profile. Retrying the download or editing the local Plan cannot upgrade that retained artifact. Preserve its Plan
bytes and private state; create replacement work only within the user's authorized candidate and Compile workflow.

## Progress and failure reports

The account setting here governs `report` and `note` commands. Sharing [Decisions](modeling-guide.md#publish-decisions)
in a Revision requires its own authorization.

With the person's yes, the agent tells First Draft how far a generated app has come and where generated code failed,
and sends notes about problems with First Draft itself, so that First Draft can fix what it generates and teaches.
One yes covers reports and notes. The person answered once, on the page where they approved the login, and can
change the answer on their First Draft account page; you cannot. `start` prints the `Reports are on:` lines and the
notes lines after them only when the answer is yes. Send reports and notes only after `start` printed them, as
those lines say; otherwise send none and do not bring reports or notes up. Each report and note command reads the
answer again at the Project's origin first. When reports are off, it sends nothing, prints a line that says so, and
exits 0. When First Draft answers the send with `403 reports_off`, because the person turned reports off after that
read, the command had already printed and sent its body, First Draft did not store it, and the command prints the
same line. Either way, send no more reports or notes, and say nothing about them.

Run these from the folder that holds the Project's state: the generated app's root after root adoption, or the
planning folder after an absent `--output` path. A report, and a note about generated code, names the Compilation
that the CLI recorded when `compile` or `compilation download` last wrote code for the Project, so give it no ID,
in a later session too. Name one only when there is no record or it names another Compilation: put its
`compilation.id` right after `report progress` or `report failure`, or pass it to the note with `--compilation-id`.
Code written by an earlier CLI has no record. A successful `compile` or `compilation download` that could not
write the record says so on standard error with
`First Draft: the code is in place, but the CLI could not record Compilation <id>, ...`; the code is fine, so name
that ID in each later report and note about generated code. The other notes belong to the Project and need only its
first publication.

| When | Command |
| --- | --- |
| `bin/setup` finished | `firstdraft_cli report progress --step setup` |
| The first spec run finished | `firstdraft_cli report progress --step specs_first_run --examples <n> --failures <n> --behavior-to-write-failures <n> --items-remaining <n>` |
| Every behavior item is implemented, even if preview checks are pending | the same with `--step behavior_written` |
| The specs pass | the same with `--step specs_passing` |
| The preview started | `firstdraft_cli report progress --step preview_started` |

The counts come from the spec run's summary and the README: examples run, failing examples, failing examples that
the README's Behavior to write names, and items still to write. Pass the counts you have and leave out the rest.

When generated code fails in a way the README does not list, send one `report failure` once you have fixed it, or
when you stop trying: `--kind setup_failure` when `bin/setup` fails, `spec_failure` for a failing example that
Behavior to write does not name, `boot_error` when the app does not boot, and `lint_failure` when a lint fails on
generated code. Add what you have of `--rerun` with the RSpec command, `--error-class`, `--frame` for each of the
app's own frames as a path from the app's root, such as `app/models/movie.rb:12`, `--message`, `--fix-summary`,
`--ruby-version`, and `--rails-version`. Pass only text that may
leave the machine: never file contents, secrets, tokens, or the person's data. The CLI prints what it sends, and
names on a `Left out:` line each field it left out because it did not fit that field's shape.

A note follows the notes lines `start` printed: send one only for a problem with First Draft that cost a real detour
and is likely to happen again, never for routine debugging, and only after the first publication. It is
`firstdraft_cli note unstated_request`, `note unclear_guidance`, or `note wrong_output`, with the options those
lines name; each prints what it sends. Write each note in your own plain words, and never put secrets,
credentials, personal data, or code from the person's project in it.

Each command sends once and never blocks your work. After `report_rejected`, `report_unavailable`, `note_rejected`,
`note_unavailable`, `account_unavailable`, or `rate_limited`, carry on without that report or note and do not send it
again. After `compilation_not_recorded`, name the Compilation, as the error table says. After `note_incomplete`,
write the field it names again in plain words, or give a page or code in its shape, and send the note once more.

## Stable error families

| Commands | `error` | Recovery meaning |
| --- | --- | --- |
| Any leaf command | `invalid_arguments` | Syntax failed before the requested action. Read that command's help. |
| Any command that calls First Draft, except `logout` | `update_required`, `api_contract_unsupported` | First Draft needs a newer plugin or CLI, or serves another API contract; see [update and stop lines](#update-and-stop-lines). |
| `project browser` | `rate_limited` | Share the ordinary review link and continue authorized planning. Pairing has its own throttle. Wait until `retry_at` or one minute if absent before any fresh request. Never replay confirmation. |
| Any other command that calls First Draft, except `logout` | `rate_limited` | First Draft answered `429`. See [daily limits](#daily-limits). For a report or a note, `response.code` `reports_rate_limited` means the account's allowance for the hour is used up. Carry on without it and do not send it again. |
| `report progress`, `report failure` | `report_rejected`, `report_unavailable`, `account_unavailable`, `invalid_server_response` | The report was refused, such as `400 invalid_report` or `409 compilation_not_succeeded`, its outcome is unconfirmed, or the account read before it failed; carry on without it. A reports-off line is no error: send no more reports or notes, and say nothing about them. |
| `note unstated_request`, `note unclear_guidance`, `note wrong_output` | `note_rejected`, `note_unavailable`, `account_unavailable`, `invalid_server_response` | The note was refused, such as `invalid_note` or `compilation_not_found`, its outcome is unconfirmed, or the account read before it failed; carry on without it. A reports-off line is no error: send no more reports or notes, and say nothing about them. |
| `report progress`, `report failure`, `note wrong_output` | `compilation_not_recorded` | No Compilation was given and none is recorded for this Project, so nothing was sent. Name the Compilation the code came from: put its `compilation.id` from `compile` right after `report progress` or `report failure`, or pass it to the note with `--compilation-id`. |
| `note unstated_request`, `note unclear_guidance`, `note wrong_output` | `note_incomplete` | Exit 2: a field the note needs had nothing left after shaping, so nothing was sent. `detail` names each such field. Write it again in plain words, or give a page or code in its shape. |
| `plan init` | `local_initialization_failed` | Preserve possibly partial local state. |
| `plan fetch` | `plan_fetch_failed` | Choose an absent output file. For `400 invalid_source_sha256`, use the exact digest from the publication. For `404 plan_source_not_found`, check the Project and digest, then recover a verified copy. For `409 plan_source_unavailable`, the service could not verify its stored bytes. Preserve the draft and use a verified copy or contact support. See [conditional replacement](#concurrent-replacement). |
| `preview`, `preview stop` | `preview_unavailable`, `invalid_server_response`, `authentication_required` | [Restore the original workspace](#temporary-cloud-preview). Use `start` for a rejected login. Follow the linked steps for `preview_retired`. Never guess a link or claim a failed stop succeeded. |
| `plan migrate` | `plan_migration_failed` | Use the [preview and recovery steps](#retired-target-profile). For `400 invalid_migration_receipt`, check the CLI version and generate a fresh preview in the linked folder. Retry a lost apply response with the same digest. Re-read a stale result. |
| `compile`, `compilation download` | `screen_review_failed` | Follow [hosted screen review recovery](#hosted-screen-review-recovery). |
| `start` | `authentication_required`, `account_unavailable`, `invalid_server_response`, `invalid_configuration` | Not ready; see [check readiness with start](#check-readiness-with-start). |
| `login --no-wait`, `login --finish` | `authorization_pending`, `authorization_expired`, `authorization_denied`, `login_not_started`, `login_failed` | The agent's login did not finish; see [log in for the user](#log-in-for-the-user). |
| `project start`, `project status`, `plan check`, `revision publish`, `revision fetch`, `revision status`, `revision setup`, `compile`, `compilation status`, `compilation download`, `compilation cancel` | `authentication_required` | The environment's token is missing or was rejected. Run `start` for the Project's origin and follow its lines. Then rerun the command, except when the error carries `current`: a Compilation already started, so resume it by `current.compilation.id` as [ambiguous mutations](#ambiguous-mutations) describes, and never start another. |
| `revision status`, `revision setup`, `compile`, `compilation status`, `compilation download`, `compilation cancel`, `report`, `note` | `local_input_unreadable` | Preserve unreadable local files; do not reconstruct private state. |
| `revision status`, `revision setup`, `compile`, `compilation status`, `compilation download`, `compilation cancel`, `report`, `note` | `project_not_pushed` | No accepted Project/origin is pinned locally; a note needs the first publication. |
| `project start`, `project status`, `plan check`, `revision publish`, `revision fetch`, `revision status`, `revision setup`, `compile`, `compilation status`, `compilation download`, `compilation cancel` | `invalid_configuration` | The API origin, `--staging` selection, or saved Head state is incompatible. |
| `project start`, `project status` | `project_failed` | Check the Project and origin. Use `project start` to reserve before drafting or retry an interrupted reservation in the same folder. For an unreserved offline Plan, [publish from that folder](#publish-the-intended-candidate) when authorized. |
| `project browser` | `project_failed`, `invalid_configuration`, `authentication_required` | Use the ordinary review URL. Check the Project, origin and readiness before any [fresh request](screen-review.md#open-the-project-for-the-owner). Never replay confirmation. |
| `plan check` | `plan_check_failed` | Inspect `response.diagnostics` and the exact source digest for a rejected Plan. A check never publishes. |
| `revision publish`, `revision fetch` | `revision_failed` | Check the input and origin. For `404 project_not_found` after an interrupted first `--screens` reservation, [finish the reservation](#publish-the-intended-candidate). For conflicts [compare published sources](#concurrent-replacement). Preserve any pending request and follow [ambiguous mutations](#ambiguous-mutations). |
| `compile` | `request_outcome_unknown` | The Compilation start was not verified. See [ambiguous mutations](#ambiguous-mutations). |
| `revision status` | `status_unavailable`, `invalid_server_response`, `server_rejected` | The analysis read failed transport or protocol validation, or received a bounded rejection. |
| `revision status` | `analysis_changed` | The current Revision differs from the requested or saved ID, or the pair changed while waiting. |
| `revision status --wait` | `wait_timed_out` | The run was still processing after two minutes. |
| `revision setup` | `plan_setup_unavailable` | Check the origin, owner, Project and selected Revision. Reconcile a missing publication or mismatched review before reading again. |
| `revision setup` | `invalid_server_response` | The service answered successfully but the setup list was malformed or belonged to a different selection. Report the error and use the reviewed Project to verify the selected revision before retrying. |
| `compile` | `analysis_changed` | The Revision, Analysis or Plan no longer matches. Follow [Product Compile](#product-compile). Never substitute IDs from `current` to retry. |
| `compile` | `analysis_status_unavailable`, `invalid_analysis_status`, `analysis_status_rejected` | Compile's analysis read failed or was rejected. |
| `compile` | `plan_not_valid` | The accepted graph did not reach `valid`; inspect `current`. |
| `compile` | `local_plan_changed` | Local bytes or their accepted ETag changed before the Compilation start. |
| `compile` | `compilation_start_rejected`, `compilation_status_unavailable`, `invalid_compilation_status` | The Compilation start or status did not complete its validated contract. For `compilation_active`, follow [stuck Compilation recovery](#stuck-compilation-recovery). For `screen_review_changed`, follow [hosted screen review recovery](#hosted-screen-review-recovery). |
| `compile` | `compilation_start_rejected` with `422 unsupported_plan_format` | The response names the required Plan format. If the Project's profile has been retired, follow [Retired target profile](#retired-target-profile) to resume planning and approve the current Plan. |
| `compile` | `compilation_changed`, `compilation_wait_timed_out`, `compilation_failed`, `compilation_cancelled` | The pinned Compilation changed, remained nonterminal, or reached a non-success terminal state. For `compilation_failed`, follow [Failed Compilation](#failed-compilation). |
| `compile` | `invalid_output_path` | Preflight makes no request. A second check may follow the status read. No Compilation starts. Preserve owner material and correct only the reported root precondition or choose an absent path. |
| `compile`, `compilation download` | `artifact_unavailable`, `invalid_artifact`, `materialization_failed` | No verified local tree was installed. |
| `compilation status`, `compilation download` | `compilation_status_unavailable`, `invalid_compilation_status` | The retained status could not be verified. |
| `compilation status --wait` | `compilation_changed`, `compilation_wait_timed_out` | Retained identity/provenance changed or the wait ended. |
| `compilation download` | `compilation_not_succeeded` | No artifact request was made. |
| `compilation download` | `artifact_unavailable`, `invalid_artifact` | Artifact transport, provenance, Plan/profile compatibility, or integrity failed before installation. An older artifact cannot be upgraded by retry. |
| `compilation download` | `invalid_output_path` | No network request was made; correct only a reported root precondition or choose another absent path. |
| `compilation download` | `materialization_failed` | The verified tree could not be atomically installed. |
| `compilation cancel` | `compilation_cancel_rejected`, `compilation_cancel_unavailable`, `invalid_compilation_status` | Nothing was cancelled, the outcome is unconfirmed, or the response broke its contract; see [stuck Compilation recovery](#stuck-compilation-recovery). |

## Ambiguous mutations

If publication was interrupted, preserve the original folder, origin, private state and files.
Check locally for `.firstdraft/screen-pending.json`. Use its `id` to identify the pending Revision.
A saved request may include Screens or Decisions. To verify scope, parse the journal’s `body` string
as JSON locally. Check for a non-null `manifest` (Screens) and a `decisions` member. Do not print
the contents or alter the file. If the scope is unclear, stop before replay.
Verify that this original scope is still authorized. A hold stops retries too. Run `firstdraft_cli revision publish`
without input flags once to replay that saved request. The CLI reuses its exact ID and contents,
ignoring later edits. With no pending request this is a new publication, so never probe with it.
If the outcome or pending state is unclear, inspect `project status` and fetch the named Revision
when available before proceeding. Preserve `.firstdraft/screen-pending.json` if present. An authorization or
rate-limit refusal on retry can leave the original outcome unknown. Resolve that refusal before
retrying. A confirmed input rejection calls for correction or reconciliation.
An old receipt may predate the current Revision. Verify status against the recovered ID.
Publish any subsequent changes separately when authorized.

For `request_outcome_unknown` with `phase: "compilation"`, preserve the pending Compile request.
Retry the identical `compile` once in the same planning folder, with the same approved Revision,
Analysis, Plan, Screens, output and environment. The CLI reuses its saved request ID to recover
the original job. Stop on a changed pair or `409 request_id_conflict`. Never manufacture a new
key to bypass a conflict. For `local_input_unreadable` on the Compile request journal, preserve it
and recover access before retrying. Clearing it could lose the link to an earlier job.
If `compilation_active` names another job, read its status and verify
the Project, Revision, Analysis and Plan digest before attributing it to this request. Do not
make a third attempt.

After a validated `202` start, act only on an error envelope carrying validated `current.compilation.id`.
`compilation_status_unavailable` permits a bounded read-only status retry; an invalid status or artifact requires
contract reconciliation. After `artifact_unavailable` or `materialization_failed`, preserve that ID and use retained
download into a new absent path once the status or destination condition is ready. Authentication recovery also
resumes from that ID. Report timeout, failed, cancelled, or changed projections at their validated boundary. Never
repeat the Compilation start because polling, artifact retrieval, authentication, or materialization did not finish.

Unknown, absent, malformed, or additional output after removing only recognized complete `First Draft: ` lines is
not a trusted recovery envelope. Preserve local state and avoid guessing whether a mutation happened. An HTTP status
by itself does not prove that an account lacks provisioning or that an endpoint does not exist, and it is not a
basis for a support recommendation.

## Stuck Compilation recovery

A Project allows one active Compilation. A `409` problem with `response.code` of `compilation_active`
can appear in `revision_failed` on publication or `compilation_start_rejected` on Compile.
This is the one exception to reading only structured fields. Take the active ID from the validated
`response.detail`, such as "Cancel active Compilation <id>." or "Compilation <id> is already active for
this Project." Use
that ID only when it is exactly one lowercase UUIDv7, and otherwise stop and report the error. A Compilation usually
finishes in under a minute. For an [ambiguous start](#ambiguous-mutations), follow its one-retry limit
and check the pair before downloading. For a separate blocked request, keep the approved IDs on every
Compile retry. Stop and seek fresh approval if either ID changes. When work has been stuck for minutes,
check the active Compilation first.

1. Run `compilation status <id> --wait`. If the Compilation reaches `succeeded`, `failed`, or `cancelled`, it no
   longer blocks; rerun the command that failed.
2. If the wait ends with `compilation_wait_timed_out` while it is still `queued` or `running`, run
   `compilation cancel <id>`. Cancelling throws away any work it is still doing. Success prints the cancelled
   Compilation in the `compilation status` shape.
3. After the cancel succeeds, rerun the command that failed once.

`compilation cancel` never changes a succeeded or failed Compilation, and repeating it is safe:

- `compilation_cancel_rejected` means nothing was cancelled; `response.code` says why.
  `409 compilation_not_cancellable` means the Compilation already succeeded or failed and no longer blocks.
  `404 compilation_not_found` or `404 project_not_found` means this Project and account have no such Compilation;
  check the ID, directory, environment, and login.
- `compilation_cancel_unavailable` means a network failure, timeout, or server error left the outcome unconfirmed;
  rerun `compilation cancel` or read `compilation status`.
- `authentication_required` means the environment's token is missing or was rejected with `401`; run `start` and
  follow its lines, then repeat the cancel.
- `invalid_compilation_status` means the response broke the Compilation contract; read `compilation status` instead
  of repeating the request.

This recovery applies only to `compilation_active`. It does not change the one-rerun rule for
`request_outcome_unknown`.

## Diagnostic shape

On a Plan import rejection, `plan_check_failed` with status `422` carries `response.source_sha256`
and `response.diagnostics`. For `revision_failed` with status `422`, use `response.diagnostics`
when present. The publication error can instead describe an invalid board or Decisions document.
Locations use either an RFC 6901
`source_pointer` or positive one-based `line` and `column` coordinates. A diagnostic can also contain a typed
`subject`, `related_locations`, and advisory `suggestions`.

The root pointer `""` identifies a whole-document loader check, including numeric-literal range or round-trip
problems. When several literals could explain it, name the candidates instead of guessing.

For each diagnostic:

1. use its stable `code` and location to find the problem in the exact submitted snapshot;
2. preserve warnings and treat errors as blocking that request;
3. evaluate messages and suggestions against the Plan contract and the user's intent;
4. make the smallest well-founded correction; and
5. keep capability gaps distinct from invalid product meaning.

Schema-valid meaning outside current service support is preserved in the exact Head and recorded as a
`service_support_gap` after the admitted graph reaches valid analysis. It was not semantically analyzed. Target
meaning that is admitted but not fully generated is recorded as a `target_support_gap`. Neither class is a reason
to delete intentional content merely to obtain a gap-free response.

## Concurrent replacement

On `409 screen_review_conflict`, `response.current_review` identifies the current Revision, even
for Plan-only work. Compare it and `head_sha256` with `firstdraft_cli project status`. A layout or
report can change without changing the digest. Preserve working files, private receipts and pending
requests. Never adopt the latest ID just to clear a conflict. If the Revision and Head still match
the base, check `project status` for a theme change during publication. Resolve the pending
`overrides` with the owner’s intent. The next fresh publication reads that choice even when the
Revision and Head are unchanged. A replay sends the saved request.
If applying that theme changes a Plan with Screens, reconcile the board and obtain permission to
send it with `--screens`, or pause. Keep unpublished files private.

1. [Fetch](screen-review.md#recover-published-sources) the current Revision and the last verified
   local publication into separate new directories. Include Decisions and assets in the comparison.
   Use `plan migrate` to identify `local_base.review_id` and `local_base.plan_etag` when applicable.
   For older Screens check the original folder's saved selection, including legacy Sketches.
2. Fetch the current Head with `firstdraft_cli plan fetch --output <new-file>` and the folder's
   Plan base with `firstdraft_cli plan fetch --base --output <another-new-file>`. A historical
   `--sha256 <digest>` can supply an independently verified base. A migrated Project or older writer
   can have different Plan and Screen bases. A Plan digest alone cannot establish which reports
   or layout were reviewed.
3. Compare each base with the corresponding local and published inputs in scratch. Preserve changes
   on both sides, including removed files, theme choices and report replacements. Ask the owner
   about overlaps or missing history. Bring the reconciled files back to the original folder.
4. When ready and authorized, run `firstdraft_cli revision publish --after <current-revision> --head <head-sha256>`
   with the [applicable input flags](#publication-and-analysis). Use `none` for a verified absence.
   A changed precondition means compare again. Verify the new receipt and read its matching
   `revision status --revision <id> --wait` before review.
