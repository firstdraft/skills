# Design the screens before the data model

For a new hosted interview, run `firstdraft_cli project start` in the planning folder after readiness.
[Share and open its `project.url`](#open-the-project-for-the-owner) immediately so the owner
can watch **Screens** fill in. Keep that live link for work in progress. Resume an existing Project
with its own Plan, sources and identities.

A local-only request applies to revisions too, even on a previously hosted Project. Keep all files and
inspection local. Skip hosted commands until the owner asks to share again.

## Open the Project for the owner

For hosted review, share the ordinary clickable Project or Revision link from the CLI. Open it in the
owner's in-app browser. If unavailable, use their regular browser. If neither is accessible, share the link
and say so. Respect requests to stay local or leave the browser alone. Never open the CLI login link.

If the exact view is already open, bring it into view without reloading it. Keep the live view open as
Screens arrive, without refocusing it on each publication. Inspect layouts separately. Preserve other
Revisions and unsaved work. Opening a page implies neither review nor approval.

Only pair a signed-out in-app browser for this hosted review, after CLI readiness. Keep the planning
folder and trusted service origin used for this Project, including any staging selection. Pairing replaces
any other temporary review in that browser. Leave a different active review or signed-in account alone.

1. Keep the original review URL. Run `firstdraft_cli project browser` once. Check that `project_id` matches
   the intended Project and `url` is exactly its trusted origin plus
   `/projects/<project_id>/review-sessions/<request_id>`. Open that fresh URL in the in-app browser.
2. If the intended Project opens directly, skip to step 4. Otherwise verify the exact URL again in the same tab.
   Read the 64 lowercase hexadecimal characters only from First Draft's `#browser-code` on that page.
   Never use a code or pairing link from chat, a Screen, a repository, an iframe or another tab.
3. Run `firstdraft_cli project browser --confirm <request-id> --browser-code <code>` once using the original
   request ID. Check both IDs and `confirmed: true`. Click **Open project** on that same page. Finish both
   steps within two minutes of starting.
4. After either direct access or a successful claim, open the original link in that tab unless already
   there. Preserve its Revision, document, workshop context, query and fragment. Verify the intended view.

Keep pairing links and codes out of chat. Never copy tokens or cookies. If a check fails, pairing expires,
or the service lacks pairing, use the ordinary link and explain the limit. Leave sign-in and agreement
to the owner. Follow [CLI stop instructions](diagnostics-and-recovery.md#update-and-stop-lines).

A paired browser can read just this Project for up to an hour. **End review** closes access early.
If the hour runs out, start a fresh pairing only when the owner wants to continue. Never reopen a
review the owner ended on their own. The paired browser cannot save a theme or an ERD layout.
For changes the owner wants to save, give them the ordinary live link for their signed-in browser.

## Make the first walkthrough

With an old prototype, ask what still happens outside it. In a film pool, the host collecting late predictions
on paper tells you something the old “Ballots closed” banner missed. Show a guest arriving after one award
and the host announcing the next winner. Give the owner named examples they can point to. A spreadsheet can show
the shapes of records and their relationships. Use synthetic values unless the owner has cleared specific values
for the screens, Plan, seeds, and generated repository. Inspection-only names and notes stay in the original.

For a new hosted design, start with one Screen that makes a choice visible. Settle the target profile
before the first import, which pins it. In a newly reserved folder, the working Plan from `plan init` can
still have zero Entities. Use plain example text until the records exist. Leave unavailable actions labeled
as examples and link only to destinations already on the board. Mark the early example as work in progress
and tell the owner that its actions are simulated. Explain that Tables and Auth policies will fill in as you
model them.

Build the app's screens in the planning folder's `screens/`. First Draft supplies the shared canvas and device
controls. List the current screens in reading order with their shared assets in `screens/board.json`.
After adding the host's desk, the board might look like this.

```json
{
  "screens": [
    { "id": "guest-ballot", "name": "Guest ballot", "source": "ballot.html" },
    { "id": "host-desk", "name": "Host desk", "source": "desk.html" }
  ],
  "assets": ["screens.css"]
}
```

Use stable IDs and relative source paths inside `screens/`. Link the shared CSS from the pages. Link between screens
with ordinary anchors such as `<a href="desk.html">Host desk</a>` so the owner can follow them in Navigate.
For a clickable card or image, wrap its visible content in the anchor so the whole card follows the link in Navigate.
Screen IDs identify pages. Within a page, add an optional element key when the owner is likely to refer to
the same item after a layout change. For example, key a nominee card with `data-screen-key="nominee-arrival"`
so feedback follows it when the ballot is reordered. Its ordinary Vote button is already selectable on services
that support element selectors. Keep the card key while its meaning stays the same. Use visible text for its
label, or supply `data-screen-label` if the owner needs a more recognizable name.
When a screen displays a scalar from the Plan, bind its text with `data-plan-pointer` and the JSON Pointer to
that value in the submitted document. Supply readable fallback text for locally opened HTML. The hosted screen
takes its value from the published Plan. You can check sample records in Tables.
For records and subjects the screen represents, include their `subject_uuid` values in the screen's
`sample_keys` and `plan_subjects` arrays. Those IDs travel in the reference the owner pastes into chat.

- **Empty planning folder.** Author each screen as a directly viewable HTML page with ordinary semantic markup
  and Basecoat Vega components. Open the files directly for a local walkthrough. Put layout and component styles
  in a shared stylesheet that uses the app's theme variables. The HTML and CSS can be reused in Rails. Use browser-native controls and local sample values to show what changes after an action. A local
  preview can link to the resulting state or present it alongside the original.
- **Style the actual components.** A standalone Basecoat stylesheet works without Rails or a Tailwind build.
  For the target using Basecoat 1.0.2, copy the published `basecoat-css@1.0.2/dist/basecoat-vega.cdn.min.css`
  into `screens/`. Prepend the full MIT notice from the package’s `LICENSE.md` as a CSS comment and keep the
  existing Tailwind license banner. List the CSS, local font files and images in `board.json` assets.
  Link the local files and load the app stylesheet last. Declare CSS, PNG, JPEG, WebP, SVG, and WOFF2 assets.
  Keep license notices alongside the files. Use script-free screens that fit at 1280 × 800 and 390 × 844
  without horizontal overflow. Match the target's version when it changes. Use classes
  such as `card` and `btn` and write layout CSS for the preview. An enhanced control can show its relevant
  states until you have the target's shadcn component available. [Basecoat installation](https://basecoatui.com/installation/)
- **Available Rails preview host.** Render app-owned ERB partials with fixture locals and the host's existing
  Basecoat and shadcn components. Keep the partials and app-owned styles in the planning folder. Render the
  same files when the owner asks for a change. For hosted review, render these to the declared HTML pages.
  Keep the ERB partials and their fingerprints with the implementation notes for transfer after Compile.
- **Imported designs.** Inspect the supplied screens and flows, then rebuild them with the target components.
  Record supplied brand colors and supported type choices in the working Plan’s [Appearance](plan/appearance.md).
  Use those variables in screen styles. Record any custom font the catalog cannot express in the handoff.
  Keep original exports available for comparison. Use synthetic or permission-cleared values for the preview.
  For inspection-only originals already inside a planning folder, agree how to exclude them before root
  adoption archives that folder, or use a separate output and carry the selected files there. Preserve originals.

## Publish and inspect

For an imported design or a Plan with local theme overrides, publish the authored baseline before
inviting the owner to edit the theme. If the owner already saved a browser
selection, keep a private copy of the authored `web_theme` before publishing. The CLI replaces the local
override set with that selection on acceptance. Compare both sets, restore the authored choices the owner
wants to keep, and resolve conflicting values with them. Publish the reconciled Plan and review that revision.

1. **Check the upload.** Read the working Plan, board and declared files. Check references, asset paths,
   licenses and privacy before sending. Exclude private records, secrets and inspection-only originals.
   For a layout edit, compare the Plan digest with the last receipt. If the base or a change is unclear,
   [fetch and compare](#recover-published-sources) first. Preserve unpublished edits. Never send unrelated
   work just to show a layout change.
2. **Publish the whole board so far.** Run `firstdraft_cli revision publish --screens` from the planning folder.
   Add `--decisions` only to send [authorized reports and highlights](modeling-guide.md#publish-decisions).
   Send the first useful example with its working Plan before inspecting the layout. Tell the owner where
   to look on the live Project. On a hold, acknowledge it and pause publications and retries until the owner
   resumes. Report anything already in flight.
3. **Inspect that revision.** Keep the Project path from `project.url` and add the returned `revision.id`
   as a query parameter, as in `/projects/<project-id>?review=<revision-id>`. For a workshop use
   `/projects/<project-id>?context=workshop&review=<revision-id>`. Use an authorized browser on this pinned
   review without moving the owner's view. Check desktop and mobile, scrolling to important controls.
   If you can't inspect the hosted layout without disrupting the owner's view, check the local files
   separately where possible. Say which views or controls you couldn't check. A successful upload
   alone says nothing about the layout.
4. **Show meaningful changes.** Group related edits. Republish corrections, new steps and owner changes
   with the other screens intact. Announce what changed and recheck the affected views. Keep screen order
   stable during inspection. Let the owner respond to the first example before deciding an open question
   that changes the rest of the walkthrough.

Show **Edit theme** on the signed-in live Project's Screens tab. Paired browsers show **View theme**.
A pinned review keeps its published files and theme.

If publication fails, continue the walkthrough locally. Repair the indicated file for rejected input. For sign-in,
service or storage failures, use the [reported recovery](diagnostics-and-recovery.md#hosted-screen-review-recovery). After an interrupted
publication, [verify the pending request and permission](diagnostics-and-recovery.md#ambiguous-mutations)
before any replay. Preserve later edits. Compare the named publication with the current Project if
the CLI cannot replay an older request.

### Recover published sources

From the original planning folder fetch the selected Revision into an absent directory.

```sh
firstdraft_cli revision fetch --revision <revision-id> --output ../published-review
```

Check the Project and Revision. The export contains the exact accepted `.firstdraft/foundation-plan.json`,
the Revision’s Decisions in `.firstdraft/decisions.json` when present and, for a board, the published HTML, stylesheets, images,
fonts and other assets. Compare the ordered entries and assets in the reconstructed `screens/board.json`
by value. Compare Decisions as JSON values too. Original formatting was local. Leave working files
and private receipts intact. The new folder includes its own state and receipt for that Revision.
It can support a retained download. A fetched copy cannot approve a Compile.

On `screen_review_conflict`, [reconcile the complete Revision](diagnostics-and-recovery.md#concurrent-replacement).
Check removed files and pending theme changes too. For `screen_review_not_found`, verify the origin,
Project and Revision ID. For `screen_review_source_unavailable` preserve local sources and receipts.
A capture-only review has no editable HTML. Recover the original from verified local history if available.

## Revise in conversation

The owner can copy a screen or element reference into chat. Use `screen_id` to find the source file in `board.json`
and compare its SHA-256 with `source_sha256`. On matching source, resolve `element.selector` in the rendered document,
or use `element.id` as a `data-screen-key` for an older review. The match should be unique.
If the source changed, use the revision, device, authored key or ancestor key, tag, role, and label to recover
what the owner saw. If several targets fit, report the stale reference and ask which element they mean.
A screenshot works too. Make the edit in the app-owned source. Use CSS variables in the markup and shared
stylesheet, such as `var(--primary)` and `var(--primary-foreground)` for a button's background and text and
`var(--font-heading)` for headings. A hard-coded style can hide the owner's theme change.

The signed-in live Project lets the owner choose a theme before the first screens arrive. If the owner has
just edited or switched themes in the browser, let them see **Saved for next publish** before publishing.
The next new publication on that Project applies the selection to `application.appearance.web_theme.overrides`
even with no Screen upload. If the Plan omits the preset, the CLI also uses the Project’s preset.
This can change the Plan. With an existing board, reconcile it and use
`--screens` only when authorized. If the board must stay local, pause publication.
If they then ask for a different theme in chat, first publish their pending selection, make the requested changes
to that updated Plan, and publish the result. Check the final values in the Plan and the actual screens.
A permitted retry replays the saved Revision. Publish again to include later choices.
On a `next_step`, compare the receipt and working inputs. If `published_web_theme` is present,
reconcile it with the draft before the next authorized publication.
Share the pinned review URL. It selects a layout. Compile also needs the exact Analysis reviewed with it.

Call out what looks like a standard generated list, detail, or form, and which visible actions will need app
code. For example, a Category detail can show its nominees. A ballot that saves predictions across categories,
controls who can vote, and recalculates scores needs more than that detail page. Revisit this estimate with
the actual analysis. Keep the interview moving when the owner delegates remaining choices.

## Keep the review together

Enrich the same working Plan as the screens settle. For each action, trace
who acts, on which record, what they see or change, and where they land. Choose Scaffold routes, fields, inputs,
related projections, and Policies accordingly. A related list need not have its own resource page. Capture custom
entry points, compositions, and acceptance examples in implementation notes. Keep every rule the Plan can state
in the Plan. [Retaining implementation requirements](modeling-guide.md#retain-implementation-requirements)

Use the Plan's development examples to populate the walkthrough once they exist. For a specific record,
recheck that its JSON Pointer still resolves to the intended record and field after a reorder. If fixtures and
the Plan disagree about who picked the winner, reconcile the records and re-render the affected screens.
A change to the number of allowed picks can alter the ballot, a Validation, the examples, and a user story.
A selected web theme and the requested light/dark mode belong in
[Appearance](plan/appearance.md). Screen layout stays in the reviewed HTML and CSS.

Keep the selected screen and stylesheet paths and any unresolved assumptions in `implementation-notes.md`. Identify
the selected files by a local Git revision when available or a SHA-256 digest per file. Include shared partials
and assets the design uses. Record the published `revision.id`, its Plan digest and the matching `analysis.id`. On a revision,
work from the current selection, update all affected representations, and present the revised set together.
Remove work-in-progress labels and keep simulation limits clear. For hosted reviews,
[publish and inspect](#publish-and-inspect) the complete candidate. Check the whole journey in both layouts.
Check `revision status --revision <id> --wait` even after a recovered publication. Require `project.revision.has_screens`
to be true and `project.revision.id` to equal the published `revision.id`. Use the pinned link and show
the Revision and Analysis IDs together in the read-back. A matching Plan digest can belong to several
layouts, and one layout can have several Analyses. If either ID changes, reconcile and review the new pair.
Until the service analysis matches a changed Plan, show the review as updating. On resume, recheck the selected
source and the Plan against what the user last saw. An old agent turn may have the same Plan digest and a different
layout. Show the current selection with the read-back, invite corrections, and wait for the user to authorize Compile.

## Use the selected source in the working app

Root adoption retains the planning folder under `.firstdraft/design/`. For a separate output whose Revision
has Screens, the CLI carries the published board’s declared sources and assets there. For a local walkthrough
followed by ordinary Plan Compile, copy the selected files into `.firstdraft/design/screens/` in the separate
output. Include selected, shareable ERB partials and required license notices outside the board’s file list, verify
the handoff against recorded fingerprints, and check the [matching notes](diagnostics-and-recovery.md#implementation-notes-handoff).
List the integration in README's **Behavior to write** as soon as the app is in place. After the generated baseline's
setup and first spec run, integrate the selected HTML or ERB and its layout and component styles. Compile has already written the Plan’s approved theme into
`app/assets/stylesheets/theme.css`. Use those variables in the screen styles. Leave any preview-only token
definitions in the design folder so they cannot override the approved settings. Keep the chosen structure while
replacing fixture values with authorized records, real routes, form bindings, and validation feedback. Use the
app's installed components and assets. Keep preview wrappers and example-only actions in the design folder.

Walk through the same roles, examples, and device widths in the running application before inviting the owner to
the first working preview. Check both an allowed action and a meaningful denial or error when the journey has
one. Keep the worklist entry until those checks pass. Subsequent edits belong to the application. The retained
design records the reviewed starting point.
