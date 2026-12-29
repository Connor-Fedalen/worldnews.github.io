# worldnews.github.io
This page aggregates top stories from configured news sources and groups them by country.

## Running

Serve this directory over HTTP (for example, run `python3 -m http.server` and visit
`http://localhost:8000/`) or publish it with GitHub Pages.

Edit `sources.json` to add or change sources. Each entry has a display `name`,
a `country` used to group its story, and a `feed` URL pointing to an RSS feed.
The first item in each feed is displayed as that source's top story; the country
identifies the source, not necessarily where the story took place.

Feeds are requested through the third-party [rss2json](https://rss2json.com/)
service because publishers generally do not allow browsers to read their feeds
directly. The service receives the public feed URL and may impose availability or
usage limits. If a feed cannot be loaded, the page displays an error for that
source without preventing other stories from appearing.
