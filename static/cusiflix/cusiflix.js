/* cusiflix — cinemateca de casa, com o visual de cusinato.mat.br.
   O login é conferido pelo próprio Jellyfin: nenhuma senha fica neste site.
   O Seerr é acessado por /seerr no notebook, e o Caddy só deixa passar quem tem login válido. */
(function () {
  'use strict';

  const SERVER = 'https://pedro1.tailfeff7d.ts.net';
  const SEERR = SERVER + '/seerr/api/v1';
  const RADARR = SERVER + '/radarr/api/v3';
  const TMDB = 'https://image.tmdb.org/t/p/';
  const HLS_JS = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';
  const LANG = 'pt-BR';
  const CLIENT = 'cusiflix';
  const VERSION = '1.1.0';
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
  // Listas do catálogo (Seerr / TMDB).
  const LISTS = {
    alta: { title: 'Em alta esta semana', aside: 'O que todo mundo está vendo', path: '/discover/trending' },
    populares: { title: 'Populares', aside: 'Os mais procurados', path: '/discover/movies' },
    breve: { title: 'Em breve', aside: 'Estreias nos cinemas', path: '/discover/movies/upcoming' },
    aclamados: { title: 'Aclamados', aside: 'Clássicos e favoritos da crítica', path: '/discover/movies', params: { sortBy: 'vote_average.desc', voteCountGte: '3000' } },
    brasileiros: { title: 'Filmes brasileiros', aside: 'Falados em português', path: '/discover/movies', params: { language: 'pt' } }
  };
  // Nomes de países em inglês (como o Jellyfin guarda, vindos do TMDB) → código do país.
  const COUNTRY_CODES = {"aruba":"AW","afghanistan":"AF","angola":"AO","anguilla":"AI","åland islands":"AX","albania":"AL","andorra":"AD","united arab emirates":"AE","argentina":"AR","armenia":"AM","american samoa":"AS","antarctica":"AQ","french southern territories":"TF","antigua and barbuda":"AG","australia":"AU","austria":"AT","azerbaijan":"AZ","burundi":"BI","belgium":"BE","benin":"BJ","bonaire, sint eustatius and saba":"BQ","burkina faso":"BF","bangladesh":"BD","bulgaria":"BG","bahrain":"BH","bahamas":"BS","bosnia and herzegovina":"BA","saint barthélemy":"BL","belarus":"BY","belize":"BZ","bermuda":"BM","bolivia, plurinational state of":"BO","bolivia":"BO","brazil":"BR","barbados":"BB","brunei darussalam":"BN","bhutan":"BT","bouvet island":"BV","botswana":"BW","central african republic":"CF","canada":"CA","cocos (keeling) islands":"CC","switzerland":"CH","chile":"CL","china":"CN","côte d'ivoire":"CI","cameroon":"CM","congo, the democratic republic of the":"CD","congo":"CG","cook islands":"CK","colombia":"CO","comoros":"KM","cabo verde":"CV","costa rica":"CR","cuba":"CU","curaçao":"CW","christmas island":"CX","cayman islands":"KY","cyprus":"CY","czechia":"CZ","germany":"DE","djibouti":"DJ","dominica":"DM","denmark":"DK","dominican republic":"DO","algeria":"DZ","ecuador":"EC","egypt":"EG","eritrea":"ER","western sahara":"EH","spain":"ES","estonia":"EE","ethiopia":"ET","finland":"FI","fiji":"FJ","falkland islands (malvinas)":"FK","france":"FR","faroe islands":"FO","micronesia, federated states of":"FM","gabon":"GA","united kingdom":"GB","georgia":"GE","guernsey":"GG","ghana":"GH","gibraltar":"GI","guinea":"GN","guadeloupe":"GP","gambia":"GM","guinea-bissau":"GW","equatorial guinea":"GQ","greece":"GR","grenada":"GD","greenland":"GL","guatemala":"GT","french guiana":"GF","guam":"GU","guyana":"GY","hong kong":"HK","heard island and mcdonald islands":"HM","honduras":"HN","croatia":"HR","haiti":"HT","hungary":"HU","indonesia":"ID","isle of man":"IM","india":"IN","british indian ocean territory":"IO","ireland":"IE","iran, islamic republic of":"IR","iran":"IR","iraq":"IQ","iceland":"IS","israel":"IL","italy":"IT","jamaica":"JM","jersey":"JE","jordan":"JO","japan":"JP","kazakhstan":"KZ","kenya":"KE","kyrgyzstan":"KG","cambodia":"KH","kiribati":"KI","saint kitts and nevis":"KN","korea, republic of":"KR","south korea":"KR","kuwait":"KW","lao people's democratic republic":"LA","laos":"LA","lebanon":"LB","liberia":"LR","libya":"LY","saint lucia":"LC","liechtenstein":"LI","sri lanka":"LK","lesotho":"LS","lithuania":"LT","luxembourg":"LU","latvia":"LV","macao":"MO","saint martin (french part)":"MF","morocco":"MA","monaco":"MC","moldova, republic of":"MD","moldova":"MD","madagascar":"MG","maldives":"MV","mexico":"MX","marshall islands":"MH","north macedonia":"MK","mali":"ML","malta":"MT","myanmar":"MM","montenegro":"ME","mongolia":"MN","northern mariana islands":"MP","mozambique":"MZ","mauritania":"MR","montserrat":"MS","martinique":"MQ","mauritius":"MU","malawi":"MW","malaysia":"MY","mayotte":"YT","namibia":"NA","new caledonia":"NC","niger":"NE","norfolk island":"NF","nigeria":"NG","nicaragua":"NI","niue":"NU","netherlands":"NL","norway":"NO","nepal":"NP","nauru":"NR","new zealand":"NZ","oman":"OM","pakistan":"PK","panama":"PA","pitcairn":"PN","peru":"PE","philippines":"PH","palau":"PW","papua new guinea":"PG","poland":"PL","puerto rico":"PR","korea, democratic people's republic of":"KP","north korea":"KP","portugal":"PT","paraguay":"PY","palestine, state of":"PS","french polynesia":"PF","qatar":"QA","réunion":"RE","romania":"RO","russian federation":"RU","rwanda":"RW","saudi arabia":"SA","sudan":"SD","senegal":"SN","singapore":"SG","south georgia and the south sandwich islands":"GS","saint helena, ascension and tristan da cunha":"SH","svalbard and jan mayen":"SJ","solomon islands":"SB","sierra leone":"SL","el salvador":"SV","san marino":"SM","somalia":"SO","saint pierre and miquelon":"PM","serbia":"RS","south sudan":"SS","sao tome and principe":"ST","suriname":"SR","slovakia":"SK","slovenia":"SI","sweden":"SE","eswatini":"SZ","sint maarten (dutch part)":"SX","seychelles":"SC","syrian arab republic":"SY","syria":"SY","turks and caicos islands":"TC","chad":"TD","togo":"TG","thailand":"TH","tajikistan":"TJ","tokelau":"TK","turkmenistan":"TM","timor-leste":"TL","tonga":"TO","trinidad and tobago":"TT","tunisia":"TN","türkiye":"TR","tuvalu":"TV","taiwan, province of china":"TW","taiwan":"TW","tanzania, united republic of":"TZ","tanzania":"TZ","uganda":"UG","ukraine":"UA","united states minor outlying islands":"UM","uruguay":"UY","united states":"US","uzbekistan":"UZ","holy see (vatican city state)":"VA","saint vincent and the grenadines":"VC","venezuela, bolivarian republic of":"VE","venezuela":"VE","virgin islands, british":"VG","virgin islands, u.s.":"VI","viet nam":"VN","vietnam":"VN","vanuatu":"VU","wallis and futuna":"WF","samoa":"WS","yemen":"YE","south africa":"ZA","zambia":"ZM","zimbabwe":"ZW","united states of america":"US","usa":"US","us":"US","uk":"GB","great britain":"GB","korea":"KR","russia":"RU","soviet union":"SU","ussr":"SU","czech republic":"CZ","czechoslovakia":"XC","east germany":"XG","west germany":"DE","yugoslavia":"YU","serbia and montenegro":"CS","macau":"MO","libyan arab jamahiriya":"LY","macedonia":"MK","palestinian territory":"PS","palestine":"PS","cote d'ivoire":"CI","ivory coast":"CI","micronesia":"FM","kyrgyz republic":"KG","netherlands antilles":"AN","turkey":"TR","cape verde":"CV","swaziland":"SZ","burma":"MM","holy see":"VA","vatican city":"VA","the netherlands":"NL","holland":"NL","republic of ireland":"IE","democratic republic of the congo":"CD"};
  const OLD_COUNTRIES = { SU: 'União Soviética', XC: 'Tchecoslováquia', XG: 'Alemanha Oriental', YU: 'Iugoslávia', CS: 'Sérvia e Montenegro', AN: 'Antilhas Holandesas' };

  const main = document.getElementById('main');
  const nav = document.querySelector('.site-nav');
  const downloadsTab = nav.querySelector('[data-route="baixando"]');
  const userLabel = document.querySelector('.cf-user');
  const logoutButton = document.querySelector('.cf-logout');

  let session = readSession();
  let library = null;          // { items, byId, byTmdb, genres, stats, pad }
  let seerrState = 'unknown';  // 'ok' | 'off' | 'unknown'
  let viewToken = 0;           // cancels stale renders
  let refreshTimer = null;
  const cache = new Map();     // short cache for catalogue lists
  const genreNames = new Map();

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
      if (child === null || child === undefined || child === false || child === '') continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function notice(text, kind) { return el('p', { class: 'cf-notice' + (kind ? ' ' + kind : ''), text }); }

  /* ---------- luz do filme ----------
     A página pega as cores do filme em destaque: o fundo, os textos e uma luz difusa atrás de tudo.
     Para os filmes do Jellyfin as cores vêm do "blurhash" que ele já manda; para os do catálogo,
     de uma cópia pequena da imagem do TMDB. Sem cores, continua a luz do último filme. */
  const LIGHT_KEY = 'cusiflix-light';
  const root = document.documentElement;
  const ambient = el('div', { class: 'cf-ambient', 'aria-hidden': 'true' }, el('canvas'), el('canvas'));
  const glass = ambient.querySelectorAll('canvas');
  document.body.prepend(ambient);
  const light = { key: null, shown: null, pic: null, front: -1 };

  const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
  function b83(text, from, to) {
    let value = 0;
    for (let i = from; i < to; i++) {
      const digit = B83.indexOf(text[i]);
      if (digit < 0) throw new Error('blurhash');
      value = value * 83 + digit;
    }
    return value;
  }
  const toLinear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const toByte = (v) => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
  function oklab(r, g, b) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function linearRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }

  // Imagem pequena em OKLab + o tom dominante (as partes mais coloridas pesam mais).
  function lightPicture(w, h, rgb) {
    const lab = new Float32Array(w * h * 3);
    let A = 0, B = 0, W = 0;
    for (let i = 0; i < w * h; i++) {
      const [L, a, b] = oklab(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
      lab[i * 3] = L; lab[i * 3 + 1] = a; lab[i * 3 + 2] = b;
      const weight = a * a + b * b;
      A += weight * a; B += weight * b; W += weight;
    }
    const hue = W ? (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 : 262;
    const chroma = W ? Math.hypot(A / W, B / W) : 0;
    return { w, h, lab, hue, chroma };
  }

  function fromBlurHash(hash) {
    const size = b83(hash, 0, 1);
    const nx = (size % 9) + 1;
    const ny = Math.floor(size / 9) + 1;
    if (hash.length !== 4 + 2 * nx * ny) throw new Error('blurhash');
    const maxAc = (b83(hash, 1, 2) + 1) / 166;
    const dc = b83(hash, 2, 6);
    const colors = [[toLinear(dc >> 16), toLinear((dc >> 8) & 255), toLinear(dc & 255)]];
    for (let i = 1; i < nx * ny; i++) {
      const v = b83(hash, 4 + i * 2, 6 + i * 2);
      colors.push([Math.floor(v / 361), Math.floor(v / 19) % 19, v % 19].map((q) => {
        const x = (q - 9) / 9;
        return Math.sign(x) * x * x * maxAc;
      }));
    }
    const w = 32, h = 18;
    const rgb = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0;
        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const basis = Math.cos(Math.PI * x * i / w) * Math.cos(Math.PI * y * j / h);
            const c = colors[i + j * nx];
            r += c[0] * basis; g += c[1] * basis; b += c[2] * basis;
          }
        }
        const k = (y * w + x) * 3;
        rgb[k] = Math.max(0, r); rgb[k + 1] = Math.max(0, g); rgb[k + 2] = Math.max(0, b);
      }
    }
    return lightPicture(w, h, rgb);
  }

  function fromImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const big = el('canvas', { width: 48, height: 27 });
          big.getContext('2d').drawImage(img, 0, 0, 48, 27);
          const small = el('canvas', { width: 12, height: 7 });
          const ctx = small.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(big, 0, 0, 12, 7);
          const data = ctx.getImageData(0, 0, 12, 7).data; // falha se o servidor não deixar ler a imagem
          const rgb = new Float32Array(12 * 7 * 3);
          for (let i = 0; i < 12 * 7; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = toLinear(data[i * 4 + k]);
          resolve(lightPicture(12, 7, rgb));
        } catch (error) { reject(error); }
      };
      img.onerror = () => reject(new Error('imagem'));
      img.src = url;
    });
  }

  // No escuro a luz fica entre 12% e 38% de claridade; no claro, entre 90% e 97%: o texto continua legível.
  function paintLight(canvas, pic) {
    const dark = root.getAttribute('data-theme') === 'dark';
    canvas.width = pic.w; canvas.height = pic.h;
    const ctx = canvas.getContext('2d');
    const out = ctx.createImageData(pic.w, pic.h);
    for (let i = 0; i < pic.w * pic.h; i++) {
      const L = pic.lab[i * 3], a = pic.lab[i * 3 + 1], b = pic.lab[i * 3 + 2];
      const c = Math.hypot(a, b);
      const L2 = dark ? 0.12 + L * 0.26 : 0.9 + L * 0.07;
      const c2 = dark ? Math.min(c * 1.1, 0.11) : Math.min(c * 0.55, 0.05);
      const f = c ? c2 / c : 0;
      const rgb = linearRgb(L2, a * f, b * f);
      out.data[i * 4] = toByte(rgb[0]); out.data[i * 4 + 1] = toByte(rgb[1]); out.data[i * 4 + 2] = toByte(rgb[2]); out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
  }

  function showLight(pic) {
    light.pic = pic;
    root.style.setProperty('--cf-h', pic.hue.toFixed(1));
    root.style.setProperty('--cf-c', pic.chroma.toFixed(3));
    const next = light.front === 0 ? 1 : 0;
    paintLight(glass[next], pic);
    glass[next].classList.add('on');
    if (light.front >= 0) glass[light.front].classList.remove('on');
    light.front = next;
  }

  function setLight(source) {
    if (!source || source.key === light.key) return;
    const key = source.key;
    light.key = key;
    const job = source.hash ? Promise.resolve().then(() => fromBlurHash(source.hash)) : fromImage(source.url);
    job.then((pic) => {
      if (light.key !== key) return;
      light.shown = key;
      showLight(pic);
      try { sessionStorage.setItem(LIGHT_KEY, JSON.stringify({ key, hash: source.hash, url: source.url, h: +pic.hue.toFixed(1), c: +pic.chroma.toFixed(3) })); } catch (e) { /* sem guardar */ }
    }).catch(() => { if (light.key === key) light.key = light.shown; });
  }

  function blurOf(item) {
    if (!item) return null;
    if (item.Blur) return item.Blur;
    const hashes = item.ImageBlurHashes || {};
    for (const type of ['Backdrop', 'Primary']) {
      const list = hashes[type];
      if (list) { const first = Object.values(list)[0]; if (first) return first; }
    }
    return null;
  }
  function lightOf(item) { const hash = blurOf(item); return hash ? { key: hash, hash } : null; }

  // Ao trocar o tema, a luz é refeita com a claridade certa.
  new MutationObserver(() => { if (light.pic && light.front >= 0) paintLight(glass[light.front], light.pic); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  try {
    const saved = JSON.parse(sessionStorage.getItem(LIGHT_KEY) || 'null');
    if (saved && (saved.hash || saved.url)) setLight({ key: saved.key, hash: saved.hash, url: saved.url });
  } catch (e) { /* começa com a luz padrão */ }
  function picture(src, alt, cls, eager) {
    if (!src) return null;
    return el('img', eager
      ? { src, alt: alt || '', class: cls, fetchpriority: 'high', decoding: 'async' }
      : { src, alt: alt || '', class: cls, loading: 'lazy', decoding: 'async' });
  }

  /* ---------- formatting ---------- */
  const year = (value) => (value ? String(value).slice(0, 4) : '');
  function minutesText(min) {
    if (!min) return '';
    const total = Math.round(min);
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`;
  }
  function clock(seconds) {
    const s = Math.floor(seconds % 60);
    const m = Math.floor(seconds / 60) % 60;
    const h = Math.floor(seconds / 3600);
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }
  const num = (n, digits) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: digits || 0 });
  function sizeText(bytes) {
    if (!bytes) return '';
    if (bytes >= 1e12) return num(bytes / 1e12, 1) + ' TB';
    return bytes >= 1e9 ? num(bytes / 1e9, 1) + ' GB' : num(bytes / 1e6) + ' MB';
  }
  function dateText(value) {
    if (!value) return '';
    // "2021-09-15" sem hora é lido como data local, para não voltar um dia no Brasil.
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const d = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(value);
    return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function intlName(code, type) {
    if (!code) return '';
    try { return new Intl.DisplayNames([LANG], { type }).of(code) || code; } catch (e) { return code; }
  }
  const capital = (text) => (text ? text.charAt(0).toLocaleUpperCase(LANG) + text.slice(1) : '');
  const unique = (list) => [...new Set(list.filter(Boolean))];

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
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      Object.keys(localStorage).filter((k) => k.startsWith('cusiflix-lib-') || k.startsWith('cusiflix-seerr:')).forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    session = null;
    library = null;
    seerrState = 'unknown';
    cache.clear();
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
        throw new ApiError('key', 'O Seerr recusou a chave de API guardada no notebook. Rode de novo: sudo bash instalar.sh --nova-chave');
      }
      throw error;
    }
  }

  // Listas mudam devagar: ficam guardadas no aparelho. O que já está guardado aparece na hora,
  // e uma cópia nova é buscada por trás quando passa do prazo.
  const STORE = 'cusiflix-seerr:';
  function storeSeerr(path, data) {
    const value = JSON.stringify({ time: Date.now(), data });
    try { localStorage.setItem(STORE + path, value); } catch (e) {
      try {
        Object.keys(localStorage).filter((k) => k.startsWith(STORE)).forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(STORE + path, value);
      } catch (e2) { /* sem espaço: tudo bem */ }
    }
  }

  function seerrCached(path, ttl, opts) {
    const life = ttl || 600000;
    const memoryOnly = !!(opts && opts.memoryOnly);
    const hit = cache.get(path);
    if (hit && Date.now() - hit.time < life) return hit.promise;
    let stored = null;
    if (!memoryOnly) {
      try { stored = JSON.parse(localStorage.getItem(STORE + path) || 'null'); } catch (e) { stored = null; }
      if (stored && Date.now() - stored.time < life) {
        const promise = Promise.resolve(stored.data);
        cache.set(path, { time: stored.time, promise });
        return promise;
      }
    }
    const fresh = seerr(path).then((data) => { if (!memoryOnly) storeSeerr(path, data); return data; });
    cache.set(path, { time: Date.now(), promise: fresh });
    fresh.catch(() => cache.delete(path));
    if (stored && Date.now() - stored.time < 7 * 864e5) {
      fresh.catch(() => null);
      return Promise.resolve(stored.data);
    }
    return fresh;
  }

  function prefetchMovie(id) {
    if (session && /^\d+$/.test(id)) seerrCached(`/movie/${id}?language=${LANG}`, 20000, { memoryOnly: true }).catch(() => null);
  }

  // Atenção: em /discover/movies, o "language" do Seerr filtra o idioma original do filme
  // (os títulos já vêm no idioma configurado no Seerr). Nas outras rotas, é o idioma dos títulos.
  function listPath(key, page) {
    const list = LISTS[key];
    const display = list.path === '/discover/movies' ? {} : { language: LANG };
    const params = new URLSearchParams(Object.assign({ page: String(page || 1) }, display, list.params || {}));
    return `${list.path}?${params}`;
  }

  function genrePath(id, page) {
    return `/discover/movies?${new URLSearchParams({ page: String(page || 1), genre: String(id) })}`;
  }

  function countryCode(name) {
    const text = String(name || '').trim();
    if (!text) return '';
    return COUNTRY_CODES[text.toLowerCase()] || (/^[A-Za-z]{2}$/.test(text) ? text.toUpperCase() : 'x:' + text);
  }

  function countryName(code) {
    if (!code) return '';
    if (code.startsWith('x:')) return code.slice(2);
    return OLD_COUNTRIES[code] || intlName(code, 'region');
  }

  const decadeOf = (item) => (item.ProductionYear ? Math.floor(item.ProductionYear / 10) * 10 : 0);
  const decadeLabel = (d) => (d >= 2000 ? `Anos ${d}` : `Anos ${String(d).slice(2)}`);

  // Faixas de duração do filtro da coleção, em minutos (a de cima inclui o limite).
  const DURATIONS = [
    { key: 'ate-90', label: 'Até 1h30', max: 90 },
    { key: '90-120', label: '1h30 a 2h', max: 120 },
    { key: '120-150', label: '2h a 2h30', max: 150 },
    { key: 'mais-150', label: 'Mais de 2h30', max: Infinity }
  ];
  function durationOf(item) {
    const min = Math.round((item.RunTimeTicks || 0) / 6e8);
    return min ? DURATIONS.find((d) => min <= d.max).key : '';
  }
  const durationLabel = (key) => (DURATIONS.find((d) => d.key === key) || { label: '' }).label;

  const onlyMovies = (results) => (results || []).filter((r) => (r.mediaType || 'movie') === 'movie' && r.title);

  function seerrProblem(error) {
    if (!error || error.status === 401) return null; // already sent back to the login
    if (seerrState === 'off') {
      return notice('O catálogo não respondeu. Confira se o Seerr e o Caddy estão ligados no notebook.', 'error');
    }
    if (error.status === 'key') return notice(error.message, 'error');
    return notice('O Seerr não respondeu: ' + error.message, 'error');
  }

  /* ---------- Jellyfin library ---------- */
  // Imagens do Jellyfin em WebP e no tamanho em que aparecem: passam menos bytes pelo túnel.
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  function jfImage(item, type, size) {
    if (!item) return null;
    const tag = type === 'Backdrop' ? (item.BackdropImageTags || [])[0] : (item.ImageTags || {})[type];
    if (!tag) return null;
    const wide = !!(size && size.w);
    const base = wide ? size.w : (size && size.h) || 450;
    const px = Math.max(80, Math.round(Math.min(base * DPR, 1920) / 80) * 80);
    const quality = type === 'Backdrop' ? 70 : 80;
    return `${SERVER}/Items/${item.Id}/Images/${type}?${wide ? 'maxWidth' : 'maxHeight'}=${px}&quality=${quality}&format=Webp&tag=${tag}`;
  }

  function normalizeId(id) { return String(id || '').replace(/-/g, '').toLowerCase(); }

  const LIB_FRESH = 120000; // depois de 2 minutos, atualiza por trás
  let libraryPending = null;

  function libraryKey() { return session ? 'cusiflix-lib-v3-' + session.userId : ''; }

  // Só o que a interface usa, para guardar no aparelho.
  function slimItem(item) {
    const source = (item.MediaSources || [])[0];
    const video = source && (source.MediaStreams || []).find((st) => st.Type === 'Video');
    const ud = item.UserData || {};
    return {
      Id: item.Id, Name: item.Name, OriginalTitle: item.OriginalTitle, SortName: item.SortName,
      ProductionYear: item.ProductionYear, RunTimeTicks: item.RunTimeTicks, CommunityRating: item.CommunityRating,
      Genres: item.Genres || [], Overview: item.Overview, DateCreated: item.DateCreated,
      ProductionLocations: item.ProductionLocations || [],
      ImageTags: item.ImageTags && item.ImageTags.Primary ? { Primary: item.ImageTags.Primary } : {},
      BackdropImageTags: (item.BackdropImageTags || []).slice(0, 1),
      Blur: blurOf(item),
      ProviderIds: item.ProviderIds && item.ProviderIds.Tmdb ? { Tmdb: item.ProviderIds.Tmdb } : {},
      UserData: { Played: !!ud.Played, PlaybackPositionTicks: ud.PlaybackPositionTicks || 0, PlayedPercentage: ud.PlayedPercentage || 0, LastPlayedDate: ud.LastPlayedDate },
      MediaSources: source ? [{
        Id: source.Id, Size: source.Size, Container: source.Container, Path: (source.Path || '').split(/[\\/]/).pop(),
        MediaStreams: video ? [{ Type: 'Video', Width: video.Width, Height: video.Height }] : []
      }] : []
    };
  }

  function buildLibrary(items, time) {
    const byId = new Map();
    const byTmdb = new Map();
    const genreCount = new Map();
    const countryCount = new Map();
    const decadeCount = new Map();
    const durationCount = new Map();
    let size = 0;
    let minutes = 0;
    for (const item of items) {
      byId.set(normalizeId(item.Id), item);
      item.cfCountries = unique((item.ProductionLocations || []).map(countryCode));
      for (const c of item.cfCountries) countryCount.set(c, (countryCount.get(c) || 0) + 1);
      if (decadeOf(item)) decadeCount.set(decadeOf(item), (decadeCount.get(decadeOf(item)) || 0) + 1);
      const duration = durationOf(item);
      if (duration) durationCount.set(duration, (durationCount.get(duration) || 0) + 1);
      const tmdb = item.ProviderIds && (item.ProviderIds.Tmdb || item.ProviderIds.tmdb);
      if (tmdb) byTmdb.set(String(tmdb), item);
      for (const g of item.Genres || []) genreCount.set(g, (genreCount.get(g) || 0) + 1);
      const file = fileInfo(item);
      if (file) size += file.size;
      minutes += (item.RunTimeTicks || 0) / 6e8;
    }
    // Número de catálogo, como numa coleção: o primeiro filme que entrou é o № 001.
    const byAdded = [...items].sort((a, b) => String(a.DateCreated || '').localeCompare(String(b.DateCreated || '')) || String(a.Name).localeCompare(String(b.Name)));
    byAdded.forEach((item, i) => { item.cfNumber = i + 1; });
    library = {
      items, byId, byTmdb,
      fetched: time,
      signature: items.map((i) => `${i.Id}:${(i.UserData || {}).PlaybackPositionTicks || 0}:${(i.UserData || {}).Played ? 1 : 0}`).join('|'),
      pad: Math.max(3, String(items.length).length),
      genres: [...genreCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      countries: [...countryCount].map(([code, count]) => ({ code, count, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, LANG)),
      decades: [...decadeCount].map(([decade, count]) => ({ decade, count })).sort((a, b) => b.decade - a.decade),
      durations: DURATIONS.filter((d) => durationCount.has(d.key)).map((d) => ({ key: d.key, label: d.label, count: durationCount.get(d.key) })),
      stats: { count: items.length, size, minutes }
    };
    return library;
  }

  function fetchLibrary() {
    if (!libraryPending) {
      const query = new URLSearchParams({
        userId: session.userId,
        includeItemTypes: 'Movie',
        recursive: 'true',
        sortBy: 'DateCreated,SortName',
        sortOrder: 'Descending,Ascending',
        fields: 'ProviderIds,Overview,Genres,DateCreated,MediaSources,OriginalTitle,SortName,ProductionLocations',
        enableImageTypes: 'Primary,Backdrop',
        imageTypeLimit: '1',
        enableTotalRecordCount: 'false'
      });
      const key = libraryKey();
      libraryPending = jf('/Items?' + query).then((data) => {
        const items = (data.Items || []).map(slimItem);
        try { localStorage.setItem(key, JSON.stringify({ time: Date.now(), items })); } catch (e) { /* sem espaço: segue sem guardar */ }
        const before = library && library.signature;
        const lib = buildLibrary(items, Date.now());
        if (before && before !== lib.signature) libraryChanged();
        return lib;
      }).finally(() => { libraryPending = null; });
    }
    return libraryPending;
  }

  // Mostra na hora o que já está guardado no aparelho e confere o servidor por trás.
  async function loadLibrary(force) {
    if (force) return fetchLibrary();
    if (library && Date.now() - library.fetched < LIB_FRESH) return library;
    if (!library) {
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(libraryKey()) || 'null'); } catch (e) { cached = null; }
      if (!cached || !Array.isArray(cached.items)) return fetchLibrary();
      buildLibrary(cached.items, cached.time || 0);
    }
    fetchLibrary().catch(() => null);
    return library;
  }

  // Se a coleção mudou enquanto a página já estava na tela, redesenha (só no topo, para não pular).
  function libraryChanged() {
    const page = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    if (['', 'colecao'].includes(page) && window.scrollY < 200 && player.hidden) route({ keepScroll: true });
  }

  function spine(item) {
    return item && item.cfNumber && library ? '№ ' + String(item.cfNumber).padStart(library.pad, '0') : '';
  }

  function libraryItemFor(tmdbId, jellyfinId) {
    if (!library) return null;
    return (jellyfinId && library.byId.get(normalizeId(jellyfinId))) || library.byTmdb.get(String(tmdbId)) || null;
  }

  function itemHref(item) {
    const tmdb = item.ProviderIds && item.ProviderIds.Tmdb;
    return tmdb ? '#/filme/' + tmdb : '#/item/' + normalizeId(item.Id);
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
    return { size: source.Size || 0, height: v.Height || 0, resolution: resolutionLabel(v.Width, v.Height), format: format.toUpperCase() };
  }

  // Legendas embutidas já vêm dentro do arquivo baixado. As que ficam ao lado
  // do filme (.srt do Bazarr ou do Drive) precisam ser baixadas à parte, com o
  // mesmo nome do vídeo, para o VLC achá-las sozinho.
  const SUB_EXT = { subrip: 'srt', srt: 'srt', ass: 'ass', ssa: 'ssa', webvtt: 'vtt', vtt: 'vtt' };
  const SUB_LANG = { por: 'português', pob: 'português', pt: 'português', 'pt-br': 'português', eng: 'inglês', en: 'inglês',
    spa: 'espanhol', es: 'espanhol', fre: 'francês', fra: 'francês', fr: 'francês', ita: 'italiano', it: 'italiano',
    ger: 'alemão', deu: 'alemão', de: 'alemão' };

  function streamsOf(item) { return (((item && item.MediaSources) || [])[0] || {}).MediaStreams || []; }
  function baseName(path) { return String(path || '').split(/[\\/]/).pop(); }

  async function addSubtitleDownloads(token, item, download) {
    let full = item;
    // A cópia guardada da coleção não traz as faixas; busca o filme inteiro.
    if (!streamsOf(item).some((s) => s.Type === 'Audio')) {
      full = await jf(`/Items/${encodeURIComponent(item.Id)}?userId=${session.userId}`).catch(() => null);
    }
    if (!full || token !== viewToken) return;
    const source = (full.MediaSources || [])[0];
    const subs = streamsOf(full).filter((s) => s.Type === 'Subtitle' && s.IsExternal && s.IsTextSubtitleStream !== false);
    if (!source || !subs.length) return;
    const isPt = (s) => SUB_LANG[(s.Language || '').toLowerCase()] === 'português';
    subs.sort((a, b) => isPt(b) - isPt(a));
    const video = baseName(source.Path).replace(/\.[^.]+$/, '') || full.Name || 'filme';
    const several = subs.length > 1;
    const buttons = subs.map((s) => {
      const ext = SUB_EXT[(s.Codec || '').toLowerCase()] || 'srt';
      const lang = (s.Language || '').toLowerCase();
      const own = baseName(s.Path);
      const name = own ? own.replace(/\.[^.]+$/, '') + '.' + ext : `${video}${lang ? '.' + lang : ''}.${ext}`;
      const url = `${SERVER}/Videos/${full.Id}/${source.Id}/Subtitles/${s.Index}/Stream.${ext}`;
      const label = several ? `↓ Legenda · ${SUB_LANG[lang] || s.Language || 'sem idioma'}` : '↓ Legenda';
      const button = el('button', { class: 'cf-btn secondary', type: 'button', text: label });
      button.addEventListener('click', () => saveSubtitle(button, label, url, name));
      return button;
    });
    download.after(...buttons);
  }

  async function saveSubtitle(button, label, url, name) {
    button.disabled = true;
    button.textContent = 'Baixando legenda…';
    try {
      const res = await fetch(url, { headers: { Authorization: authHeader() } });
      if (!res.ok) throw new Error(res.status);
      const href = URL.createObjectURL(await res.blob());
      const link = el('a', { href, download: name, hidden: true });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
      button.textContent = label;
    } catch (e) {
      button.textContent = 'Legenda falhou · tentar de novo';
    }
    button.disabled = false;
  }

  function resumeSeconds(item) {
    const ud = (item && item.UserData) || {};
    return ud.PlaybackPositionTicks && !ud.Played ? ud.PlaybackPositionTicks / 1e7 : 0;
  }

  function playedPercent(item) {
    const ud = (item && item.UserData) || {};
    if (ud.Played || !ud.PlaybackPositionTicks) return 0;
    if (ud.PlayedPercentage) return Math.min(100, ud.PlayedPercentage);
    return item.RunTimeTicks ? Math.min(100, (ud.PlaybackPositionTicks / item.RunTimeTicks) * 100) : 0;
  }

  function statusOf(mediaInfo, item) {
    if (item) return { kind: 'ok', text: 'Na coleção' };
    const status = mediaInfo && mediaInfo.status;
    if (status === STATUS.AVAILABLE || status === STATUS.PARTIAL) return { kind: 'ok', text: 'Na coleção' };
    if (status === STATUS.PROCESSING) return { kind: 'wait', text: 'Baixando' };
    if (status === STATUS.PENDING) return { kind: 'wait', text: 'Pedido' };
    if (status === STATUS.BLOCKED) return { kind: '', text: 'Bloqueado' };
    return null;
  }

  /* ---------- cards ---------- */
  function posterCard(o) {
    const art = el('span', { class: 'cf-poster' },
      o.src ? picture(o.src, '') : el('span', { class: 'cf-poster-empty', text: o.title }));
    if (o.progress) art.append(el('span', { class: 'cf-progress-line' }, el('span', { style: `width:${o.progress.toFixed(1)}%` })));
    if (o.flag) art.append(el('span', { class: 'cf-flag ' + (o.flag.kind || ''), text: o.flag.text }));
    const meta = (o.meta || []).filter(Boolean);
    const link = el('a', { class: 'cf-card-link', href: o.href },
      art,
      el('span', { class: 'cf-card-text' },
        o.number ? el('span', { class: 'cf-spine', text: o.number }) : null,
        el('span', { class: 'cf-card-title', text: o.title }),
        meta.length ? el('span', { class: 'cf-card-meta', text: meta.join(' · ') }) : null));
    return el('li', { class: 'cf-card' + (o.rank ? ' cf-ranked' : '') },
      o.rank ? el('span', { class: 'cf-rank-num', 'aria-hidden': 'true', text: o.rank }) : null,
      link);
  }

  function libraryPoster(item, opts) {
    const o = opts || {};
    const file = fileInfo(item);
    const ud = item.UserData || {};
    return posterCard({
      href: itemHref(item),
      src: jfImage(item, 'Primary', { w: 240 }),
      title: item.Name,
      number: o.noNumber ? '' : spine(item),
      meta: [item.ProductionYear, o.size === false ? '' : file && sizeText(file.size), ud.Played ? 'Visto' : ''],
      progress: playedPercent(item)
    });
  }

  function catalogPoster(result, opts) {
    const o = opts || {};
    const item = libraryItemFor(result.id, result.mediaInfo && result.mediaInfo.jellyfinMediaId);
    return posterCard({
      href: '#/filme/' + result.id,
      src: result.posterPath ? TMDB + 'w342' + result.posterPath : null,
      title: result.title,
      meta: [year(result.releaseDate), o.note],
      flag: statusOf(result.mediaInfo, item),
      rank: o.rank
    });
  }

  function wideCard(item) {
    const pos = resumeSeconds(item);
    const left = item.RunTimeTicks ? item.RunTimeTicks / 6e8 - pos / 60 : 0;
    const still = el('span', { class: 'cf-still' },
      picture(jfImage(item, 'Backdrop', { w: 420 }) || jfImage(item, 'Primary', { w: 240 }), ''),
      el('span', { class: 'cf-progress-line' }, el('span', { style: `width:${playedPercent(item).toFixed(1)}%` })));
    return el('li', { class: 'cf-card cf-wide' },
      el('a', { class: 'cf-card-link', href: itemHref(item) }, still,
        el('span', { class: 'cf-card-text' },
          el('span', { class: 'cf-card-title', text: item.Name }),
          el('span', { class: 'cf-card-meta', text: left > 1 ? `Faltam ${minutesText(left)}` : 'Quase no fim' }))),
      el('button', { class: 'cf-still-play', type: 'button', 'aria-label': 'Continuar ' + item.Name, text: '▶', onclick: () => play(item, pos) }));
  }

  function personCard(p) {
    const initials = (p.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('');
    return el('li', { class: 'cf-card cf-person' },
      el(p.id ? 'a' : 'div', p.id ? { class: 'cf-card-link', href: personHref(p, 'Elenco') } : null,
        el('span', { class: 'cf-person-photo' }, p.img ? picture(p.img, '') : el('span', { class: 'cf-person-initials', text: initials })),
        el('span', { class: 'cf-card-text' },
          el('span', { class: 'cf-person-name', text: p.name }),
          p.role ? el('span', { class: 'cf-card-meta', text: p.role }) : null)));
  }

  /* ---------- pessoas ----------
     Uma pessoa é { id, name }; sem id (ficha vinda só do Jellyfin), o nome fica sem link. */
  const JOBS = {
    direction: ['Director'],
    writing: ['Screenplay', 'Writer'],
    source: ['Novel', 'Author', 'Book', 'Story', 'Characters', 'Comic Book', 'Original Story'],
    photography: ['Director of Photography'],
    music: ['Original Music Composer', 'Music']
  };

  function crewOf(m, jobs) {
    const people = new Map();
    for (const c of (m.credits && m.credits.crew) || []) if (jobs.includes(c.job)) people.set(c.id, { id: c.id, name: c.name });
    return [...people.values()];
  }

  // Abre a filmografia já na função em que o nome foi clicado.
  const personHref = (p, role) => `#/pessoa/${p.id}?funcao=${encodeURIComponent(role)}`;

  function personLinks(people, role, last) {
    return people.flatMap((p, i) => [
      i ? (last && i === people.length - 1 ? last : ', ') : '',
      p.id ? el('a', { class: 'cf-person-link', href: personHref(p, role), text: p.name }) : p.name
    ]);
  }

  function skeletons(kind, count) {
    return Array.from({ length: count || 8 }, () => el('li', { class: 'cf-card cf-skel' + (kind === 'wide' ? ' cf-wide' : kind === 'person' ? ' cf-person' : '') },
      el('span', { class: kind === 'wide' ? 'cf-still' : kind === 'person' ? 'cf-person-photo' : 'cf-poster' }),
      el('span', { class: 'cf-skel-line' })));
  }

  /* ---------- rows ---------- */
  function whenVisible(node, fn) {
    if (!('IntersectionObserver' in window)) return fn();
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { rootMargin: '500px 0px' });
    io.observe(node);
  }

  function row(o) {
    const kind = o.kind || 'poster';
    const track = el('ul', { class: 'cf-track cf-track-' + kind });
    const prev = el('button', { class: 'cf-arrow prev', type: 'button', 'aria-label': 'Voltar na fileira ' + o.title, text: '‹' });
    const next = el('button', { class: 'cf-arrow next', type: 'button', 'aria-label': 'Avançar na fileira ' + o.title, text: '›' });
    const section = el('section', { class: 'cf-row cf-row-' + kind },
      el('header', { class: 'cf-row-head' },
        el('h2', { text: o.title }),
        o.aside ? el('span', { class: 'section-aside', text: o.aside }) : null,
        o.more ? el('a', { class: 'cf-row-more', href: o.more, text: 'Ver tudo →' }) : null),
      el('div', { class: 'cf-row-body' }, prev, track, next));
    const update = () => {
      prev.disabled = track.scrollLeft <= 4;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    };
    const step = (dir) => track.scrollBy({ left: dir * Math.max(240, track.clientWidth * 0.82), behavior: 'smooth' });
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    const fill = (nodes) => { track.replaceChildren(...nodes); requestAnimationFrame(update); };

    if (o.items) {
      if (!o.items.length) return null;
      fill(o.items);
    } else {
      track.append(...skeletons(kind));
      prev.disabled = next.disabled = true;
      const load = () => Promise.resolve().then(o.load).then((nodes) => {
        if (!nodes || !nodes.length) section.remove();
        else fill(nodes);
      }).catch((error) => {
        section.remove();
        if (o.onError) o.onError(error);
      });
      if (o.eager) load(); else whenVisible(section, load);
    }
    return section;
  }

  function grid(nodes) { return el('ul', { class: 'cf-grid' }, nodes); }

  /* ---------- hero ---------- */
  function filmOfTheDay(items) {
    const withArt = items.filter((i) => (i.BackdropImageTags || []).length);
    const unseen = withArt.filter((i) => !(i.UserData && i.UserData.Played));
    const pool = unseen.length ? unseen : withArt.length ? withArt : items;
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return pool[h % pool.length];
  }

  function playButtons(item, primaryOnly) {
    const pos = resumeSeconds(item);
    if (pos > 30) {
      return [
        el('button', { class: 'cf-btn', type: 'button', text: `▶ Continuar de ${clock(pos)}`, onclick: () => play(item, pos) }),
        primaryOnly ? null : el('button', { class: 'cf-btn secondary', type: 'button', text: 'Do começo', onclick: () => play(item, 0) })
      ];
    }
    return [el('button', { class: 'cf-btn', type: 'button', text: '▶ Assistir', onclick: () => play(item, 0) })];
  }

  function homeHero(token, item) {
    setLight(lightOf(item));
    const byline = el('p', { class: 'cf-byline' });
    const facts = [item.ProductionYear, minutesText((item.RunTimeTicks || 0) / 6e8), (item.Genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' · ');
    const node = el('section', { class: 'cf-hero' },
      el('div', { class: 'cf-hero-art' }, picture(jfImage(item, 'Backdrop', { w: window.innerWidth }) || jfImage(item, 'Primary', { w: 600 }), '', null, true)),
      el('div', { class: 'cf-hero-body container' },
        el('p', { class: 'cf-eyebrow', text: ['Filme do dia', spine(item)].filter(Boolean).join(' · ') }),
        el('h1', { class: 'cf-hero-title', text: item.Name }),
        byline,
        facts ? el('p', { class: 'cf-facts', text: facts }) : null,
        item.Overview ? el('p', { class: 'cf-hero-overview', text: item.Overview }) : null,
        el('div', { class: 'cf-actions' },
          playButtons(item, true),
          el('a', { class: 'cf-btn secondary', href: itemHref(item), text: 'Mais informações' }))));
    // Direção vem do catálogo, se estiver ligado.
    const tmdb = item.ProviderIds && item.ProviderIds.Tmdb;
    if (tmdb) {
      seerrCached(`/movie/${tmdb}?language=${LANG}`, 600000).then((m) => {
        if (token !== viewToken) return;
        const directors = crewOf(m, JOBS.direction);
        if (directors.length) byline.append('Direção de ', el('span', { class: 'cf-byline-name' }, personLinks(directors, 'Direção', ' e ')));
      }).catch(() => null);
    }
    return node;
  }

  /* ---------- chrome ---------- */
  function renderChrome(route) {
    const logged = !!session;
    nav.hidden = !logged;
    userLabel.hidden = !logged;
    logoutButton.hidden = !logged;
    userLabel.textContent = logged ? session.name : '';
    document.body.classList.toggle('cf-logged', logged);
    for (const link of nav.querySelectorAll('a')) {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    // A fila do Radarr só responde a administrador: para os outros, a aba nem aparece.
    if (!logged) downloadsTab.hidden = true;
    else canDelete().then((yes) => { downloadsTab.hidden = !yes; });
  }

  let flash = null; // aviso que aparece na próxima página (ex.: filme excluído)
  function setPage(title, ...nodes) {
    document.title = title ? `${title} · cusiflix` : 'cusiflix';
    main.replaceChildren(...nodes.filter(Boolean));
    if (flash && !main.querySelector('.cf-loading')) {
      main.prepend(notice(flash, 'ok'));
      flash = null;
    }
  }

  function pageHead(title, aside, extra) {
    return el('header', { class: 'cf-head' },
      el('div', { class: 'cf-head-text' },
        el('h1', { text: title }),
        aside ? el('p', { class: 'section-aside', text: aside }) : null),
      extra || null);
  }

  function loading() { return el('p', { class: 'cf-loading', text: 'Carregando…' }); }

  /* ---------- login ---------- */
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
            canDownload: policy.EnableContentDownloading !== false,
            canDelete: deletionAllowed(policy)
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
      el('div', null,
        el('p', { class: 'cf-eyebrow', text: 'Cinemateca de casa' }),
        el('h1', { text: 'cusiflix' }),
        el('p', { class: 'section-aside', text: 'Entre para ver a coleção' })),
      form));
    user.focus();
  }

  /* ---------- início ---------- */
  async function showHome(token) {
    renderChrome('home');
    setPage('Início', el('section', { class: 'cf-hero cf-hero-skel' }, el('div', { class: 'cf-hero-art' })), loading());
    let lib;
    try { lib = await loadLibrary(); } catch (error) {
      if (token !== viewToken || error.status === 401) return;
      setPage('Início', pageHead('Início'), notice(error.message, 'error'));
      return;
    }
    if (token !== viewToken) return;

    const nodes = [];
    if (lib.items.length) {
      nodes.push(homeHero(token, filmOfTheDay(lib.items)));
    } else {
      nodes.push(el('section', { class: 'cf-empty-hero' },
        el('p', { class: 'cf-eyebrow', text: 'Cinemateca de casa' }),
        el('h1', { text: 'A coleção ainda está vazia' }),
        el('p', { text: 'Escolha um filme no catálogo e peça: ele aparece aqui quando terminar de baixar.' }),
        el('div', { class: 'cf-actions' }, el('a', { class: 'cf-btn', href: '#/catalogo', text: 'Abrir o catálogo' }))));
    }

    const resume = lib.items.filter((i) => resumeSeconds(i) > 0)
      .sort((a, b) => String((b.UserData || {}).LastPlayedDate || '').localeCompare(String((a.UserData || {}).LastPlayedDate || '')));
    nodes.push(row({ title: 'Continuar assistindo', kind: 'wide', items: resume.slice(0, 12).map(wideCard) }));
    nodes.push(row({ title: 'Chegaram à coleção', aside: 'Os mais recentes', more: '#/colecao', items: lib.items.slice(0, 20).map((i) => libraryPoster(i)) }));
    nodes.push(brazilRow(lib));
    if (lib.items.length >= 8) {
      // Até três gêneros da coleção, pulando os que repetiriam quase os mesmos filmes.
      const shown = new Set();
      let added = 0;
      for (const g of lib.genres.filter((x) => x.count >= 4)) {
        if (added >= 3) break;
        const items = lib.items.filter((i) => (i.Genres || []).includes(g.name)).slice(0, 20);
        const fresh = items.filter((i) => !shown.has(i.Id)).length;
        if (fresh < Math.max(2, items.length * 0.4)) continue;
        items.forEach((i) => shown.add(i.Id));
        added++;
        nodes.push(row({ title: g.name, aside: `${g.count} na coleção`, more: '#/colecao/' + encodeURIComponent(g.name), items: items.map((i) => libraryPoster(i)) }));
      }
    }
    const unseen = lib.items.filter((i) => !(i.UserData && i.UserData.Played) && !resumeSeconds(i));
    if (unseen.length >= 4 && unseen.length < lib.items.length) {
      nodes.push(row({ title: 'Ainda não vistos', aside: 'Na coleção', more: '#/colecao?naovistos', items: shuffleByDay(unseen).slice(0, 20).map((i) => libraryPoster(i)) }));
    }
    nodes.push(row({
      title: LISTS.aclamados.title, aside: LISTS.aclamados.aside, more: '#/catalogo/lista/aclamados',
      load: async () => onlyMovies((await seerrCached(listPath('aclamados', 1))).results).slice(0, 20).map((r) => catalogPoster(r))
    }));
    main.replaceChildren(...nodes.filter(Boolean));
  }

  // Primeiro os brasileiros que já estão na coleção, depois os do catálogo.
  function brazilRow(lib) {
    const local = lib.items.filter((i) => (i.cfCountries || []).includes('BR'));
    return row({
      title: 'Filmes brasileiros',
      aside: local.length ? `${local.length} na coleção` : 'No catálogo',
      more: local.length ? '#/colecao?pais=BR' : '#/catalogo/lista/brasileiros',
      load: async () => {
        let remote = [];
        try {
          remote = onlyMovies((await seerrCached(listPath('brasileiros', 1))).results)
            .filter((r) => !libraryItemFor(r.id, r.mediaInfo && r.mediaInfo.jellyfinMediaId));
        } catch (error) {
          if (!local.length) throw error;
        }
        return local.slice(0, 20).map((i) => libraryPoster(i)).concat(remote.map((r) => catalogPoster(r))).slice(0, 30);
      }
    });
  }

  function shuffleByDay(list) {
    const d = new Date();
    let seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /* ---------- coleção ---------- */
  const SORTS = {
    recentes: { label: 'Chegada recente', fn: (a, b) => b.cfNumber - a.cfNumber },
    titulo: { label: 'Título', fn: (a, b) => String(a.SortName || a.Name).localeCompare(String(b.SortName || b.Name), 'pt-BR') },
    ano: { label: 'Ano', fn: (a, b) => (b.ProductionYear || 0) - (a.ProductionYear || 0) },
    numero: { label: 'Número', fn: (a, b) => a.cfNumber - b.cfNumber },
    tamanho: { label: 'Tamanho', fn: (a, b) => ((fileInfo(b) || {}).size || 0) - ((fileInfo(a) || {}).size || 0) }
  };

  function selectField(label, options, value, onChange) {
    const input = el('select', { class: 'cf-select', 'aria-label': label },
      options.map(([v, text]) => el('option', { value: v, text })));
    input.value = options.some(([v]) => v === value) ? value : options[0][0];
    input.addEventListener('change', () => onChange(input.value));
    return { input, node: el('label', { class: 'cf-sort' }, label, input) };
  }

  async function showCollection(token, arg, query) {
    renderChrome('colecao');
    setPage('Coleção', pageHead('Minha coleção'), loading());
    let lib;
    try { lib = await loadLibrary(); } catch (error) {
      if (token !== viewToken || error.status === 401) return;
      setPage('Coleção', pageHead('Minha coleção'), notice(error.message, 'error'));
      return;
    }
    if (token !== viewToken) return;

    let savedSort = 'recentes';
    try { savedSort = localStorage.getItem('cusiflix-sort') || 'recentes'; } catch (e) {}
    const state = {
      genre: arg ? decodeURIComponent(arg) : '',
      country: query.get('pais') || '',
      decade: query.get('decada') || '',
      duration: query.get('duracao') || '',
      seen: query.has('vistos') ? 'sim' : query.has('naovistos') ? 'nao' : '',
      sort: SORTS[savedSort] ? savedSort : 'recentes'
    };
    if (!lib.countries.some((c) => c.code === state.country)) state.country = '';
    if (!lib.decades.some((d) => String(d.decade) === state.decade)) state.decade = '';
    if (!lib.durations.some((d) => d.key === state.duration)) state.duration = '';

    const s = lib.stats;
    const stats = [`${num(s.count)} ${s.count === 1 ? 'filme' : 'filmes'}`, sizeText(s.size), s.minutes ? `${num(s.minutes / 60)} horas de cinema` : ''].filter(Boolean).join(' · ');

    const chips = el('div', { class: 'cf-chips', role: 'group', 'aria-label': 'Gênero' });
    const country = selectField('País',
      [['', 'Todos']].concat(lib.countries.map((c) => [c.code, `${c.name} (${c.count})`])),
      state.country, (v) => { state.country = v; update(); });
    const decade = selectField('Década',
      [['', 'Todas']].concat(lib.decades.map((d) => [String(d.decade), `${decadeLabel(d.decade)} (${d.count})`])),
      state.decade, (v) => { state.decade = v; update(); });
    const duration = selectField('Duração',
      [['', 'Todas']].concat(lib.durations.map((d) => [d.key, `${d.label} (${d.count})`])),
      state.duration, (v) => { state.duration = v; update(); });
    const sort = selectField('Ordem', Object.entries(SORTS).map(([key, x]) => [key, x.label]), state.sort, (v) => {
      state.sort = v;
      try { localStorage.setItem('cusiflix-sort', v); } catch (e) {}
      update();
    });
    const played = (i) => !!(i.UserData && i.UserData.Played);
    const seenCount = lib.items.filter(played).length;
    const seen = selectField('Vistos',
      [['', 'Todos'], ['nao', `Não vistos (${lib.items.length - seenCount})`], ['sim', `Vistos (${seenCount})`]],
      state.seen, (v) => { state.seen = v; update(); });
    const summary = el('div', { class: 'cf-summary', 'aria-live': 'polite' });
    const list = el('div');
    let allowDelete = false;
    canDelete().then((ok) => { allowDelete = ok; if (ok && token === viewToken) update(); });

    function update() {
      // Mantém o endereço em dia (dá para salvar ou voltar), sem recarregar a página.
      const q = new URLSearchParams();
      if (state.country) q.set('pais', state.country);
      if (state.decade) q.set('decada', state.decade);
      if (state.duration) q.set('duracao', state.duration);
      if (state.seen) q.set(state.seen === 'sim' ? 'vistos' : 'naovistos', '1');
      const hash = '#/colecao' + (state.genre ? '/' + encodeURIComponent(state.genre) : '') + (String(q) ? '?' + q : '');
      if (location.hash !== hash) history.replaceState(null, '', hash);

      chips.replaceChildren(...[{ name: '' }].concat(lib.genres.slice(0, 16)).map((g) => el('button', {
        type: 'button', class: 'cf-chip', 'aria-pressed': String(g.name === state.genre), text: g.name || 'Todos os gêneros',
        onclick: () => { state.genre = g.name; update(); }
      })));

      const items = lib.items.filter((i) =>
        (!state.genre || (i.Genres || []).includes(state.genre)) &&
        (!state.country || (i.cfCountries || []).includes(state.country)) &&
        (!state.decade || String(decadeOf(i)) === state.decade) &&
        (!state.duration || durationOf(i) === state.duration) &&
        (!state.seen || played(i) === (state.seen === 'sim'))).sort(SORTS[state.sort].fn);

      const active = [state.genre, countryName(state.country), state.decade ? decadeLabel(Number(state.decade)) : '', durationLabel(state.duration), { sim: 'Vistos', nao: 'Não vistos' }[state.seen] || ''].filter(Boolean);
      summary.replaceChildren(
        el('span', { text: `${num(items.length)} ${items.length === 1 ? 'filme' : 'filmes'}` + (active.length ? ' · ' + active.join(' · ') : '') }),
        active.length ? el('button', {
          type: 'button', class: 'cf-clear', text: 'Limpar filtros',
          onclick: () => {
            Object.assign(state, { genre: '', country: '', decade: '', duration: '', seen: '' });
            country.input.value = '';
            decade.input.value = '';
            duration.input.value = '';
            seen.input.value = '';
            update();
          }
        }) : '',
        state.seen === 'sim' && allowDelete && items.length ? el('button', {
          type: 'button', class: 'cf-clear cf-clear-danger',
          text: active.length === 1 ? 'Excluir todos os vistos' : `Excluir ${items.length === 1 ? 'este filme' : `estes ${items.length} filmes`}`,
          onclick: () => confirmBulkDelete(items)
        }) : '');
      list.replaceChildren(items.length ? grid(items.map((i) => libraryPoster(i))) : el('p', { class: 'cf-empty', text: 'Nenhum filme com esses filtros.' }));
      document.title = (active.length ? active.join(' · ') + ' · ' : '') + 'Coleção · cusiflix';
    }

    setPage('Coleção',
      pageHead('Minha coleção', stats),
      el('div', { class: 'cf-filters' },
        chips,
        el('div', { class: 'cf-toolbar-end' },
          country.node, decade.node, duration.node, seen.node, sort.node)),
      summary,
      list);
    update();
  }

  /* ---------- catálogo ---------- */
  async function showCatalog(token) {
    renderChrome('catalogo');
    const status = el('div');
    setPage('Catálogo', pageHead('Catálogo', 'Filmes para assistir ou pedir'), status, loading());
    await loadLibrary().catch(() => null);
    let genres = [];
    try {
      genres = await seerrCached(`/discover/genreslider/movie?language=${LANG}`, 864e5);
    } catch (error) {
      if (token !== viewToken) return;
      setPage('Catálogo', pageHead('Catálogo', 'Filmes para assistir ou pedir'), seerrProblem(error));
      return;
    }
    if (token !== viewToken) return;
    for (const g of genres) genreNames.set(String(g.id), g.name);

    const rows = [
      row({ title: LISTS.alta.title, aside: LISTS.alta.aside, more: '#/catalogo/lista/alta', kind: 'rank', eager: true,
        load: async () => onlyMovies((await seerrCached(listPath('alta', 1))).results).slice(0, 10).map((r, i) => catalogPoster(r, { rank: i + 1 })) })
    ];
    for (const key of ['brasileiros', 'populares', 'breve', 'aclamados']) {
      rows.push(row({ title: LISTS[key].title, aside: LISTS[key].aside, more: '#/catalogo/lista/' + key,
        load: async () => onlyMovies((await seerrCached(listPath(key, 1))).results).map((r) => catalogPoster(r)) }));
    }
    for (const g of genres) {
      rows.push(row({ title: g.name, more: '#/catalogo/genero/' + g.id,
        load: async () => onlyMovies((await seerrCached(genrePath(g.id, 1))).results).map((r) => catalogPoster(r)) }));
    }
    setPage('Catálogo',
      pageHead('Catálogo', 'Filmes para assistir ou pedir', el('a', { class: 'cf-btn secondary', href: '#/busca', text: 'Buscar um filme' })),
      ...rows);
  }

  async function showList(token, kind, arg) {
    renderChrome('catalogo');
    let title;
    let aside = 'No catálogo';
    let pathFor;
    if (kind === 'genero') {
      if (!genreNames.size) {
        try { (await seerrCached(`/discover/genreslider/movie?language=${LANG}`, 864e5)).forEach((g) => genreNames.set(String(g.id), g.name)); } catch (e) { /* name stays generic */ }
        if (token !== viewToken) return;
      }
      title = genreNames.get(String(arg)) || 'Gênero';
      pathFor = (page) => genrePath(arg, page);
    } else {
      const list = LISTS[arg] || LISTS.alta;
      title = list.title;
      aside = list.aside;
      pathFor = (page) => listPath(LISTS[arg] ? arg : 'alta', page);
    }
    const items = grid([]);
    const status = el('div', null, loading());
    const more = el('button', { class: 'cf-btn secondary', type: 'button', text: 'Carregar mais', hidden: true });
    setPage(title, el('a', { class: 'cf-back', href: '#/catalogo', text: '← Catálogo' }), pageHead(title, aside), items, status, el('div', { class: 'cf-more' }, more));
    await loadLibrary().catch(() => null);
    if (token !== viewToken) return;

    let page = 0;
    let total = 1;
    const seen = new Set();
    async function next() {
      more.disabled = true;
      try {
        const data = await seerrCached(pathFor(page + 1));
        if (token !== viewToken) return;
        page = data.page || page + 1;
        total = data.totalPages || page;
        const movies = onlyMovies(data.results).filter((r) => !seen.has(r.id));
        movies.forEach((r) => seen.add(r.id));
        items.append(...movies.map((r) => catalogPoster(r)));
        status.replaceChildren(items.children.length ? '' : el('p', { class: 'cf-empty', text: 'Nada por aqui.' }));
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

  /* ---------- busca ---------- */
  async function showSearch(token, initial) {
    renderChrome('busca');
    const input = el('input', { class: 'cf-search-input', type: 'search', placeholder: 'Título de um filme…', 'aria-label': 'Buscar um filme', value: initial || '', autocomplete: 'off' });
    const results = el('div', { class: 'cf-results', 'aria-live': 'polite' });
    setPage('Buscar', pageHead('Buscar', 'Na coleção e no catálogo'),
      el('form', { class: 'cf-search', role: 'search', onsubmit: (e) => { e.preventDefault(); run(input.value); } }, input),
      results);
    input.focus();
    await loadLibrary().catch(() => null);
    if (token !== viewToken) return;

    let timer = null;
    let runId = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => run(input.value), 380); });
    if (initial) run(initial);

    async function run(raw) {
      const q = raw.trim();
      const id = ++runId;
      history.replaceState(null, '', q ? '#/busca/' + encodeURIComponent(q) : '#/busca');
      if (q.length < 2) { results.replaceChildren(); return; }
      results.replaceChildren(el('p', { class: 'cf-loading', text: 'Buscando…' }));
      const words = q.toLocaleLowerCase(LANG);
      const local = library ? library.items.filter((i) => [i.Name, i.OriginalTitle].some((t) => (t || '').toLocaleLowerCase(LANG).includes(words))) : [];
      let found;
      let problem = null;
      try { found = await seerr(`/search?query=${encodeURIComponent(q)}&page=1&language=${LANG}`); } catch (error) { problem = error; }
      if (token !== viewToken || id !== runId) return;
      const sections = [];
      if (local.length) sections.push(el('section', { class: 'cf-block' }, el('h2', { text: 'Na sua coleção' }), grid(local.map((i) => libraryPoster(i)))));
      if (found) {
        const movies = onlyMovies(found.results);
        sections.push(el('section', { class: 'cf-block' }, el('h2', { text: 'No catálogo' }),
          movies.length ? grid(movies.map((r) => catalogPoster(r))) : el('p', { class: 'cf-empty', text: 'Nenhum filme encontrado.' })));
      } else if (problem) {
        const p = seerrProblem(problem);
        if (p) sections.push(p);
      }
      if (!sections.length) sections.push(el('p', { class: 'cf-empty', text: 'Nenhum filme encontrado.' }));
      results.replaceChildren(...sections);
    }
  }

  /* ---------- página do filme ---------- */
  function pickTrailer(videos) {
    const list = (videos || []).filter((v) => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key || ''));
    return list.find((v) => v.type === 'Trailer') || list.find((v) => v.type === 'Teaser') || null;
  }

  function modelFromSeerr(m, item) {
    return {
      title: m.title,
      original: m.originalTitle && m.originalTitle !== m.title ? m.originalTitle : '',
      year: year(m.releaseDate),
      runtime: m.runtime || (item && item.RunTimeTicks ? item.RunTimeTicks / 6e8 : 0),
      genres: (m.genres || []).map((g) => g.name),
      tagline: m.tagline,
      overview: m.overview || (item && item.Overview),
      poster: m.posterPath ? TMDB + 'w500' + m.posterPath : jfImage(item, 'Primary', { w: 320 }),
      backdrop: m.backdropPath ? TMDB + (window.innerWidth * DPR > 1400 ? 'original' : 'w1280') + m.backdropPath : jfImage(item, 'Backdrop', { w: window.innerWidth }),
      backdropSmall: m.backdropPath ? TMDB + 'w300' + m.backdropPath : null,
      rating: m.voteAverage,
      directors: crewOf(m, JOBS.direction),
      writers: crewOf(m, JOBS.writing),
      basedOn: crewOf(m, JOBS.source),
      photography: crewOf(m, JOBS.photography),
      music: crewOf(m, JOBS.music),
      countries: unique((m.productionCountries || []).map((c) => intlName(c.iso_3166_1, 'region') || c.name)),
      language: capital(intlName(m.originalLanguage, 'language')),
      release: m.releaseDate,
      collection: m.collection && m.collection.name,
      cast: ((m.credits && m.credits.cast) || []).slice(0, 16).map((c) => ({ id: c.id, name: c.name, role: c.character, img: c.profilePath ? TMDB + 'w185' + c.profilePath : null })),
      trailer: pickTrailer(m.relatedVideos),
      source: 'seerr',
      tmdbId: m.id,
      mediaInfo: m.mediaInfo || null,
      item
    };
  }

  function modelFromJellyfin(item) {
    const people = item.People || [];
    return {
      title: item.Name,
      original: item.OriginalTitle && item.OriginalTitle !== item.Name ? item.OriginalTitle : '',
      year: item.ProductionYear,
      runtime: item.RunTimeTicks ? item.RunTimeTicks / 6e8 : 0,
      genres: item.Genres || [],
      tagline: (item.Taglines || [])[0],
      overview: item.Overview,
      poster: jfImage(item, 'Primary', { w: 320 }),
      backdrop: jfImage(item, 'Backdrop', { w: window.innerWidth }),
      rating: item.CommunityRating,
      directors: people.filter((p) => p.Type === 'Director').map((p) => ({ name: p.Name })),
      writers: people.filter((p) => p.Type === 'Writer').map((p) => ({ name: p.Name })),
      basedOn: [], photography: [], music: [],
      countries: unique((item.ProductionLocations || []).map((n) => countryName(countryCode(n)))),
      language: '',
      release: item.PremiereDate,
      cast: people.filter((p) => p.Type === 'Actor').slice(0, 16).map((p) => ({
        name: p.Name, role: p.Role,
        img: p.PrimaryImageTag ? `${SERVER}/Items/${p.Id}/Images/Primary?maxHeight=280&quality=85&tag=${p.PrimaryImageTag}` : null
      })),
      trailer: null,
      source: 'jellyfin',
      tmdbId: item.ProviderIds && item.ProviderIds.Tmdb,
      mediaInfo: null,
      item
    };
  }

  async function showMovie(token, tmdbId) {
    renderChrome('filme');
    setPage('Filme', el('div', { class: 'cf-film-art cf-skel-art' }), loading());
    const [lib, movie] = await Promise.allSettled([
      loadLibrary(),
      seerrCached(`/movie/${encodeURIComponent(tmdbId)}?language=${LANG}`, 20000, { memoryOnly: true })
    ]);
    if (token !== viewToken) return;

    if (movie.status === 'rejected') {
      const item = lib.status === 'fulfilled' ? lib.value.byTmdb.get(String(tmdbId)) : null;
      if (item) return renderFilm(token, modelFromJellyfin(item), seerrProblem(movie.reason));
      setPage('Filme', el('a', { class: 'cf-back', href: '#/', text: '← Início' }), seerrProblem(movie.reason) || notice('Filme não encontrado.', 'error'));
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
    renderFilm(token, modelFromSeerr(m, item));
  }

  async function showItem(token, id) {
    renderChrome('filme');
    setPage('Filme', el('div', { class: 'cf-film-art cf-skel-art' }), loading());
    try {
      await loadLibrary().catch(() => null);
      const item = await jf(`/Items/${encodeURIComponent(id)}?userId=${session.userId}`);
      if (token !== viewToken) return;
      const known = library && library.byId.get(normalizeId(item.Id));
      if (known) item.cfNumber = known.cfNumber;
      renderFilm(token, modelFromJellyfin(item));
    } catch (error) {
      if (token !== viewToken || error.status === 401) return;
      setPage('Filme', el('a', { class: 'cf-back', href: '#/colecao', text: '← Coleção' }), notice(error.message, 'error'));
    }
  }

  function credit(label, value) {
    if (!value || (Array.isArray(value) && !value.length)) return [];
    return [el('dt', { text: label }), el('dd', { text: Array.isArray(value) ? value.join(', ') : value })];
  }

  function creditPeople(label, people) {
    return people.length ? [el('dt', { text: label }), el('dd', null, personLinks(people, label))] : [];
  }

  function renderFilm(token, m, extra) {
    clearTimeout(refreshTimer);
    setLight(lightOf(m.item) || (m.backdropSmall ? { key: m.backdropSmall, url: m.backdropSmall } : null));
    document.title = m.title + ' · cusiflix';
    const item = m.item;
    const file = fileInfo(item);
    const facts = [m.year, minutesText(m.runtime), m.genres.slice(0, 3).join(', '), m.countries[0]].filter(Boolean).join(' · ');
    const actions = el('div', { class: 'cf-actions' });
    const status = el('div', { class: 'cf-status', 'aria-live': 'polite' });

    if (item) {
      actions.append(...playButtons(item).filter(Boolean));
      if (session.canDownload) {
        const download = el('a', {
          class: 'cf-btn secondary', download: '',
          href: `${SERVER}/Items/${item.Id}/Download?ApiKey=${encodeURIComponent(session.token)}`,
          text: file && file.size ? `↓ Baixar · ${sizeText(file.size)}` : '↓ Baixar'
        });
        actions.append(download);
        addSubtitleDownloads(token, item, download);
      }
    } else if (m.tmdbId) {
      fillRequestState(token, m, actions, status);
    }
    if (m.trailer) {
      actions.append(el('button', { class: 'cf-btn secondary', type: 'button', text: 'Trailer', onclick: () => openTrailer(m.trailer.key, m.title) }));
    }
    if (item || isWaiting(m.mediaInfo)) {
      canDelete().then((yes) => {
        if (!yes || token !== viewToken) return;
        actions.append(item
          ? el('button', { class: 'cf-delete', type: 'button', text: 'Excluir filme', onclick: () => confirmDelete(m, item) })
          : el('button', { class: 'cf-btn secondary', type: 'button', text: 'Cancelar pedido', onclick: () => confirmCancel(m) }));
      });
    }
    if (flash && !extra) { extra = notice(flash, 'ok'); flash = null; }

    const eyebrow = item
      ? [spine(item), 'Na coleção', (item.UserData && item.UserData.Played) ? 'Visto' : ''].filter(Boolean).join(' · ')
      : 'Catálogo';
    const rating = m.rating ? num(m.rating, 1) + ' / 10' : '';

    const credits = el('dl', { class: 'cf-credits' },
      creditPeople('Direção', m.directors),
      creditPeople('Roteiro', m.writers.slice(0, 4)),
      creditPeople('Obra original', m.basedOn.slice(0, 2)),
      creditPeople('Fotografia', m.photography.slice(0, 2)),
      creditPeople('Música', m.music.slice(0, 2)),
      creditPeople('Elenco', m.cast.slice(0, 6)),
      credit(m.countries.length > 1 ? 'Países' : 'País', m.countries),
      credit('Idioma original', m.language),
      credit('Lançamento', dateText(m.release)),
      credit('Duração', minutesText(m.runtime)),
      credit('Nota do público', rating),
      credit('Coleção', m.collection),
      item ? credit('Arquivo', file ? [file.resolution, file.format, sizeText(file.size)].filter(Boolean).join(' · ') : '') : [],
      item ? credit('Na coleção desde', dateText(item.DateCreated)) : []);

    const nodes = [
      el('div', { class: 'cf-film-art' + (m.backdrop ? '' : ' cf-no-art') }, picture(m.backdrop, '', null, true)),
      el('div', { class: 'cf-film-head' },
        el('div', { class: 'cf-film-poster' }, m.poster ? el('img', { src: m.poster, alt: 'Pôster de ' + m.title }) : el('span', { class: 'cf-poster-empty', text: m.title })),
        el('div', { class: 'cf-film-main' },
          el('p', { class: 'cf-eyebrow', text: eyebrow }),
          el('h1', { class: 'cf-film-title', text: m.title }),
          m.original ? el('p', { class: 'cf-original', text: m.original }) : null,
          m.directors.length ? el('p', { class: 'cf-byline' }, 'Direção de ', el('span', { class: 'cf-byline-name' }, personLinks(m.directors, 'Direção', ' e '))) : null,
          facts ? el('p', { class: 'cf-facts', text: facts }) : null,
          actions,
          status,
          extra || null)),
      el('section', { class: 'cf-sec' },
        el('header', { class: 'cf-sec-head' }, el('h2', { text: 'Sinopse' })),
        el('div', { class: 'cf-sec-body' },
          m.tagline ? el('p', { class: 'cf-tagline', text: m.tagline }) : null,
          el('p', { class: 'cf-overview' + (m.overview ? '' : ' cf-empty'), text: m.overview || 'Sem sinopse.' }))),
      credits.children.length ? el('section', { class: 'cf-sec' },
        el('header', { class: 'cf-sec-head' }, el('h2', { text: 'Ficha técnica' })),
        el('div', { class: 'cf-sec-body' }, credits)) : null,
      row({ title: 'Elenco', kind: 'person', items: m.cast.map(personCard) })
    ];
    if (m.tmdbId && seerrState !== 'off') {
      nodes.push(row({
        title: 'Você também pode gostar', aside: 'Recomendações',
        load: async () => {
          let data = await seerrCached(`/movie/${m.tmdbId}/recommendations?page=1&language=${LANG}`);
          let movies = onlyMovies(data.results);
          if (!movies.length) {
            data = await seerrCached(`/movie/${m.tmdbId}/similar?page=1&language=${LANG}`);
            movies = onlyMovies(data.results);
          }
          return movies.slice(0, 20).map((r) => catalogPoster(r));
        }
      }));
    }
    main.replaceChildren(el('article', { class: 'cf-film' }, nodes.filter(Boolean)));
  }

  /* ---------- página da pessoa ---------- */
  const KNOWN_FOR = {
    Directing: 'Direção', Writing: 'Roteiro', Acting: 'Elenco', Camera: 'Fotografia',
    Sound: 'Música', Editing: 'Montagem', Production: 'Produção'
  };
  const ROLES = ['Direção', 'Roteiro', 'Obra original', 'Fotografia', 'Música', 'Montagem', 'Produção', 'Elenco', 'Aparições', 'Outras funções'];

  function roleOf(c) {
    // "Self" é quem aparece como si mesmo: documentários, entrevistas, arquivo.
    if (!c.job) return /^(self|himself|herself|themsel|el[ae] mesm)/i.test(c.character || '') ? 'Aparições' : 'Elenco';
    if (JOBS.direction.includes(c.job)) return 'Direção';
    if (JOBS.source.includes(c.job)) return 'Obra original';
    if (c.department === 'Writing') return 'Roteiro';
    if (JOBS.photography.includes(c.job)) return 'Fotografia';
    if (JOBS.music.includes(c.job)) return 'Música';
    if (c.job === 'Editor') return 'Montagem';
    if (/producer/i.test(c.job)) return 'Produção';
    return 'Outras funções';
  }

  // Cada filme uma vez só, com as funções da pessoa nele. Do mais novo para o mais antigo.
  function filmography(credits) {
    const films = new Map();
    for (const c of onlyMovies((credits.crew || []).concat(credits.cast || []))) {
      if (!films.has(c.id)) films.set(c.id, { film: c, roles: new Set(), character: '' });
      const entry = films.get(c.id);
      entry.roles.add(roleOf(c));
      if (!c.job && c.character) entry.character = c.character;
    }
    return [...films.values()].sort((a, b) => String(b.film.releaseDate || '').localeCompare(String(a.film.releaseDate || '')));
  }

  async function showPerson(token, id, query) {
    renderChrome('pessoa');
    setPage('Pessoa', loading());
    const path = `/person/${encodeURIComponent(id)}`;
    let person;
    let credits;
    try {
      [person, credits] = await Promise.all([
        seerrCached(`${path}?language=${LANG}`, 864e5, { memoryOnly: true }),
        seerrCached(`${path}/combined_credits?language=${LANG}`, 300000, { memoryOnly: true }),
        loadLibrary().catch(() => null)
      ]);
    } catch (error) {
      if (token !== viewToken) return;
      setPage('Pessoa', el('a', { class: 'cf-back', href: '#/', text: '← Início' }), error.status === 403
        ? notice('Para ver a filmografia, rode no notebook a versão nova do instalar.sh.', 'error')
        : seerrProblem(error));
      return;
    }
    if (token !== viewToken) return;

    const all = filmography(credits);
    const roles = ROLES.filter((r) => all.some((e) => e.roles.has(r)));
    const count = (r) => all.filter((e) => e.roles.has(r)).length;
    const wanted = [query.get('funcao'), KNOWN_FOR[person.knownForDepartment]].find((r) => roles.includes(r) || (r === 'tudo' && all.length));
    let role = wanted || roles.slice().sort((a, b) => count(b) - count(a))[0] || 'tudo';

    const films = el('div');
    const chips = el('div', { class: 'cf-chips', role: 'group', 'aria-label': 'Função' });
    const draw = () => {
      const shown = all.filter((e) => role === 'tudo' || e.roles.has(role));
      for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip.dataset.role === role));
      films.replaceChildren(shown.length
        ? grid(shown.map((e) => catalogPoster(e.film, {
          note: role === 'tudo' ? ROLES.filter((r) => e.roles.has(r)).join(', ') : role === 'Elenco' ? e.character : ''
        })))
        : el('p', { class: 'cf-empty', text: 'Nenhum filme no catálogo.' }));
    };
    if (roles.length > 1) {
      chips.append(...['tudo', ...roles].map((r) => el('button', {
        type: 'button', class: 'cf-chip', 'data-role': r,
        text: r === 'tudo' ? `Tudo · ${all.length}` : `${r} · ${count(r)}`,
        onclick: () => {
          role = r;
          history.replaceState(null, '', personHref({ id }, r)); // voltar de um filme cai na mesma função
          draw();
        }
      })));
    }

    const mine = all.filter((e) => (statusOf(e.film.mediaInfo, libraryItemFor(e.film.id)) || {}).kind === 'ok').length;
    const life = [
      person.birthday || person.placeOfBirth ? 'Nascimento: ' + [dateText(person.birthday), person.placeOfBirth].filter(Boolean).join(', ') : '',
      person.deathday ? 'Morte: ' + dateText(person.deathday) : ''
    ].filter(Boolean);
    const bio = person.biography ? el('p', { class: 'cf-bio', text: person.biography }) : null;
    const more = bio ? el('button', {
      type: 'button', class: 'cf-bio-more', text: 'Ler mais', hidden: true,
      onclick: () => { bio.classList.add('open'); more.remove(); }
    }) : null;
    setPage(person.name,
      el('header', { class: 'cf-person-head' },
        person.profilePath ? el('div', { class: 'cf-person-photo' }, el('img', { src: TMDB + 'w342' + person.profilePath, alt: 'Foto de ' + person.name })) : null,
        el('div', null,
          el('h1', { text: person.name }),
          el('p', { class: 'cf-facts', text: `${num(all.length)} ${all.length === 1 ? 'filme' : 'filmes'}${mine ? ` · ${num(mine)} na coleção` : ''}` }),
          life.map((text) => el('p', { class: 'cf-facts', text })),
          bio, more)),
      chips.children.length ? el('div', { class: 'cf-toolbar' }, chips) : null,
      films);
    draw();
    if (bio) more.hidden = bio.scrollHeight <= bio.clientHeight + 2;
  }

  // Pedido que ainda não virou arquivo: dá para acompanhar e cancelar.
  const isWaiting = (info) => !!info && (info.status === STATUS.PROCESSING || info.status === STATUS.PENDING);

  function fillRequestState(token, m, actions, status) {
    const info = m.mediaInfo;
    const code = info && info.status;
    if (isWaiting(info)) {
      const dl = (info.downloadStatus || [])[0];
      if (dl && dl.size) {
        const done = Math.max(0, Math.min(1, (dl.size - dl.sizeLeft) / dl.size));
        const eta = dl.estimatedCompletionTime ? new Date(dl.estimatedCompletionTime) : null;
        status.append(
          el('span', { class: 'cf-badge wait', text: `Baixando · ${Math.round(done * 100)}% de ${sizeText(dl.size)}` }),
          el('div', { class: 'cf-bar' }, el('span', { style: `width:${(done * 100).toFixed(1)}%` })),
          eta && !isNaN(eta) ? el('p', { class: 'cf-hint', text: 'Previsão: ' + eta.toLocaleString(LANG, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }) : '');
      } else {
        status.append(el('span', { class: 'cf-badge wait', text: code === STATUS.PENDING ? 'Pedido, esperando aprovação' : 'Pedido · procurando o arquivo' }),
          el('p', { class: 'cf-hint', text: 'Quando terminar de baixar, os botões de assistir e baixar aparecem aqui.' }));
      }
      // Volta a olhar sozinho enquanto a página estiver aberta.
      refreshTimer = setTimeout(() => { if (token === viewToken) route(); }, 20000);
      return;
    }
    if (code === STATUS.AVAILABLE || code === STATUS.PARTIAL) {
      status.append(el('span', { class: 'cf-badge ok', text: 'Na coleção' }),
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
          cache.clear();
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

  /* ---------- excluir filme ----------
     1. Seerr pede ao Radarr para tirar o filme e apagar os arquivos (assim ele não baixa de novo);
     2. o Jellyfin tira o filme da biblioteca e apaga o que sobrou;
     3. o Seerr esquece o filme, que volta a poder ser pedido.
     Cada passo aceita "já não existe", então dá para tentar de novo se algo falhar no meio. */
  function deletionAllowed(policy) {
    return !!(policy && policy.IsAdministrator &&
      (policy.EnableContentDeletion || (policy.EnableContentDeletionFromFolders || []).length));
  }

  let deleteCheck = null;
  function canDelete() {
    if (!session) return Promise.resolve(false);
    if (typeof session.canDelete === 'boolean') return Promise.resolve(session.canDelete);
    // Login feito antes desta versão: pergunta uma vez ao Jellyfin.
    if (!deleteCheck) {
      deleteCheck = jf('/Users/Me').then((me) => {
        let remember = false;
        try { remember = !!localStorage.getItem(SESSION_KEY); } catch (e) { /* */ }
        saveSession(Object.assign({}, session, { canDelete: deletionAllowed(me && me.Policy) }), remember);
        return session.canDelete;
      }).catch(() => false).finally(() => { deleteCheck = null; });
    }
    return deleteCheck;
  }

  const gone = (error) => { if (error.status !== 404) throw error; };

  async function seerrDelete(path) {
    try {
      await request(SEERR, path, { method: 'DELETE', noLogout: true });
    } catch (error) {
      if (error.status === 403) {
        throw new ApiError(403, 'O notebook recusou a exclusão. Rode de novo o instalar.sh no notebook (a exclusão precisa da versão nova dele) e tente outra vez.');
      }
      if (error.status === 0 || error.status === 502 || error.status === 503) {
        // Se o Seerr responde a leituras mas a exclusão nem chega, o notebook ainda está com o Caddy antigo.
        const alive = await request(SEERR, '/search?query=a&page=1&language=pt-BR', { noLogout: true }).then(() => true, () => false);
        if (alive) throw new ApiError('caddy', 'O notebook ainda não aceita exclusões. Rode no notebook o comando que atualiza o Caddy (a configuração do Caddyfile) e tente de novo.');
        throw new ApiError(error.status, 'O catálogo (Seerr) não respondeu. Sem ele, o Radarr baixaria o filme de novo; tente daqui a pouco.');
      }
      throw error;
    }
  }

  async function deleteFilm(m, item) {
    if (m.tmdbId && m.source !== 'seerr') {
      throw new ApiError('seerr', 'O catálogo (Seerr) não respondeu. Sem ele, o Radarr baixaria o filme de novo; tente daqui a pouco.');
    }
    const mediaId = m.mediaInfo && m.mediaInfo.id;
    if (mediaId) await seerrDelete(`/media/${mediaId}/file`).catch(gone);
    try {
      await jf(`/Items/${encodeURIComponent(item.Id)}`, { method: 'DELETE', noLogout: true });
    } catch (error) {
      if (error.status === 401) {
        await jf('/Users/Me'); // se a sessão expirou, isso leva ao login
        throw new ApiError(401, 'Sua conta do Jellyfin não tem permissão para apagar filmes.');
      }
      if (error.status === 500) {
        throw new ApiError(500, 'O Jellyfin não conseguiu apagar a pasta do filme no notebook (falta permissão na pasta). Arrume as permissões no notebook e tente de novo.');
      }
      gone(error);
    }
    if (mediaId) await seerrDelete(`/media/${mediaId}`).catch(gone);
  }

  function forgetFilm(item) {
    storageTime = 0;
    if (library) {
      const items = library.items.filter((i) => normalizeId(i.Id) !== normalizeId(item.Id));
      buildLibrary(items, library.fetched);
      try { localStorage.setItem(libraryKey(), JSON.stringify({ time: library.fetched, items })); } catch (e) { /* */ }
    }
    forgetCatalog();
  }

  // As listas do catálogo marcam o que está na coleção ou baixando: busca de novo.
  function forgetCatalog() {
    cache.clear();
    try { Object.keys(localStorage).filter((k) => k.startsWith(STORE)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ }
  }

  // Pergunta antes de agir. Enquanto run() trabalha, a caixa não fecha; se falhar, mostra o erro e deixa tentar de novo.
  function askDialog({ title, text, back, action, working, failed, run, done }) {
    const status = el('p', { class: 'cf-dialog-status', 'aria-live': 'polite' });
    const cancel = el('button', { type: 'button', class: 'cf-btn secondary', text: back });
    const confirm = el('button', { type: 'button', class: 'cf-btn cf-btn-danger', text: action });
    const dialog = el('dialog', { class: 'cf-dialog', 'aria-labelledby': 'cf-dialog-title', 'aria-describedby': 'cf-dialog-text' },
      el('h2', { id: 'cf-dialog-title', text: title }),
      el('p', { id: 'cf-dialog-text', text }),
      status,
      el('div', { class: 'cf-dialog-actions' }, cancel, confirm));
    let busy = false;
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog && !busy) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove());
    confirm.addEventListener('click', async () => {
      busy = true;
      cancel.disabled = confirm.disabled = true;
      status.className = 'cf-dialog-status';
      status.textContent = working;
      try {
        await run((message) => { status.textContent = message; });
        busy = false;
        dialog.close();
        done();
      } catch (error) {
        busy = false;
        if (!session) { dialog.close(); return; } // sessão expirou: já foi para o login
        status.className = 'cf-dialog-status error';
        status.textContent = error.message || failed;
        cancel.disabled = confirm.disabled = false;
        cancel.textContent = 'Fechar';
        confirm.textContent = 'Tentar de novo';
      }
    });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  }

  function confirmDelete(m, item) {
    const file = fileInfo(item);
    const what = file && file.size ? `O arquivo (${sizeText(file.size)}) é apagado do notebook` : 'O arquivo é apagado do notebook';
    askDialog({
      title: `Excluir “${m.title}”?`,
      text: `${what} e o filme sai do cusiflix e do Jellyfin. Não dá para desfazer.`,
      back: 'Cancelar',
      action: 'Excluir filme',
      working: 'Excluindo…',
      failed: 'Não consegui excluir o filme.',
      run: () => deleteFilm(m, item),
      done: () => {
        forgetFilm(item);
        flash = `“${m.title}” foi excluído do notebook e do cusiflix.`;
        if (location.hash === '#/colecao') route(); else location.hash = '#/colecao';
      }
    });
  }

  /* ---------- cancelar pedido ----------
     1. o Radarr tira o torrent do qBittorrent e apaga o que já baixou
        (se só o filme saísse do Radarr, o torrent continuaria baixando);
     2. o Seerr tira o filme do Radarr, que para de procurar;
     3. o Seerr esquece o pedido, e o filme volta a poder ser pedido. */

  // Logo depois do pedido, o Radarr ainda está procurando: o torrent pode entrar a qualquer momento.
  const GRAB_TIME = 75e3;

  async function radarr(path, options) {
    try {
      return await request(RADARR, path, Object.assign({}, options, { noLogout: true }));
    } catch (error) {
      if (error.status === 401) {
        await jf('/Users/Me'); // se a sessão expirou, isso leva ao login
        throw new ApiError(401, 'O Radarr recusou a chave guardada no notebook. Rode de novo o instalar.sh no notebook e tente outra vez.');
      }
      if (error.status === 502 || error.status === 503) {
        throw new ApiError(error.status, 'O Radarr não respondeu. Confira se ele está ligado no notebook e tente de novo.');
      }
      throw error;
    }
  }

  // Tudo o que o Radarr mandou baixar e ainda não entrou na coleção.
  async function radarrQueue() {
    let queue = null;
    try {
      queue = await radarr('/queue/details?includeMovie=true');
    } catch (error) {
      if (![0, 403, 404].includes(error.status)) throw error;
      await jf('/Users/Me'); // se o notebook inteiro está fora do ar, o erro é esse
    }
    if (!Array.isArray(queue)) {
      throw new ApiError('caddy', 'O cusiflix ainda não tem acesso aos downloads do notebook. Rode nele a versão nova do instalar.sh e tente de novo.');
    }
    return queue;
  }

  const radarrDownloads = async (tmdbId) => (await radarrQueue()).filter((q) => q.movie && q.movie.tmdbId === Number(tmdbId));

  async function cancelRequest(m, say) {
    const info = (await seerr(`/movie/${encodeURIComponent(m.tmdbId)}?language=${LANG}`)).mediaInfo;
    if (info && (info.status === STATUS.AVAILABLE || info.status === STATUS.PARTIAL)) {
      throw new ApiError('pronto', 'O filme acabou de baixar, então não há mais o que cancelar. Se não quiser ficar com ele, use “Excluir filme”.');
    }
    if (!isWaiting(info)) return; // já foi cancelado em outro lugar
    if (info.status === STATUS.PROCESSING) {
      let downloads = await radarrDownloads(m.tmdbId);
      const asked = Math.max(0, ...(info.requests || []).map((r) => Date.parse(r.updatedAt || r.createdAt) || 0));
      const until = Math.min(asked, Date.now()) + GRAB_TIME;
      while (!downloads.length && Date.now() < until) {
        say('O Radarr ainda está procurando este filme. Esperando para cancelar sem deixar nada baixando (até 1 minuto)…');
        await new Promise((resolve) => setTimeout(resolve, 4000));
        downloads = await radarrDownloads(m.tmdbId);
      }
      say('Cancelando…');
      for (const d of downloads) {
        await radarr(`/queue/${d.id}?removeFromClient=true&blocklist=false&skipRedownload=true`, { method: 'DELETE' }).catch(gone);
      }
      await seerrDelete(`/media/${info.id}/file`).catch(gone);
    }
    await seerrDelete(`/media/${info.id}`).catch(gone);
  }

  function confirmCancel(m) {
    askDialog({
      title: `Cancelar o pedido de “${m.title}”?`,
      text: 'O download para, e o que já baixou é apagado. Dá para pedir de novo depois.',
      back: 'Voltar',
      action: 'Cancelar pedido',
      working: 'Cancelando…',
      failed: 'Não consegui cancelar o pedido.',
      run: (say) => cancelRequest(m, say),
      done: () => {
        forgetCatalog();
        flash = 'Pedido cancelado.';
        route();
      }
    });
  }

  // O que a exclusão precisa saber de cada filme da coleção (o Seerr diz se o Radarr cuida dele).
  async function bulkModel(item) {
    const tmdb = item.ProviderIds && item.ProviderIds.Tmdb;
    if (!tmdb) return { title: item.Name, tmdbId: null, source: 'jellyfin' };
    const m = await seerr(`/movie/${encodeURIComponent(tmdb)}?language=${LANG}`);
    return { title: m.title, tmdbId: m.id, source: 'seerr', mediaInfo: m.mediaInfo || null };
  }

  function confirmBulkDelete(items) {
    let pending = items.slice();
    const films = (n) => `${num(n)} ${n === 1 ? 'filme' : 'filmes'}`;
    const total = pending.reduce((sum, i) => sum + ((fileInfo(i) || {}).size || 0), 0);
    const names = pending.slice(0, 8).map((i) => i.Name).join(', ') + (pending.length > 8 ? ` e mais ${pending.length - 8}` : '') + '.';
    const status = el('p', { class: 'cf-dialog-status', 'aria-live': 'polite' });
    const cancel = el('button', { type: 'button', class: 'cf-btn secondary', text: 'Cancelar' });
    const confirm = el('button', { type: 'button', class: 'cf-btn cf-btn-danger', text: `Excluir ${films(pending.length)}` });
    const dialog = el('dialog', { class: 'cf-dialog', 'aria-labelledby': 'cf-dialog-title', 'aria-describedby': 'cf-dialog-text' },
      el('h2', { id: 'cf-dialog-title', text: `Excluir ${films(pending.length)} ${pending.length === 1 ? 'visto' : 'vistos'}?` }),
      el('p', { id: 'cf-dialog-text', text: `${total ? sizeText(total) + ' de arquivos são apagados' : 'Os arquivos são apagados'} do notebook, e os filmes saem do cusiflix e do Jellyfin. Não dá para desfazer.` }),
      el('p', { class: 'cf-dialog-names', text: names }),
      status,
      el('div', { class: 'cf-dialog-actions' }, cancel, confirm));
    let busy = false;
    let stop = false;
    let done = 0;
    cancel.addEventListener('click', () => {
      if (!busy) return dialog.close();
      stop = true;
      cancel.disabled = true;
      cancel.textContent = 'Parando…';
    });
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog && !busy) dialog.close(); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (done) {
        flash = `${films(done)} ${done === 1 ? 'foi excluído' : 'foram excluídos'} do notebook e do cusiflix.`;
        route();
      }
    });
    confirm.addEventListener('click', async () => {
      busy = true;
      stop = false;
      confirm.disabled = true;
      cancel.disabled = false;
      cancel.textContent = 'Parar';
      status.className = 'cf-dialog-status';
      const failed = [];
      const queue = pending;
      let index = 0;
      for (; index < queue.length && !stop; index++) {
        const item = queue[index];
        status.textContent = `Excluindo ${index + 1} de ${queue.length}: ${item.Name}…`;
        try {
          await deleteFilm(await bulkModel(item), item);
          forgetFilm(item);
          done++;
        } catch (error) {
          if (!session) { busy = false; dialog.close(); return; } // sessão expirou: já foi para o login
          failed.push({ item, error });
          // Esses erros se repetiriam em todos: para logo.
          if (['caddy', 'key', 'seerr', 0, 401, 403, 502, 503].includes(error.status)) { index++; break; }
        }
      }
      busy = false;
      pending = failed.map((f) => f.item).concat(queue.slice(index));
      if (!pending.length) { dialog.close(); return; }
      status.className = 'cf-dialog-status' + (failed.length ? ' error' : '');
      const first = failed[0];
      status.textContent = [
        done ? `${films(done)} ${done === 1 ? 'excluído' : 'excluídos'}.` : '',
        first ? `Não deu certo com ${films(failed.length)}${failed.length === 1 ? '' : `, como “${first.item.Name}”`}: ${first.error.message || 'erro desconhecido'}` : `Parei. Faltam ${films(pending.length)}.`
      ].filter(Boolean).join(' ');
      cancel.disabled = false;
      cancel.textContent = 'Fechar';
      confirm.disabled = false;
      confirm.textContent = pending.length === 1 ? 'Tentar de novo' : `Tentar os ${num(pending.length)} que faltam`;
    });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  }

  /* ---------- baixando ---------- */
  function downloadState(q) {
    const is = (value, ...names) => names.includes(String(value || '').toLowerCase());
    const reason = q.errorMessage || ((q.statusMessages || []).flatMap((s) => s.messages || [])[0]) || '';
    if (is(q.trackedDownloadState, 'importblocked', 'importpending', 'importing') || is(q.status, 'completed')) {
      const stuck = is(q.trackedDownloadState, 'importblocked') || is(q.trackedDownloadStatus, 'warning', 'error');
      return stuck ? { text: 'Baixado, mas o Radarr não conseguiu guardar', detail: reason, bad: true } : { text: 'Baixado · entrando na coleção' };
    }
    if (is(q.status, 'failed') || is(q.trackedDownloadState, 'failed', 'failedpending')) return { text: 'Falhou', detail: reason, bad: true };
    if (is(q.status, 'downloadclientunavailable')) return { text: 'O qBittorrent não respondeu', bad: true };
    if (is(q.status, 'warning')) {
      return /stalled|sem conex/i.test(reason)
        ? { text: 'Parado', detail: 'Ninguém está enviando o arquivo agora. Continua sozinho quando alguém aparecer.', bad: true }
        : { text: 'Com problema', detail: reason, bad: true };
    }
    if (is(q.status, 'paused')) return { text: 'Pausado' };
    if (is(q.status, 'queued')) return { text: /metad/i.test(reason) ? 'Começando' : 'Na fila' };
    if (is(q.status, 'delay', 'fallback')) return { text: 'Esperando para começar' };
    return { text: 'Baixando', eta: true };
  }

  // O nome em português e o pôster vêm do catálogo.
  const filmDetails = (id) => seerrCached(`/movie/${id}?language=${LANG}`, 864e5, { memoryOnly: true });

  function filmRow(id, film, other, ...body) {
    const title = (film && film.title) || other.title;
    const when = year(film && film.releaseDate) || other.year || '';
    return el('li', null, el(id ? 'a' : 'div', { class: 'cf-down', href: id ? '#/filme/' + id : null },
      el('span', { class: 'cf-poster' }, film && film.posterPath ? picture(TMDB + 'w185' + film.posterPath, '') : null),
      el('div', { class: 'cf-down-main' },
        el('p', { class: 'cf-down-title' }, title, when ? el('span', { text: ' ' + when }) : null),
        ...body)));
  }

  function downloadRow(q, film) {
    const badge = el('span', { class: 'cf-badge' });
    const fill = el('span');
    const bar = el('div', { class: 'cf-bar', role: 'progressbar', 'aria-label': 'Progresso do download', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
    const hint = el('p', { class: 'cf-hint' });
    const node = filmRow(q.movie && q.movie.tmdbId, film, q.movie || q, badge, bar, hint);
    return {
      node,
      update(now) {
        const left = Number(now.sizeleft ?? now.sizeLeft) || 0;
        const done = now.size ? Math.max(0, Math.min(1, (now.size - left) / now.size)) : 0;
        const pct = Math.floor(done * 100);
        const state = downloadState(now);
        const eta = state.eta && now.estimatedCompletionTime ? new Date(now.estimatedCompletionTime) : null;
        badge.className = 'cf-badge ' + (state.bad ? 'bad' : 'wait');
        badge.textContent = state.text + (now.size && pct < 100 ? ` · ${pct}% de ${sizeText(now.size)}` : '');
        fill.style.width = pct + '%';
        bar.setAttribute('aria-valuenow', String(pct));
        hint.textContent = state.detail ||
          (eta && !isNaN(eta) ? 'Previsão: ' + eta.toLocaleString(LANG, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '');
      }
    };
  }

  /* Pedidos do Seerr que ainda não viraram download nem arquivo. */
  const REQUEST = { PENDING: 1, FAILED: 4 };

  async function openRequests() {
    const ask = (filter) => seerr(`/request?filter=${filter}&sort=added&take=100&skip=0`).then((data) => data.results || []);
    const [waiting, failed] = await Promise.all([ask('unavailable'), ask('failed')]);
    const byFilm = new Map();
    for (const r of waiting.concat(failed)) {
      const media = r.media || {};
      if (r.type !== 'movie' || !media.tmdbId || byFilm.has(media.tmdbId)) continue;
      if (media.status === STATUS.AVAILABLE || media.status === STATUS.PARTIAL) continue;
      byFilm.set(media.tmdbId, r);
    }
    return [...byFilm.values()];
  }

  function requestRow(r, film) {
    const release = film.releaseDate && new Date(film.releaseDate + 'T00:00') > new Date() ? film.releaseDate : '';
    const failed = r.status === REQUEST.FAILED;
    const text = failed ? 'O Seerr não conseguiu mandar para o Radarr'
      : r.status === REQUEST.PENDING ? 'Esperando aprovação'
      : release ? 'Ainda não estreou' : 'Procurando o arquivo';
    return filmRow(r.media.tmdbId, film, {},
      el('span', { class: 'cf-badge ' + (failed ? 'bad' : 'wait'), text }),
      el('p', { class: 'cf-hint', text: [release ? 'Estreia: ' + dateText(release) : '', 'Pedido em ' + dateText(r.createdAt)].filter(Boolean).join(' · ') }));
  }

  // Só mexe no que mudou de lugar, para não tirar o foco de quem está navegando.
  function syncList(list, nodes) {
    for (const old of [...list.children]) if (!nodes.includes(old)) old.remove();
    nodes.forEach((n, i) => { if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null); });
    list.hidden = !nodes.length;
  }

  async function showDownloads(token) {
    renderChrome('baixando');
    setPage('Baixando', pageHead('Baixando'), loading());
    const rows = new Map(); // id na fila → linha
    const head = pageHead('Baixando', ' ');
    const aside = head.querySelector('.section-aside');
    const list = el('ul', { class: 'cf-downs' });
    const empty = el('p', { class: 'cf-empty', text: 'Nenhum filme baixando agora.' });
    let shown = false;
    let downloading = new Set(); // filmes que já estão na fila

    const askedAside = el('span', { class: 'section-aside' });
    const askedList = el('ul', { class: 'cf-downs', hidden: true });
    const askedNote = el('p', { class: 'cf-empty', text: 'Carregando…' });
    const askedBox = el('section', { class: 'cf-asked' },
      el('header', { class: 'cf-row-head' }, el('h2', { text: 'Solicitados' }), askedAside), askedNote, askedList);
    const askedRows = new Map(); // filme + situação → linha
    let asked = null;
    let askedTime = 0;

    const draw = async (queue) => {
      // Sem o catálogo, fica o nome que o Radarr usa.
      await Promise.all(queue.filter((q) => !rows.has(q.id)).map(async (q) => {
        const id = q.movie && q.movie.tmdbId;
        const film = id ? await filmDetails(id).catch(() => null) : null;
        rows.set(q.id, downloadRow(q, film));
      }));
      if (token !== viewToken) return;
      const time = (q) => Date.parse(q.estimatedCompletionTime) || Infinity;
      const sorted = queue.slice().sort((a, b) => (time(a) === time(b) ? 0 : time(a) - time(b)));
      sorted.forEach((q) => rows.get(q.id).update(q));
      syncList(list, sorted.map((q) => rows.get(q.id).node));
      downloading = new Set(queue.map((q) => q.movie && q.movie.tmdbId));
      const left = queue.reduce((sum, q) => sum + (Number(q.sizeleft ?? q.sizeLeft) || 0), 0);
      aside.textContent = queue.length
        ? `${num(queue.length)} ${queue.length === 1 ? 'filme' : 'filmes'}${left ? ` · faltam ${sizeText(left)}` : ''}` : '';
      empty.hidden = !!queue.length;
      if (!shown) { shown = true; setPage('Baixando', head, list, empty, askedBox); }
    };

    const drawAsked = async () => {
      if (!asked) return;
      const key = (r) => r.media.tmdbId + ':' + r.status;
      const films = asked.filter((r) => !downloading.has(r.media.tmdbId) && !libraryItemFor(r.media.tmdbId, r.media.jellyfinMediaId));
      const paint = () => syncList(askedList, films.filter((r) => askedRows.has(key(r))).map((r) => askedRows.get(key(r))));
      askedAside.textContent = films.length ? `${num(films.length)} ${films.length === 1 ? 'filme que ainda não baixou' : 'filmes que ainda não baixaram'}` : '';
      askedNote.hidden = !!films.length;
      askedNote.textContent = 'Nenhum pedido esperando.';
      paint();
      const missing = films.filter((r) => !askedRows.has(key(r)));
      // Aos poucos, para não pesar no notebook.
      for (let i = 0; i < missing.length; i += 6) {
        await Promise.all(missing.slice(i, i + 6).map((r) => filmDetails(r.media.tmdbId)
          .then((film) => askedRows.set(key(r), requestRow(r, film))).catch(() => null)));
        if (token !== viewToken) return;
        paint();
      }
    };

    const updateAsked = async () => {
      if (Date.now() - askedTime > 55e3) {
        askedTime = Date.now();
        try {
          await loadLibrary().catch(() => null);
          asked = await openRequests();
        } catch (error) {
          if (token !== viewToken || !session || asked) return;
          askedNote.textContent = error.status === 403
            ? 'Para ver os pedidos aqui, rode no notebook a versão nova do instalar.sh.'
            : 'O Seerr não respondeu. Tentando de novo em instantes.';
          return;
        }
      }
      if (token === viewToken) await drawAsked();
    };

    const tick = async () => {
      try {
        if (!shown || !document.hidden) {
          await draw(await radarrQueue());
          if (token === viewToken) await updateAsked();
        }
      } catch (error) {
        if (token !== viewToken || !session) return;
        if (!shown) { setPage('Baixando', pageHead('Baixando'), notice(error.message, 'error')); return; }
        // Falha passageira: fica o que já estava na tela e tenta de novo.
      }
      if (token === viewToken) refreshTimer = setTimeout(tick, 15000);
    };
    tick();
  }

  /* ---------- trailer ---------- */
  const modal = document.querySelector('.cf-modal');
  const modalFrame = modal.querySelector('.cf-modal-frame');
  const modalTitle = modal.querySelector('.cf-modal-title');
  let modalReturn = null;

  function openTrailer(key, title) {
    modalReturn = document.activeElement;
    modalTitle.textContent = 'Trailer · ' + title;
    modalFrame.replaceChildren(el('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&modestbranding=1`,
      title: 'Trailer de ' + title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin'
    }));
    modal.hidden = false;
    document.body.classList.add('cf-playing');
    modal.querySelector('.cf-modal-close').focus();
  }

  function closeTrailer() {
    if (modal.hidden) return;
    modalFrame.replaceChildren();
    modal.hidden = true;
    document.body.classList.remove('cf-playing');
    if (modalReturn && modalReturn.focus) modalReturn.focus();
  }
  modal.querySelector('.cf-modal-close').addEventListener('click', closeTrailer);
  modal.addEventListener('click', (event) => { if (event.target === modal) closeTrailer(); });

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
    // Pedaços de 3 s (o padrão é 6): o primeiro fica pronto mais cedo e o vídeo começa antes.
    Object.assign(transcode, { Protocol: 'hls', Context: 'Streaming', MaxAudioChannels: '2', MinSegments: 1, SegmentLength: 3, BreakOnNonKeyFrames: true });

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
    playerNotice(quality.height ? `Preparando o vídeo em ${quality.label}… o notebook converte na hora, pode demorar um pouco.` : 'Preparando o vídeo… o notebook leva alguns segundos para começar a enviar.');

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
    if (!silent) {
      player.hidden = true;
      document.body.classList.remove('cf-playing');
      playerNotice('');
      if (library) library.fetched = 0; // posição e "visto" mudaram: confere de novo
      route({ keepScroll: true });
    }
  }

  player.querySelector('.cf-player-close').addEventListener('click', () => stop(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!modal.hidden) closeTrailer();
      else if (!player.hidden && !document.fullscreenElement) stop(false);
    } else if (event.key === '/' && session && player.hidden && modal.hidden && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '')) {
      event.preventDefault();
      location.hash = '#/busca';
    }
  });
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
  /* ---------- espaço em disco (rodapé, só para administradores) ---------- */
  const storageBox = document.querySelector('.cf-storage');
  let storageTime = 0;

  async function showStorage() {
    if (!storageBox) return;
    if (!session) { storageBox.hidden = true; storageTime = 0; return; }
    if (Date.now() - storageTime < 5 * 60e3) return;
    storageTime = Date.now();
    let info;
    try { info = await jf('/System/Info/Storage', { noLogout: true }); } catch (e) { storageBox.hidden = true; return; }
    const disks = new Map();
    for (const lib of (info && info.Libraries) || []) {
      for (const f of lib.Folders || []) {
        const total = (f.UsedSpace || 0) + (f.FreeSpace || 0);
        if (!total) continue;
        const name = /^\/hd(\/|$)/.test(f.Path || '') ? 'HD externo' : 'Notebook';
        // Cada pasta de biblioteca vem com um DeviceId diferente; o mesmo disco tem o mesmo tamanho total.
        const key = name + ':' + Math.round(total / 1e9);
        if (!disks.has(key)) disks.set(key, { name, used: f.UsedSpace || 0, free: f.FreeSpace || 0, total });
      }
    }
    const list = [...disks.values()].sort((a, b) => (b.name === 'Notebook') - (a.name === 'Notebook'));
    storageBox.replaceChildren(...list.map((d) => {
      const pct = Math.round((d.used / d.total) * 100);
      const fill = el('span');
      fill.style.width = pct + '%';
      return el('span', { class: 'cf-disk' + (pct >= 90 ? ' full' : ''), title: `${sizeText(d.free)} livres de ${sizeText(d.total)}` },
        d.name, el('span', { class: 'cf-disk-bar', 'aria-hidden': 'true' }, fill), `${pct}%`);
    }));
    storageBox.hidden = !list.length;
  }

  function route(opts) {
    clearTimeout(refreshTimer);
    showStorage();
    closeTrailer();
    const token = ++viewToken;
    if (!player.hidden && playback === null) { player.hidden = true; document.body.classList.remove('cf-playing'); }
    if (!session) { showLogin(); return; }
    const [path, search] = location.hash.replace(/^#\/?/, '').split('?');
    const parts = path.split('/');
    const page = parts[0];
    const arg = parts.slice(1).join('/');
    const query = new URLSearchParams(search || '');
    const y = window.scrollY;
    if (!(opts && opts.keepScroll)) window.scrollTo(0, 0);
    if (page === 'colecao') showCollection(token, arg, query);
    else if (page === 'catalogo' && parts[1] === 'lista') showList(token, 'lista', parts[2]);
    else if (page === 'catalogo' && parts[1] === 'genero') showList(token, 'genero', parts[2]);
    else if (page === 'catalogo') showCatalog(token);
    else if (page === 'baixando') showDownloads(token);
    else if (page === 'busca') showSearch(token, arg ? decodeURIComponent(arg) : '');
    else if (page === 'filme' && arg) showMovie(token, arg);
    else if (page === 'pessoa' && arg) showPerson(token, arg, query);
    else if (page === 'item' && arg) showItem(token, arg);
    else showHome(token);
    if (opts && opts.keepScroll) requestAnimationFrame(() => window.scrollTo(0, y));
  }

  // Começa a buscar os detalhes do filme quando o mouse (ou o dedo) chega no pôster.
  document.addEventListener('pointerover', (event) => {
    const link = event.target.closest && event.target.closest('a[href^="#/filme/"]');
    if (link) prefetchMovie(link.getAttribute('href').split('/')[2]);
  }, { passive: true });

  window.addEventListener('hashchange', () => route());
  renderChrome();
  route();
})();
