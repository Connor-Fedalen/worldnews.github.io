const stories = document.querySelector('#stories');
const countryFilter = document.querySelector('#country-filter');
const continentFilter = document.querySelector('#continent-filter');
const filterStatus = document.querySelector('#filter-status');
const continents = new Set(['Africa', 'Antarctica', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']);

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

async function loadSources() {
  try {
    const [sourcesResponse, storiesResponse] = await Promise.all([
      fetch('sources.json'),
      fetch('stories.json', { cache: 'no-cache' })
    ]);
    if (!sourcesResponse.ok) throw new Error(`Sources request failed (HTTP ${sourcesResponse.status}).`);
    if (!storiesResponse.ok) throw new Error(`Stories request failed (HTTP ${storiesResponse.status}).`);
    const [sources, cache] = await Promise.all([sourcesResponse.json(), storiesResponse.json()]);
    if (!Array.isArray(sources)) throw new Error('Invalid sources configuration.');
    if (!cache || !cache.stories || typeof cache.stories !== 'object' || Array.isArray(cache.stories)) {
      throw new Error('Invalid story cache.');
    }

    stories.replaceChildren();
    const countries = new Map();
    for (const source of sources) {
      if (!source || typeof source.name !== 'string' || !source.name.trim() ||
          typeof source.country !== 'string' || !source.country.trim() || !safeLink(source.feed)) {
        console.warn('Skipping invalid news source:', source);
        continue;
      }

      const country = source.country.trim();
      if (!countries.has(country)) {
        const section = document.createElement('section');
        const heading = document.createElement('h2');
        section.dataset.country = country;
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
    filterCountries();
  } catch (error) {
    console.error('Unable to load news:', error);
    stories.textContent = 'Unable to load news. Please reload the page to try again.';
  }
}

countryFilter.addEventListener('input', filterCountries);
continentFilter.addEventListener('change', filterCountries);
document.querySelector('#select-all').addEventListener('click', () => {
  for (const input of continentFilter.querySelectorAll('input')) input.checked = true;
  filterCountries();
});
document.querySelector('#select-none').addEventListener('click', () => {
  for (const input of continentFilter.querySelectorAll('input')) input.checked = false;
  filterCountries();
});
loadSources();
