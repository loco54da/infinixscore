// Football prediction dashboard. Fixtures and results come from the ESPN proxy.
let predictionFixtures = [], predictionSelectedId = '', predictionHistoryFilter = 'all';
let predictionLoadSequence = 0, predictionPageSize = 8, predictionLoading = false;
let predictionLoadError = '', predictionCatalogLoaded = false, predictionRefreshActive = false;
const predictionFormCache = new Map();
const predictionStandingsCache = new Map();

function predictionTableGroups(data) {
  const groups = [];
  function visit(node, parentName = '') {
    if (!node) return;
    const name = node.name || node.abbreviation || parentName;
    const children = (node.children || []).map(child => visit(child, name));
    const entries = node.standings?.entries || node.entries || [];
    if (entries.length && !children.some(Boolean)) groups.push({name, entries});
    return Boolean(entries.length || children.some(Boolean));
  }
  visit(data);
  return groups;
}
function predictionTableStat(entry, key) {
  return (entry.stats || []).find(s => s.name === key);
}
function predictionTableTeam(entry, m) {
  const id = String(entry.team?.id || '');
  const name = (entry.team?.displayName || entry.team?.name || '').toLowerCase().trim();
  if ((id && id === String(m.homeTeamId)) || (!id && name === m.home.toLowerCase().trim())) return 'home';
  if ((id && id === String(m.awayTeamId)) || (!id && name === m.away.toLowerCase().trim())) return 'away';
  return '';
}
async function showPredictionStandings(m, retry = false) {
  const box = $('#predictionStandingsContent'), retryButton = $('#predictionStandingsRetry');
  if (!box || !m) return;
  const selected = String(m.eventId), league = m.leagueId;
  $('#predictionStandingsTitle').textContent = `${m.league} table`;
  retryButton.hidden = true;
  box.textContent = 'Loading competition standings…';
  if (!leagueDefs.some(l => l.id === league)) {
    box.textContent = 'Standings are unavailable for this competition.';
    return;
  }
  if (retry) predictionStandingsCache.delete(league);
  try {
    let cached = predictionStandingsCache.get(league);
    if (!cached || Date.now() - cached.time > 300000) {
      const request = (async () => {
        const response = await fetchWithTimeout(espnProxyUrl(`v2/sports/soccer/${encodeURIComponent(league)}/standings`), 18000);
        if (!response.ok) throw Error('Standings unavailable');
        return predictionTableGroups(await response.json());
      })();
      cached = {time:Date.now(), request};
      predictionStandingsCache.set(league, cached);
    }
    const groups = await cached.request;
    if (selected !== predictionSelectedId) return;
    const rows = ['home', 'away'].map(side => {
      const group = groups.find(g => g.entries.some(e => predictionTableTeam(e,m) === side));
      const index = group ? group.entries.findIndex(e => predictionTableTeam(e,m) === side) : -1;
      const entry = index >= 0 ? group.entries[index] : null;
      return {side, group, entry, index};
    });
    const stat = (entry, key) => entry ? predictionTableStat(entry,key)?.displayValue ?? predictionTableStat(entry,key)?.value ?? '—' : '—';
    const positions = rows.map(({side, entry, index}) => {
      const rank = entry ? predictionTableStat(entry,'rank')?.displayValue ?? predictionTableStat(entry,'rank')?.value ?? index + 1 : '—';
      return `<div class="pd-position"><div class="pd-position-head"><span><small>${side === 'home' ? 'Home' : 'Away'}</small><b>${esc(side === 'home' ? m.home : m.away)}</b></span><strong aria-label="Table position">#${esc(rank)}</strong></div>
        <div class="pd-team-stats">${[['Points','points'],['Wins','wins'],['Losses','losses']].map(([label,key]) => `<div><small>${label}</small><b>${esc(stat(entry,key))}</b></div>`).join('')}</div></div>`;
    });
    let insight = 'A comparison is available when both teams have standings data.';
    const [home, away] = rows;
    if (home.entry && away.entry) {
      const number = (entry,key) => predictionTableStat(entry,key)?.value;
      const hp = number(home.entry,'points'), ap = number(away.entry,'points');
      const hg = number(home.entry,'gamesPlayed'), ag = number(away.entry,'gamesPlayed');
      if (home.group !== away.group) {
        insight = 'The teams are in different groups. Positions apply within each group.';
      } else if (Number.isFinite(hp) && Number.isFinite(ap) && hg > 0 && ag > 0) {
        const hRate = hp / hg, aRate = ap / ag;
        insight = `Points per game · ${m.home} ${hRate.toFixed(2)} · ${m.away} ${aRate.toFixed(2)}. ` +
          (Math.abs(hRate-aRate) < 0.005 ? 'Both teams have the same points per game.' : `${hRate > aRate ? m.home : m.away} leads on points per game.`);
      }
    }
    box.innerHTML = `<div class="pd-positions">${positions.join('')}</div><div class="pd-position-insight"><b>Table insight</b><p>${esc(insight)}</p></div>`;
  } catch {
    predictionStandingsCache.delete(league);
    if (selected === predictionSelectedId) {
      box.textContent = 'Could not load the competition table right now.';
      retryButton.hidden = false;
    }
  }
}

