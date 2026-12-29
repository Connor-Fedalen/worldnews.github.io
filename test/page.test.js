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
    this.style = {};
  }
  set textContent(value) { this.text = value; this.children = []; }
  get textContent() { return this.text; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(type, handler) { this[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  remove() { this.removed = true; }
  querySelectorAll(tag) {
    if (tag === '[data-metric]') return this.children.filter(child => child.dataMetric);
    if (tag === 'article a') {
      return this.children.filter(child => child.tag === 'article')
        .flatMap(article => article.children.flatMap(child => child.children.filter(item => item.tag === 'a')));
    }
    return this.children.filter(child => child.tag === tag);
  }
  querySelector(selector) { return this.children.find(child => `.${child.className}` === selector); }
}

function addCloudNodes(nodes) {
  nodes['#word-cloud-toggle'] = new Element('button');
  nodes['#word-cloud-panel'] = new Element('section');
  nodes['#word-cloud-panel'].hidden = true;
  nodes['#word-cloud-status'] = new Element('p');
  nodes['#word-cloud'] = new Element('div');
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
  const reset = new Element('button');
  const sortBy = new Element('select');
  sortBy.value = 'source';
  const metricOption = new Element('option');
  metricOption.dataMetric = true;
  metricOption.disabled = true;
  sortBy.append(metricOption);
  const sortDataStatus = new Element('p');
  const nodes = {
    '#stories': stories, '#country-filter': filter, '#continent-filter': continentFilter,
    '#filter-status': status, '#select-all': selectAll, '#select-none': selectNone,
    '#sort-by': sortBy, '#sort-data-status': sortDataStatus, '#reset-filters': reset
  };
  addCloudNodes(nodes);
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
  const data = {
    Canada: { population: { value: 50, year: 2025 }, gdp: { value: 200, year: 2025 }, gdpPerCapita: { value: 30, year: 2025 }, landArea: { value: 600, year: 2024 } },
    France: { population: { value: 70, year: 2025 }, gdp: { value: 200, year: 2025 }, gdpPerCapita: { value: 10, year: 2025 }, landArea: { value: 100, year: 2024 } },
    India: { population: { value: 100, year: 2025 }, gdpPerCapita: { value: 50, year: 2025 }, landArea: { value: 200, year: 2024 } }
  };
  const timers = [];
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date: Clock, console: { ...console, warn() {} },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    fetch: async url => ({ ok: true, json: async () => url === 'sources.json' ? sources : url === 'country-data.json' ? data : cache })
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));

  const articles = stories.children.map(section => section.children[2]);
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
  assert.equal(metricOption.disabled, false);
  const names = () => stories.children.map(section => section.dataset.country).join(', ');
  sortBy.value = 'population-desc';
  sortBy.change();
  assert.equal(names(), 'India, France, Canada');
  assert.equal(stories.children[0].children[1].textContent, 'Population: 100 (2025)');
  sortBy.value = 'population-asc';
  sortBy.change();
  assert.equal(names(), 'Canada, France, India');
  sortBy.value = 'gdp-desc';
  sortBy.change();
  assert.equal(names(), 'Canada, France, India');
  assert.equal(stories.children[2].children[1].textContent, 'GDP: Data unavailable');
  sortBy.value = 'gdp-asc';
  sortBy.change();
  assert.equal(names(), 'Canada, France, India');
  sortBy.value = 'gdpPerCapita-desc';
  sortBy.change();
  assert.equal(names(), 'India, Canada, France');
  sortBy.value = 'landArea-asc';
  sortBy.change();
  assert.equal(names(), 'France, India, Canada');
  assert.equal(stories.children[0].children[1].textContent, 'Land area: 100 km² (2024)');
  sortBy.value = 'name-desc';
  sortBy.change();
  assert.equal(names(), 'India, France, Canada');
  assert.equal(stories.children[0].children[1].textContent, '');
  sortBy.value = 'source';
  sortBy.change();
  assert.equal(names(), 'Canada, France, India');
  sortBy.value = 'name-asc';
  sortBy.change();
  assert.equal(names(), 'Canada, France, India');
  filter.value = 'fran';
  filter.input();
  sortBy.value = 'population-desc';
  sortBy.change();
  assert.equal(stories.children.filter(section => !section.hidden)[0].dataset.country, 'France');
  assert.equal(stories.children.filter(section => !section.hidden).length, 1);
  selectNone.click();
  checks[2].checked = true;
  continentFilter.change();
  reset.click();
  assert.equal(filter.value, '');
  assert.ok(checks.every(input => !input.checked));
  assert.equal(sortBy.value, 'name-asc');
  assert.equal(names(), 'Canada, France, India');
  assert.equal(stories.children.filter(section => !section.hidden).length, 3);
  assert.equal(status.textContent, 'Showing 3 of 3 countries.');
  assert.ok(stories.children.every(section => section.children[1].textContent === ''));
  assert.equal(timers[0].delay, 1);
  timers[0].callback();
  assert.match(articles[0].children[1].textContent, /seven days old/);
  assert.equal(articles[0].children[2].textContent, '');
});

