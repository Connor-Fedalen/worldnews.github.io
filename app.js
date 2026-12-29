const stories = document.querySelector('#stories');
const countryFilter = document.querySelector('#country-filter');
const continentFilter = document.querySelector('#continent-filter');
const filterStatus = document.querySelector('#filter-status');
const sortBy = document.querySelector('#sort-by');
const sortDataStatus = document.querySelector('#sort-data-status');
const resetFilters = document.querySelector('#reset-filters');
const cloudToggle = document.querySelector('#word-cloud-toggle');
const cloudPanel = document.querySelector('#word-cloud-panel');
const cloudStatus = document.querySelector('#word-cloud-status');
const cloud = document.querySelector('#word-cloud');
const continents = new Set(['Africa', 'Antarctica', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']);
const metrics = {
  population: { label: 'Population' },
  gdp: { label: 'GDP', currency: true },
  gdpPerCapita: { label: 'GDP per capita', currency: true },
  landArea: { label: 'Land area', suffix: ' km²' }
};
let countryData = {};
let cloudExclusions = null;

function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function filterCountries() {
  const query = countryFilter.value.trim().toLocaleLowerCase();
  const inputs = Array.from(continentFilter.querySelectorAll('input'));
  const selected = inputs.filter(input => input.checked).map(input => input.value);
  const sections = stories.querySelectorAll('section');
  let visible = 0;

  for (const section of sections) {
    const matchesCountry = section.dataset.country.toLocaleLowerCase().includes(query);
    const matchesContinent = !selected.length || selected.length === inputs.length ||
      selected.some(continent => section.dataset.continents.split('|').includes(continent));
    const matches = matchesCountry && matchesContinent;
    section.hidden = !matches;
    if (matches) visible++;
  }

  filterStatus.textContent = visible
    ? `Showing ${visible} of ${sections.length} countries.`
    : 'No countries match your filters.';
  if (!cloudPanel.hidden && cloudExclusions) renderCloud();
}

function renderCloud() {
  const counts = new Map();
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
  for (const section of stories.querySelectorAll('section')) {
    if (section.hidden) continue;
    for (const link of section.querySelectorAll('article a')) {
      const title = link.textContent.normalize('NFC').toLowerCase();
      const words = segmenter
        ? Array.from(segmenter.segment(title)).filter(part => part.isWordLike).map(part => part.segment)
        : title.match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu) || [];
      for (const word of words) {
        if ((word.match(/\p{L}/gu) || []).length > 3 && !cloudExclusions.has(word)) {
          counts.set(word, (counts.get(word) || 0) + 1);
        }
      }
    }
  }
  const words = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 25);
  cloud.replaceChildren();
  if (!words.length) {
    cloudStatus.textContent = 'No words to show for the matching headlines.';
    return;
  }
  const largest = words[0][1];
  const smallest = words[words.length - 1][1];
  for (const [word, count] of words) {
    const item = document.createElement('span');
    item.textContent = word;
    item.style.fontSize = `${largest === smallest ? 1.5 : 1 + 1.5 * (count - smallest) / (largest - smallest)}rem`;
    item.setAttribute('aria-label', `${word}: ${count} occurrences`);
    item.title = `${count} occurrences`;
    cloud.append(item);
  }
  cloudStatus.textContent = `Showing ${words.length} words from matching headlines.`;
}

function showStory(story, result, status) {
  const checkedAt = typeof story?.checkedAt === 'string' ? Date.parse(story.checkedAt) : NaN;
  const link = safeLink(story?.link);
  if (!link || typeof story?.title !== 'string' || !story.title.trim() || !Number.isFinite(checkedAt)) {
    result.textContent = 'Story unavailable. The next update will try again.';
    return;
  }
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  const age = Math.max(0, Date.now() - checkedAt);
  const expire = () => {
    result.textContent = 'Story unavailable. The last update is at least seven days old.';
    status.textContent = '';
    if (!cloudPanel.hidden && cloudExclusions) renderCloud();
  };
  if (age >= maxAge) {
    expire();
    return;
  }

  const anchor = document.createElement('a');
  anchor.href = link;
  anchor.textContent = story.title;
  result.replaceChildren(anchor);
  status.textContent = `${story.stale ? 'Cached after a failed update. ' : ''}Last checked: ${new Date(checkedAt).toLocaleString()}`;
  setTimeout(expire, maxAge - age);
}

