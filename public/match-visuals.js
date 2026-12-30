(function () {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const arr = x => Array.isArray(x) ? x : x && Array.isArray(x.items) ? x.items : [];
  let matchId = '', side = 'home', shotFilter = 'all', period = 'all', player = 'all', selected = '';
  function reset(m) {
    if (matchId !== String(m.eventId)) {
      matchId = String(m.eventId); side = 'home'; shotFilter = period = player = 'all'; selected = '';
    }
  }
  function field(vertical) {
    return vertical
      ? '<svg class="mv-field" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3H97V137H3Z M3 70H97 M28 3V25H72V3 M39 3V12H61V3 M28 137V115H72V137 M39 137V128H61V128" fill="none"/><circle cx="50" cy="70" r="12" fill="none"/><circle cx="50" cy="70" r="1" fill="white"/></svg>'
      : '<svg class="mv-field" viewBox="0 0 140 90" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3H137V87H3Z M70 3V87 M3 22H25V68H3 M3 33H12V57H3 M137 22H115V68H137 M137 33H128V57H137" fill="none"/><circle cx="70" cy="45" r="12" fill="none"/><circle cx="70" cy="45" r="1" fill="white"/></svg>';
  }
  function role(pos) {
    const p = String(pos || '').toUpperCase();
    if (/^(G|GK|GOALKEEPER)$/.test(p)) return 0;
    if (/^(D|CD|CB|LB|RB|LWB|RWB|DEFENDER|.*BACK)(-|$)/.test(p)) return 1;
    if (/^(M|CM|DM|AM|LM|RM|MIDFIELDER)(-|$)/.test(p)) return 2;
    if (/^(F|FW|CF|ST|LF|RF|LW|RW|FORWARD|STRIKER)(-|$)/.test(p)) return 3;
    return -1;
  }
  function lateral(pos) {
    const p = String(pos || '').toUpperCase();
    if (p === 'LB' || p === 'LM' || p === 'LF' || p === 'LW' || p === 'LWB' || /-L$/.test(p)) return -1;
    if (p === 'RB' || p === 'RM' || p === 'RF' || p === 'RW' || p === 'RWB' || /-R$/.test(p)) return 1;
    return 0;
  }
  function lineups(d,m) {
    reset(m);
    const rosters = arr(d && d.summary && d.summary.rosters);
    const team = rosters.find(r => r.homeAway === side) || rosters.find(r => String(r.team && r.team.id) === String(side === 'home' ? m.homeTeamId : m.awayTeamId));
    const starters = arr(team && team.roster).filter(p => p.starter === true || p.starter === 'true');
    const name = side === 'home' ? m.home : m.away;
    const tabs = '<div class="mv-tabs"><button data-mv-side="home" aria-pressed="'+(side==='home')+'">'+esc(m.home)+'</button><button data-mv-side="away" aria-pressed="'+(side==='away')+'">'+esc(m.away)+'</button></div>';
    if (!starters.length) return '<section class="match-centre-section"><h3>Formations &amp; lineups</h3>'+tabs+'<p class="match-centre-placeholder">Confirmed starting line-up is not available yet.</p></section>';
    const players = starters.map(p => ({name:p.athlete && (p.athlete.displayName || p.athlete.fullName) || 'Player', short:p.athlete && (p.athlete.lastName || p.athlete.shortName || p.athlete.displayName) || 'Player', number:p.jersey || '', pos:p.position && (p.position.abbreviation || p.position.name) || ''}));
    const groups = [[],[],[],[]];
    players.forEach(p => { const r=role(p.pos); if (r>=0) groups[r].push(p); });
    const list = '<details class="mv-roster"><summary>Starting players · '+esc(name)+'</summary><ol>'+players.map(p=>'<li>'+esc(p.name)+' <small>'+esc(p.number ? '#'+p.number : '')+' '+esc(p.pos)+'</small></li>').join('')+'</ol></details>';
    if (groups.flat().length !== players.length || !groups[0].length) return '<section class="match-centre-section"><h3>Formations &amp; lineups</h3>'+tabs+'<p>Position information is incomplete.</p>'+list+'</section>';
    const nodes = groups.map((group,r) => group.sort((a,b)=>lateral(a.pos)-lateral(b.pos)).map((p,i) => {
      const x = (i+1)*100/(group.length+1), y=[89,68,43,18][r];
      return '<div class="mv-player" style="left:'+x+'%;top:'+y+'%" title="'+esc(p.name)+'"><b>'+esc(p.number || p.pos)+'</b><span>'+esc(p.short)+'</span></div>';
    }).join('')).join('');
    return '<section class="match-centre-section"><h3>Formations &amp; lineups</h3>'+tabs+'<div class="mv-formation-title">'+esc(name)+(team.formation ? ' · '+esc(team.formation) : '')+'</div><div class="mv-pitch mv-vertical">'+field(true)+nodes+'</div><p class="mc-pitch-note">Starting positions are arranged by the positions supplied in the match feed.</p>'+list+'</section>';
  }
  function shotKind(x) {
    const t=String(x.type && (x.type.text || x.type.name || x.type.type) || '').toLowerCase();
    if (/own goal/.test(t)) return '';
    if (x.scoringPlay === true || /\bgoal\b/.test(t)) return 'goal';
    if (/block/.test(t)) return 'blocked';
    if (/save|saved|on target|on goal/.test(t)) return 'saved';
    if (/shot|attempt|miss|off target|post|bar/.test(t)) return 'off';
    return '';
  }
  function coords(x) {
    let a=x.fieldPositionX, b=x.fieldPositionY;
    if (a == null || b == null) { a=x.coordinate && x.coordinate.x; b=x.coordinate && x.coordinate.y; }
    if (a == null || b == null || a === '' || b === '') return null;
    a=Number(a); b=Number(b);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a<0 || b<0 || (a===0 && b===0)) return null;
    if (a<=1 && b<=1) return [a*100,b*100];
    return a<=100 && b<=100 ? [a,b] : null;
  }
  function shots(d,m) {
    reset(m);
    const raw=d && d.summary || {}, seen=new Set();
    return [raw.keyEvents,raw.scoringPlays,raw.plays,raw.commentary].flatMap(arr).map(x=>{
      const kind=shotKind(x), point=coords(x);
      if (!kind || !point) return null;
      const id=String(x.id || (JSON.stringify(point)+'|'+(x.clock && x.clock.displayValue || '')+'|'+kind));
      if (seen.has(id)) return null; seen.add(id);
      const person=arr(x.participants)[0], athlete=person && (person.athlete || person.player || person);
      return {id,kind,point,player:athlete && (athlete.displayName || athlete.name) || 'Unknown player',clock:x.clock && x.clock.displayValue || '',period:String(x.period && x.period.number || ''),text:x.text || x.shortText || x.type && x.type.text || 'Shot'};
    }).filter(Boolean);
  }
  function shotMap(d,m) {
    reset(m);
    const all=shots(d,m), filters=[['all','All shots'],['goal','Goal'],['saved','Save'],['off','Off target'],['blocked','Blocked']];
    if (!all.length) return '<section class="match-centre-section"><h3>Shot map</h3><p class="match-centre-placeholder">Shot locations are not available in this match feed.</p></section>';
    const periods=[...new Set(all.map(x=>x.period).filter(Boolean))].sort(), players=[...new Set(all.map(x=>x.player))].sort();
    const visible=all.filter(x=>(shotFilter==='all'||x.kind===shotFilter)&&(period==='all'||x.period===period)&&(player==='all'||x.player===player));
    const current=visible.find(x=>x.id===selected);
    const buttons=filters.map(f=>'<button data-mv-filter="'+f[0]+'" aria-pressed="'+(shotFilter===f[0])+'">'+f[1]+'</button>').join('');
    const options=(values,current)=>'<option value="all">All</option>'+values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
    const dots=visible.map(x=>'<button class="mv-dot '+x.kind+'" data-mv-shot="'+esc(x.id)+'" style="left:'+x.point[0]+'%;top:'+x.point[1]+'%" aria-label="'+esc(x.player+' '+x.kind+' '+x.clock)+'" title="'+esc(x.player+' · '+x.clock)+'"></button>').join('');
    return '<section class="match-centre-section"><h3>Shot map</h3><div class="mv-tabs">'+buttons+'</div><div class="mv-selects"><label>Period <select data-mv-period>'+options(periods,period)+'</select></label><label>Player <select data-mv-player>'+options(players,player)+'</select></label></div><div class="mv-pitch mv-horizontal">'+field(false)+dots+'</div><p class="mc-pitch-note">'+visible.length+' mapped shots · Locations supplied by the match feed.</p>'+(current?'<div class="mv-shot-detail"><b>'+esc(current.clock)+' · '+esc(current.player)+'</b><p>'+esc(current.text)+'</p></div>':'')+'</section>';
  }
  function refresh(tab) {
    if (typeof window.renderModalTab === 'function' && typeof activeModalMatch !== 'undefined' && activeModalMatch) window.renderModalTab(tab,activeModalMatch);
  }
  document.addEventListener('click',e=>{
    const s=e.target.closest('[data-mv-side]'), f=e.target.closest('[data-mv-filter]'), p=e.target.closest('[data-mv-shot]'), v=e.target.closest('[data-mv-view]');
    if(s){side=s.dataset.mvSide;refresh('lineups');}
    else if(f){shotFilter=f.dataset.mvFilter;selected='';refresh('summary');}
    else if(p){selected=p.dataset.mvShot;refresh('summary');}
    else if(v){refresh('summary');}
  });
  document.addEventListener('change',e=>{
    if(e.target.matches('[data-mv-period]')) {period=e.target.value;selected='';refresh('summary');}
    if(e.target.matches('[data-mv-player]')) {player=e.target.value;selected='';refresh('summary');}
  });
  function lastPlay(d,m) {
    if (m.status !== 'live') return '';
    const raw=d && d.summary || {};
    const events=[raw.commentary,raw.keyEvents,raw.plays].flatMap(arr).filter(x=>x && (x.text || x.shortText));
    const value=x=>(Number(x.period && x.period.number)||0)*100000+(Number(x.clock && x.clock.value)||0);
    const last=events.sort((a,b)=>value(b)-value(a))[0];
    if (!last) return '';
    return '<section class="mv-last-play"><small>Latest match update · '+esc(last.clock && last.clock.displayValue || '')+'</small><b>'+esc(last.type && last.type.text || 'Match event')+'</b><p>'+esc(last.text || last.shortText)+'</p></section>';
  }
  window.InfinixMatchVisuals={lineups,shotMap,lastPlay};
  setInterval(async()=>{
    if (typeof activeSport === 'undefined' || activeSport !== 'soccer' || typeof activeModalMatch === 'undefined' || !activeModalMatch || activeModalMatch.status!=='live') return;
    const m=activeModalMatch, modal=document.querySelector('#matchModal');
    if (!modal || !modal.classList.contains('open') || !/^[A-Za-z0-9_.-]+$/.test(m.leagueId || '')) return;
    try {
      const r=await fetch(espnProxyUrl('site/v2/sports/soccer/'+encodeURIComponent(m.leagueId)+'/summary',{event:String(m.eventId)}));
      if(!r.ok) return;
      const summary=await r.json();
      if(activeModalMatch!==m || !modal.classList.contains('open')) return;
      const old=matchDetailsCache.get(m.eventId) || {};
      matchDetailsCache.set(m.eventId,{...old,summary});
      const tab=document.querySelector('.modal-tabs button.active')?.dataset.tab;
      if(['summary','lineups','stats'].includes(tab)) window.renderModalTab(tab,m);
    } catch {}
  },60000);
})();