test('bundled country data has valid values and years', () => {
  const data = JSON.parse(fs.readFileSync('country-data.json', 'utf8'));
  const keys = new Set(['population', 'gdp', 'gdpPerCapita', 'landArea']);
  for (const [country, records] of Object.entries(data)) {
    for (const [key, record] of Object.entries(records)) {
      assert.ok(keys.has(key), `Invalid measure ${key} for ${country}`);
      assert.ok(Number.isFinite(record.value), `Invalid ${key} for ${country}`);
      assert.ok(record.year === null || Number.isInteger(record.year), `Invalid year for ${country} ${key}`);
    }
  }
});

test('renders countries without feeds and displays attributed undated statistics', async () => {
  const stories = new Element('div');
  const sortBy = new Element('select');
  sortBy.value = 'landArea-asc';
  const nodes = {
    '#stories': stories, '#country-filter': new Element('input'),
    '#continent-filter': new Element('fieldset'), '#filter-status': new Element('p'),
    '#select-all': new Element('button'), '#select-none': new Element('button'),
    '#sort-by': sortBy, '#sort-data-status': new Element('p'), '#reset-filters': new Element('button')
  };
  addCloudNodes(nodes);
  const sources = [{ country: 'Example', name: null, feed: null, continents: ['Europe'], flag: 'va' }];
  const data = { Example: { landArea: { value: 0.44, year: null, source: 'Surface area' } } };
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date, console, setTimeout,
    fetch: async url => ({ ok: true, json: async () => url === 'sources.json' ? sources : url === 'country-data.json' ? data : { stories: {} } })
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stories.children.length, 1);
  assert.equal(stories.children[0].children[1].textContent, 'Land area: 0.44 km² (year not stated; Surface area)');
  assert.match(stories.children[0].children[2].children[0].textContent, /No verified local news feed/);
});

test('bundled countries cover all UN members and observer states', () => {
  const expected = new Set(('af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cr ci hr cu cy cz kp cd dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa kr md ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd sr se ch sy tj th tl tg to tt tn tr tm tv ug ua ae gb tz us uy uz vu ve vn ye zm zw va ps').split(' '));
  const sources = JSON.parse(fs.readFileSync('sources.json', 'utf8'));
  const data = JSON.parse(fs.readFileSync('country-data.json', 'utf8'));
  assert.equal(expected.size, 195);
  assert.equal(sources.length, 195);
  assert.deepEqual(new Set(sources.map(source => source.flag)), expected);
  assert.equal(new Set(sources.map(source => source.country)).size, 195);
  for (const source of sources) {
    assert.ok(data[source.country], `Missing statistics for ${source.country}`);
    for (const metric of ['population', 'gdp', 'gdpPerCapita', 'landArea']) {
      if (source.country === 'Holy See' && ['gdp', 'gdpPerCapita'].includes(metric)) continue;
      assert.ok(data[source.country][metric], `Missing ${metric} for ${source.country}`);
    }
    assert.ok(source.name === null && source.feed === null ||
      typeof source.name === 'string' && /^https?:\/\//.test(source.feed), `Invalid source for ${source.country}`);
  }
});

test('country data failure preserves stories and alphabetical sorting', async () => {
  const stories = new Element('div');
  const filter = new Element('input');
  const continentFilter = new Element('fieldset');
  const sortBy = new Element('select');
  sortBy.value = 'population-desc';
  const metricOption = new Element('option');
  metricOption.dataMetric = true;
  metricOption.disabled = true;
  sortBy.append(metricOption);
  const sortDataStatus = new Element('p');
  const nodes = {
    '#stories': stories, '#country-filter': filter, '#continent-filter': continentFilter,
    '#filter-status': new Element('p'), '#select-all': new Element('button'),
    '#select-none': new Element('button'), '#sort-by': sortBy, '#sort-data-status': sortDataStatus,
    '#reset-filters': new Element('button')
  };
  addCloudNodes(nodes);
  const sources = ['India', 'Canada'].map(country => ({
    country, name: country, continents: ['Asia'], feed: `https://example.com/${country}`
  }));
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date, console: { error() {}, warn() {} }, setTimeout,
    fetch: async url => url === 'country-data.json'
      ? { ok: false, status: 404 }
      : { ok: true, json: async () => url === 'sources.json' ? sources : { stories: {} } }
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stories.children.length, 2);
  assert.equal(metricOption.disabled, true);
  assert.equal(sortBy.value, 'name-asc');
  assert.match(sortDataStatus.textContent, /unavailable/);
  assert.equal(stories.children.map(section => section.dataset.country).join(', '), 'Canada, India');
  sortBy.value = 'name-desc';
  sortBy.change();
  nodes['#reset-filters'].click();
  assert.equal(sortBy.value, 'name-asc');
  assert.equal(stories.children.map(section => section.dataset.country).join(', '), 'Canada, India');
  assert.match(sortDataStatus.textContent, /unavailable/);
});