function getMetric(section, key) {
  const record = countryData[section.dataset.country]?.[key];
  return record && typeof record.value === 'number' && Number.isFinite(record.value) &&
    (record.year === null || Number.isInteger(record.year)) ? record : null;
}

function sortCountries() {
  const [key, direction] = sortBy.value.split('-');
  const sections = Array.from(stories.querySelectorAll('section'));
  const definition = metrics[key];
  for (const section of sections) {
    const label = section.querySelector('.country-metric');
    const record = definition && getMetric(section, key);
    if (!definition) {
      label.textContent = '';
    } else if (!record) {
      label.textContent = `${definition.label}: Data unavailable`;
    } else {
      const options = definition.currency
        ? { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }
        : { maximumFractionDigits: key === 'landArea' ? 2 : 0 };
      const value = new Intl.NumberFormat(undefined, options).format(record.value);
      const year = record.year === null ? 'year not stated' : record.year;
      const source = record.source ? `; ${record.source}` : '';
      label.textContent = `${definition.label}: ${value}${definition.suffix || ''} (${year}${source})`;
    }
  }

  sections.sort((a, b) => {
    if (key === 'source') return Number(a.dataset.sourceOrder) - Number(b.dataset.sourceOrder);
    const nameOrder = a.dataset.country.localeCompare(b.dataset.country);
    if (key === 'name') return direction === 'desc' ? -nameOrder : nameOrder;
    const first = getMetric(a, key);
    const second = getMetric(b, key);
    if (!first || !second) return first ? -1 : second ? 1 : nameOrder;
    const difference = first.value - second.value;
    return (direction === 'desc' ? -difference : difference) || nameOrder;
  });
  stories.replaceChildren(...sections);
}

async function loadCountryData() {
  try {
    const response = await fetch('country-data.json');
    if (!response.ok) throw new Error(`Country data request failed (HTTP ${response.status}).`);
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid country data.');
    return data;
  } catch (error) {
    console.error('Unable to load country data:', error);
    sortDataStatus.textContent = 'Country data unavailable; only alphabetical sorting is available.';
    return null;
  }
}

