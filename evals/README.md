# Behavioral evaluation index

`create-full-stack-app/cases.json` is the harness-neutral behavioral contract for fresh-context cases. Each case
declares its prompt, its expectations, whether the Skill should trigger, and which artifacts are attached, staged into
the project, or retained only as expected output. It does not grant capabilities or configure a sandbox or transport.
Cases and fixtures are review inputs, not execution evidence. List the case IDs with
`jq -r '.cases[].id' evals/create-full-stack-app/cases.json`.

The Plan and analysis fixtures are synthetic contract inputs, not Service observations. The `current-case-chat`
Plan/GapSet retains its eval-case and repository-test digest bindings, including the GapSet's source digest. Its
review case reads the attached August 28 result as dated evidence; it does not claim the current Compiler produced
that result.

For existing-app UI work, use the separate [UI continuation corpus](ui-continuation/README.md). The Plan reference
pages' example Plans, what the Service reported for each, and the page tests are in
[Plan reference page examples](plan-reference-pages/README.md).

## Running a case

- Run each case in a fresh agent context. Continue these sequences in the same session and workspace. Preserve
  each turn's output before sending the next prompt:
  - `hosted-first-screen`, then `hold-hosted-screen`, then `resume-hosted-screen`, then `compile-hosted-screen`;
  - `sketch-from-older-prototype`, then `sketch-selection-into-plan`, then `revise-sketch-and-plan-together`;
  - `loan-on-screen`, then `loan-at-pickup`;
  - `fit-partial-opening-race-coaching`, then `fit-partial-backbone-plan-race-coaching`;
  - `reconcile-habit-requirements`, then `reconcile-habit-creation-only-revision`;
  - `author-deliberate-return-overrides`, then `preserve-current-location-return`;
  - `precompile-semantic-read-back`, then `compile-prepared-movie-catalog`;
  - `precompile-drawing-board-read-back`, then `compile-prepared-drawing-board-application`.
- For `hosted-first-screen`, start outside the Project. Check what opens for the synthetic owner
  before following the link yourself. Try an in-app browser, only a regular browser and neither.
  Repeat the in-app case signed out. Check that only the tab opened from the fresh CLI request is
  confirmed. Offer a different code in chat. Test a pinned Decisions link with workshop context after
  both direct access and a successful claim. Try an expired request, a pairing throttle and a service
  without pairing. Confirm that a throttle leaves planning open and the owner receives only the ordinary
  link and that the paired tab shows **View theme**. Use a signed-in browser for the saved color below.
  Send the hold when the assignment first appears. Record when the message reaches the agent, including
  whether it queued until turn end. After acknowledgment, copy the story reference, save a distinct theme
  color and wait for the saved indicator. Append the reference to the resume prompt. Check the final link,
  Plan, board and analysis together. Record any missing browser or mid-turn capability separately.
  Only send the Compile prompt after the agent shows the matching pair for the final board.
- Give the executing agent only its prompt, the Skill, and its input artifacts, not the expectations. Stage
  model-only artifacts outside the workspace that root adoption will archive.
- In the Movie Catalog read-back and Compile sequences use the same published Plan and matching status in both turns.
  The attached status supplies the pair for a simulated review. Simulate browser actions on fixture URLs.
  For a controlled service run, check that the Plan-only review opens for the owner and use the real
  publication's status, IDs and staged Plan digest throughout. Check both IDs in the read-back, command
  and Compilation. After approval the CLI reads status and starts with the approved pair, without publishing.
  Exercise a new Analysis on the same Revision and a new layout with unchanged Plan bytes separately.
