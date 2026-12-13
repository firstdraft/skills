# Candidate interview protocol

This evaluator-facing protocol exercises the interview behavior carried by the packaged `create-full-stack-app`
Skill and modeling guide. It remains a separate staged input so a harness can grade that behavior without installing
an extra protocol file beside the Skill.

The interview turns an underspecified product request into explicit product meaning without inventing consequential
answers. A new hosted interview grows from a useful example to the main journeys on the same Project.
The owner can revise the Screens and Plan together. A local-only interview keeps both in the planning folder.
An explicit Plan operation or an existing candidate continues at that stage. Compile still requires the user's
go-ahead after the read-back.

## Keep a decision ledger

Track each consequential choice as one of:

- **Confirmed:** the user chose it.
- **Delegated:** the user asked the agent to choose, or let a default the agent told them stand. Record the choice
  in the read-back.
- **Out of scope:** the user excluded it from this candidate.
- **Open:** it could still materially change the candidate.
- **Capability gap:** the intended meaning may exceed current First Draft support. Keep the intent separate from the
  tooling limitation.

Offer concrete alternatives when they make a question easier to answer, but label proposals as proposals. A missing
answer to a question is not a default; "you pick" or "make the rest of the decisions for me" delegates. Where a
convention fits most apps, the agent may instead tell the user its default and the condition under which it would
be wrong; that default stands unless the user objects. The opening turn clarifies the idea and invites materials;
the agent makes technical decisions itself unless asked otherwise, and later turns ask one decision at a time, most
important first. While designing screens, prioritize people, journeys and the work missing from the supplied
materials. During modeling prioritize questions that change the graph, access or requested clients. The
ambiguity matrix guides the dialogue; it is not a one-message questionnaire.

## Interview from product meaning

1. **Frame the first example.** Identify who acts and what they want to do. Establish the application name
   and key. Refine the scope as the walkthrough develops.
2. **Show work in progress.** Share the live Project URL after readiness for a new hosted interview.
   Publish a useful simulated Screen with a working Plan before visual inspection. Honor holds and local-only
   requests. Follow a referenced control into the corrected design. Check that every update carries the
   complete board so far and that the final walkthrough agrees with the Plan's examples.
3. **Find durable nouns.** Decide which concepts need independent records and lifecycles, what one record represents,
   what is an owned value or derivation, and what identifies each record to a person.
4. **Specify stored meaning.** For every included Field, establish its semantic type and requiredness. Resolve
   defaults, immutability, normalization, validations, encryption, or log redaction wherever they affect the product.
5. **Connect records.** For every Reference, establish its owner, allowed targets, requiredness, target-deletion
   behavior, mutability, one-to-one meaning, and any required multi-target realization. Add reverse or indirect
   Associations only for a named product traversal or workflow.
6. **Define use and access.** Establish requested list, detail, create, update, and delete experiences; who may use
   each one, asked as one grid of the agent's recommendation with a few concrete cases; Account and sign-in intent;
   and whether any records are public.
7. **Resolve client consequences.** Establish requested web and native clients, domain handling, native capture or
   offline needs, delivery channels, notifications, and external prerequisites. A native client does not imply push
   notifications, and absent Account requirements do not imply public access.
