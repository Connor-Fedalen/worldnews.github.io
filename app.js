const stories = document.querySelector('#stories');

function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

async function loadStory(source, container) {
  try {
    const endpoint = new URL('https://api.rss2json.com/v1/api.json');
    endpoint.searchParams.set('rss_url', source.feed);
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error('Feed request failed');
    const data = await response.json();
    const item = data.status === 'ok' && data.items?.[0];
    const link = item && safeLink(item.link);
    if (!item || typeof item.title !== 'string' || !link) throw new Error('No story available');

    const anchor = document.createElement('a');
    anchor.href = link;
    anchor.textContent = item.title;
    container.replaceChildren(anchor);
  } catch {
    container.textContent = 'Story unavailable. Please try again later.';
  }
}

async function loadSources() {
  try {
    const response = await fetch('sources.json');
    if (!response.ok) throw new Error('Sources request failed');
    const sources = await response.json();
    if (!Array.isArray(sources)) throw new Error('Invalid sources');

    stories.replaceChildren();
    const countries = new Map();
    for (const source of sources) {
      if (!source || typeof source.name !== 'string' || !source.name.trim() ||
          typeof source.country !== 'string' || !source.country.trim() || !safeLink(source.feed)) {
        continue;
      }

      const country = source.country.trim();
      if (!countries.has(country)) {
        const section = document.createElement('section');
        const heading = document.createElement('h2');
        heading.textContent = country;
        section.append(heading);
        stories.append(section);
        countries.set(country, section);
      }

      const article = document.createElement('article');
      const name = document.createElement('h3');
      const result = document.createElement('p');
      name.textContent = source.name;
      result.textContent = 'Loading story…';
      article.append(name, result);
      countries.get(country).append(article);
      loadStory(source, result);
    }

    if (!countries.size) stories.textContent = 'No news sources configured.';
  } catch {
    stories.textContent = 'Unable to load news sources. Please try again later.';
  }
}

loadSources();
