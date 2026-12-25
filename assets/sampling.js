'use strict';
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 924px), (pointer: coarse)');
  const allowAutoplay = () => !motion.matches && !(navigator.connection && navigator.connection.saveData);
  const labels = {Play:'播放', Pause:'暂停', 'Full screen':'全屏', 'Exit full screen':'退出全屏'};
  function setButton(button, label, icon) {
    if (document.documentElement.lang.startsWith('zh')) label = labels[label] || label;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.firstElementChild.className = 'fas fa-' + icon;
  }
  const clock = seconds => Math.floor(seconds / 60) + ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0');

  document.querySelectorAll('.sampling-player').forEach(player => {
    const video = player.querySelector('video');
    const diagram = /MicroMessenger/i.test(navigator.userAgent) && player.querySelector('.memory-fallback');
    let media = video;
    const comparison = player.querySelector('.step-comparison');
    const controls = player.querySelector('.sampling-controls');
    const play = controls.querySelector('[data-action="play"]');
    const expand = controls.querySelector('[data-action="expand"]');
    const seek = controls.querySelector('input');
    const time = controls.querySelector('.sampling-time');
    let requested = allowAutoplay();
    // Let layout settle before choosing which videos to download.
    let visible = !('IntersectionObserver' in window);
    let startTimer, startPosition, attemptId = 0;

    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = requested;
    function loadVideo() {
      if (video.hasAttribute('src') && !video.error) return;
      const small = compact.matches && video.dataset.small;
      video.src = small || video.dataset.src;
      video.preload = 'auto';
    }
    function progress() {
      if (!Number.isFinite(media.duration) || !media.duration) return;
      const position = media.currentTime;
      if (comparison) comparison.hidden = position < media.duration - 3;
      seek.disabled = false;
      seek.max = media.duration;
      seek.value = position;
      seek.style.setProperty('--progress', (position / media.duration) * 100 + '%');
      time.textContent = clock(position) + ' / ' + clock(media.duration);
      seek.setAttribute('aria-valuetext', time.textContent);
    }
    function onScreen() {
      if (video.webkitDisplayingFullscreen) return true;
      return !document.hidden && (document.fullscreenElement
        ? player.contains(document.fullscreenElement) : visible);
    }
    function showPlay() {
      clearTimeout(startTimer);
      setButton(play, 'Play', 'play');
      player.classList.add('needs-play');
    }
    function playing() {
      player.classList.remove('needs-play');
      setButton(play, 'Pause', 'pause');
    }
    // The diagram is the source of the first recording. Load it only after
    // WeChat blocks playback, keeping native video if a retry already worked.
    function blockedByWebview() {
      if (!diagram || !allowAutoplay() || document.fullscreenElement ||
          video.webkitDisplayingFullscreen || !inViewport()) return showPlay();
      const id = ++attemptId;
      const position = video.currentTime;
      clearTimeout(startTimer);
      import('./unlearning.js?v=17').then(({unlearningDemo}) => {
        if (id !== attemptId || !requested || !onScreen() || !allowAutoplay() ||
            (!video.paused && video.currentTime !== position)) return;
        const drawing = diagram.content.firstElementChild.cloneNode(true);
        drawing.setAttribute('aria-label', video.getAttribute('aria-label'));
        drawing.setAttribute('aria-describedby', video.getAttribute('aria-describedby'));
        player.querySelector('.sampling-window').append(drawing);
        try {
          media = unlearningDemo(drawing);
        } catch {
          drawing.remove();
          showPlay();
          return;
        }
        video.autoplay = false;
        video.pause();
        video.remove();
        video.removeAttribute('src');
        video.load();
        if (!fullscreen) expand.hidden = true;
        media.currentTime = position;
        media.addEventListener('timeupdate', progress);
        media.addEventListener('play', playing);
        media.addEventListener('pause', () => setButton(play, 'Play', 'play'));
        progress();
        updatePlayback();
      }).catch(() => {
        if (id === attemptId && video.paused && requested) showPlay();
      });
    }
    function updatePlayback(retry = false) {
      if (!requested || !onScreen()) {
        ++attemptId;
        clearTimeout(startTimer);
        media.pause();
        return;
      }
      if (media !== video) return media.play();
      loadVideo();
      if (!video.paused && !player.classList.contains('needs-play') &&
          !(retry === true && video.currentTime === startPosition)) return;
      // A webview can fire 'playing' yet leave the first frame frozen.
      const id = ++attemptId;
      startPosition = video.currentTime;
      const blocked = error => {
        if (id !== attemptId || !requested || !onScreen() ||
            (!video.paused && video.currentTime !== startPosition)) return;
        // A stalled download isn't an autoplay refusal. Only infer a silent
        // block when the player has buffered frames and still never starts.
        if (error ? error.name === 'NotAllowedError' : video.readyState >= 3) blockedByWebview();
        else showPlay();
      };
      clearTimeout(startTimer);
      startTimer = setTimeout(blocked, 2200);
      try {
        const attempt = video.play();
        if (attempt && attempt.catch) attempt.catch(blocked);
      } catch (error) {
        blocked(error);
      }
    }
    // Bridge readiness and a real touch can precede the observer callback.
    // Check the layout synchronously so play() stays inside that event.
    function inViewport() {
      const rect = player.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 &&
        rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    }
    function retryVisible() {
      if (media !== video || !requested || document.hidden) return;
      visible = inViewport();
      if (onScreen()) updatePlayback(true);
    }
    // touchend targets the element where a swipe began. A swipe over the
    // first player won't produce a click, so include it in the retry, too.
    let scrollStart;
    player.addEventListener('touchstart', () => { scrollStart = window.scrollY; }, {passive:true});
    function retryOnGesture(event) {
      if (!event.isTrusted || media !== video || !requested) return;
      const scrolled = event.type === 'touchend' && Math.abs(window.scrollY - scrollStart) > 8;
      if (player.contains(event.target) && !scrolled) return;
      if (!video.paused && video.currentTime !== startPosition &&
          !player.classList.contains('needs-play')) return;
      const control = event.target.closest('a, button, input, select, textarea');
      if (control && !control.matches('.needs-play [data-action="play"]')) return;
      retryVisible();
    }
    function toggle() {
      requested = media.paused || !!media.error || player.classList.contains('needs-play');
      video.autoplay = media === video && requested;
      visible = true;
      updatePlayback();
    }
    video.addEventListener('playing', () => { if (media === video) playing(); });
    video.addEventListener('timeupdate', () => {
      if (!video.paused && !video.seeking && video.currentTime > 0 &&
          player.classList.contains('needs-play')) playing();
    });
    video.addEventListener('pause', () => {
      if (media !== video || !video.paused) return;
      setButton(play, 'Play', 'play');
      if (!requested || !onScreen()) return;
      // Some clients pause the first movie as soon as the second starts.
      const other = diagram && document.querySelector('#moses-sampling video');
      if (other && !other.paused && !video.error) blockedByWebview();
      else showPlay();
    });
    video.addEventListener('error', () => { if (media === video) showPlay(); });
    for (const event of ['loadedmetadata', 'timeupdate', 'seeked']) {
      video.addEventListener(event, progress);
    }
    seek.addEventListener('input', () => {
      media.currentTime = Number(seek.value);
      progress();
    });
    const fullscreen = document.fullscreenEnabled && player.requestFullscreen;
    if (!fullscreen && !video.webkitEnterFullscreen) expand.hidden = true;
    expand.addEventListener('click', () => {
      if (media === video) loadVideo();
      if (document.fullscreenElement === player) document.exitFullscreen();
      else if (fullscreen) player.requestFullscreen();
      else video.webkitEnterFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
      player.classList.toggle('is-expanded', document.fullscreenElement === player);
      if (document.fullscreenElement === player) setButton(expand, 'Exit full screen', 'compress');
      else setButton(expand, 'Full screen', 'expand');
      updatePlayback();
    });

    let touch = false, hideTimer;
    function showBriefly() {
      clearTimeout(hideTimer);
      player.classList.add('show-controls');
      hideTimer = setTimeout(() => player.classList.remove('show-controls'), 3000);
    }
    player.addEventListener('pointerdown', event => {
      touch = event.pointerType === 'touch' || event.pointerType === 'pen';
      if (touch) clearTimeout(hideTimer);
    });
    for (const event of ['pointerup', 'pointercancel']) {
      player.addEventListener(event, () => {
        if (touch && player.classList.contains('show-controls')) showBriefly();
      });
    }
    play.addEventListener('click', toggle);
    player.querySelector('.sampling-window').addEventListener('click', () => {
      if (touch && !document.fullscreenElement && !media.paused && !media.error && !player.classList.contains('needs-play')) showBriefly();
      else toggle();
    });
    document.addEventListener('visibilitychange', updatePlayback);
    window.addEventListener('pageshow', updatePlayback);
    document.addEventListener('WeixinJSBridgeReady', retryVisible, {once:true});
    document.addEventListener('touchend', retryOnGesture, {passive:true});
    document.addEventListener('click', retryOnGesture);
    function motionChanged() {
      requested = allowAutoplay();
      video.autoplay = media === video && requested;
      if (!requested) showPlay();
      updatePlayback();
    }
    if (motion.addEventListener) motion.addEventListener('change', motionChanged);
    else if (motion.addListener) motion.addListener(motionChanged);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updatePlayback();
      });
      observer.observe(player);
    }

    player.classList.add('enhanced');
    video.controls = false;
    controls.hidden = false;
    if (!requested || video.error) showPlay();
    else if (!video.paused) playing();
    progress();
    if (window.WeixinJSBridge) retryVisible();
    else updatePlayback();
  });
})();
