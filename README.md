# News of the World

This page aggregates the first story from configured news feeds, grouped by the
country of the source or, for Micronesia, Nauru, North Korea, and Tuvalu, the
country covered by the feed.
Stories may concern other places. Filter by
country name and/or select multiple continents using **Search & filters**. Use
**Select all** or **Select none** to change all continent selections at once.
With no continents selected, all continents are shown.

Use **Sort countries** in the same panel to sort by name, population, GDP,
GDP per capita, or land area in either direction. The selected statistic and
its observation year appear on each country card. Missing values sort last.
Countries are sorted alphabetically by default. **Reset filters and sorting**
clears the search and continent selections and restores alphabetical order.
The data is bundled, not automatically refreshed.

After searching or filtering, select **Show word cloud** to see up to 25 common
words from the matching headlines, sized by frequency. Words of three letters
or fewer are excluded. The cloud updates as filters change. Words listed in
`frequent_words.csv` are excluded; edit that file to change the list. The list
is loaded only when the cloud is opened.

The country list covers the 193 UN member states and the two UN observer
states, Palestine and the Holy See. The figures in `country-data.json` were
retrieved on 2026-12-29, primarily from the World Bank:
[population](https://data.worldbank.org/indicator/SP.POP.TOTL),
[GDP](https://data.worldbank.org/indicator/NY.GDP.MKTP.CD),
[GDP per capita](https://data.worldbank.org/indicator/NY.GDP.PCAP.CD), and
[land area](https://data.worldbank.org/indicator/AG.LND.TOTL.K2). GDP figures
are in current US dollars, and land area is in square kilometres. Observation
years vary, and older estimates may not reflect current conditions.

North Korea's GDP and GDP per capita are
[UN national-accounts estimates](https://unstats.un.org/unsd/snaama/Downloads),
which use estimation and currency conversion methods that affect
comparability. For the Holy See, the population is the number of
[Vatican City residents in 2024](https://www.vaticanstate.va/en/state-and-government/general-informations/population.html),
and the land-area sort uses Vatican City's
[undated total surface area](https://www.vaticanstate.va/en/state-and-government/general-informations/geography.html)
as a proxy. Vatican City and the Holy See are distinct entities; these figures
describe Vatican City. No comparable GDP or GDP-per-capita figures were verified
for the Holy See, so those values are unavailable and sort last.

To update the data, edit the corresponding `value` and `year` entries in
`country-data.json`, and retain or update any alternative `source` labels and
documentation. Use `null` for an explicitly undated observation. Add an entry
for each new country using the exact `country` name from `sources.json`;
omit unavailable measures rather than guessing.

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

For countries without a verified feed, set both `name` and `feed` to `null`.
The card remains visible and the updater skips it. North Korea uses a
country-specific feed from South Korea's Yonhap News Agency. Seychelles uses
the government's tourism updates rather than a general-news feed.
Micronesia, Nauru, and Tuvalu use country-specific feeds from New Zealand-based
RNZ Pacific because no local feeds were verified; their latest stories may be
older than the time they were last checked. Accessibility can vary
by network and change over time; a successful check does not guarantee future
availability. Sources include local-language and diaspora-run publications
where English or locally operated feeds could not be verified.

Many feed candidates were adapted and independently checked from
[hrafnagud-catalog-rss](https://github.com/mhus/hrafnagud-catalog-rss)
(commit `937fea09f2fc44bc3213caf4648bca12dfd7da30`), copyright 2026 Mike
Hummel. The original catalog was modified by selecting, checking, and
reformatting entries; its Apache 2.0 license is in `FEED-CATALOG-LICENSE`.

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
