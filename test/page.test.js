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
  remove() { this.removed = true; }
  querySelectorAll(tag) { return this.children.filter(child => child.tag === tag); }
}

test('shows cached stories for less than seven days and filters countries', async () => {
  const now = Date.parse('2026-01-08T00:00:00.000Z');
  class Clock extends Date { static now() { return now; } }
  const stories = new Element('div');
  const filter = new Element('input');
  const continentFilter = new Element('fieldset');
  const checks = ['North America', 'Europe', 'Asia', 'Oceania'].map(value => {
    const input = new Element('input');
    input.value = value;
    return input;
  });
  continentFilter.append(...checks);
  const status = new Element('p');
  const selectAll = new Element('button');
  const selectNone = new Element('button');
  const nodes = {
    '#stories': stories, '#country-filter': filter, '#continent-filter': continentFilter,
    '#filter-status': status, '#select-all': selectAll, '#select-none': selectNone
  };
  const sources = ['Canada', 'France', 'India'].map(country => ({
    country, name: country, feed: `https://example.com/${country}`
  }));
  sources[0].flag = 'ca';
  sources[0].continents = ['North America'];
  sources[1].flag = 'gb-eng';
  sources[1].continents = ['Europe', 'Asia'];
  sources[2].flag = '../bad';
  sources[2].continents = ['Asia'];
  const story = { title: 'Headline', link: 'https://example.com/story', stale: true };
  const cache = { stories: {
    [sources[0].feed]: { ...story, checkedAt: '2026-01-01T00:00:00.001Z' },
    [sources[1].feed]: { ...story, checkedAt: '2026-01-01T00:00:00.000Z' },
    [sources[2].feed]: { ...story, checkedAt: '2026-01-07T00:00:00.000Z', link: 'javascript:bad' }
  } };
  const timers = [];
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date: Clock, console: { ...console, warn() {} },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    fetch: async url => ({ ok: true, json: async () => url === 'sources.json' ? sources : cache })
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));

  const articles = stories.children.map(section => section.children[1]);
  const headings = stories.children.map(section => section.children[0]);
  assert.equal(headings[0].children[0].src, 'flags/ca.svg');
  assert.equal(headings[0].children[0].alt, '');
  assert.equal(headings[0].children[1].textContent, 'Canada');
  assert.equal(headings[1].children[0].src, 'flags/gb-eng.svg');
  headings[1].children[0].error();
  assert.equal(headings[1].children[0].removed, true);
  assert.equal(headings[1].children[1].textContent, 'France');
  assert.equal(headings[2].children.length, 1);
  assert.equal(headings[2].children[0].textContent, 'India');
  assert.equal(articles[0].children[1].children[0].textContent, 'Headline');
  assert.match(articles[0].children[2].textContent, /Cached after a failed update/);
  assert.match(articles[1].children[1].textContent, /seven days old/);
  assert.match(articles[2].children[1].textContent, /Story unavailable/);
  assert.equal(stories.children.filter(section => !section.hidden).length, 3);
  checks[1].checked = true;
  continentFilter.change();
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  assert.equal(stories.children.find(section => !section.hidden).dataset.country, 'France');
  checks[2].checked = true;
  continentFilter.change();
  assert.equal(stories.children.filter(section => !section.hidden).length, 2);
  checks[1].checked = false;
  continentFilter.change();
  assert.equal(stories.children.filter(section => !section.hidden).length, 2);
  filter.value = 'fran';
  filter.input();
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  assert.equal(stories.children.find(section => !section.hidden).dataset.country, 'France');
  selectAll.click();
  assert.ok(checks.every(input => input.checked));
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  selectNone.click();
  assert.ok(checks.every(input => !input.checked));
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  checks[2].checked = false;
  checks[0].checked = true;
  continentFilter.change();
  assert.equal(stories.children.filter(section => !section.hidden).length, 0);
  assert.equal(status.textContent, 'No countries match your filters.');
  filter.value = '';
  selectNone.click();
  assert.equal(stories.children.filter(section => !section.hidden).length, 3);
  selectAll.click();
  assert.equal(stories.children.filter(section => !section.hidden).length, 3);
  assert.equal(timers[0].delay, 1);
  timers[0].callback();
  assert.match(articles[0].children[1].textContent, /seven days old/);
  assert.equal(articles[0].children[2].textContent, '');
});

test('configured sources have valid continent assignments', () => {
  const valid = new Set(['Africa', 'Antarctica', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']);
  const sources = JSON.parse(fs.readFileSync('sources.json', 'utf8'));
  for (const source of sources) {
    assert.ok(Array.isArray(source.continents) && source.continents.length, `${source.name} has no continents`);
    for (const continent of source.continents) assert.ok(valid.has(continent), `Invalid continent: ${continent}`);
  }
});

test('every configured flag has a bundled image and each country uses one flag', () => {
  const sources = JSON.parse(fs.readFileSync('sources.json', 'utf8'));
  const countryFlags = new Map();
  for (const source of sources) {
    assert.match(source.flag, /^[a-z]{2}(?:-[a-z0-9]{1,8})?$/);
    assert.ok(fs.existsSync(`flags/${source.flag}.svg`), `Missing flag for ${source.country}`);
    if (countryFlags.has(source.country)) {
      assert.equal(source.flag, countryFlags.get(source.country));
    }
    countryFlags.set(source.country, source.flag);
  }
});
