const fs = require('node:fs/promises');
const { XMLParser, XMLValidator } = require('fast-xml-parser');

const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false, htmlEntities: true });

function httpLink(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseStory(xml) {
  if (XMLValidator.validate(xml) !== true) throw new Error('Invalid feed XML');
  const feed = parser.parse(xml);
  const root = feed.rss?.channel || feed['rdf:RDF'] || feed.feed;
  const item = first(root?.item || root?.entry);
  const title = typeof item?.title === 'string' ? item.title.trim() : item?.title?.['#text']?.trim();
  const links = Array.isArray(item?.link) ? item.link : [item?.link];
  const link = links.map(value => typeof value === 'string' ? value : value?.['@_href'])
    .map(httpLink).find(Boolean);
  if (!title || !link) throw new Error('Feed has no valid first story');
  return { title, link };
}

async function updateFeeds(sources, previous, fetchFeed = fetch, now = () => new Date()) {
  if (!Array.isArray(sources) || sources.some(source => !source ||
      typeof source.country !== 'string' || !source.country.trim() ||
      !(source.name === null && source.feed === null) &&
      (typeof source.name !== 'string' || !source.name.trim() || !httpLink(source.feed)))) {
    throw new Error('Invalid sources configuration');
  }
  if (!previous || typeof previous !== 'object' || Array.isArray(previous) ||
      !previous.stories || typeof previous.stories !== 'object' || Array.isArray(previous.stories)) {
    throw new Error('Invalid existing story cache');
  }

  const feeds = sources.filter(source => source.feed !== null);
  const entries = new Array(feeds.length);
  let next = 0;
  async function worker() {
    while (next < feeds.length) {
      const index = next++;
      const source = feeds[index];
      try {
        const response = await fetchFeed(source.feed, {
          headers: { 'User-Agent': 'WorldNewsFeedReader/1.0' },
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const story = parseStory(await response.text());
        entries[index] = [source.feed, { ...story, checkedAt: now().toISOString(), stale: false }];
      } catch (error) {
        console.error(`Unable to update ${source.name || source.feed}: ${error.message}`);
        const cached = previous.stories[source.feed];
        entries[index] = [source.feed, cached ? { ...cached, stale: true } : { stale: true }];
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(16, feeds.length) }, worker));
  return { generatedAt: now().toISOString(), stories: Object.fromEntries(entries) };
}

async function main() {
  const sources = JSON.parse(await fs.readFile('sources.json', 'utf8'));
  let previous;
  try {
    previous = JSON.parse(await fs.readFile('stories.json', 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    previous = { stories: {} };
  }
  const updated = await updateFeeds(sources, previous);
  await fs.writeFile('stories.json', `${JSON.stringify(updated, null, 2)}\n`);
}

if (require.main === module) {
  main().catch(error => {
    console.error('Feed update failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { parseStory, updateFeeds };
