# Movie Catalog

This app started with First Draft. Replace this paragraph with a description of the product, who uses it, and its main workflows.

## Setup and run

Use the Ruby and Node versions in [`.ruby-version`](.ruby-version) and [`.node-version`](.node-version),
and PostgreSQL 18 (the schema uses `uuidv7()`). The [Dev Container](.devcontainer/devcontainer.json) supplies these
and a browser for system specs. Open the repository in that container, or install the toolchain locally, then run:

```sh
bin/setup --skip-server
npm run build
npm run build:css
bundle exec rspec
bin/dev
```

Setup installs Ruby and JavaScript dependencies and prepares the database. Without `--skip-server`, it also
starts `bin/dev`. Build the assets and run the specs before the first preview; [Checks](#checks) covers both.
The specs that [Behavior to write](#behavior-to-write) names fail, and the pages it names deny or raise, until you
write that behavior. Write all of it before the first preview, in the order [AGENTS.md](AGENTS.md) gives.
The development process runs Rails and the JavaScript/CSS watchers; open
[localhost:3000](http://localhost:3000), or the forwarded application port in a Codespace.

## Checks

After setup, build assets before running specs in a fresh checkout:

```sh
npm run build
npm run build:css
bundle exec rspec
```

Run `bundle exec rspec spec/system` for browser specs, or pass a specific spec path for a focused check. Local
system specs need Chrome; the Dev Container uses its healthy Selenium service. System visits and clicks include
accessibility checks. Native browser simulation stays upstream in Core; configure a driver when adding an
application-specific native browser scenario. Simulated user-agent checks do not establish actual device behavior.

```sh
bundle exec standardrb
bundle exec erb_lint --lint-all
npm run check
bin/ci
```

`bin/ci` builds assets and runs application tests, lint, and audits with working edits. `config/ci.rb` sorts its
steps into four groups, run in order: `setup`; `checks`, the audits, linters, `active_record_doctor`, and asset
builds; `specs`, RSpec without system specs plus a seed replant; and `system`. `bin/ci checks` runs one group, and
`bundle exec rspec --only-failures` reruns only the examples that failed last. GitHub Actions runs each group as its
own step, then runs `git diff --exit-code`, even when a group failed, to detect tracked changes produced by setup and
verification in a clean checkout.
Until you write the scopes under [Behavior to write](#behavior-to-write), the Tests: RSpec step, in
the `specs` group, fails through it, and so does the Tests: System step, in the `system` group, when a system spec
visits a page that calls an unwritten scope or Policy; every other step should pass.

## Continue development

Every file is ordinary application source. Extend or replace it directly with Rails and established libraries.
Read [UI.md](UI.md) for component and interaction conventions and its [Assets guide](UI.md#assets) for the build
pipeline and adding a previously unused picker. Read [AGENTS.md](AGENTS.md) for agent guidance and
[DEPLOY.md](DEPLOY.md) for deployment, email, domain policy, and the policy drafts to complete before launch.
Retain the [MIT notice](licenses/first-draft-MIT.txt) for the starter code and the required third-party notices
under [licenses](licenses).

Rails model/scaffold generators use RSpec and FactoryBot. Complete their pending request examples and meaningful
factory relationships when adding behavior; generated empty attributes are not an application scenario.

Application table generators default to UUID primary/reference keys and PostgreSQL 18's `uuidv7()` primary-key
default. An explicit `--primary-key-type=bigint` keeps Rails' bigint output, including references; choose each
reference type to match its target when mixing key types. Existing tables retain their types/defaults. Framework
migrations have their own templates: Active Storage, Action Text, and Action Mailbox may use the generator key type
but retain `gen_random_uuid()` for UUID defaults. Check unrun framework migrations when changing this setting.

If retained, `.firstdraft/submitted-foundation-plan.json` and `.firstdraft/gaps.json` record the compiled Plan and its
reviewed support gaps, and `.firstdraft/design/implementation-notes.md` may contain product decisions and open
questions. Read them before feature work. The Plan and gaps are never updated; where the code disagrees with them,
the code wins. The `.firstdraft/` directory is removable context; setup, runtime, preview, and tests do not require
it. Inspect the actual application before claiming a feature is complete or choosing a second implementation.

## Behavior to write

First Draft did not write the scopes below. Each raises `NotImplementedError` until you write it, so every page that
calls it raises too and the specs that request those pages fail. `NotImplementedError` is a `ScriptError`, not a
`StandardError`, so `rescue => error` does not catch it, and in production every request that reaches one answers 500.
First Draft does not know what a scope returns, so its model spec holds a placeholder example that raises
`NotImplementedError` and says what the real example should check. While any of those specs fail, `bin/ci` fails, and
so does the CI workflow of a repository published to GitHub. Once the Render service exists, Render deploys a pushed
commit automatically only after its checks pass, so no later push goes live while they fail. A changed service setting
in `render.yaml` still syncs, as [Code deploys and Blueprint sync](DEPLOY.md#code-deploys-and-blueprint-sync)
explains. Creating the service deploys `main`'s newest commit, and a failed check did not hold that deploy back when
it was tested, so check that commit first, as [First deploy](DEPLOY.md#first-deploy) says. Before the first preview,
write every scope and replace every placeholder example with a real one. Delete an entry once its specs pass; when
none remain, delete this section and the sentences that link to it. [AGENTS.md](AGENTS.md) gives the order of work,
says what to do when you think an entry should change or go, and says how to treat any other failure and when a spec
may change.

### Pages and actions

- **`Movie.highest_rated`** (`app/models/movie.rb`) orders records by average_rating descending with nulls last, then title ascending. No database index backs it. The Movie index (`/movies`) calls it, so that page raises until it is written. `spec/requests/movies_spec.rb` requests that page. `spec/models/movie_spec.rb` has a placeholder example for it.
