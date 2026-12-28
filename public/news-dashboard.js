// Matchday news desk. Headlines and links are supplied by ESPN.
const newsPaths = {
  soccer:'soccer/all', basketball:'basketball/nba', hockey:'hockey/nhl',
  tennis:'tennis/atp', baseball:'baseball/mlb', cricket:'cricket/8048'
};
let newsSport = 'soccer', newsSavedOnly = false, newsArticles = [], newsRequest = 0;
let newsBookmarks = [];
try { newsBookmarks = JSON.parse(localStorage.getItem('matchday-news-saved') || '[]'); } catch {}
if (!Array.isArray(newsBookmarks)) newsBookmarks = [];
function newsSafeUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
}
function newsArticle(raw) {
  const link = newsSafeUrl(raw.links?.web?.href || raw.link || '');
  const title = raw.headline || raw.title || '';
  if (!link || !title) return null;
  const images = (raw.images || []).filter(i => newsSafeUrl(i.url));
  const image = images.find(i => Number(i.width) >= 600) || images[0];
  return {id:String(raw.id || link), title, link, image:newsSafeUrl(image?.url || ''),
    description:raw.description || '', published:raw.published || raw.lastModified || '',
    byline:raw.byline || '', sport:newsSport};
}
function newsDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : '';
}
function renderMatchdayNews() {
  const feed = $('#newsFeed'), query = $('#newsSearch').value.trim().toLowerCase();
  const source = newsSavedOnly ? newsBookmarks : newsArticles;
  const articles = source.filter(a => (newsSavedOnly || a.sport === newsSport) && (a.title + ' ' + a.description).toLowerCase().includes(query));
  $('#newsFeedTitle').textContent = newsSavedOnly ? 'Saved stories' : 'Latest headlines';
  $('#newsSaved').classList.toggle('active',newsSavedOnly);
  $('#newsSaved').setAttribute('aria-pressed',String(newsSavedOnly));
  document.querySelectorAll('[data-news-sport]').forEach(b => {
    const active = b.dataset.newsSport === newsSport && !newsSavedOnly;
    b.classList.toggle('active',active); b.setAttribute('aria-pressed',String(active));
  });
  if (!articles.length) {
    feed.innerHTML = `<div class="news-empty">${esc(query ? 'No stories match your search.' : newsSavedOnly ? 'No saved stories yet. Use Save on any article to keep it here.' : 'No headlines are available for this sport right now.')}</div>`;
    return;
  }
  feed.innerHTML = articles.map((a,i) => {
    const saved = newsBookmarks.some(x => x.id === a.id);
    return `<article class="news-card ${i === 0 && !query && !newsSavedOnly ? 'news-featured' : ''}">
      <a class="news-card-link" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">
        ${a.image ? `<div class="news-image"><img src="${esc(a.image)}" alt="" loading="lazy"></div>` : '<div class="news-image news-image-fallback" aria-hidden="true">MATCHDAY</div>'}
        <div class="news-card-copy"><span class="news-source">ESPN · ${esc(newsDate(a.published) || 'Sports news')}</span>
          <h3>${esc(a.title)}</h3>${a.description ? `<p>${esc(a.description)}</p>` : ''}</div>
      </a>
      <button type="button" class="news-bookmark ${saved ? 'active' : ''}" data-news-save="${esc(a.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove saved story' : 'Save story'}">${saved ? '★ Saved' : '☆ Save'}</button>
    </article>`;
  }).join('');
}
async function loadMatchdayNews() {
  const sequence = ++newsRequest, sport = newsSport;
  if (!newsSavedOnly) $('#newsFeed').innerHTML = '<div class="news-empty">Loading latest headlines…</div>';
  $('#newsUpdated').textContent = 'Connecting…';
  try {
    const response = await fetchWithTimeout(espnProxyUrl(`site/v2/sports/${newsPaths[sport]}/news`,{limit:'40'}),20000);
    if (!response.ok) throw Error('News unavailable');
    const data = await response.json();
    if (sequence !== newsRequest) return;
    newsArticles = (data.articles || []).map(newsArticle).filter(Boolean);
    $('#newsUpdated').textContent = 'Updated ' + new Date().toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
    if (!newsSavedOnly) renderMatchdayNews();
  } catch {
    if (sequence !== newsRequest) return;
    $('#newsUpdated').textContent = 'Feed unavailable';
    if (!newsSavedOnly) $('#newsFeed').innerHTML = '<div class="news-empty"><strong>Headlines could not load.</strong><p>Check your connection and select Refresh to try again.</p></div>';
  }
}
function openMatchdayNews() {
  renderMatchdayNews(); loadMatchdayNews();
  window.scrollTo({top:0,behavior:'smooth'});
}
document.addEventListener('click', event => {
  const sport = event.target.closest('[data-news-sport]');
  if (sport) {
    newsSport = sport.dataset.newsSport; newsSavedOnly = false;
    $('#newsSearch').value = ''; renderMatchdayNews(); loadMatchdayNews(); return;
  }
  if (event.target.closest('#newsSaved')) { newsSavedOnly = !newsSavedOnly; renderMatchdayNews(); return; }
  if (event.target.closest('#newsRefresh')) { loadMatchdayNews(); return; }
  const save = event.target.closest('[data-news-save]');
  if (save) {
    const id = save.dataset.newsSave, existing = newsBookmarks.some(x => x.id === id);
    if (existing) newsBookmarks = newsBookmarks.filter(x => x.id !== id);
    else { const article = newsArticles.find(x => x.id === id); if (article) newsBookmarks.unshift(article); }
    try { localStorage.setItem('matchday-news-saved',JSON.stringify(newsBookmarks)); } catch {}
    renderMatchdayNews();
  }
}, true);
$('#newsSearch').addEventListener('input',renderMatchdayNews);
// Score filters and sport shortcuts also leave the news desk.
document.addEventListener('click', event => {
  if (event.target.closest('[data-sport],[data-filter],[data-league]')) document.body.classList.remove('news-open');
}, true);
