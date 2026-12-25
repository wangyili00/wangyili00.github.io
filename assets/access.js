'use strict';
(() => {
  // A courtesy gate for a public, static site. Direct file URLs remain public.
  const salt = '0f9bd2de032e454a0e30d62ad8b35ed2';
  const verifier = 'c827250869f4fcaaf4820506ef7165e54eb30d90bb72a9703059fc60ed2f4f1f';
  const linkVerifier = '4270c744bcc4321ba06ea44ea24eb6758885cd733edb773d96b6e4e3d1eb7616';
  const sessionKey = 'homepage-access-' + salt;
  const entry = document.getElementById('entry');
  const zh = document.documentElement.lang.startsWith('zh');

  // Old ?v= bookmarks all point to the same document. Leave asset URLs alone.
  // Consume a private fragment before a language switch can copy it.
  function readAddress() {
    const url = new URL(location.href);
    if (url.searchParams.has('v')) url.searchParams.delete('v');
    let link = null;
    if (url.hash.startsWith('#access=') || url.hash.startsWith('#password=')) {
      link = new URLSearchParams(url.hash.slice(1));
      const section = link.get('section') || '';
      url.hash = /^[a-zA-Z0-9_-]+$/.test(section) ? section : '';
    }
    if (url.href !== location.href) {
      history.replaceState(history.state, '', url.href);
    }
    return link;
  }

  function hex(bytes) {
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  }

  function unlock() {
    if (!entry.isConnected) return;
    try {
      sessionStorage.setItem(sessionKey, '1');
    } catch (_) { /* Continue without remembering the unlock. */ }
    openHomepage();
  }

  async function checkLink(link) {
    if (!crypto.subtle) return;
    const password = link.get('password');
    if (password !== null) {
      if (password && await matches(password)) unlock();
      return;
    }
    const token = link.get('access') || '';
    if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return;
    const bytes = new TextEncoder().encode('homepage-link:' + salt + ':' + token);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    if (hex(digest) === linkVerifier) unlock();
  }

  function openHomepage() {
    const content = document.getElementById('homepage').content;
    // Choose the still before mounting the picture, even on a slow connection.
    if (navigator.connection && navigator.connection.saveData) {
      const still = content.querySelector('#selective-unlearning picture source');
      if (still) still.media = 'all';
    }
    // WebKit doesn't reserve space for images that have only a data-src.
    for (const image of content.querySelectorAll('.paper-box-image img[data-src]')) {
      image.parentElement.style.aspectRatio = image.getAttribute('width') + ' / ' + image.getAttribute('height');
    }
    // Scripts inside a template are inert. Load the players and navigation
    // once, in document order, after the original page is in place.
    const sources = [];
    for (const script of content.querySelectorAll('script')) {
      if (script.hasAttribute('src')) sources.push(script.getAttribute('src'));
      script.remove();
    }
    document.body.classList.remove('access-locked');
    document.body.replaceChildren(content);
    // Wait for the navigation and video controls to settle before scrolling.
    function positionAnchor() {
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({block: 'start'});
    }
    for (const src of sources) {
      const script = document.createElement('script');
      script.async = false;
      script.src = src;
      if (location.hash && src === sources[sources.length - 1]) {
        script.onload = script.onerror = positionAnchor;
      }
      document.body.appendChild(script);
    }
  }

  const initialLink = readAddress();
  window.addEventListener('hashchange', () => {
    const link = readAddress();
    if (entry.isConnected) {
      entry.querySelector('.access-language').hash = location.hash;
      if (link) checkLink(link);
    }
  });
  let unlocked = false;
  try {
    unlocked = sessionStorage.getItem(sessionKey) === '1';
  } catch (_) { /* Storage can be blocked in a private webview. */ }
  if (unlocked) {
    openHomepage();
    return;
  }

  const language = entry.querySelector('.access-language');
  if (location.protocol === 'file:') language.href += 'index.html';
  language.hash = location.hash;
  const form = entry.querySelector('form');
  const input = form.querySelector('input');
  const view = form.querySelector('.access-view');
  const submit = form.querySelector('[type=submit]');
  const message = document.getElementById('access-message');
  view.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    view.setAttribute('aria-pressed', String(show));
    view.setAttribute('aria-label', zh ? (show ? '隐藏口令' : '显示口令')
      : (show ? 'Hide password' : 'Show password'));
    input.focus();
  });
  input.addEventListener('input', () => {
    message.textContent = '';
    input.removeAttribute('aria-invalid');
  });

  async function matches(password) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password),
      'PBKDF2', false, ['deriveBits']);
    const bytes = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 600000,
      salt: Uint8Array.from(salt.match(/../g), pair => parseInt(pair, 16))
    }, key, 256);
    return hex(bytes) === verifier;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    input.readOnly = true;
    message.textContent = zh ? '正在验证…' : 'Checking…';
    let valid;
    try {
      valid = await matches(input.value);
    } catch (_) {
      message.textContent = zh ? '请用新版浏览器通过 HTTPS 打开。' : 'Open over HTTPS in a current browser.';
    }
    input.value = '';
    if (valid) {
      unlock();
      return;
    }
    input.readOnly = false;
    submit.disabled = false;
    if (valid === false) {
      input.setAttribute('aria-invalid', 'true');
      message.textContent = zh ? '口令不正确，请重试。' : 'Incorrect password. Try again.';
    }
    input.focus();
  });
  submit.disabled = false;
  if (initialLink) checkLink(initialLink);
})();
