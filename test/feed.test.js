const test = require('node:test');
const assert = require('node:assert/strict');
const { parseStory, updateFeeds } = require('../update-feeds');

const rss = '<rss><channel><item><title>First &amp; best</title><link>https://example.com/first</link></item><item><title>Second</title><link>https://example.com/second</link></item></channel></rss>';

test('reads the first story from RSS, RDF and Atom feeds', () => {
  assert.deepEqual(parseStory(rss), { title: 'First & best', link: 'https://example.com/first' });
  assert.deepEqual(parseStory('<rdf:RDF><item><title>RDF story</title><link>https://example.com/rdf</link></item></rdf:RDF>'),
    { title: 'RDF story', link: 'https://example.com/rdf' });
  assert.deepEqual(parseStory('<feed><entry><title>Atom story</title><link href="https://example.com/atom"/></entry></feed>'),
    { title: 'Atom story', link: 'https://example.com/atom' });
  assert.deepEqual(parseStory('<rss><channel><item><title>Today&#8217;s &#x201c;news&#x201d;</title><link>https://example.com/story</link></item></channel></rss>'),
    { title: 'Today’s “news”', link: 'https://example.com/story' });
  assert.throws(() => parseStory('<rss><channel>'), /Invalid feed XML/);
  assert.throws(() => parseStory('<rss><channel><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>'), /no valid first story/);
});

test('updates successful feeds and retains failed feeds without changing their successful timestamp', async () => {
  const sources = ['success', 'failure', 'new'].map(name => ({ name, country: 'Test', feed: `https://example.com/${name}` }));
  const old = { title: 'Old story', link: 'https://example.com/old', checkedAt: '2026-01-01T00:00:00.000Z', stale: false };
  const previous = { stories: { [sources[1].feed]: old } };
  const fetchFeed = async url => url === sources[0].feed
    ? { ok: true, text: async () => rss }
    : { ok: false, status: 503 };
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = await updateFeeds(sources, previous, fetchFeed, () => new Date('2026-01-02T00:00:00Z'));
    assert.equal(result.stories[sources[0].feed].title, 'First & best');
    assert.equal(result.stories[sources[0].feed].checkedAt, '2026-01-02T00:00:00.000Z');
    assert.deepEqual(result.stories[sources[1].feed], { ...old, stale: true });
    assert.deepEqual(result.stories[sources[2].feed], { stale: true });
    assert.equal(previous.stories[sources[1].feed].stale, false);
  } finally {
    console.error = originalError;
  }
});

test('rejects invalid configuration or cache instead of replacing it', async () => {
  await assert.rejects(updateFeeds([{ feed: 'javascript:bad' }], { stories: {} }), /Invalid sources/);
  await assert.rejects(updateFeeds([{ country: 'Test', name: null, feed: 'https://example.com' }], { stories: {} }), /Invalid sources/);
  await assert.rejects(updateFeeds([], {}), /Invalid existing story cache/);
});

test('skips unavailable feeds and limits simultaneous requests', async () => {
  const sources = Array.from({ length: 35 }, (_, i) => ({
    country: `Country ${i}`, name: `Source ${i}`, feed: `https://example.com/${i}`
  }));
  sources.push({ country: 'Missing', name: null, feed: null });
  let active = 0;
  let peak = 0;
  const fetchFeed = async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 2));
    active--;
    return { ok: true, text: async () => rss };
  };
  const result = await updateFeeds(sources, { stories: {} }, fetchFeed);
  assert.equal(peak, 16);
  assert.equal(Object.keys(result.stories).length, 35);
  assert.ok(!Object.hasOwn(result.stories, 'null'));
});
