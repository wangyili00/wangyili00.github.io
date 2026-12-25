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
    const comparison = player.querySelector('.step-comparison');
    const controls = player.querySelector('.sampling-controls');
    const play = controls.querySelector('[data-action="play"]');
    const expand = controls.querySelector('[data-action="expand"]');
    const seek = controls.querySelector('input');
    const time = controls.querySelector('.sampling-time');
    let requested = allowAutoplay();
    // Let layout settle before choosing which videos to download.
    let visible = !('IntersectionObserver' in window);
    let startTimer;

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
      if (!Number.isFinite(video.duration) || !video.duration) return;
      const position = video.currentTime;
      if (comparison) comparison.hidden = position < video.duration - 3;
      seek.disabled = false;
      seek.max = video.duration;
      seek.value = position;
      seek.style.setProperty('--progress', (position / video.duration) * 100 + '%');
      time.textContent = clock(position) + ' / ' + clock(video.duration);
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
      clearTimeout(startTimer);
      player.classList.remove('needs-play');
      setButton(play, 'Pause', 'pause');
    }
    function updatePlayback() {
      if (!requested || !onScreen()) {
        clearTimeout(startTimer);
        video.pause();
        return;
      }
      loadVideo();
      if (!video.paused && video.readyState >= 3) return;
      // Some webviews neither start playback nor reject the play promise.
      clearTimeout(startTimer);
      startTimer = setTimeout(() => {
        if (requested && onScreen() && (video.paused || video.readyState < 3)) showPlay();
      }, 2200);
      try {
        const attempt = video.play();
        if (attempt && attempt.catch) attempt.catch(() => {
          if (video.paused && requested && onScreen()) showPlay();
        });
      } catch {
        showPlay();
      }
    }
    function toggle() {
      requested = video.paused || !!video.error || player.classList.contains('needs-play');
      visible = true;
      updatePlayback();
    }
    video.addEventListener('playing', playing);
    video.addEventListener('pause', () => {
      setButton(play, 'Play', 'play');
      if (requested && onScreen() && video.paused) showPlay();
    });
    video.addEventListener('error', showPlay);
    for (const event of ['loadedmetadata', 'timeupdate', 'seeked']) {
      video.addEventListener(event, progress);
    }
    seek.addEventListener('input', () => {
      video.currentTime = Number(seek.value);
      progress();
    });
    const fullscreen = document.fullscreenEnabled && player.requestFullscreen;
    if (!fullscreen && !video.webkitEnterFullscreen) expand.hidden = true;
    expand.addEventListener('click', () => {
      loadVideo();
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
    video.addEventListener('click', () => {
      if (touch && !document.fullscreenElement && !video.paused && !video.error && !player.classList.contains('needs-play')) showBriefly();
      else toggle();
    });
    document.addEventListener('visibilitychange', updatePlayback);
    window.addEventListener('pageshow', updatePlayback);
    document.addEventListener('WeixinJSBridgeReady', updatePlayback, {once:true});
    function motionChanged() {
      video.autoplay = requested = allowAutoplay();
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
    updatePlayback();
  });
})();
