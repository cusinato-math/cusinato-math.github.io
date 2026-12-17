(function () {
  'use strict';
  const root = document.documentElement;
  const button = document.querySelector('.theme-toggle');
  const links = Array.from(document.querySelectorAll('[data-section-link]'));
  const sections = Array.from(document.querySelectorAll('main section[id]'));

  function updateButton() {
    if (!button) return;
    const dark = root.getAttribute('data-theme') === 'dark';
    button.setAttribute('aria-pressed', String(dark));
    const labels = {
      en: ['Switch to light theme', 'Switch to dark theme'],
      pt: ['Alternar para tema claro', 'Alternar para tema escuro'],
      es: ['Cambiar al tema claro', 'Cambiar al tema oscuro'],
      fr: ['Passer au thème clair', 'Passer au thème sombre'],
      de: ['Zum hellen Farbschema wechseln', 'Zum dunklen Farbschema wechseln'],
      it: ['Passa al tema chiaro', 'Passa al tema scuro'],
      ru: ['Переключиться на светлую тему', 'Переключиться на тёмную тему'],
      ja: ['ライトテーマに切り替える', 'ダークテーマに切り替える'],
      zh: ['切换到浅色主题', '切换到深色主题']
    };
    const localized = labels[root.lang.toLowerCase().split('-')[0]] || labels.en;
    button.setAttribute('aria-label', localized[dark ? 0 : 1]);
  }

  if (button) {
    updateButton();
    button.addEventListener('click', function () {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('pc-theme', next); } catch (e) {}
      updateButton();
    });
  }

  function setActive(id) {
    links.forEach(function (link) {
      const active = link.getAttribute('href') === '#' + id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  // The current section is the last one whose top has passed below the navigation band.
  let queued = false;
  function trackSection() {
    queued = false;
    const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 4;
    let current = sections[0];
    sections.forEach(function (section) {
      if (section.getBoundingClientRect().top <= 140) current = section;
    });
    if (atEnd) current = sections[sections.length - 1];
    if (current) setActive(current.id);
  }
  function requestTrack() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(trackSection);
  }
  window.addEventListener('scroll', requestTrack, { passive: true });
  window.addEventListener('resize', requestTrack);
})();