async function loadSources() {
  try {
    const [sourcesResponse, storiesResponse, data] = await Promise.all([
      fetch('sources.json'),
      fetch('stories.json', { cache: 'no-cache' }),
      loadCountryData()
    ]);
    if (!sourcesResponse.ok) throw new Error(`Sources request failed (HTTP ${sourcesResponse.status}).`);
    if (!storiesResponse.ok) throw new Error(`Stories request failed (HTTP ${storiesResponse.status}).`);
    const [sources, cache] = await Promise.all([sourcesResponse.json(), storiesResponse.json()]);
    if (!Array.isArray(sources)) throw new Error('Invalid sources configuration.');
    if (!cache || !cache.stories || typeof cache.stories !== 'object' || Array.isArray(cache.stories)) {
      throw new Error('Invalid story cache.');
    }
    if (data) {
      countryData = data;
      for (const option of sortBy.querySelectorAll('[data-metric]')) option.disabled = false;
    } else if (metrics[sortBy.value.split('-')[0]]) {
      sortBy.value = 'name-asc';
    }

    stories.replaceChildren();
    const countries = new Map();
    for (const source of sources) {
      const noFeed = source?.name === null && source?.feed === null;
      if (!source || typeof source.country !== 'string' || !source.country.trim() ||
          !noFeed && (typeof source.name !== 'string' || !source.name.trim() || !safeLink(source.feed))) {
        console.warn('Skipping invalid news source:', source);
        continue;
      }

      const country = source.country.trim();
      if (!countries.has(country)) {
        const section = document.createElement('section');
        const heading = document.createElement('h2');
        section.dataset.country = country;
        section.dataset.sourceOrder = String(countries.size);
        if (typeof source.flag === 'string' && /^[a-z]{2}(?:-[a-z0-9]{1,8})?$/.test(source.flag)) {
          const flag = document.createElement('img');
          flag.src = `flags/${source.flag}.svg`;
          flag.alt = '';
          flag.className = 'country-flag';
          flag.addEventListener('error', () => {
            console.warn(`Flag image unavailable for ${country}: ${source.flag}`);
            flag.remove();
          });
          heading.append(flag);
        } else if (source.flag !== undefined) {
          console.warn(`Invalid flag code for ${country}:`, source.flag);
        }
        const label = document.createElement('span');
        label.textContent = country;
        heading.append(label);
        section.append(heading);
        const metric = document.createElement('p');
        metric.className = 'country-metric';
        section.append(metric);
        stories.append(section);
        countries.set(country, section);
      }

      const section = countries.get(country);
      const sourceContinents = Array.isArray(source.continents)
        ? source.continents.filter(continent => continents.has(continent)) : [];
      if (!sourceContinents.length || sourceContinents.length !== source.continents.length) {
        console.warn(`Invalid or missing continents for ${source.name}:`, source.continents);
      }
      const countryContinents = new Set((section.dataset.continents || '').split('|').filter(Boolean));
      for (const continent of sourceContinents) countryContinents.add(continent);
      section.dataset.continents = [...countryContinents].join('|');

      const article = document.createElement('article');
      if (noFeed) {
        const result = document.createElement('p');
        result.textContent = 'No verified local news feed is available.';
        article.append(result);
        section.append(article);
        continue;
      }
      const name = document.createElement('h3');
      const result = document.createElement('p');
      const status = document.createElement('p');
      name.textContent = source.name;
      status.className = 'story-status';
      article.append(name, result, status);
      section.append(article);
      showStory(cache.stories[source.feed], result, status);
    }

    if (!countries.size) {
      stories.textContent = 'No valid news sources configured.';
      return;
    }
    countryFilter.disabled = false;
    continentFilter.disabled = false;
    sortBy.disabled = false;
    resetFilters.disabled = false;
    cloudToggle.disabled = false;
    filterCountries();
    sortCountries();
  } catch (error) {
    console.error('Unable to load news:', error);
    stories.textContent = 'Unable to load news. Please reload the page to try again.';
  }
}

countryFilter.addEventListener('input', filterCountries);
continentFilter.addEventListener('change', filterCountries);
sortBy.addEventListener('change', sortCountries);
cloudToggle.addEventListener('click', async () => {
  if (!cloudPanel.hidden && cloudExclusions) {
    cloudPanel.hidden = true;
    cloudToggle.textContent = 'Show word cloud';
    cloudToggle.setAttribute('aria-expanded', 'false');
    return;
  }
  cloudPanel.hidden = false;
  cloudToggle.setAttribute('aria-expanded', 'true');
  if (!cloudExclusions) {
    cloudStatus.textContent = 'Loading word exclusions…';
    cloudToggle.disabled = true;
    try {
      const response = await fetch('frequent_words.csv');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const csv = await response.text();
      cloudExclusions = new Set(csv.replace(/^\uFEFF/, '').split(/[\r\n,]+/)
        .map(word => word.trim().normalize('NFC').toLowerCase()).filter(Boolean));
      if (!cloudExclusions.size) {
        cloudExclusions = null;
        throw new Error('Word exclusion list is empty');
      }
    } catch (error) {
      console.error('Unable to load word exclusions:', error);
      cloudStatus.textContent = 'Unable to load word exclusions. Please try again.';
      cloudToggle.textContent = 'Retry word cloud';
      return;
    } finally {
      cloudToggle.disabled = false;
    }
  }
  cloudToggle.textContent = 'Hide word cloud';
  renderCloud();
});
document.querySelector('#select-all').addEventListener('click', () => {
  for (const input of continentFilter.querySelectorAll('input')) input.checked = true;
  filterCountries();
});
document.querySelector('#select-none').addEventListener('click', () => {
  for (const input of continentFilter.querySelectorAll('input')) input.checked = false;
  filterCountries();
});
resetFilters.addEventListener('click', () => {
  countryFilter.value = '';
  for (const input of continentFilter.querySelectorAll('input')) input.checked = false;
  sortBy.value = 'name-asc';
  filterCountries();
  sortCountries();
});
loadSources();