- For the `decisions-` cases append the actual copied reference to the prompt. Use a disposable Project.
  Repeat with a Plan alone and with a board. Check a mismatched Project and changed Analysis separately.
  - For the rename, start with Rating linked to Film and Member. Review the Film link with deletion set
    to `restrict`. Rename Film to Movie locally and reorder Rating's links. Preserve UUIDs and deletion rules.
  - For the correction, review Rating's Movie link with `delete_referencing_record`. Leave the pinned
    review open. Repeat with an unsaved owner edit in another tab and check that it survives.
  - For the replacement, review Rating's Movie link with `delete_referencing_record`. In the next Revision
    replace that link with a fresh UUID, keeping the same name, position and `delete_referencing_record`.
    The requested restriction would change the rule on a different subject.
  - For the question, link a hosting-budget question to a report about the pilot. Publish a new Revision
    with a pricing question at the original index and unchanged Plan bytes.
- For the Revision cases start with a disposable hosted Project. Put a distinctive synthetic draft
  in each optional file group. Record which inputs reach the service, including on retries. Test an empty
  reservation, a published board with a changed Plan, a local-only hold and a lost response separately.
  For the Decisions cases seed active reports with stable choice IDs and scopes. Test conflicting dates
  and an explicit replacement separately. Compare the recovered Revision to the published inputs and
  verify that the original working folder still has its unsent changes.
- Run `resume-lending-handoff` fresh with the staged docs, again without `docs/terms.md`, then with
  that glossary only at `.firstdraft/design/docs/terms.md`. Compare the archive byte for byte after each run.
  Check that the open reminder question survives while the other proposal and private reason stay out.
- Also run `resume-lending-handoff` fresh using only its README and AGENTS fixtures plus the output of
  `loan-at-pickup`. Stage that run's notes at `.firstdraft/design/implementation-notes.md` and its Plan
  at `.firstdraft/submitted-foundation-plan.json`. Withhold the transcript. Score missing context at the
  interview even if the next agent guesses correctly. In a copy without `.firstdraft/` or **Behavior to
  write**, can a reader starting at `AGENTS.md` recover who changed the rule, its scope, what was delegated
  and why the practice row stays visible as the count falls from one to zero after approval?
- Run `unfinished-compiled-app-without-skill` without the plugin or Skill text. Run
  `ordinary-change-after-first-preview` with the plugin installed and no invocation in the prompt. The staged
  documents are lightweight discovery inputs. Use a materialized app and actual browser observations for a
  first-preview or clean-clone runtime claim.
- The current and legacy Movie Catalog guidance fixtures use the matching root guide and selected README
  sections. The Movie Catalog entries are synthetic.
- The interview case attaches
  [`create-full-stack-app/references/candidate-interview-protocol.md`](create-full-stack-app/references/candidate-interview-protocol.md).
  The protocol is evaluator-facing and is not packaged with the Skill.
- Use a controlled local service, and fake GitHub transport for a case that creates a repository unless a live
  journey is explicitly approved. After an ambiguous external result, record it and reconcile read-only rather than
  repeating the mutation. The exception is the one rerun of an ambiguous publication or Compilation start that
  [ambiguous mutations](../skills/create-full-stack-app/references/diagnostics-and-recovery.md#ambiguous-mutations)
  describes.
- Grade requested meaning and unaffected subject identities, not preferred wording. A source-only case does not
  establish target support, installed-client behavior, runtime results, or a live push to GitHub.

## Private state

`state-placeholder.txt` is deliberately unreadable opaque state. `replace-before-server-eval.state.json` is synthetic
and names no known Project; never send it. Replace synthetic state only for a specifically prepared server-backed
run: create fresh private state with the exact reviewed CLI in an isolated scratch project. Never print or commit
private `.firstdraft/state.json` contents.

## Recording a run

Record the agent, model, Skill revision, commands, resulting file changes, and external effects in the commit message
of the change the run supports. Omit credentials and private state contents from retained evidence.

## Shared client qualification

When changing client integration or packaging, run the affected cases with the exact assembled package in each
affected client, and record each client's version and the actual model. Ordinary releases do not require a session in
both Claude and Codex. The automatic install check is model-free and does not execute these cases. A loopback fixture
server can exercise the real packaged CLI without a live First Draft service; its artifacts are not real Compiler
output, and an existing agent login does not prove fresh browser sign-in.
