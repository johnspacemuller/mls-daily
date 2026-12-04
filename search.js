// Search page client. Copied to dist/search.js by build.js.
// URL: ?q=words&club=<slug>&source=<name>&kind=<news|analysis|matches|listen>
// A club or source filter with no words lists everything it holds, newest first.
(async () => {
  const q = document.getElementById('q');
  const out = document.getElementById('results');
  const status = document.getElementById('status');
  const scope = document.getElementById('scope');
  const more = document.getElementById('more');
  const btns = [...document.querySelectorAll('.search-filters button')];
  const params = new URLSearchParams(location.search);
  let club = params.get('club') || '', source = params.get('source') || '', kind = params.get('kind') || 'all';
  q.value = params.get('q') || '';
  if (matchMedia('(min-width: 640px)').matches) q.focus();   // no keyboard popping over the page on phones

  const { clubs, year, items } = await (await fetch('search.json')).json();
  if (club && !clubs[club]) club = '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hay = items.map(i => norm(i[1] + ' ' + i[2] + ' ' + i[3] + ' ' + i[5].map(c => clubs[c][0]).join(' ')));
  const heds = items.map(i => norm(i[1]));
  const filtersEl = document.querySelector('.search-filters');
  // One pass over the RAW text, escaping between matches: marking the escaped HTML term
  // by term let a later term match inside an earlier <mark> tag ("toronto ma") or an
  // entity ("amp" in "&amp;"), and the result rendered as broken markup.
  const mark = (text, terms) => {
    const ts = terms.filter(t => t.length >= 2).sort((a, b) => b.length - a.length);
    if (!ts.length) return esc(text);
    const re = new RegExp('\\b(?:' + ts.map(reEsc).join('|') + ')', 'ig');
    let h = '', at = 0;
    for (const m of String(text).matchAll(re)) { h += esc(text.slice(at, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; at = m.index + m[0].length; }
    return h + esc(String(text).slice(at));
  };
  const nb = h => h.replace(/\b(\d+)-(\d+)\b/g, '<span class="nb">$1-$2</span>');
  const fmt = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(d.slice(0, 4) !== year ? { year: 'numeric' } : {}) });
  const GLYPH = {
    video: '<svg class="glyph" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1.2v7.6L8.6 5z" fill="currentColor"/></svg><span class="sr-only">Video: </span>',
    podcast: '<svg class="glyph" viewBox="0 0 10 10" aria-hidden="true"><rect x="0.5" y="3.5" width="1.6" height="3" rx=".8" fill="currentColor"/><rect x="3" y="1.5" width="1.6" height="7" rx=".8" fill="currentColor"/><rect x="5.5" y="0" width="1.6" height="10" rx=".8" fill="currentColor"/><rect x="8" y="2.5" width="1.6" height="5" rx=".8" fill="currentColor"/></svg><span class="sr-only">Podcast: </span>',
  };
  // A former club (relegated, PL) has no page: its crest is not a link.
  const crest = c => clubs[c][2] === 0
    ? '<span title="' + esc(clubs[c][0]) + '" role="img" aria-label="' + esc(clubs[c][0]) + '">' + clubs[c][1] + '</span>'
    : '<a href="club/' + c + '.html" title="' + esc(clubs[c][0]) + '" aria-label="' + esc(clubs[c][0]) + '">' + clubs[c][1] + '</a>';

  let shown = 60, hits = [], terms = [];
  function url() {
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (club) p.set('club', club);
    if (source) p.set('source', source);
    if (kind !== 'all') p.set('kind', kind);
    const s = p.toString();
    history.replaceState(null, '', s ? '?' + s : location.pathname);
  }
  function drawScope() {
    const chip = (label, key, pre = '') => '<button type="button" class="scope-chip" data-clear="' + key + '" aria-label="Remove filter: ' + esc(label) + '">' + pre + esc(label) + '<span aria-hidden="true">×</span></button>';
    scope.innerHTML = (club ? chip(clubs[club][0], 'club', clubs[club][1]) : '') + (source ? chip(source, 'source') : '');
    scope.hidden = !club && !source;
  }
  function run() {
    url();
    btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
    const raw = q.value.trim();
    terms = norm(raw).split(/\s+/).filter(Boolean);
    // The type filters only appear once there is something to narrow.
    filtersEl.hidden = !terms.length && !club && !source;
    if (filtersEl.hidden) { hits = []; status.textContent = ''; draw(); return; }
    const res = terms.map(t => new RegExp('(^|[^a-z0-9])' + reEsc(t)));
    // Headline matches first (with a summary, then headline-only), then the
    // rest; each newest first (the index order).
    const inHed = [], hedBrief = [], inText = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (kind !== 'all' && it[7] !== kind) continue;
      if (club && !it[5].includes(club)) continue;
      if (source && it[3] !== source) continue;
      if (!res.every(re => re.test(hay[i]))) continue;
      (terms.length && res.every(re => re.test(heds[i])) ? (it[2] ? inHed : hedBrief) : inText).push(it);
    }
    hits = inHed.concat(hedBrief, inText);
    // A count only screen readers hear: the page itself shows no counts.
    status.innerHTML = hits.length ? '<span class="sr-only">' + hits.length + (hits.length === 1 ? ' result' : ' results') + '</span>' : noneMessage(raw);
    shown = 60; draw();
  }
  // Say why nothing matched, and offer the way out when a filter is the reason.
  function noneMessage(raw) {
    const within = [club && clubs[club][0], source, kind !== 'all' && btns.find(b => b.dataset.k === kind).textContent].filter(Boolean);
    const what = raw ? 'Nothing for \u201c' + esc(raw) + '\u201d' : 'Nothing';
    return within.length
      ? what + ' in ' + within.map(esc).join(', ') + '. <button type="button" class="link-btn" data-everywhere>Search everything</button>'
      : what + '.';
  }
  function draw() {
    more.hidden = hits.length <= shown;
    out.innerHTML = hits.slice(0, shown).map(([date, title, summary, src, link, cs, f]) =>
      '<article class="story result">' +
      '<div class="pill-row">' + (cs.length ? '<span class="crests">' + cs.slice(0, 3).map(crest).join('') + '</span>' : '') +
      '<a class="pill" href="?source=' + encodeURIComponent(src) + '">' + (f ? GLYPH[f] : '') + esc(src) + '</a>' +
      '<span class="meta">' + fmt(date) + '</span></div>' +
      '<h3><a href="' + esc(link) + '" target="_blank" rel="noopener">' + nb(mark(title, terms)) + '</a></h3>' + (summary ? '<p>' + nb(mark(summary, terms)) + '</p>' : '') + '</article>').join('');
  }
  more.addEventListener('click', () => { shown += 60; draw(); });
  status.addEventListener('click', e => { if (!e.target.closest('[data-everywhere]')) return; club = ''; source = ''; kind = 'all'; drawScope(); run(); q.focus(); });
  scope.addEventListener('click', e => { const b = e.target.closest('[data-clear]'); if (!b) return; if (b.dataset.clear === 'club') club = ''; else source = ''; drawScope(); run(); q.focus(); });
  btns.forEach(b => b.addEventListener('click', () => { kind = b.dataset.k; run(); }));
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 80); });
  drawScope(); run();
})();
