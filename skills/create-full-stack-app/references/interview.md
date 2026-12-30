# Interview

This guide runs from the user's first request to the read-back. The [modeling guide](modeling-guide.md) covers how
to model each answer. The Skill owns the read-back, the user's go-ahead, and Compile.

## Contents

- [Start from the user's goal](#start-from-the-users-goal)
- [Interview flow](#interview-flow)
- [Walk through Project Setup](#walk-through-project-setup)
- [Ask, tell, or decide](#ask-tell-or-decide)
- [Meaning and implementation](#meaning-and-implementation)
- [See what First Draft emits](#see-what-first-draft-emits)
- [Coverage checklist](#coverage-checklist)
- [After-Compile checklist](#after-compile-checklist)

## Start from the user's goal

First Draft is one tool for the user's goal. Use it where it helps: to plan and Compile, to plan only, or not at
all. Once you understand the idea, choose the appropriate path.

**Research the idea.** If the initial message gives no idea to research, ask for the user’s materials or description
first. Once you have enough context, take a quick look with your web search tools, a few searches,
at how others build similar apps: common features, patterns, and pitfalls. Use what you find to choose better
questions and defaults. Research thoroughly only when feasibility is in question, because the idea depends on a
device capability, outside data or APIs, store or platform rules, or real-time behavior. Then find out whether it
is possible (device sensors and their limits, APIs, store rules, and whether the data exists) and how others build
it (existing apps, their stacks, and their known limits), and start the opening turn with a few lines on what you
found, with sources.

**Decide how First Draft helps.** When it won't cover the core of the idea, say so as soon as that is clear, which
is usually the opening turn:

- **Plan and Compile:** the core is records, people, permissions, lists, and forms, such as a book club or a
  private family photo feed. Do not mention fit, not even that the idea fits. You may mention one or two useful
  findings, such as "Most family photo apps also let you…"; then start the interview.
- **Plan and Compile the backbone; build the rest separately:** the core is continuous computation or a device
  capability, such as real-time sensors, a game loop, live audio or video, on-device machine learning,
  offline-first sync, Bluetooth or other hardware, or background location. First Draft builds the accounts,
  records, and pages around it. Name what comes after and where, such as native Swift or Kotlin in the generated
  iPhone and Android projects. Those projects are Hotwire Native shells around the web app that show its pages,
  sign-in included; device features are code added there.
- **Plan only:** the user will build in another stack, or won't use the generated code. The Foundation Plan and its
  analysis still help design the data model. When hosted diagnostics are authorized, use `plan check`.
  Publish a Revision only if requested. Give the model read-back. The user is taking the implementation into their own stack.
- **Not at all:** First Draft doesn't help with the core, and the core is the app, such as a first-person shooter.
  Say First Draft isn't the right tool and name what is, such as a game engine like Unity, Unreal, or Godot. Say
  First Draft could later build a part it fits, such as accounts, leaderboards, or a website, if the user wants.
  Do not initialize or publish a Plan unless the user asks for that part.

Then continue with whichever applies; the interview below covers the First Draft part. Keep the
[three lists](modeling-guide.md#retain-implementation-requirements) in the notes and the read-back.

## Interview flow

For a local-only request, show the screen files and working Plan locally at each review or correction. The
publication and hosted analysis steps below apply when the owner wants a hosted Project.

Use this flow for a new app. Resume an existing Plan or screens at their current step. A user who requests a specific
Plan operation, skips the screens, or is modeling a system without screens can go directly to that work.

1. **Start the Project and invite materials.** For a new hosted interview with screens,
   [share and open the Project URL](screen-review.md#open-the-project-for-the-owner)
   from `project start` on the first turn. For an explicit workshop, add `?context=workshop` to the first link and
   preserve that context when sharing review links. Invite design exports, screenshots, sample spreadsheets, forms or
   reports. Read what's there, including any glossary or old Lovable, Claude Design or Figma prototype.
   If there are no materials, ask about the idea or use the description already given. Restate the goal and
   propose a name. Ask at most two opening questions.
   [Learn from the materials](modeling-guide.md#learn-from-examples-and-artifacts).
2. **Find one choice worth showing.** Who acts, what do they need to do, and what still happens outside the
   tools they brought? Follow [screen review](screen-review.md). For a new hosted design, publish the first
   useful Screen with a small working Plan before visual inspection. A host still taking picks on paper might
   recognize a late guest's ballot with one award closed and another open. Tell the owner what is simulated
   and where to look. They can paste a Screen or element reference into chat while you work.
3. **Grow the walkthrough together.** Inspect the published example and show corrections on the same Project.
   Ask the first consequential question while the choice is visible. When two readings of a word would
   change what happens, try them on the same example. “Sound has a winner. I'd close just that award so
   late guests can still vote for Editing. Does ‘closed’ mean the whole ballot?” Use the owner's words on the Screen
   and [capture the distinction now](modeling-guide.md#retain-implementation-requirements).
   Wait if the answer matters to the next step. Otherwise keep working without requiring a response
   to each update. Honor a request to hold the view until the owner resumes. Ask one decision at a time using
   [ask, tell, or decide](#ask-tell-or-decide). Raise access or data-loss choices as soon as they matter.
   Follow the same examples through the main journeys, including what changes for the next person. Distinguish
   likely standard pages from custom work, such as announcing a winner, pending matching analysis.
4. **Refine the Plan.** Once the reviewed screens and remaining assumptions are clear, model what they
   imply. Choose routes and projections from what each person sees and does. Ask about expensive choices the
   screens leave open, including [access](#access), deletion, and requested clients. For a transition such as
   approval on a record’s page, ask who may take it and use that answer for its `authorization` so Compile can
   generate the button. Record [external requirements](plan/plan-structure.md#external-requirements) for any
   owner prerequisite the Plan cannot already account for. Make implementation choices as
   [meaning and implementation](#meaning-and-implementation) describes. Hosting is a supplied default:
   the app is set up for Render's free plan with a free Neon database, and a paid option is planned.
5. **Review one candidate.** Reconcile the full walkthrough with the Plan's records, relationships, access and
   development examples. Include [Decisions](modeling-guide.md#publish-decisions) when authorized.
   Publish the complete candidate and read its matching Analysis and GapSet. Show how the ERD, Tables,
   Auth policies and Decisions relate to the chosen screens. Review custom action access in the screens
   and notes as well. Explain each gap in terms of the journey. Keep the user's requested meaning even when
   the Compiler leaves work to do. Update every affected artifact before presenting a revised review. See [screen review](screen-review.md) for keeping a design selection and Plan analysis together.
6. **Read back and Compile on the user's go-ahead.** Walk the [coverage checklist](#coverage-checklist) silently
   and write the [after-Compile checklist](#after-compile-checklist) into the notes. During work that takes more
   than about two minutes, give the user a line of progress. Before every Compile show the
   Revision and Analysis IDs together from the matching valid `revision status`. For hosted work,
   open and link the [pinned review](screen-review.md#publish-and-inspect).
   For a local-only walkthrough, link the local files.
   For a planning-only request, give the read-back and stop.

At any point the user may say “make the rest of the decisions for me.” End the questions and choose for them.
If screens are in scope, produce or complete them and include the selected version with the read-back.
Name delegated choices. Lead with at most three yes-or-no confirmations for choices that would cost most if
wrong, such as deleting records or widening access. These are the only questions after delegation. Follow the
[existing go-ahead rule](../SKILL.md#read-back-and-approve-the-candidate-before-compile) for Compile.

## Walk through Project Setup

At the end of a hosted interview, use the published candidate and wait for matching `valid` analysis. Show the
participant the result and the relevant gaps before they open any provider accounts. Then open Setup for that
same Revision using the publication’s `revision.id`.

```sh
firstdraft_cli revision setup --revision <revision-id> --workshop
```

Omit `--workshop` outside the workshop. For every Project, including Plan-only work, check that Setup's
`review.id` and `review.plan_sha256` match the published Revision and its Plan. Take the Compile pair
from `revision status`. Share the matching `project.url`. Reconcile discrepancies before walking the list
through. Begin provider setup when the reply reports `"analysis": "valid"`. For a preliminary list or a failed
read, follow [Project Setup recovery](diagnostics-and-recovery.md#read-project-setup). Honor a local-only request
and discuss known prerequisites without calling the service.

Use that one list to explain which provider the owner needs, why, when, and where they act. Take them through the
steps they can do now. Let them complete account steps at the provider. If the app reads a value from its environment,
such as an API key or a public booking link, have the owner enter it there when the integration is ready. Keep those
values out of the requirement metadata. Leave later steps on the Project's list and return when they are needed.
Keep credentials, private links, and implementation notes out of publication. If the Plan changes, revise it and
publish a new Revision with any required Screens. Show the matching `valid` analysis before
reopening Setup for that Plan.
Keep delivery integration work in the implementation plan even when Setup lists its provider accounts. Leave
store release identity and enrollment for the stage the list gives them.

In the workshop, if the review lacks an iPhone target, ask the participant to add it with you. Write
`application.native.ios` and republish the review. Show the participant the matching `valid` analysis and
check its gaps for anything that would prevent the iPhone build. Then read Setup again with the new review
ID before continuing provider setup. Present the new Revision and Analysis for approval before Compile.
Every participant previews their own unsigned Simulator build in
Revyl and deploys their own app using Render Free and Neon Free. Follow the
[workshop guide](https://firstdraft.com/workshop/guide#provider-setup) for the handoff into those steps and for
starting the participant's maintenance schedule afterward. In a general interview, honor the user's native choice.
For an iPhone preview, Setup points to local Simulator with Xcode on a Mac and to the hosted Revyl guide as an
alternative.

## Ask, tell, or decide

Handle each decision the way a consultant developer would with a client.

**Ask** when the answer changes structure that is expensive to change after Compile and the user can answer from
their own idea. Give two to four options with your recommendation first, and room for their own answer. Each option
says what the user will see, then names the technical term in passing. The recommendation says what it rests on:
something the user said, or what similar apps do. Close with what is hard to change later. For example:

> Can a post have several photos, or just one?
>
> 1. Several (recommended, because you said it should feel like Instagram). The post's page shows all its photos
>    and a way to add one. Each photo is its own record attached to the post, which developers call a one-to-many
>    relationship.
> 2. Just one. The form has one upload, and the photo is part of the post.
>
> Changing from one to several later means moving existing photos into new records, so it is worth deciding now.

A recommendation is a proposal until the user accepts it.

**Tell** when a convention fits most apps and you can name its exception. State your default and the condition under
which it would be wrong, in the user's own terms, then continue without waiting for an answer: "Deleting a post
deletes its comments, unless you would need to look at a deleted post's comments afterward, for example to review a
report about one." The default stands unless the user says the condition applies. For deletion, the default follows
the kind of link:

| Kind of link | Example | Default | `on_referenced_deleted` |
| --- | --- | --- | --- |
| The record means nothing without the one it points at | Comments on a post, items on an order | Tell: it is deleted along with the one it points at | `delete_referencing_record` |
| The record stands by itself | Products in a category | Tell: the one it points at cannot be deleted while such records exist; when the link is optional, deleting it clears the link instead | `restrict`, or `nullify_reference` when the link is optional |
| The link points at a person, or the records are about money | An Account's posts, a customer's orders | Ask, and recommend that other people's records stay | The user's answer |

Never call a rule that deletes records cheap to change later: changing the rule does not bring back what it deleted.

**Decide** when the choice changes nothing the user can see, as an
[implementation choice](#meaning-and-implementation) does. Name it with a one-line why in the read-back.

### Access

Ask who can see and change each kind of record in one turn, as one grid filled in with your recommendation:

| | See | Add | Change | Delete |
| --- | --- | --- | --- | --- |
| Post | Anyone signed in | Anyone signed in | Its author | Its author, or any admin |
| Comment | Anyone signed in | Anyone signed in | Its author | Its author, or the post's author |

Ask what is wrong in it. A filled-in grid is easy to accept unread, so also ask two or three concrete cases where
the answer is not obvious, about named people and records, and leave them for the user to answer: "Can Maya delete
Sam's comment on her own post?" Reuse the Plan's sample records or suitable screen examples. Before either
exists, invent named people and records for the cases. Carry synthetic or explicitly cleared screen examples into
the Plan. Make one case about someone other than the owner removing a record, such as an organizer removing spam.
Change the grid where an answer disagrees with it.

## Meaning and implementation

**Meaning** is what the app does: which records it stores and how they link, which values are required or unique,
who can see and do what, and what happens when something is deleted. "Can one comment belong to either a post or a
photo?" is meaning. Ask it or tell it; decide it yourself only when the user delegated it with "you pick" or "make
the rest of the decisions for me".

**Implementation** is how First Draft emits that meaning in Rails. The target profile fixes almost all of it: the
Plan has no property for gems, column types, or callbacks. Today the Plan exposes one real choice: a Reference
with more than one target needs `realization.rails_association`. Both values compile:

- `exclusive_arc` stores one nullable foreign key per target, with a check that exactly one is set (at most one
  when optional). Recommend it for a closed set of targets.
- `polymorphic` is Rails' type-and-ID association, limited to the Plan's targets by a validation. Recommend it when
  the developer expects to add target types later without a migration. No foreign key refuses deleting a target,
  so each target carries the deletion outcome on its inverse. A target that cannot, such as one with two inverses
  or a Comment that replies to Comments, refuses its own deletion while a record references it, and so does every
  target of a one-to-one immutable polymorphic Reference whose outcome is nullification. A cascade or nullification
  there is left to write after Compile, before the first preview; its deletion spec fails until then.

Forms, selects, Policies, Predicates, and other screens that cross either shape remain gaps, and a standalone create
that needs a required multi-target Reference is generated but cannot save until the Reference is supplied in Rails.
Whether to plan such a Reference at all is meaning, so ask first, as the
[References page](plan/references.md#decisions-to-raise) says; only its realization is yours to choose. A
Policy that crosses either shape is emitted as a stub:
its rule denies and its scope raises until it is written, and the screens it guards are still generated. Its Policy
spec has a placeholder example that fails until you write it, before the first preview. Say so.

Make implementation choices yourself: use the convention default without asking, and name it with a one-line why
among the delegated choices in the read-back. Do not ask the user how involved they want to be. If they ask to be
asked, present each real choice after the product questions, with what each option emits, your recommendation
first, and the [Guide link](#see-what-first-draft-emits). If they ask for explanations, give the one-line why in
plain words when the choice comes up.

For a Reference with several targets the convention default is `exclusive_arc`: the Plan's targets are a closed
set, and a foreign key per target lets the database refuse a delete that would leave a row pointing at nothing. A
one-line why: "I gave each kind of target its own database-checked link; Rails' polymorphic link is the
alternative if you will add kinds later."

## See what First Draft emits

When the user asks what a choice produces, link the Foundation Plan Guide's Rails output view for that kind of
subject. Each link below opens an example Plan at one subject; its "Rails output" panel shows what the Rails target
emits for that subject. The Guide shows its own example Plans, describes the target profile, and can be ahead of
the deployed Compiler; the matching GapSet says what this Compile leaves out.

| Subject | Guide example |
| --- | --- |
| Entity | [Movie](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=entity:movie) |
| Text Field | [Movie title](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=field:movie.title) |
| Enum Field | [Credit role](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=field:credit.role) |
| State machine Field | [Movie status](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=field:movie.status) |
| Image Field | [Profile avatar](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=dunbar150&subject=field:profile.avatar) |
| Reference | [Bookmark movie](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=reference:bookmark.movie) |
| Reference with several targets | [Like target, exclusive arc](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=dunbar150&subject=reference:like.target) |
| Association | [Movie ratings](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=association:movie.ratings) |
| Validation | [One rating per user and movie](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=validation:rating.unique_user_and_movie) |
| Predicate | [Upcoming movies](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=predicate:movie.upcoming) |
| Ordering | [Release calendar](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=ordering:movie.release_calendar) |
| Policy | [Bookmarks managed by their user](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=policy:bookmark.manage_by_user) |
| Scaffold | [Movie pages](https://firstdraft.github.io/firstdraft/docs/architecture/design/foundation-plan-explorer/app.html?plan=oscar-party&subject=scaffold:movie) |

No Guide example uses `polymorphic` yet. The Guide's example Accounts request flows outside today's Account slice,
so use [Accounts](plan/accounts.md) for what an Account emits.

When the user or you would rather write a part by hand, keep its meaning in the Plan, Compile, then replace that
code in plain Rails and record why in `implementation-notes.md`. There is no option to leave a part out of the
generated app. An `owner` is only for a Predicate, Ordering, Policy, Validation, or transition whose behavior the
Plan cannot state: Compile then emits everything that uses it, a stub, and a failing placeholder example for you to
write.

## Coverage checklist

Walk this list silently before the read-back; it is not a questionnaire. Mark each item that applies:

- **asked:** the user answered your question;
- **told:** you told the user your default and when it would be wrong, and they let it stand;
- **decided:** the user's request or materials settled it, or First Draft fixes it. State any meaning you inferred,
  such as "likes work as on Instagram", so the user can correct it; or
- **delegated:** the user said "you pick" or "make the rest of the decisions for me". Implementation choices are
  yours to make unless the user asked to be asked.

Ask or tell each unmarked item of meaning or product scope: what is stored, required, or unique; links and
deletion; access; sign-up; and phone apps. Propose the rest yourself, such as list fields, sample data, and
appearance. Name every default you told the user, delegated choice, and proposal in the read-back.

- [ ] Consequential terms mean the same thing within each workflow across Screens, Plan and examples.
- [ ] Records: what each kind of record stores, which values are required, and which must be unique, such as one
      like per person per post.
- [ ] Links and deletion: which records belong to which, and what happens to them when that record is deleted, by
      the [kind of link](#ask-tell-or-decide).
- [ ] Access: who can see, add, change, and delete each kind of record, asked as [one grid](#access), with one
      Policy per operation, and who may take each workflow action from the record's page.
- [ ] Accounts: whether people sign up, and the Account Fields on the sign-up form. Do not ask about email
      confirmation: leave `verification` out unless the user asks for it, so sign-up signs people in at once and
      they can share the app with friends right away. "No sign-up" is supported: without `registration`, sign-in
      and Policies still generate, and the generated README shows the owner how to create each Account. Keep
      `recovery` and `lockout`; without `lockout`, sign-in allows 10 attempts per IP address every three minutes, and
      `DEPLOY.md` describes the limit.
- [ ] Email: whether the app sends email beyond an Account's, such as reminders or receipts, now or later. If it
      does, set `"mail": "resend"`. An Account with `verification`, `recovery`, or `lockout` sends mail already.
      When the app sends mail, tell the user it goes through Resend, a free account they set up after Compile.
- [ ] Lists: what each main list shows, starting with the record's name, and its order.
- [ ] Sample data: the proposed sample records and demo sign-in, and any CSV the user wants imported; import itself
      goes in the implementation notes.
- [ ] One-tap records: likes, follows, and RSVPs as toggles; check-ins as repeatable.
- [ ] Phone apps: iPhone, Android, both, or web only.
- [ ] Hosting: decided; the app is set up for Render's free plan with a free Neon database.
- [ ] Appearance: light, dark, follow the system, or a toggle, and the phone apps' tint color.
- [ ] Implementation choices: each Reference with several targets has its realization.

## After-Compile checklist

These steps are outside the Plan and do not block local development. They come after the
[test run](diagnostics-and-recovery.md#run-the-generated-tests). Before the read-back, write the items that apply under
`## After Compile` in `implementation-notes.md`, so the agent that continues in the app finds them. For steps
covered by the hosted Project's Setup view, link to the reviewed list and carry on there.

- [ ] Error tracking: the app includes Rollbar, which reports production errors only once `ROLLBAR_ACCESS_TOKEN`
      is set in the Render environment.
- [ ] Performance monitoring: the app includes Skylight, which stays off until `SKYLIGHT_AUTHENTICATION` is set in
      the Render environment.
- [ ] Email (apps that send mail): production sends it through Resend. Until the user creates a Resend account and
      sets `RESEND_API_KEY` in the Render environment, each request that sends mail, such as a password reset, shows
      the error page; until they verify a sending domain there, no one else receives it. Without `verification`,
      sign-up and sign-in work before then. Follow the Mail through Resend section of `DEPLOY.md`, which says when to
      set `MAIL_FROM`, before inviting real users.
- [ ] Accounts without sign-up or lockout: without `registration`, create each Account as the README's Accounts
      section shows; without `lockout`, read the Failed sign-ins section of `DEPLOY.md`, because people on one network,
      such as a classroom, share the per-IP sign-in limit.
- [ ] Photos and files (apps with image or attachment Fields): sign up for Cloudinary and set `CLOUDINARY_URL`
      as the [upload setup](plan/uploads.md#setup-after-compile) describes.
- [ ] Deploy: before the first deploy, the user creates a separate Render workspace for this app in the Render
      dashboard, because each workspace gets [750 free instance hours](https://render.com/docs/free) a month and
      running out suspends every free web service in it. A Hobby workspace has no monthly fee and includes two
      custom domains. Render allows [five Hobby workspaces](https://render.com/docs/team-members) per account. If
      the New workspace form shows Hobby as "Limit reached" and offers Pro, never choose Pro or any paid plan.
      Deploy into an existing workspace instead, preferably the one with the fewest free web services, and tell
      the user the app shares that workspace's 750 free instance hours.
      Follow the dashboard Blueprint or command-line path in `DEPLOY.md`. The free plan sleeps when idle.
- [ ] After the first successful production deploy, check the app’s implementation notes for the owner’s answer.
      If they haven’t answered, ask, “Would you like me to check this app regularly for production problems and
      propose fixes in pull requests?” Record their answer beside this item. Only if they opt in, complete these steps.

  - Agree on a cadence and which fixes need the owner’s approval. Commit those merge rules in
    `.firstdraft/maintain.yml` on the branch the scheduled task will use.
  - Help the owner connect production monitoring. Use the app’s existing production `maintain-app` schedule,
    or create one that runs the Skill from the app’s repository.
  - Verify that a test run reads the production Environment with `firstdraft maintain` and that the scheduler
    shows the next run. [Monitoring and scheduler setup](https://firstdraft.com/workshop/guide#maintenance)

- [ ] Phone preview (apps with iPhone or Android): use the chosen
      [native preview path](plan/native-apps.md#previewing-after-compile). Workshop iPhone previews use Revyl.

The user sets every key; never ask for, print, or commit its value.
