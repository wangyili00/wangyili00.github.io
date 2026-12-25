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
    const gif = player.querySelector('.demo-gif');
    // WeChat can grant playback at bridge readiness or at touchend. A short
    // swipe can end before momentum scrolls the molecular demo into view.
    const earlyStart = video && player.closest('#moses-sampling') && /MicroMessenger/i.test(navigator.userAgent);
    const lead = earlyStart ? 360 : 0;
    let preview, previewStart;
    let media = video;
    let gifStart, ticker, pendingPosition;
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

    if (video) {
      video.defaultMuted = true;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = requested;
    }
    function loadVideo() {
      if (video.hasAttribute('src') && !video.error) return;
      const small = compact.matches && video.dataset.small;
      video.src = small || video.dataset.src;
      video.preload = 'auto';
    }
    // GIF playback is native. Estimate the loop time only for the controls.
    function progress() {
      if (previewStart != null) return;
      const duration = media ? media.duration : Number(gif.dataset.duration);
      if (!Number.isFinite(duration) || !duration) return;
      const position = media ? media.currentTime :
        (gifStart == null ? 0 : (performance.now() - gifStart) / 1000 % duration);
      if (comparison) comparison.hidden = position < duration - 3;
      seek.disabled = false;
      seek.max = duration;
      seek.value = position;
      seek.style.setProperty('--progress', (position / duration) * 100 + '%');
      time.textContent = clock(position) + ' / ' + clock(duration);
      seek.setAttribute('aria-valuetext', time.textContent);
    }
    function onScreen() {
      if (video && video.webkitDisplayingFullscreen) return true;
      return !document.hidden && (document.fullscreenElement
        ? player.contains(document.fullscreenElement) : visible);
    }
    function showPlay() {
      clearTimeout(startTimer);
      if (previewStart != null) return;
      setButton(play, 'Play', 'play');
      player.classList.add('needs-play');
    }
    // The fallback has the same two panels and final caption as the inline
    // movie. Its URL is never requested on a successful autoplay.
    function previewPosition() {
      return (performance.now() - previewStart) / 1000 % (video.duration || 13.2);
    }
    function removePreview() {
      if (!preview) return;
      preview.remove();
      preview = null;
      previewStart = null;
      clearInterval(ticker);
      progress();
    }
    function previewIfBlocked() {
      if (!earlyStart || !allowAutoplay() || preview || !inViewport(0)) return;
      const image = preview = new Image();
      image.className = 'motion-preview';
      image.alt = '';
      image.onload = () => {
        if (preview !== image) return;
        if (!requested || !onScreen() || !allowAutoplay() ||
            (!video.paused && video.currentTime !== startPosition)) return removePreview();
        previewStart = performance.now();
        player.querySelector('.sampling-window').append(image);
        comparison.hidden = true;
        player.classList.remove('needs-play');
        setButton(play, 'Pause', 'pause');
        ticker = setInterval(() => {
          const position = previewPosition();
          seek.value = position;
          seek.style.setProperty('--progress', (position / seek.max) * 100 + '%');
          time.textContent = clock(position) + ' / 0:13';
          seek.setAttribute('aria-valuetext', time.textContent);
        }, 200);
      };
      image.onerror = () => { if (preview === image) removePreview(); };
      image.src = video.dataset.preview;
    }
    function playing() {
      removePreview();
      player.classList.remove('needs-play');
      setButton(play, 'Pause', 'pause');
    }
    // Only manual pausing or seeking needs the original interactive drawing.
    // This keeps the molecular demo as the page's only video, even on WeChat.
    async function controlGif(position) {
      const loading = pendingPosition != null;
      pendingPosition = position;
      clearInterval(ticker);
      if (loading) return;
      const picture = gif.parentElement;
      const template = player.querySelector('.memory-controls-source');
      const drawing = template.content.firstElementChild.cloneNode(true);
      drawing.setAttribute('aria-label', gif.alt);
      drawing.setAttribute('aria-describedby', gif.getAttribute('aria-describedby'));
      try {
        const {unlearningDemo} = await import('./unlearning.js?v=17');
        picture.after(drawing);
        media = unlearningDemo(drawing);
      } catch {
        drawing.remove();
        pendingPosition = null;
        // If the optional script cannot load, keep native start/stop available.
        seek.disabled = true;
        seek.hidden = true;
        useGif();
        return;
      }
      picture.remove();
      template.remove();
      media.currentTime = pendingPosition;
      pendingPosition = null;
      media.addEventListener('timeupdate', progress);
      media.addEventListener('play', playing);
      media.addEventListener('pause', () => setButton(play, 'Play', 'play'));
      if (!requested) setButton(play, 'Play', 'play');
      progress();
      updatePlayback();
    }
    function useGif() {
      const source = gif.parentElement.querySelector('source');
      source.media = requested ? 'not all' : 'all';
      gifStart = null;
      if (requested) playing();
      else showPlay();
      updatePlayback();
    }
    function updatePlayback(retry = false) {
      if (!media) {
        clearInterval(ticker);
        if (requested && onScreen() && pendingPosition == null && !seek.hidden) {
          ticker = setInterval(progress, 200);
        }
        return;
      }
      if (!requested || !onScreen()) {
        ++attemptId;
        clearTimeout(startTimer);
        removePreview();
        media.pause();
        return;
      }
      if (!video) return media.play();
      loadVideo();
      if (previewStart != null && video.readyState > 0) video.currentTime = previewPosition();
      if (!video.paused && !player.classList.contains('needs-play') &&
          !(retry === true && video.currentTime === startPosition)) return;
      // A webview can fire 'playing' yet leave the first frame frozen.
      const id = ++attemptId;
      startPosition = video.currentTime;
      const blocked = error => {
        if (id !== attemptId || !requested || !onScreen() ||
            (!video.paused && video.currentTime !== startPosition)) return;
        // Wait for usable frames instead of treating slow downloads as denial.
        if (earlyStart && !error && video.readyState < 3 && !video.error) {
          video.addEventListener('canplay', () => {
            if (id === attemptId) startTimer = setTimeout(blocked, 1200);
          }, {once:true});
          return;
        }
        showPlay();
        if (!error || error.name === 'NotAllowedError') previewIfBlocked();
      };
      clearTimeout(startTimer);
      startTimer = setTimeout(blocked, 2200);
      try {
        const attempt = video.play();
        // An accepted gesture can leave play() pending while frames download.
        // Do not issue another autoplay request merely because layout changed.
        if (earlyStart && !video.paused) player.classList.remove('needs-play');
        if (attempt && attempt.catch) attempt.catch(blocked);
      } catch (error) {
        blocked(error);
      }
    }
    // Bridge readiness and a real touch can precede the observer callback.
    // Check the layout synchronously so play() stays inside that event.
    function inViewport(margin = lead) {
      const rect = player.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 &&
        rect.top < window.innerHeight + margin && rect.right > 0 && rect.left < window.innerWidth;
    }
    function retryVisible() {
      if (!requested || document.hidden) return;
      visible = inViewport();
      if (onScreen()) updatePlayback(true);
    }
    // touchend targets the element where a swipe began. A swipe over the
    // first player won't produce a click, so include it in the retry, too.
    let scrollStart;
    player.addEventListener('touchstart', () => { scrollStart = window.scrollY; }, {passive:true});
    function retryOnGesture(event) {
      if (!event.isTrusted || !requested) return;
      const scrolled = event.type === 'touchend' && Math.abs(window.scrollY - scrollStart) > 8;
      if (player.contains(event.target) && !scrolled) return;
      if (!video.paused && video.currentTime !== startPosition &&
          !player.classList.contains('needs-play')) return;
      const control = event.target.closest('a, button, input, select, textarea');
      if (control && !control.matches('.needs-play [data-action="play"]')) return;
      retryVisible();
    }
    function toggle() {
      visible = true;
      if (!media) {
        requested = !requested;
        if (pendingPosition != null) return;
        if (requested || seek.hidden) useGif();
        else controlGif(Number(seek.value));
        return;
      }
      if (previewStart != null) {
        if (video.readyState > 0) video.currentTime = previewPosition();
        requested = false;
        setButton(play, 'Play', 'play');
      } else requested = media.paused || !!media.error || player.classList.contains('needs-play');
      if (video) video.autoplay = requested;
      updatePlayback();
    }
    if (video) {
      video.addEventListener('playing', playing);
      video.addEventListener('timeupdate', () => {
        if (!video.paused && !video.seeking && video.currentTime > 0 &&
            player.classList.contains('needs-play')) playing();
      });
      video.addEventListener('pause', () => {
        if (!video.paused || previewStart != null) return;
        setButton(play, 'Play', 'play');
        if (requested && onScreen()) showPlay();
      });
      video.addEventListener('error', showPlay);
      for (const event of ['loadedmetadata', 'timeupdate', 'seeked']) {
        video.addEventListener(event, progress);
      }
      document.addEventListener('WeixinJSBridgeReady', retryVisible, {once:true});
      document.addEventListener('touchend', retryOnGesture, {passive:true});
      document.addEventListener('click', retryOnGesture);
    } else {
      gif.addEventListener('load', () => { if (requested) gifStart = performance.now(); });
      gif.addEventListener('error', () => { if (!media && !seek.hidden) controlGif(0); });
    }
    seek.addEventListener('input', () => {
      const position = Number(seek.value);
      if (!media) return controlGif(position);
      const wasPreview = previewStart != null;
      removePreview();
      media.currentTime = position;
      if (wasPreview) updatePlayback(true);
      progress();
    });
    const fullscreen = document.fullscreenEnabled && player.requestFullscreen;
    if (!fullscreen && !(video && video.webkitEnterFullscreen)) expand.hidden = true;
    expand.addEventListener('click', () => {
      if (video) loadVideo();
      if (previewStart != null) updatePlayback(true);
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
      if (previewStart != null) {
        showBriefly();
        updatePlayback(true);
        return;
      }
      if (touch && requested && !document.fullscreenElement && !player.classList.contains('needs-play')) showBriefly();
      else toggle();
    });
    document.addEventListener('visibilitychange', updatePlayback);
    window.addEventListener('pageshow', updatePlayback);
    function motionChanged() {
      requested = allowAutoplay();
      if (!media) return useGif();
      if (video) video.autoplay = requested;
      if (!requested) showPlay();
      updatePlayback();
    }
    if (motion.addEventListener) motion.addEventListener('change', motionChanged);
    else if (motion.addListener) motion.addListener(motionChanged);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updatePlayback();
      }, {rootMargin:'0px 0px ' + lead + 'px 0px'});
      observer.observe(player);
      if (earlyStart) {
        // Show the whole 15-step sequence even if playback was unlocked while
        // the visitor was still reading the top of the page.
        const firstView = new IntersectionObserver(([entry]) => {
          if (!entry.isIntersecting) return;
          firstView.disconnect();
          if (!requested || document.hidden) return;
          visible = true;
          if (video.currentTime > .35 && !video.seeking) video.currentTime = 0;
          if (video.paused) updatePlayback();
          else if (player.classList.contains('needs-play') && video.readyState >= 3) previewIfBlocked();
        });
        firstView.observe(player);
      }
    }

    player.classList.add('enhanced');
    controls.hidden = false;
    if (video) {
      video.controls = false;
      if (!requested || video.error) showPlay();
      else if (!video.paused) playing();
      if (window.WeixinJSBridge) retryVisible();
      else updatePlayback();
    } else {
      useGif();
      if (gif.complete && requested) {
        if (gif.naturalWidth) gifStart = performance.now();
        else controlGif(0);
      }
    }
    progress();
  });
})();