test('word cloud counts matching headlines only after opt-in and follows filters and expiry', async () => {
  const stories = new Element('div');
  const filter = new Element('input');
  const sortBy = new Element('select');
  sortBy.value = 'name-asc';
  const nodes = {
    '#stories': stories, '#country-filter': filter, '#continent-filter': new Element('fieldset'),
    '#filter-status': new Element('p'), '#select-all': new Element('button'),
    '#select-none': new Element('button'), '#sort-by': sortBy,
    '#sort-data-status': new Element('p'), '#reset-filters': new Element('button')
  };
  addCloudNodes(nodes);
  const sources = ['Alpha', 'Beta', 'Expired'].map(country => ({
    country, name: country, continents: ['Europe'], feed: `https://example.com/${country}`
  }));
  const extraWords = Array.from({ length: 30 }, (_, index) => `topic${index}`).join(' ');
  const cache = { stories: {
    [sources[0].feed]: { title: `The Ocean ocean climate ${extraWords}`, link: 'https://example.com/a', checkedAt: '2026-01-07T00:00:00.000Z' },
    [sources[1].feed]: { title: "OCEAN climate and green sun sun sun abc1 d'oh ééé éééé tree", link: 'https://example.com/b', checkedAt: '2026-01-06T00:00:00.000Z' },
    [sources[2].feed]: { title: 'ocean ocean ocean expired', link: 'https://example.com/c', checkedAt: '2025-12-01T00:00:00.000Z' }
  } };
  class Clock extends Date { static now() { return Date.parse('2026-01-08T00:00:00.000Z'); } }
  const timers = [];
  let csvRequests = 0;
  const context = {
    document: { querySelector: selector => nodes[selector], createElement: tag => new Element(tag) },
    URL, Date: Clock, console: { ...console, error() {} },
    setTimeout: callback => timers.push(callback),
    fetch: async url => {
      if (url === 'frequent_words.csv') {
        csvRequests++;
        if (csvRequests === 1) return { ok: false, status: 404 };
        return { ok: true, text: async () => 'The, and\nof' };
      }
      return { ok: true, json: async () => url === 'sources.json' ? sources : url === 'country-data.json' ? {} : cache };
    }
  };
  vm.runInNewContext(fs.readFileSync('app.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(csvRequests, 0);
  await nodes['#word-cloud-toggle'].click();
  assert.match(nodes['#word-cloud-status'].textContent, /Unable to load/);
  await nodes['#word-cloud-toggle'].click();
  assert.equal(csvRequests, 2);
  assert.equal(nodes['#word-cloud'].children.length, 25);
  assert.equal(nodes['#word-cloud'].children[0]['aria-label'], 'ocean: 3 occurrences');
  assert.ok(!nodes['#word-cloud'].children.some(child => ['the', 'and', 'expired'].includes(child.textContent)));
  assert.ok(parseFloat(nodes['#word-cloud'].children[0].style.fontSize) >
    parseFloat(nodes['#word-cloud'].children[1].style.fontSize));
  filter.value = 'Alpha';
  filter.input();
  assert.equal(nodes['#word-cloud'].children[0]['aria-label'], 'ocean: 2 occurrences');
  filter.value = 'Beta';
  filter.input();
  const betaWords = nodes['#word-cloud'].children.map(child => child.textContent);
  assert.ok(betaWords.includes('tree'));
  assert.ok(betaWords.includes('éééé'));
  assert.ok(!betaWords.some(word => ['sun', 'abc1', "d'oh", 'ééé'].includes(word)));
  filter.value = 'Alpha';
  filter.input();
  timers[0]();
  assert.equal(nodes['#word-cloud'].children.length, 0);
  assert.match(nodes['#word-cloud-status'].textContent, /No words/);
  filter.value = '';
  filter.input();
  assert.equal(nodes['#word-cloud'].children.find(child => child.textContent === 'ocean')['aria-label'], 'ocean: 1 occurrences');
  await nodes['#word-cloud-toggle'].click();
  assert.equal(nodes['#word-cloud-panel'].hidden, true);
  await nodes['#word-cloud-toggle'].click();
  assert.equal(csvRequests, 2);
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
