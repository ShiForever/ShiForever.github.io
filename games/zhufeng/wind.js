'use strict';
(() => {
  const root = document.documentElement;
  const reel = document.querySelector('#reel');
  const film = document.querySelector('#film');
  const playButton = document.querySelector('.big-play');
  const chapters = Array.from(document.querySelectorAll('[data-seek]'));
  const places = Array.from(document.querySelectorAll('[data-loc]'));
  function language(en, save = false) {
    const lang = en ? 'en' : 'zh';
    root.dataset.lang = lang;
    root.lang = en ? 'en' : 'zh-CN';
    document.title = en ? 'ZhuFeng · Yunque City | Jiawen Shi' : '逐风 · 云阙城 | 施嘉文';
    document.querySelectorAll('a[href^="/#"], a[data-home]').forEach(a => {
      a.dataset.home = '1';
      a.href = '/?lang=' + lang + '#zhufeng';
    });
    let showing = Array.from(reel.textTracks).some(t => t.mode==='showing');
    if (showing) {
      for (const t of reel.textTracks) t.mode = t.language===lang ? 'showing' : 'disabled';
    }
    if (save) {
      const url = new URL(location.href);
      url.searchParams.set('lang', lang);
      history.replaceState(null,'',url);
      try { localStorage.setItem('homepage_lang', lang); } catch {}
    }
  }
  language(root.dataset.lang==='en');
  document.querySelector('#lang').addEventListener('click', () => language(root.dataset.lang!=='en', true));

  let requested = null;
  function jump() {
    if (requested===null || !reel.readyState) return;
    reel.currentTime = Math.min(requested, reel.duration);
    requested = null;
  }
  function watch(at) {
    if (typeof at==='number') requested = at;
    jump();
    reel.play().catch(() => {
      if (reel.paused) playButton.hidden = false;
    });
  }
  function lightChapter() {
    let current = null;
    for (const b of chapters) {
      if (Number(b.dataset.seek) <= reel.currentTime + .01) current = b;
      b.removeAttribute('aria-current');
    }
    if (current) current.setAttribute('aria-current','true');
  }
  function goToFilm() {
    film.scrollIntoView({block:'start'});
    if (location.hash!=='#film') history.pushState(null, '', '#film');
  }
  reel.addEventListener('loadedmetadata', jump);
  document.querySelectorAll('[data-play]').forEach(b => {
    b.addEventListener('click', e => {
      e.preventDefault();
      if (b !== playButton) goToFilm();
      watch();
    });
  });
  chapters.forEach(b => {
    b.addEventListener('click', () => {
      if (reel.getBoundingClientRect().top < -10) goToFilm();
      watch(Number(b.dataset.seek));
    });
  });
  reel.addEventListener('play', () => { playButton.hidden = true; });
  reel.addEventListener('ended', () => { playButton.hidden = false; });
  reel.addEventListener('timeupdate', lightChapter);
  lightChapter();
  function selectPlace(choice) {
    for (const b of places) {
      b.setAttribute('aria-pressed', String(b===choice));
      document.getElementById(b.getAttribute('aria-controls')).hidden = b!==choice;
    }
  }
  places.forEach((b,i) => {
    b.addEventListener('click', () => selectPlace(b));
    b.addEventListener('keydown', e => {
      let idx = i;
      if (e.key==='ArrowLeft') idx--;
      else if (e.key==='ArrowRight') idx++;
      else if (e.key==='Home') idx=0;
      else if (e.key==='End') idx=places.length-1;
      else return;
      e.preventDefault();
      const other = places[(idx + places.length)%places.length];
      other.focus();
      selectPlace(other);
    });
  });
  const skies = [...document.querySelectorAll('[data-sky]')];
  const city = document.querySelector('#city-view img');
  const split = document.querySelector('.split');
  const dark = split.querySelector('img');
  const slider = document.getElementById('compare');
  const position = () => {
    const point = Number(slider.value);
    split.style.setProperty('--split', point+'%');
    slider.setAttribute('aria-valuetext',root.dataset.lang==='en' ?
      point+'% day, '+(100-point)+'% night' : '晴昼 '+point+'%，月夜 '+(100-point)+'%');
  };
  position();
  slider.addEventListener('input',position);
  document.querySelector('#lang').addEventListener('click',position);
  skies.forEach(b => b.addEventListener('click', () => {
    const sky = b.dataset.sky;
    const useSplit = sky==='split';
    for (const c of skies) c.setAttribute('aria-pressed', String(c===b));
    split.hidden = !useSplit;
    if(useSplit && !dark.hasAttribute('src')) dark.src = dark.dataset.dark;
    city.src = useSplit ? 'img/city-day.webp' : 'img/' + sky + '.webp';
    city.alt = '繁华城区 · ' + b.firstElementChild.textContent + ' / Bell district · ' + b.lastElementChild.textContent;
    if (useSplit && b.matches(':focus-visible')) slider.focus({preventScroll:true});
  }));
  const runes = Array.from(document.querySelectorAll('[data-seal]'));
  function inspectSeal(current) {
    for (const rune of runes) {
      rune.setAttribute('aria-pressed', String(current === rune));
      document.getElementById(rune.getAttribute('aria-controls')).hidden = rune !== current;
    }
  }
  runes.forEach((button, i) => {
    button.addEventListener('click', () => inspectSeal(button));
    button.addEventListener('keydown', e => {
      let next = i;
      if (e.key === 'ArrowRight') next++;
      else if (e.key === 'ArrowLeft') next--;
      else if (e.key === 'Home') next=0;
      else if (e.key === 'End') next=runes.length - 1;
      else return;
      e.preventDefault();
      const pick = runes[(next + runes.length) % runes.length];
      pick.focus();
      inspectSeal(pick);
    });
  });
  root.classList.add('has-js');
})();
