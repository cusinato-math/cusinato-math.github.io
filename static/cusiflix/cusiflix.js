/* cusiflix — interface própria para o Jellyfin e o Seerr do servidor de casa.
   O login é conferido pelo próprio Jellyfin: nenhuma senha fica neste site.
   O Seerr é acessado por /seerr no notebook, e o Caddy só deixa passar quem tem login válido. */
(function () {
  'use strict';

  const SERVER = 'https://pedro1.tailfeff7d.ts.net';
  const SEERR = SERVER + '/seerr/api/v1';
  const TMDB = 'https://image.tmdb.org/t/p/';
  const HLS_JS = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';
  const LANG = 'pt-BR';
  const CLIENT = 'cusiflix';
  const VERSION = '1.0.0';
  const SESSION_KEY = 'cusiflix-session';
  // Abaixo de "Original" o notebook converte o vídeo na hora.
  const QUALITIES = [
    { key: 'original', label: 'Original', bitrate: 140e6, height: 0 },
    { key: '1080', label: '1080p', bitrate: 12e6, height: 1080 },
    { key: '720', label: '720p', bitrate: 4e6, height: 720 },
    { key: '480', label: '480p', bitrate: 1.5e6, height: 480 },
    { key: '360', label: '360p', bitrate: 8e5, height: 360 }
  ];
  const STATUS = { UNKNOWN: 1, PENDING: 2, PROCESSING: 3, PARTIAL: 4, AVAILABLE: 5, BLOCKED: 6, DELETED: 7 };

  const main = document.getElementById('main');
  const nav = document.querySelector('.site-nav');
  const userLabel = document.querySelector('.cf-user');
  const logoutButton = document.querySelector('.cf-logout');

  let session = readSession();
  let library = null;          // { items, byId, byTmdb }
  let seerrState = 'unknown';  // 'ok' | 'off' | 'unknown'
  let viewToken = 0;           // cancels stale renders
  let refreshTimer = null;

  /* ---------- small DOM helper: text is always set with textContent ---------- */
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? '' : value);
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function notice(text, kind) { return el('p', { class: 'cf-notice' + (kind ? ' ' + kind : ''), text }); }

  /* ---------- session ---------- */
  function readSession() {
    for (const storage of [localStorage, sessionStorage]) {
      try {
        const raw = storage.getItem(SESSION_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* storage blocked */ }
    }
    return null;
  }

  function saveSession(value, remember) {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(value));
    } catch (e) { /* keep it in memory only */ }
    session = value;
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
    session = null;
    library = null;
    seerrState = 'unknown';
  }

  function deviceId() {
    let id = null;
    try { id = localStorage.getItem('cusiflix-device'); } catch (e) {}
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, '');
      try { localStorage.setItem('cusiflix-device', id); } catch (e) {}
    }
    return id;
  }

  function deviceName() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad/.test(ua)) return 'iPhone ou iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Mac OS X/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Navegador';
  }

  function authHeader() {
    let value = `MediaBrowser Client="${CLIENT}", Device="${deviceName()}", DeviceId="${deviceId()}", Version="${VERSION}"`;
    if (session && session.token) value += `, Token="${session.token}"`;
    return value;
  }

  /* ---------- API ---------- */
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }

  async function request(base, path, options) {
    const opts = options || {};
    const headers = { Authorization: authHeader() };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(base + path, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        keepalive: !!opts.keepalive
      });
    } catch (e) {
      throw new ApiError(0, 'Não consegui falar com o servidor. O notebook está ligado e com internet?');
    }
    if (res.status === 401 && session && !opts.noLogout) {
      expireSession();
      throw new ApiError(401, 'Sessão expirada.');
    }
    if (!res.ok) {
      let message = '';
      try { const data = await res.json(); message = data.message || data.error || ''; } catch (e) {}
      throw new ApiError(res.status, message || `Erro ${res.status}`);
    }
    if (res.status === 204) return null;
    const type = res.headers.get('content-type') || '';
    return type.includes('json') ? res.json() : res.text();
  }

  function expireSession() {
    if (playback) stop(true);
    clearSession();
    viewToken++; // any page still loading stops here
    showLogin('Sua sessão expirou. Entre de novo.');
  }

  const jf = (path, options) => request(SERVER, path, options);

  async function seerr(path, options) {
    try {
      const data = await request(SEERR, path, Object.assign({}, options, { noLogout: true }));
      seerrState = 'ok';
      return data;
    } catch (error) {
      if (error.status === 404 || error.status === 0 || error.status === 502 || error.status === 503) seerrState = 'off';
      if (error.status === 401) {
        // Either the Jellyfin login expired (then jf() sends us to the login)
        // or the Seerr key saved on the notebook is wrong.
        await jf('/Users/Me');
        throw new ApiError('key', 'O Seerr recusou a chave de API guardada no notebook. Confira a chave no arquivo /etc/caddy/cusiflix.env.');
      }
      throw error;
    }
  }

  function seerrProblem(error) {
    if (!error || error.status === 401) return null; // already sent back to the login
    if (seerrState === 'off') {
      return notice('O catálogo ainda não está ligado. Falta configurar a ponte do Seerr no notebook (o Caddy).', 'error');
    }
    if (error.status === 'key') return notice(error.message, 'error');
    return notice('O Seerr não respondeu: ' + error.message, 'error');
  }

  /* ---------- Jellyfin library ---------- */
  function jfImage(item, type, size) {
    const tag = type === 'Backdrop' ? (item.BackdropImageTags || [])[0] : (item.ImageTags || {})[type];
    if (!tag) return null;
    return `${SERVER}/Items/${item.Id}/Images/${type}?maxHeight=${size}&quality=88&tag=${tag}`;
  }

  async function loadLibrary(force) {
    if (library && !force) return library;
    const query = new URLSearchParams({
      userId: session.userId,
      includeItemTypes: 'Movie',
      recursive: 'true',
      sortBy: 'DateCreated,SortName',
      sortOrder: 'Descending,Ascending',
      fields: 'ProviderIds,Overview,Genres,DateCreated,MediaSources',
      enableImageTypes: 'Primary,Backdrop',
      imageTypeLimit: '1'
    });
    const data = await jf('/Items?' + query);
    const items = data.Items || [];
    const byId = new Map();
    const byTmdb = new Map();
    for (const item of items) {
      byId.set(normalizeId(item.Id), item);
      const tmdb = item.ProviderIds && (item.ProviderIds.Tmdb || item.ProviderIds.tmdb);
      if (tmdb) byTmdb.set(String(tmdb), item);
    }
    library = { items, byId, byTmdb };
    return library;
  }

  function normalizeId(id) { return String(id || '').replace(/-/g, '').toLowerCase(); }

  function libraryItemFor(tmdbId, jellyfinId) {
    if (!library) return null;
    return (jellyfinId && library.byId.get(normalizeId(jellyfinId))) || library.byTmdb.get(String(tmdbId)) || null;
  }

  /* ---------- formatting ---------- */
  function year(value) { return value ? String(value).slice(0, 4) : ''; }
  function minutesText(min) {
    if (!min) return '';
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`;
  }
  function clock(seconds) {
    const s = Math.floor(seconds % 60);
    const m = Math.floor(seconds / 60) % 60;
    const h = Math.floor(seconds / 3600);
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }
  function gb(bytes) { return (bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB'; }
  function sizeText(bytes) {
    if (!bytes) return '';
    return bytes >= 1e9 ? gb(bytes) : Math.round(bytes / 1e6).toLocaleString('pt-BR') + ' MB';
  }
  function resolutionLabel(width, height) {
    const w = width || 0;
    const h = height || 0;
    if (!w && !h) return '';
    if (w >= 3200 || h >= 1800) return '4K';
    if (w >= 1800 || h >= 1000) return '1080p';
    if (w >= 1200 || h >= 700) return '720p';
    if (w >= 800 || h >= 460) return '480p';
    return h + 'p';
  }
  // Tamanho, resolução e formato do arquivo, a partir do que o Jellyfin já sabe.
  function fileInfo(item) {
    const source = ((item && item.MediaSources) || [])[0];
    if (!source) return null;
    const v = (source.MediaStreams || []).find((s) => s.Type === 'Video') || {};
    const ext = (source.Path || '').split(/[\\/]/).pop().split('.');
    let format = ext.length > 1 ? ext.pop() : '';
    if (!format) format = /mp4/.test(source.Container || '') ? 'mp4' : (source.Container || '').split(',')[0];
    return {
      size: source.Size || 0,
      height: v.Height || 0,
      resolution: resolutionLabel(v.Width, v.Height),
      format: format.toUpperCase()
    };
  }

  function statusOf(mediaInfo, item) {
    if (item) return { kind: 'ok', text: 'No servidor' };
    const status = mediaInfo && mediaInfo.status;
    if (status === STATUS.AVAILABLE || status === STATUS.PARTIAL) return { kind: 'ok', text: 'No servidor' };
    if (status === STATUS.PROCESSING) return { kind: 'wait', text: 'Baixando' };
    if (status === STATUS.PENDING) return { kind: 'wait', text: 'Pedido' };
    if (status === STATUS.BLOCKED) return { kind: '', text: 'Bloqueado' };
    return null;
  }

  /* ---------- chrome ---------- */
  function renderChrome(route) {
    const logged = !!session;
    nav.hidden = !logged;
    userLabel.hidden = !logged;
    logoutButton.hidden = !logged;
    userLabel.textContent = logged ? session.name : '';
    for (const link of nav.querySelectorAll('a')) {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function setPage(title, ...nodes) {
    document.title = title ? `${title} · cusiflix` : 'cusiflix';
    main.replaceChildren(...nodes);
  }

  function searchForm(value) {
    const input = el('input', { type: 'search', name: 'q', placeholder: 'Buscar um filme…', 'aria-label': 'Buscar um filme', value: value || '' });
    return el('form', {
      class: 'cf-search', role: 'search',
      onsubmit: (event) => {
        event.preventDefault();
        const q = input.value.trim();
        if (q) location.hash = '#/busca/' + encodeURIComponent(q);
      }
    }, input, el('button', { class: 'cf-btn', type: 'submit', text: 'Buscar' }));
  }

  function head(title, aside, search) {
    return el('div', { class: 'cf-head' },
      el('div', null, el('h1', { text: title }), aside ? el('span', { class: 'section-aside', text: aside }) : null),
      search === false ? null : searchForm(search));
  }

  /* ---------- cards ---------- */
  function poster(src, title) {
    return el('span', { class: 'cf-poster' },
      src ? el('img', { src, alt: '', loading: 'lazy', decoding: 'async' }) : el('span', { class: 'cf-poster-empty', text: title }));
  }

  function libraryCard(item) {
    const tmdb = item.ProviderIds && item.ProviderIds.Tmdb;
    const href = tmdb ? '#/filme/' + tmdb : '#/item/' + normalizeId(item.Id);
    const ud = item.UserData || {};
    const info = fileInfo(item);
    const pct = ud.PlayedPercentage && !ud.Played ? Math.min(100, ud.PlayedPercentage) : 0;
    const box = poster(jfImage(item, 'Primary', 450), item.Name);
    if (pct) box.append(el('span', { class: 'cf-progress-line' }, el('span', { style: `width:${pct}%` })));
    return el('li', { class: 'cf-card' },
      el('a', { href }, box,
        el('span', { class: 'cf-card-title', text: item.Name }),
        el('span', { class: 'cf-card-meta' },
          item.ProductionYear ? el('span', { text: item.ProductionYear }) : null,
          info && info.size ? el('span', { text: sizeText(info.size) }) : null,
          ud.Played ? el('span', { class: 'cf-badge', text: 'Visto' }) : null)));
  }

  function catalogCard(result) {
    const item = libraryItemFor(result.id, result.mediaInfo && result.mediaInfo.jellyfinMediaId);
    const status = statusOf(result.mediaInfo, item);
    const img = result.posterPath ? TMDB + 'w342' + result.posterPath : null;
    return el('li', { class: 'cf-card' },
      el('a', { href: '#/filme/' + result.id }, poster(img, result.title),
        el('span', { class: 'cf-card-title', text: result.title }),
        el('span', { class: 'cf-card-meta' },
          result.releaseDate ? el('span', { text: year(result.releaseDate) }) : null,
          status ? el('span', { class: 'cf-badge ' + status.kind, text: status.text }) : null)));
  }

  /* ---------- views ---------- */
  function showLogin(message) {
    renderChrome('login');
    const user = el('input', { class: 'cf-input', name: 'username', autocomplete: 'username', required: true, autocapitalize: 'none', spellcheck: 'false' });
    const pass = el('input', { class: 'cf-input', name: 'password', type: 'password', autocomplete: 'current-password' });
    const remember = el('input', { type: 'checkbox', name: 'remember' });
    const button = el('button', { class: 'cf-btn', type: 'submit', text: 'Entrar' });
    const status = el('div', { 'aria-live': 'polite' }, message ? notice(message, 'error') : null);

    const form = el('form', {
      onsubmit: async (event) => {
        event.preventDefault();
        button.disabled = true;
        status.replaceChildren(el('p', { class: 'cf-loading', text: 'Entrando…' }));
        try {
          const data = await request(SERVER, '/Users/AuthenticateByName', {
            method: 'POST', body: { Username: user.value.trim(), Pw: pass.value }, noLogout: true
          });
          const policy = (data.User && data.User.Policy) || {};
          saveSession({
            token: data.AccessToken,
            userId: data.User.Id,
            name: data.User.Name,
            canDownload: policy.EnableContentDownloading !== false
          }, remember.checked);
          pass.value = '';
          if (!location.hash || location.hash === '#/login') location.hash = '#/';
          else route();
        } catch (error) {
          const text = error.status === 401 ? 'Usuário ou senha incorretos.' : error.message;
          status.replaceChildren(notice(text, 'error'));
          button.disabled = false;
        }
      }
    },
    el('label', { class: 'cf-field' }, 'Usuário', user),
    el('label', { class: 'cf-field' }, 'Senha', pass),
    el('label', { class: 'cf-check' }, remember, 'Lembrar neste aparelho'),
    el('div', null, button),
    status,
    el('p', { class: 'cf-hint', text: 'Use o mesmo usuário e senha do Jellyfin. A senha vai direto para o servidor de casa.' }));

    setPage('Entrar', el('section', { class: 'cf-login' },
      el('div', null, el('h1', { text: 'Entrar' }), el('span', { class: 'section-aside', text: 'cusiflix' })),
      form));
    user.focus();
  }

  async function showHome(token) {
    renderChrome('home');
    setPage('Meus filmes', head('Meus filmes', 'No servidor de casa'), el('p', { class: 'cf-loading', text: 'Carregando…' }));
    let lib;
    try { lib = await loadLibrary(true); } catch (error) {
      if (token !== viewToken || error.status === 401) return;
      main.replaceChildren(head('Meus filmes'), notice(error.message, 'error'));
      return;
    }
    if (token !== viewToken) return;

    const resume = lib.items.filter((i) => i.UserData && i.UserData.PlaybackPositionTicks > 0 && !i.UserData.Played);
    const sections = [];
    if (resume.length) {
      sections.push(el('section', { class: 'cf-section' }, el('h2', { text: 'Continuar assistindo' }),
        el('ul', { class: 'cf-grid' }, resume.slice(0, 12).map(libraryCard))));
    }
    sections.push(el('section', { class: 'cf-section' },
      el('h2', { text: lib.items.length === 1 ? '1 filme' : `${lib.items.length} filmes` }),
      lib.items.length ? el('ul', { class: 'cf-grid' }, lib.items.map(libraryCard))
        : el('p', { class: 'cf-empty' }, 'Nenhum filme ainda. ', el('a', { href: '#/catalogo', class: 'cf-back', text: 'Pedir um no catálogo →' }))));
    main.replaceChildren(head('Meus filmes', 'No servidor de casa'), ...sections);
  }

  const CATALOG_TABS = [
    ['alta', 'Em alta', '/discover/trending'],
    ['populares', 'Populares', '/discover/movies'],
    ['breve', 'Em breve', '/discover/movies/upcoming']
  ];

  async function showCatalog(token, tabKey) {
    renderChrome('catalogo');
    const tab = CATALOG_TABS.find((t) => t[0] === tabKey) || CATALOG_TABS[0];
    const tabs = el('div', { class: 'cf-tabs', role: 'group', 'aria-label': 'Listas do catálogo' },
      CATALOG_TABS.map(([key, label]) => el('button', {
        type: 'button', 'aria-pressed': String(key === tab[0]), text: label,
        onclick: () => { location.hash = '#/catalogo/' + key; }
      })));
    const grid = el('ul', { class: 'cf-grid' });
    const status = el('div', null, el('p', { class: 'cf-loading', text: 'Carregando…' }));
    const more = el('button', { class: 'cf-btn secondary', type: 'button', text: 'Carregar mais', hidden: true });
    setPage('Catálogo', head('Catálogo', 'Filmes para assistir ou pedir'), tabs, grid, status, el('div', { class: 'cf-more' }, more));

    await loadLibrary().catch(() => null);
    if (token !== viewToken) return;
    let page = 0;
    let total = 1;
    const seen = new Set();
    async function next() {
      more.disabled = true;
      try {
        const data = await seerr(`${tab[2]}?page=${page + 1}&language=${LANG}`);
        if (token !== viewToken) return;
        page = data.page || page + 1;
        total = data.totalPages || page;
        const movies = (data.results || []).filter((r) => (r.mediaType || 'movie') === 'movie' && !seen.has(r.id));
        movies.forEach((r) => seen.add(r.id));
        grid.append(...movies.map(catalogCard));
        status.replaceChildren(grid.children.length ? '' : el('p', { class: 'cf-empty', text: 'Nada por aqui.' }));
        more.hidden = page >= total;
      } catch (error) {
        if (token !== viewToken) return;
        status.replaceChildren(seerrProblem(error) || '');
        more.hidden = true;
      }
      more.disabled = false;
    }
    more.addEventListener('click', next);
    await next();
  }

  async function showSearch(token, query) {
    renderChrome('busca');
    const results = el('div', null, el('p', { class: 'cf-loading', text: 'Buscando…' }));
    setPage('Busca', head('Busca', `“${query}”`, query), results);

    const [lib, found] = await Promise.allSettled([
      loadLibrary(),
      seerr(`/search?query=${encodeURIComponent(query)}&page=1&language=${LANG}`)
    ]);
    if (token !== viewToken) return;

    const sections = [];
    const words = query.toLocaleLowerCase('pt-BR');
    if (lib.status === 'fulfilled') {
      const local = lib.value.items.filter((i) => (i.Name || '').toLocaleLowerCase('pt-BR').includes(words)
        || (i.OriginalTitle || '').toLocaleLowerCase('pt-BR').includes(words));
      if (local.length) {
        sections.push(el('section', { class: 'cf-section' }, el('h2', { text: 'No seu servidor' }),
          el('ul', { class: 'cf-grid' }, local.map(libraryCard))));
      }
    }
    if (found.status === 'fulfilled') {
      const movies = (found.value.results || []).filter((r) => r.mediaType === 'movie');
      sections.push(el('section', { class: 'cf-section' }, el('h2', { text: 'No catálogo' }),
        movies.length ? el('ul', { class: 'cf-grid' }, movies.map(catalogCard)) : el('p', { class: 'cf-empty', text: 'Nenhum filme encontrado.' })));
    } else {
      const problem = seerrProblem(found.reason);
      if (problem) sections.push(problem);
    }
    if (!sections.length) sections.push(el('p', { class: 'cf-empty', text: 'Nenhum filme encontrado.' }));
    results.replaceChildren(...sections);
  }

  /* Detail page. Seerr gives the catalogue data; Jellyfin gives the file. */
  async function showMovie(token, tmdbId) {
    renderChrome('filme');
    setPage('Filme', el('p', { class: 'cf-loading cf-detail', text: 'Carregando…' }));
    const [lib, movie] = await Promise.allSettled([
      loadLibrary(),
      seerr(`/movie/${encodeURIComponent(tmdbId)}?language=${LANG}`)
    ]);
    if (token !== viewToken) return;

    if (movie.status === 'rejected') {
      const item = lib.status === 'fulfilled' ? lib.value.byTmdb.get(String(tmdbId)) : null;
      if (item) return renderDetail(token, fromJellyfin(item), seerrProblem(movie.reason));
      main.replaceChildren(backLink(), seerrProblem(movie.reason) || notice('Filme não encontrado.', 'error'));
      return;
    }
    const m = movie.value;
    const info = m.mediaInfo || null;
    let item = libraryItemFor(m.id, info && info.jellyfinMediaId);
    if (!item && info && info.jellyfinMediaId) {
      // O Seerr sabe onde está, mas a lista do Jellyfin ainda não tinha o filme.
      item = await jf(`/Items/${encodeURIComponent(info.jellyfinMediaId)}?userId=${session.userId}`).catch(() => null);
      if (token !== viewToken) return;
    }
    const crew = (m.credits && m.credits.crew) || [];
    const cast = (m.credits && m.credits.cast) || [];
    renderDetail(token, {
      title: m.title,
      original: m.originalTitle && m.originalTitle !== m.title ? m.originalTitle : '',
      year: year(m.releaseDate),
      runtime: m.runtime,
      genres: (m.genres || []).map((g) => g.name),
      tagline: m.tagline,
      overview: m.overview,
      poster: m.posterPath ? TMDB + 'w500' + m.posterPath : (item ? jfImage(item, 'Primary', 750) : null),
      rating: m.voteAverage,
      directors: crew.filter((c) => c.job === 'Director').map((c) => c.name),
      cast: cast.slice(0, 6).map((c) => c.name),
      tmdbId: m.id,
      mediaInfo: info,
      item
    });
  }

  async function showItem(token, id) {
    renderChrome('filme');
    setPage('Filme', el('p', { class: 'cf-loading cf-detail', text: 'Carregando…' }));
    try {
      const item = await jf(`/Items/${encodeURIComponent(id)}?userId=${session.userId}`);
      if (token !== viewToken) return;
      renderDetail(token, fromJellyfin(item));
    } catch (error) {
      if (token !== viewToken || error.status === 401) return;
      main.replaceChildren(backLink(), notice(error.message, 'error'));
    }
  }

  function fromJellyfin(item) {
    return {
      title: item.Name,
      original: item.OriginalTitle && item.OriginalTitle !== item.Name ? item.OriginalTitle : '',
      year: item.ProductionYear,
      runtime: item.RunTimeTicks ? item.RunTimeTicks / 6e8 : 0,
      genres: item.Genres || [],
      tagline: (item.Taglines || [])[0],
      overview: item.Overview,
      poster: jfImage(item, 'Primary', 750),
      rating: item.CommunityRating,
      directors: [],
      cast: [],
      tmdbId: item.ProviderIds && item.ProviderIds.Tmdb,
      mediaInfo: null,
      item
    };
  }

  function backLink() {
    return el('a', { class: 'cf-back', href: '#/', onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }, text: '← Voltar' });
  }

  function renderDetail(token, m, extra) {
    clearTimeout(refreshTimer);
    document.title = m.title + ' · cusiflix';
    const facts = [m.year, minutesText(m.runtime), m.genres.slice(0, 3).join(', '),
      m.rating ? '★ ' + Number(m.rating).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : ''].filter(Boolean).join(' · ');

    const actions = el('div', { class: 'cf-actions' });
    const status = el('div', { class: 'cf-status', 'aria-live': 'polite' });
    const item = m.item;

    if (item) {
      const ud = item.UserData || {};
      const resumeAt = ud.PlaybackPositionTicks && !ud.Played ? ud.PlaybackPositionTicks / 1e7 : 0;
      if (resumeAt > 30) {
        actions.append(
          el('button', { class: 'cf-btn', type: 'button', text: `▶ Continuar de ${clock(resumeAt)}`, onclick: () => play(item, resumeAt) }),
          el('button', { class: 'cf-btn secondary', type: 'button', text: 'Do começo', onclick: () => play(item, 0) }));
      } else {
        actions.append(el('button', { class: 'cf-btn', type: 'button', text: '▶ Assistir', onclick: () => play(item, 0) }));
      }
      const file = fileInfo(item);
      if (session.canDownload) {
        actions.append(el('a', {
          class: 'cf-btn secondary', download: '',
          href: `${SERVER}/Items/${item.Id}/Download?ApiKey=${encodeURIComponent(session.token)}`,
          text: file && file.size ? `↓ Baixar (${sizeText(file.size)})` : '↓ Baixar'
        }));
      }
      status.append(el('span', { class: 'cf-badge ok', text: ud.Played ? 'No servidor · já visto' : 'No servidor' }));
      if (file) {
        const parts = [file.resolution, file.format, sizeText(file.size)].filter(Boolean);
        if (parts.length) status.append(el('p', { class: 'cf-hint', text: 'Arquivo: ' + parts.join(' · ') }));
      }
    } else if (m.tmdbId) {
      fillRequestState(token, m, actions, status);
    }

    const people = [];
    if (m.directors.length) people.push(el('dt', { text: 'Direção' }), el('dd', { text: m.directors.join(', ') }));
    if (m.cast.length) people.push(el('dt', { text: 'Elenco' }), el('dd', { text: m.cast.join(', ') }));

    main.replaceChildren(el('article', { class: 'cf-detail' },
      backLink(),
      el('div', { class: 'cf-detail-grid' },
        el('div', null, m.poster ? el('img', { class: 'cf-detail-poster', src: m.poster, alt: 'Pôster de ' + m.title }) : null),
        el('div', null,
          el('h1', { text: m.title }),
          m.original ? el('p', { class: 'cf-original', text: m.original }) : null,
          facts ? el('p', { class: 'cf-facts', text: facts }) : null,
          m.tagline ? el('p', { class: 'cf-tagline', text: m.tagline }) : null,
          m.overview ? el('p', { class: 'cf-overview', text: m.overview }) : el('p', { class: 'cf-overview cf-empty', text: 'Sem sinopse.' }),
          actions,
          status,
          extra || null,
          people.length ? el('dl', { class: 'cf-people' }, people) : null))));
  }

  function fillRequestState(token, m, actions, status) {
    const info = m.mediaInfo;
    const code = info && info.status;
    if (code === STATUS.PROCESSING || code === STATUS.PENDING) {
      const dl = (info.downloadStatus || [])[0];
      if (dl && dl.size) {
        const done = Math.max(0, Math.min(1, (dl.size - dl.sizeLeft) / dl.size));
        const eta = dl.estimatedCompletionTime ? new Date(dl.estimatedCompletionTime) : null;
        status.append(
          el('span', { class: 'cf-badge wait', text: `Baixando · ${Math.round(done * 100)}% de ${gb(dl.size)}` }),
          el('div', { class: 'cf-bar' }, el('span', { style: `width:${(done * 100).toFixed(1)}%` })),
          eta && !isNaN(eta) ? el('p', { class: 'cf-hint', text: 'Previsão: ' + eta.toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }) : null);
      } else {
        status.append(el('span', { class: 'cf-badge wait', text: code === STATUS.PENDING ? 'Pedido, esperando aprovação' : 'Pedido · procurando o arquivo' }),
          el('p', { class: 'cf-hint', text: 'Assim que terminar de baixar, os botões de assistir e baixar aparecem aqui.' }));
      }
      // Volta a olhar sozinho enquanto a página estiver aberta.
      refreshTimer = setTimeout(() => { if (token === viewToken) route(); }, 20000);
      return;
    }
    if (code === STATUS.AVAILABLE || code === STATUS.PARTIAL) {
      status.append(el('span', { class: 'cf-badge ok', text: 'No servidor' }),
        el('p', { class: 'cf-hint', text: 'O Jellyfin ainda está organizando o arquivo. Tente de novo em alguns minutos.' }));
      return;
    }
    if (code === STATUS.BLOCKED) {
      status.append(el('span', { class: 'cf-badge', text: 'Este filme está bloqueado no Seerr.' }));
      return;
    }
    const button = el('button', {
      class: 'cf-btn', type: 'button', text: '+ Pedir este filme',
      onclick: async () => {
        button.disabled = true;
        button.textContent = 'Pedindo…';
        try {
          await seerr('/request', { method: 'POST', body: { mediaType: 'movie', mediaId: Number(m.tmdbId) } });
          if (token === viewToken) route();
        } catch (error) {
          button.disabled = false;
          button.textContent = '+ Pedir este filme';
          status.replaceChildren(seerrProblem(error) || '');
        }
      }
    });
    actions.append(button);
    status.append(el('p', { class: 'cf-hint', text: 'O pedido vai para o Seerr, que manda o Radarr procurar e baixar.' }));
  }

  /* ---------- player ---------- */
  const player = document.querySelector('.cf-player');
  const video = player.querySelector('video');
  const playerTitle = player.querySelector('.cf-player-title');
  const playerMessage = player.querySelector('.cf-player-message');
  const qualitySelect = player.querySelector('select');
  let playback = null; // { item, source, method, playSessionId, hls, timer }

  function savedQuality() {
    try { return localStorage.getItem('cusiflix-quality') || 'original'; } catch (e) { return 'original'; }
  }

  // Só oferece qualidades menores que a do arquivo.
  function fillQualities(item) {
    const file = fileInfo(item);
    const options = QUALITIES.filter((q) => !q.height || !file || !file.height || q.height < file.height);
    qualitySelect.replaceChildren(...options.map((q) => el('option', {
      value: q.key,
      text: !q.height && file && file.resolution ? `Original (${file.resolution})` : q.label
    })));
    const wanted = savedQuality();
    qualitySelect.value = options.some((q) => q.key === wanted) ? wanted : 'original';
  }

  function selectedQuality() {
    return QUALITIES.find((q) => q.key === qualitySelect.value) || QUALITIES[0];
  }

  function canPlay(type) { return video.canPlayType(type).replace('no', '') !== ''; }

  function deviceProfile(quality) {
    const bitrate = quality.bitrate;
    const hevc = canPlay('video/mp4; codecs="hvc1.1.6.L120.90"') || canPlay('video/mp4; codecs="hev1.1.6.L120.90"');
    const mp4Video = ['h264'];
    if (hevc) mp4Video.push('hevc');
    if (canPlay('video/mp4; codecs="av01.0.05M.08"')) mp4Video.push('av1');
    if (canPlay('video/mp4; codecs="vp09.00.10.08"')) mp4Video.push('vp9');
    const mp4Audio = ['aac', 'mp3'];
    if (canPlay('audio/mp4; codecs="opus"')) mp4Audio.push('opus');
    if (canPlay('audio/mp4; codecs="flac"')) mp4Audio.push('flac');
    if (canPlay('audio/mp4; codecs="ac-3"')) mp4Audio.push('ac3');
    if (canPlay('audio/mp4; codecs="ec-3"')) mp4Audio.push('eac3');

    const direct = [{ Container: 'mp4,m4v', Type: 'Video', VideoCodec: mp4Video.join(','), AudioCodec: mp4Audio.join(',') }];
    if (canPlay('video/webm; codecs="vp9"')) direct.push({ Container: 'webm', Type: 'Video', VideoCodec: 'vp8,vp9,av1', AudioCodec: 'vorbis,opus' });

    const transcode = hevc
      ? { Container: 'mp4', Type: 'Video', VideoCodec: 'hevc,h264', AudioCodec: 'aac,mp3' }
      : { Container: 'ts', Type: 'Video', VideoCodec: 'h264', AudioCodec: 'aac,mp3' };
    Object.assign(transcode, { Protocol: 'hls', Context: 'Streaming', MaxAudioChannels: '2', MinSegments: 1, BreakOnNonKeyFrames: true });

    return {
      Name: CLIENT,
      MaxStreamingBitrate: bitrate,
      MaxStaticBitrate: bitrate,
      MusicStreamingTranscodingBitrate: 384000,
      DirectPlayProfiles: direct,
      TranscodingProfiles: [transcode],
      ContainerProfiles: [],
      CodecProfiles: [{
        Type: 'Video', Codec: 'h264',
        Conditions: [
          { Condition: 'EqualsAny', Property: 'VideoProfile', Value: 'high|main|baseline|constrained baseline', IsRequired: false },
          { Condition: 'LessThanEqual', Property: 'VideoLevel', Value: '52', IsRequired: false },
          { Condition: 'LessThanEqual', Property: 'VideoBitDepth', Value: '8', IsRequired: false }
        ]
      }].concat(quality.height ? [{
        // Sem codec: vale para qualquer vídeo. Acima disso o Jellyfin reduz a resolução.
        Type: 'Video',
        Conditions: [
          { Condition: 'LessThanEqual', Property: 'Height', Value: String(quality.height), IsRequired: true },
          { Condition: 'LessThanEqual', Property: 'Width', Value: String(Math.round(quality.height * 16 / 9)), IsRequired: true }
        ]
      }] : []),
      SubtitleProfiles: [{ Format: 'vtt', Method: 'External' }]
    };
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (window.Hls) return resolve();
      const s = el('script', { src, crossorigin: 'anonymous' });
      s.onload = resolve;
      s.onerror = () => reject(new Error('Não consegui carregar o player de streaming.'));
      document.head.append(s);
    });
  }

  function playerNotice(text) {
    playerMessage.textContent = text || '';
    playerMessage.hidden = !text;
  }

  function ticks(seconds) { return Math.round((seconds || 0) * 1e7); }

  function currentPosition() {
    return playback ? video.currentTime || 0 : 0;
  }

  function report(path, keepalive, pb) {
    const p = pb || playback;
    if (!p) return Promise.resolve();
    return jf(path, {
      method: 'POST', keepalive, noLogout: true,
      body: {
        ItemId: p.item.Id,
        MediaSourceId: p.source.Id,
        PlaySessionId: p.playSessionId,
        PositionTicks: ticks(video.currentTime || 0),
        CanSeek: true,
        IsPaused: video.paused,
        PlayMethod: p.method
      }
    }).catch(() => null);
  }

  async function play(item, startAt) {
    if (playback) await stop(true);
    document.body.classList.add('cf-playing');
    player.hidden = false;
    playerTitle.textContent = item.Name;
    fillQualities(item);
    const quality = selectedQuality();
    playerNotice(quality.height ? `Preparando o vídeo em ${quality.label}… o notebook converte na hora, pode demorar um pouco.` : 'Preparando o vídeo…');

    let info;
    try {
      info = await jf(`/Items/${item.Id}/PlaybackInfo`, {
        method: 'POST',
        body: {
          UserId: session.userId,
          MaxStreamingBitrate: quality.bitrate,
          DeviceProfile: deviceProfile(quality),
          EnableDirectPlay: true, EnableDirectStream: true, EnableTranscoding: true,
          AllowVideoStreamCopy: true, AllowAudioStreamCopy: true, AutoOpenLiveStream: true
        }
      });
    } catch (error) {
      if (error.status !== 401) playerNotice('Não deu para abrir o vídeo: ' + error.message);
      return;
    }
    const source = (info.MediaSources || [])[0];
    if (!source) { playerNotice('O Jellyfin não achou o arquivo deste filme.'); return; }

    let url;
    let method;
    if (source.SupportsDirectPlay || (source.SupportsDirectStream && !source.TranscodingUrl)) {
      const q = new URLSearchParams({ static: 'true', mediaSourceId: source.Id, deviceId: deviceId(), ApiKey: session.token });
      url = `${SERVER}/Videos/${item.Id}/stream?${q}`;
      method = source.SupportsDirectPlay ? 'DirectPlay' : 'DirectStream';
    } else if (source.TranscodingUrl) {
      url = SERVER + (source.TranscodingUrl.startsWith('/') ? '' : '/') + source.TranscodingUrl;
      method = 'Transcode';
    } else {
      playerNotice('Este navegador não consegue tocar o arquivo, e o servidor não ofereceu conversão.');
      return;
    }

    playback = { item, source, method, playSessionId: info.PlaySessionId, hls: null, timer: null };
    video.replaceChildren();
    addSubtitles(source);
    const start = Math.max(0, startAt || 0);

    try {
      if (url.includes('.m3u8') && !canPlay('application/vnd.apple.mpegurl')) {
        await loadScript(HLS_JS);
        if (!window.Hls || !window.Hls.isSupported()) throw new Error('Este navegador não suporta o streaming convertido.');
        const hls = new window.Hls({ startPosition: start, maxBufferLength: 40 });
        playback.hls = hls;
        hls.on(window.Hls.Events.ERROR, (event, data) => {
          if (data.fatal) playerNotice('O vídeo travou (' + data.details + '). Tente uma qualidade menor.');
        });
        hls.loadSource(url);
        hls.attachMedia(video);
      } else {
        video.src = url;
        if (start) video.addEventListener('loadedmetadata', () => { video.currentTime = start; }, { once: true });
      }
      video.addEventListener('playing', () => playerNotice(''), { once: true });
      await video.play().catch(() => playerNotice('Toque no play para começar.'));
    } catch (error) {
      playerNotice(error.message);
      return;
    }

    report('/Sessions/Playing');
    playback.timer = setInterval(() => report('/Sessions/Playing/Progress'), 10000);
  }

  function addSubtitles(source) {
    const subs = (source.MediaStreams || []).filter((s) => s.Type === 'Subtitle' && s.DeliveryUrl && s.DeliveryMethod === 'External');
    let chosen = false;
    for (const s of subs) {
      const lang = (s.Language || '').toLowerCase();
      const portuguese = ['por', 'pt', 'pob', 'pt-br', 'pt-pt'].includes(lang);
      const track = el('track', {
        kind: 'subtitles',
        src: SERVER + (s.DeliveryUrl.startsWith('/') ? '' : '/') + s.DeliveryUrl,
        srclang: lang.slice(0, 2) || 'und',
        label: s.DisplayTitle || s.Title || s.Language || 'Legenda'
      });
      if (portuguese && !chosen) { track.default = true; chosen = true; }
      video.append(track);
    }
  }

  async function stop(silent) {
    if (!playback) return;
    const current = playback;
    playback = null;
    clearInterval(current.timer);
    await report('/Sessions/Playing/Stopped', true, current);
    if (current.method === 'Transcode') {
      jf(`/Videos/ActiveEncodings?deviceId=${deviceId()}&playSessionId=${encodeURIComponent(current.playSessionId)}`, { method: 'DELETE', keepalive: true, noLogout: true }).catch(() => null);
    }
    if (current.hls) current.hls.destroy();
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    video.load();
    playback = null;
    if (!silent) {
      player.hidden = true;
      document.body.classList.remove('cf-playing');
      playerNotice('');
      library = null; // posição e "visto" mudaram
      route();
    }
  }

  player.querySelector('.cf-player-close').addEventListener('click', () => stop(false));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !player.hidden && !document.fullscreenElement) stop(false); });
  qualitySelect.addEventListener('change', () => {
    try { localStorage.setItem('cusiflix-quality', qualitySelect.value); } catch (e) {}
    if (playback) play(playback.item, currentPosition());
  });
  video.addEventListener('pause', () => report('/Sessions/Playing/Progress'));
  video.addEventListener('ended', () => stop(false));
  window.addEventListener('pagehide', () => { if (playback) report('/Sessions/Playing/Stopped', true); });

  /* ---------- logout ---------- */
  logoutButton.addEventListener('click', async () => {
    if (playback) await stop(true);
    request(SERVER, '/Sessions/Logout', { method: 'POST', noLogout: true }).catch(() => null);
    clearSession();
    location.hash = '#/';
    route();
  });

  /* ---------- router ---------- */
  function route() {
    clearTimeout(refreshTimer);
    const token = ++viewToken;
    if (!player.hidden && playback === null) { player.hidden = true; document.body.classList.remove('cf-playing'); }
    if (!session) { showLogin(); return; }
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const [page, arg] = [parts[0], parts.slice(1).join('/')];
    window.scrollTo(0, 0);
    if (page === 'catalogo') showCatalog(token, arg);
    else if (page === 'busca' && arg) showSearch(token, decodeURIComponent(arg));
    else if (page === 'filme' && arg) showMovie(token, arg);
    else if (page === 'item' && arg) showItem(token, arg);
    else showHome(token);
  }

  window.addEventListener('hashchange', route);
  renderChrome();
  route();
})();
