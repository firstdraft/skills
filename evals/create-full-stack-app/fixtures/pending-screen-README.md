# Movie Catalog

Reviewers browse and rate movies. Staff maintain the catalog.

## Setup and run

Use the Ruby and Node versions in the repo and PostgreSQL 18. Run `bin/setup --skip-server`,
`npm run build`, `npm run build:css`, and `bundle exec rspec` before `bin/dev`.

## Behavior to write

- Integrate the selected [movie card](.firstdraft/design/screens/_movie_card.html.erb) on the catalog index.
- Add the agreed sort reset on the catalog index. No spec covers resetting the filter yet.

## What you supply

- Set `CLOUDINARY_URL` for cover-image uploads. The catalog list and its text details can be previewed without it.
