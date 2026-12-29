const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.hidden = false;
    this.value = '';
  }
  set textContent(value) { this.text = value; this.children = []; }
  get textContent() { return this.text; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(type, handler) { this[type] = handler; }
  querySelectorAll(tag) { return this.children.filter(child => child.tag === tag); }
}

test('shows cached stories for less than seven days and filters countries', async () => {
  const now = Date.parse('2026-01-08T00:00:00.000Z');
  class Clock extends Date { static now() { return now; } }
  const stories = new Element('div');
  const filter = new Element('input');
  const status = new Element('p');
  const nodes = { '#stories': stories, '#country-filter': filter, '#filter-status': status };
  const sources = ['Canada', 'France', 'India'].map(country => ({
    country, name: country, feed: `https://example.com/${country}`
  }));
  const story = { title: 'Headline', link: 'https://example.com/story', stale: true };
  const cache = { stories: {
    [sources[0].feed]: { ...story, checkedAt: '2026-01-01T00:00:00.001Z' },
    [sources[1].feed]: { ...story, checkedAt: '2026-01-01T00:00:00.000Z' },
    [sources[2].feed]: { ...story, checkedAt: '2026-01-07T00:00:00.000Z', link: 'javascript:bad' }
  } };
  const timers = [];
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date: Clock, console, setTimeout: (callback, delay) => timers.push({ callback, delay }),
    fetch: async url => ({ ok: true, json: async () => url === 'sources.json' ? sources : cache })
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));

  const articles = stories.children.map(section => section.children[1]);
  assert.equal(articles[0].children[1].children[0].textContent, 'Headline');
  assert.match(articles[0].children[2].textContent, /Cached after a failed update/);
  assert.match(articles[1].children[1].textContent, /seven days old/);
  assert.match(articles[2].children[1].textContent, /Story unavailable/);
  filter.value = 'fran';
  filter.input();
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  assert.equal(stories.children.find(section => !section.hidden).dataset.country, 'France');
  assert.equal(timers[0].delay, 1);
  timers[0].callback();
  assert.match(articles[0].children[1].textContent, /seven days old/);
  assert.equal(articles[0].children[2].textContent, '');
});