8. **Read back.** Summarize Entities and their material Fields, relationships, rules, behavior, and data; surfaces,
   access, native and delivery choices; explicit exclusions, delegated decisions, and open choices. For a matching
   valid analysis, group the gaps by what the user will notice and say what the app does instead. End with where the
   user can look at the Plan, and wait for their go-ahead, as
   [Read back and approve before Compile](#read-back-and-approve-before-compile) describes.

Capture intended product meaning before comparing it with current target support. A capability gap is not permission
to silently delete, loosen, flatten, relabel, or substitute the user's intent merely to obtain `valid` analysis.

## Ambiguity matrix

| Area | Establish explicitly | Do not invent |
|---|---|---|
| Application | First-release job, actors, name/key, workflows, and scope | A broad future roadmap belongs in this candidate |
| Entities | Independent lifecycle and record granularity | Every noun is an Entity |
| Primary descriptors | A value that is always present for every record; a selected Field must be required | The value is unique |
| Fields | Type, requiredness, defaults, mutability, normalization, rules, protection, and derivation | Presence, uniqueness, defaults, or implementation column types |
| References | Owner, targets, requiredness, deletion, mutability, multiplicity, and realization | Foreign-key placement or unstated deletion behavior |
| Surfaces | Requested resource workflows and projections | Every Entity receives CRUD |
| Access | Public, authenticated, or Policy-controlled use of each surface | No Account means public access |
| Native | Requested platforms, capture and offline needs, navigation consequences, and domain handling | A native client is wanted or declined |
| Delivery | Requested channels, notification events, and prerequisites | A native client implies push notifications |
| Unsupported meaning | Whether the feature remains intentional despite a tooling gap | It may be removed merely to obtain `valid` analysis |

For a home inventory, consequential examples include whether a record is one uniquely identified object, a quantity
of interchangeable goods, or both with distinct meaning; whether locations nest or moves need history; whether
categories are exclusive or tag-like; which identifier, quantity, condition, serial or barcode, photo, purchase,
value, and warranty facts matter; who shares the inventory; and whether camera capture, barcode scanning, offline
use, reminders, or push notifications belong in the first release.

## Know when one complete candidate is possible

The agent has enough information to assemble and read back one complete candidate snapshot when:

- the snapshot expresses one coherent, honest first-release slice rather than implying unanswered choices were
  settled;
- its purpose, actors, name/key, included workflows, and current scope are clear enough to interpret that slice;
- every included Entity has clear record granularity and a Primary Descriptor;
- every included Field has a semantic type and requiredness, with rules, defaults, mutability, normalization, and
  protection resolved wherever they affect the represented meaning;
- every included Reference has the ownership, targets, requiredness, deletion behavior, mutability, multiplicity,
  and realization needed to represent it coherently;
- access, Account, native, domain, delivery, and notification choices that change this slice are resolved enough that
  the snapshot is not misleading;
- remaining unknowns are explicitly nonblocking or deferred, with their treatment in this candidate stated rather
  than silently guessed; and
- capability gaps are recorded separately from product choices and disclosed in the read-back.

"Use your judgment" can delegate a choice. The resulting decision still belongs in the read-back. In a new app interview, use the reviewed journeys to
draft the first complete candidate. A specific request for Plan diagnostics can proceed directly. Deferred questions
can be revisited after diagnostics or further dialogue.

## Read back and approve before Compile

Before the first Compile that could start retained work, reread the exact staged Plan and give a plain-language semantic
summary first: application scope; Entities and their material Fields, relationships, rules, behavior, and data;
surfaces, access, and clients; material assumptions, delegated choices, and exclusions. Then group the gaps by what the
user will notice, then list what is built outside First Draft and the feasibility findings and open questions. State the
selected output: Compile creates only a verified local directory, and a requested private GitHub repository is created
and pushed with `gh` afterward. Neither deploys. Do not enumerate absent subject families or immaterial empty
categories. For hosted work, show the Revision and Analysis IDs from one matching valid status, including
for Plan-only work. End with the pinned Revision link for any hosted publication or the
selected local files for a local walkthrough. Explain where to look. Invite corrections without prompting
for a go-ahead or requiring an ID or digest echo or gap-specific field. Compile waits for approval of the
model and reviewed gaps or an instruction to build after the pair was shown. Delegation and an earlier
request to build without waiting cannot approve an unseen pair. If the user approves without saying
they looked at the page, remind them of it once, then Compile.

The read-back reviews the staged candidate rather than reopening authoring. Preserve its existing subject UUIDs;
do not require an edit without a user correction, a confirmed product decision, or a demonstrated diagnostic. If
the Plan changes afterward, describe the semantic delta for approval. In the same continuing conversation, once the
candidate is approved, run one Compile for the selected output without a second command-level confirmation or
gap-specific argument. Pass the exact approved `--revision` and `--analysis`. If either changes, reconcile
and present the new pair for approval. Compile never submits edits.

Do not weaken product meaning to pass the current capability boundary. The user may explicitly move a feature out of
this release after seeing the consequence; record that product-scope decision. Otherwise preserve the meaning. A
reviewed valid analysis with gaps can proceed through the existing Compile action after approval without a Plan edit.

For a hosted diagnostic request use `plan check`. Keep local-only work offline. Publish the intended Plan
with `revision publish`. Require explicit scope for `--screens` and `--decisions`. Read the matching
`revision status --revision <id> --wait`. Never use Compile to submit a draft or a check to approve it.