async function predictionRecentForm(m) {
  const key = String(m.eventId);
  if (predictionFormCache.has(key)) return predictionFormCache.get(key);
  const request = (async () => {
    if (!m.homeTeamId || !m.awayTeamId || !leagueDefs.some(l => l.id === m.leagueId)) return null;
    const root = `site/v2/sports/soccer/${encodeURIComponent(m.leagueId)}/teams`;
    const season = String(new Date(m.date).getFullYear());
    async function recent(teamId) {
      const response = await fetchWithTimeout(espnProxyUrl(`${root}/${encodeURIComponent(teamId)}/schedule`, {season}), 15000);
      if (!response.ok) return [];
      const data = await response.json();
      const cutoff = Math.min(Date.now(), new Date(m.date).getTime());
      return (data.events || data.team?.events || []).map(event => {
        const comp = event.competitions?.[0] || {}, sides = comp.competitors || [];
        const side = sides.find(x => String(x.team?.id || x.id) === String(teamId));
        const opponent = sides.find(x => x !== side);
        const date = new Date(event.date || comp.date).getTime();
        const score = x => x?.score?.value ?? x?.score;
        if (!side || !opponent || (comp.status || event.status)?.type?.state !== 'post' || !Number.isFinite(date) || date >= cutoff || score(side) == null || score(opponent) == null) return null;
        const a = Number(score(side)), b = Number(score(opponent));
        if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
        return {date, result:a > b ? 'W' : a < b ? 'L' : 'D'};
      }).filter(Boolean).sort((a,b) => b.date - a.date).slice(0,5).map(x => x.result);
    }
    const [home, away] = await Promise.all([recent(m.homeTeamId), recent(m.awayTeamId)]);
    if (home.length < 3 || away.length < 3) return null;
    const average = results => results.reduce((sum, r) => sum + (r === 'W' ? 3 : r === 'D' ? 1 : 0), 0) / results.length;
    const difference = average(home) - average(away);
    return {home, away, lean:Math.abs(difference) < 0.25 ? 'balanced' : difference > 0 ? 'home' : 'away'};
  })().catch(() => null);
  predictionFormCache.set(key, request);
  return request;
}
async function showPredictionInsight(m) {
  const box = $('#predictionInsight');
  if (!box || !m) return;
  box.textContent = 'Checking recent team form…';
  const form = await predictionRecentForm(m);
  if (String(m.eventId) !== predictionSelectedId) return;
  if (!form) {
    box.textContent = 'Recent form is unavailable for this fixture. You can still make your own pick.';
    return;
  }
  const lean = form.lean === 'balanced' ? 'Both teams have similar recent form' : `${form.lean === 'home' ? m.home : m.away} has the stronger recent form`;
  const chips = results => results.map(r => `<span class="pd-form-${r.toLowerCase()}">${r}</span>`).join('');
  box.innerHTML = `<strong>Recent form insight</strong><p>${esc(lean)}.</p>
    <div class="pd-form-row"><span>${esc(m.home)}</span><div>${chips(form.home)}</div></div>
    <div class="pd-form-row"><span>${esc(m.away)}</span><div>${chips(form.away)}</div></div>
    <small>Most recent first. W win, D draw, L loss. Based on available results this season and average points per match. Form alone cannot predict an outcome.</small>`;
}

