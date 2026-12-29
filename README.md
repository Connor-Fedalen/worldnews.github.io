# News of the World

This page aggregates the first story from configured news feeds, grouped by the
country of the source (not necessarily where the story took place). Filter by
country name and/or select multiple continents using **Search & filters**. Use
**Select all** or **Select none** to change all continent selections at once.
With no continents selected, all continents are shown.

## Publishing

In the repository's **Settings → Pages**, set the build and deployment source
to **GitHub Actions**. The workflow publishes on pushes to `main`, hourly, and
when manually started from the Actions tab. Scheduled runs can be delayed or
disabled by GitHub after extended repository inactivity.

One Node.js job fetches the feeds directly and saves the results on the
`news-cache` branch, then deploys the static site to GitHub Pages. It needs
permission to write that branch; branch protection must allow the workflow to
do so. Don't edit or delete the branch if you want to retain the cache.
The website's visitors do not request the publishers' feeds or use rss2json.

If a feed fails, the last successful story for that source is retained and
marked as cached; other sources are still updated. A story disappears after
seven days without a successful fetch, even if the workflow stops running.
Before a source has ever succeeded, it appears as unavailable. Times shown are
the last successful fetch, not the article's publication date. Workflow logs
contain feed errors. If the entire job fails, the previous site remains
published and the next run retries.

Edit `sources.json` to add or change sources. Each entry has a display `name`,
a `country`, a `continents` array, and a `feed` URL pointing to an RSS, RDF, or
Atom feed. Use one or more of `Africa`, `Antarctica`, `Asia`, `Europe`,
`North America`, `Oceania`, and `South America`; list multiple continents for
transcontinental countries. Sources with the same country are shown when any
of their configured continents matches. Changing the feed URL starts a new
cache entry.

The optional `flag` field names an SVG in `flags/` (for example, `gb` uses
`flags/gb.svg`). Specify the appropriate country, territory, or regional flag
explicitly and bundle its SVG; do not infer it from the country name. Sources
grouped under the same country should use the same flag code. If the code or
image is missing, the country name remains visible without a flag.

The bundled flags are from [flag-icons](https://github.com/lipis/flag-icons)
(version 7.5.0), distributed under the MIT license in `flags/LICENSE`.

## Running locally

Install Node.js 22 or later, then run `npm ci` and `npm run update` to fetch
stories into the locally generated `stories.json`. Run `npm test` for the
focused tests. Serve this directory over HTTP (for example with an existing
local HTTP server) and open it in a browser. Rerunning `npm run update` reuses
the local cache. The generated cache and `node_modules` are not committed.
