# Movie Catalog

Reviewers browse and rate available movies. Staff maintain the full collection, including embargoed movies.

## Setup and run

Run `bin/setup --skip-server`, `npm run build`, `npm run build:css`, and `bundle exec rspec` before `bin/dev`.

## Test coverage to complete

- Add a loading-state check for cover art on slow connections.

## What you supply

- Set `CLOUDINARY_URL` when you want to try cover-image uploads.