function predictionDayKey(date) {
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function predictionInputDate(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function predictionDateShift(value, amount) {
  const d = new Date(`${value}T12:00:00`);
  d.setDate(d.getDate() + amount);
  return predictionInputDate(d);
}
function trackerGameChoices() { return predictionFixtures; }
function predictionOutcome(entry) {
  if (entry.finalScore && ['home', 'draw', 'away'].includes(entry.finalPick)) {
    const correct = entry.finalPick === entry.pick;
    return {state: correct ? 'correct' : 'incorrect', label: `${correct ? 'Correct' : 'Incorrect'} · ${entry.finalScore}`};
  }
  const m = trackedResultMatches.get(String(entry.eventId)) ||
    [...matches, ...leagueScheduleMatches].find(x => String(x.eventId) === String(entry.eventId));
  if (!m) return {state: 'pending', label: 'Awaiting result'};
  if (m.status === 'live') return {state: 'live', label: `Live · ${m.score}`};
  if (m.status === 'upcoming') return {state: 'pending', label: 'Upcoming'};
  if (m.status !== 'finished' || m.homeScore == null || m.awayScore == null) return {state: 'pending', label: 'Awaiting result'};
  const h = Number(m.homeScore), a = Number(m.awayScore);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return {state: 'pending', label: 'Awaiting result'};
  const correct = (h === a ? 'draw' : h > a ? 'home' : 'away') === entry.pick;
  return {state: correct ? 'correct' : 'incorrect', label: `${correct ? 'Correct' : 'Incorrect'} · ${h}–${a}`};
}
function predictionLeagueOptions() {
  const select = $('#predictionLeague');
  if (!select) return;
  const current = select.value;
  const signature = leagueDefs.map(l => `${l.id}:${l.name}`).join('|');
  if (select.dataset.signature === signature) return;
  const rank = new Map(leaguePopularity.map((id, i) => [id, i]));
  const leagues = [...leagueDefs].sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999) || a.name.localeCompare(b.name));
  select.innerHTML = '<option value="">All competitions</option>' + leagues.map(l => `<option value="${esc(l.id)}">${esc(l.name)} · ${esc(l.country)}</option>`).join('');
  if (leagues.some(l => l.id === current)) select.value = current;
  select.dataset.signature = signature;
}
async function loadPredictionFixtures() {
  const dateInput = $('#predictionDate'), leagueInput = $('#predictionLeague');
  if (!dateInput || !leagueInput) return;
  const date = dateInput.value || predictionInputDate(), leagueId = leagueInput.value;
  const sequence = ++predictionLoadSequence;
  predictionLoading = true; predictionLoadError = ''; predictionFixtures = [];
  predictionSelectedId = ''; trackerPick = ''; predictionPageSize = 8;
  renderPredictionTracker();
  try {
    const path = `site/v2/sports/soccer/${leagueId ? encodeURIComponent(leagueId) : 'all'}/scoreboard`;
    const response = await fetchWithTimeout(espnProxyUrl(path, {dates: date.replace(/-/g, ''), limit: '500'}), 18000);
    if (!response.ok) throw Error('Feed unavailable');
    const data = await response.json(), definition = leagueDefs.find(l => l.id === leagueId);
    const fixtures = (data.events || []).map(event => normalizeEvent(event, definition || resolveGlobalLeague(event))).filter(Boolean);
    const combined = [...fixtures, ...(!leagueId && activeSport === 'soccer' ? matches.filter(m => predictionDayKey(m.date) === date.replace(/-/g, '')) : [])];
    if (sequence !== predictionLoadSequence) return;
    predictionFixtures = [...new Map(combined.filter(m => m.status === 'upcoming').map(m => [String(m.eventId), m])).values()].sort((a, b) => new Date(a.date) - new Date(b.date));
  } catch {
    if (sequence === predictionLoadSequence) predictionLoadError = 'Fixtures could not be loaded. Try refreshing or choosing another competition.';
  } finally {
    if (sequence === predictionLoadSequence) { predictionLoading = false; renderPredictionTracker(); }
  }
}
function savePredictionForMatch(m, pick) {
  if (!m || !['home', 'draw', 'away'].includes(pick) || m.status !== 'upcoming') return false;
  const entry = {eventId:String(m.eventId), leagueId:m.leagueId, home:m.home, away:m.away, league:m.league, date:m.date, dateLabel:m.dateLabel, pick, savedAt:Date.now()};
  trackedPredictions = trackedPredictions.filter(x => String(x.eventId) !== entry.eventId);
  trackedPredictions.push(entry);
  matchdayPredictions[entry.eventId] = pick;
  try {
    localStorage.setItem('matchday-tracked-picks', JSON.stringify(trackedPredictions));
    localStorage.setItem('matchday-predictions', JSON.stringify(matchdayPredictions));
  } catch { return false; }
  return true;
}
function saveTrackerPrediction() {
  const m = predictionFixtures.find(x => String(x.eventId) === predictionSelectedId);
  const status = $('#predictionScanStatus');
  if (!m || !trackerPick) { status.textContent = 'Choose a match and a result first.'; return; }
  if (!savePredictionForMatch(m, trackerPick)) { status.textContent = 'Could not save this prediction on this device.'; return; }
  trackerPick = ''; predictionSelectedId = '';
  status.textContent = 'Prediction saved. Your result will update when the score is available.';
  renderPredictionTracker();
}
async function refreshTrackedPredictionResults() {
  if (predictionsOpen) {
    if (!$('#predictionDate').value) $('#predictionDate').value = predictionInputDate();
    $('#predictionDate').min = predictionInputDate();
    predictionLeagueOptions();
    if (!predictionCatalogLoaded) {
      discoverSoccerLeagueCatalog().then(() => { predictionCatalogLoaded = true; predictionLeagueOptions(); }).catch(() => {});
    }
    if (!predictionFixtures.length && !predictionLoading) loadPredictionFixtures();
  }
  if (predictionRefreshActive || !trackedPredictions.length) return;
  predictionRefreshActive = true;
  try {
    const groups = new Map();
    for (const entry of trackedPredictions) {
      if (entry.finalScore && entry.finalPick) continue;
      const date = predictionDayKey(entry.date);
      const league = entry.leagueId || leagueDefs.find(l => l.name === entry.league)?.id || 'all';
      if (!date || !/^[A-Za-z0-9_.-]{1,60}$/.test(league)) continue;
      const key = `${league}:${date}`;
      if (!groups.has(key)) groups.set(key, {league, date, entries:[]});
      groups.get(key).entries.push(entry);
    }
    const queue = [...groups.values()]; let cursor = 0, changed = false;
    async function worker() {
      while (cursor < queue.length) {
        const group = queue[cursor++];
        try {
          const response = await fetchWithTimeout(espnProxyUrl(`site/v2/sports/soccer/${encodeURIComponent(group.league)}/scoreboard`, {dates:group.date, limit:'500'}), 18000);
          if (!response.ok) continue;
          const data = await response.json();
          for (const entry of group.entries) {
            const event = (data.events || []).find(e => String(e.id) === String(entry.eventId));
            if (!event) continue;
            const comp = event.competitions?.[0], sides = comp?.competitors || [];
            const home = sides.find(t => t.homeAway === 'home'), away = sides.find(t => t.homeAway === 'away');
            if (!home || !away) continue;
            const m = normalizeEvent(event, {id:entry.leagueId || group.league, name:entry.league || 'Football'});
            if (m) trackedResultMatches.set(String(entry.eventId), m);
            if ((comp.status || event.status)?.type?.state === 'post' && home.score != null && away.score != null) {
              const h = Number(home.score), a = Number(away.score);
              if (!Number.isFinite(h) || !Number.isFinite(a)) continue;
              entry.finalScore = `${h}–${a}`; entry.finalPick = h === a ? 'draw' : h > a ? 'home' : 'away'; changed = true;
            }
          }
        } catch { /* Keep the last known result and retry on the next refresh. */ }
      }
    }
    await Promise.all(Array.from({length:Math.min(4, queue.length)}, worker));
    if (changed) { try { localStorage.setItem('matchday-tracked-picks', JSON.stringify(trackedPredictions)); } catch {} }
  } finally { predictionRefreshActive = false; renderPredictionTracker(); }
}
function renderPredictionTracker() {
  const list = $('#predictionFixtureList'), history = $('#savedPredictionList');
  if (!list || !history) return;
  predictionLeagueOptions();
  const query = ($('#predictionSearch').value || '').trim().toLowerCase();
  const filtered = predictionFixtures.filter(m => `${m.home} ${m.away} ${m.league}`.toLowerCase().includes(query));
  const signature = JSON.stringify([predictionLoading, predictionLoadError, predictionSelectedId, predictionPageSize, query, filtered.map(m => m.eventId)]);
  if (list.dataset.signature !== signature) {
  list.dataset.signature = signature;
  list.innerHTML = predictionLoading ? '<div class="prediction-empty">Loading upcoming fixtures…</div>' : predictionLoadError ? `<div class="prediction-empty">${esc(predictionLoadError)}</div>` : !filtered.length ? '<div class="prediction-empty">No upcoming fixtures found for this selection. Try another date or competition.</div>' : filtered.slice(0, predictionPageSize).map(m => `
    <button type="button" class="prediction-fixture ${String(m.eventId) === predictionSelectedId ? 'selected' : ''}" data-prediction-fixture="${esc(m.eventId)}" aria-pressed="${String(m.eventId) === predictionSelectedId}">
      <span class="prediction-fixture-meta"><span>${esc(m.league)}</span><time>${esc(m.min)}</time></span>
      <span class="prediction-team">${m.hi ? `<img src="${esc(m.hi)}" alt="" loading="lazy">` : '<i>⚽</i>'}${esc(m.home)}</span>
      <span class="prediction-team">${m.ai ? `<img src="${esc(m.ai)}" alt="" loading="lazy">` : '<i>⚽</i>'}${esc(m.away)}</span>
    </button>`).join('');
  }
  $('#predictionMore').hidden = predictionLoading || filtered.length <= predictionPageSize;
  const selected = predictionFixtures.find(m => String(m.eventId) === predictionSelectedId);
  $('#predictionPickPanel').hidden = !selected;
  if (selected) {
    $('#predictionSelectedTitle').textContent = `${selected.home} vs ${selected.away}`;
    $('#predictionSelectedMeta').textContent = `${selected.league} · ${selected.dateLabel} · ${selected.min}`;
    document.querySelector('[data-tracker-pick="home"]').textContent = selected.home;
    document.querySelector('[data-tracker-pick="away"]').textContent = selected.away;
  }
  document.querySelectorAll('[data-tracker-pick]').forEach(b => {
    b.classList.toggle('selected', b.dataset.trackerPick === trackerPick);
    b.setAttribute('aria-pressed', String(b.dataset.trackerPick === trackerPick));
  });
  const outcomes = trackedPredictions.map(entry => ({entry, outcome:predictionOutcome(entry)}));
  const settled = outcomes.filter(x => ['correct','incorrect'].includes(x.outcome.state));
  const correct = settled.filter(x => x.outcome.state === 'correct').length;
  $('#predictionSavedCount').textContent = trackedPredictions.length;
  $('#predictionPendingCount').textContent = outcomes.length - settled.length;
  $('#predictionAccuracy').textContent = settled.length ? `${Math.round(correct / settled.length * 100)}%` : '—';
  const visible = outcomes.filter(x => predictionHistoryFilter === 'all' || (predictionHistoryFilter === 'settled' ? ['correct','incorrect'].includes(x.outcome.state) : !['correct','incorrect'].includes(x.outcome.state))).sort((a,b) => (b.entry.savedAt || 0) - (a.entry.savedAt || 0));
  history.innerHTML = visible.length ? visible.map(({entry, outcome}) => `
    <article class="prediction-entry"><div><b>${esc(entry.home)} vs ${esc(entry.away)}</b><small>${esc(entry.league || 'Football')} · ${esc(entry.dateLabel || '')}</small><small>Your pick · ${esc(predictionFor(entry, entry.pick))}</small></div>
    <span class="prediction-result ${outcome.state}">${esc(outcome.label)}</span><button type="button" data-tracker-delete="${esc(entry.eventId)}" aria-label="Remove prediction for ${esc(entry.home)} vs ${esc(entry.away)}">Remove</button></article>`).join('') : '<div class="prediction-empty">No predictions in this view yet.</div>';
  document.querySelectorAll('[data-prediction-history]').forEach(b => { const active = b.dataset.predictionHistory === predictionHistoryFilter; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
}
document.addEventListener('click', event => {
  const fixture = event.target.closest('[data-prediction-fixture]');
  if (fixture) {
    predictionSelectedId = fixture.dataset.predictionFixture;
    trackerPick = ''; $('#predictionScanStatus').textContent = 'Choose the result you expect.';
    const selected = predictionFixtures.find(m => String(m.eventId) === predictionSelectedId);
    renderPredictionTracker(); showPredictionInsight(selected); showPredictionStandings(selected);
    $('#predictionPickPanel').scrollIntoView({behavior:'smooth', block:'nearest'});
  }
  const day = event.target.closest('[data-prediction-day]');
  if (day) { const input = $('#predictionDate'); input.value = predictionDateShift(input.value || predictionInputDate(), Number(day.dataset.predictionDay)); if (input.value < input.min) input.value = input.min; loadPredictionFixtures(); }
  const history = event.target.closest('[data-prediction-history]');
  if (history) { predictionHistoryFilter = history.dataset.predictionHistory; renderPredictionTracker(); }
  if (event.target.closest('#predictionMore')) { predictionPageSize += 8; renderPredictionTracker(); }
  if (event.target.closest('#predictionRefresh')) { loadPredictionFixtures(); refreshTrackedPredictionResults(); }
  if (event.target.closest('#predictionStandingsRetry')) {
    const selected = predictionFixtures.find(m => String(m.eventId) === predictionSelectedId);
    showPredictionStandings(selected, true);
  }
});
document.addEventListener('change', event => {
  if (event.target.matches('#predictionDate, #predictionLeague')) loadPredictionFixtures();
});
document.addEventListener('input', event => {
  if (event.target.matches('#predictionSearch')) { predictionPageSize = 8; renderPredictionTracker(); }
});
setInterval(() => { if (predictionsOpen) refreshTrackedPredictionResults(); }, 60000);
