'use strict';
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.sampling-player').forEach(connect);

  function connect(player) {
    const gif = player.querySelector('.demo-gif');
    const duration = Number(gif.dataset.duration);
    const template = player.querySelector('template');
    const clip = template.content.querySelector('video');
    const comparison = template.content.querySelector('.step-comparison');
    const controls = player.querySelector('.sampling-controls');
    const play = controls.querySelector('[data-action="play"]');
    const expand = controls.querySelector('[data-action="expand"]');
    const seek = controls.querySelector('input');
    const time = controls.querySelector('.sampling-time');
    const autoPlay = () => !motion.matches && !navigator.connection?.saveData;
    let requested = autoPlay();
    let visible = !('IntersectionObserver' in window);
    let video, started, ticker, pendingSeek;

    const labels = {Play:'播放', Pause:'暂停', 'Full screen':'全屏', 'Exit full screen':'退出全屏'};
    function setButton(button, label, icon) {
      if (document.documentElement.lang.startsWith('zh')) label = labels[label] || label;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.firstElementChild.className = 'fas fa-' + icon;
    }
    const clock = seconds => Math.floor(seconds / 60) + ':' +
      String(Math.floor(seconds % 60)).padStart(2, '0');
    // Native GIFs have no playhead. Estimate the loop position until the first
    // user action, then hand off to the seekable player at that position.
    const loopTime = () => started ? (performance.now() - started) / 1000 % duration : 0;
    function progress() {
      const total = Number.isFinite(video?.duration) ? video.duration : duration;
      const position = pendingSeek ?? video?.currentTime ?? loopTime();
      if (comparison && video) comparison.hidden = position < total - 3;
      seek.max = total;
      seek.value = position;
      seek.style.setProperty('--progress', (position / total) * 100 + '%');
      time.textContent = clock(position) + ' / ' + clock(total);
      seek.setAttribute('aria-valuetext', time.textContent);
    }
    function updatePlayback() {
      if (!video) {
        clearInterval(ticker);
        if (visible && !document.hidden) ticker = setInterval(progress, 200);
        return;
      }
      if (!requested || document.hidden || (!visible && document.fullscreenElement !== player)
          || (document.fullscreenElement && document.fullscreenElement !== player)) {
        video.pause();
        return;
      }
      video.play().catch(() => {
        if (!video.paused || !visible) return;
        setButton(play, 'Play', 'play');
        player.classList.add('needs-play');
      });
    }
    function seekTo(position) {
      if (clip && !clip.readyState) {
        pendingSeek = position;
        if (clip.networkState !== clip.NETWORK_LOADING) clip.load();
      } else {
        video.currentTime = position;
      }
      progress();
    }
    // The original diagram and three-way video stay in an inert template, so
    // neither renders or fetches media during ordinary GIF playback.
    function activate(position = loopTime(), still = false) {
      if (video) return;
      clearInterval(ticker);
      gif.replaceWith(template.content);
      template.remove();
      if (clip) {
        clip.muted = true;
        clip.controls = false;
        clip.addEventListener('loadedmetadata', () => {
          if (pendingSeek != null) {
            clip.currentTime = pendingSeek;
            pendingSeek = null;
          }
          progress();
        });
        clip.addEventListener('seeked', progress);
      }
      video = clip || unlearningDemo(player.querySelector('.memory-demo'), still);
      video.addEventListener('play', () => {
        player.classList.remove('needs-play');
        setButton(play, 'Pause', 'pause');
      });
      video.addEventListener('pause', () => setButton(play, 'Play', 'play'));
      video.addEventListener('timeupdate', progress);
      if (!still) seekTo(position);
      if (!requested) setButton(play, 'Play', 'play');
      progress();
    }
    function toggle() {
      requested = video ? video.paused : false;
      visible = true;
      activate();
      updatePlayback();
    }
    const fullscreen = document.fullscreenEnabled && player.requestFullscreen;
    if (!fullscreen && !clip?.webkitEnterFullscreen) expand.hidden = true;
    expand.addEventListener('click', () => {
      activate();
      if (document.fullscreenElement === player) document.exitFullscreen();
      else if (fullscreen) player.requestFullscreen();
      else clip.webkitEnterFullscreen();
      updatePlayback();
    });
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === player) setButton(expand, 'Exit full screen', 'compress');
      else setButton(expand, 'Full screen', 'expand');
      updatePlayback();
    });
    // A tap exposes the buttons without pausing. Keep them available while seeking.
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
    player.addEventListener('click', event => {
      if (!event.target.closest('.demo-gif,.memory-demo,.sampling-window')) return;
      if (touch && !document.fullscreenElement) showBriefly();
      else toggle();
    });
    seek.addEventListener('input', () => {
      const position = Number(seek.value);
      if (video) seekTo(position);
      else {
        activate(position);
        updatePlayback();
      }
    });
    document.addEventListener('visibilitychange', updatePlayback);
    motion.addEventListener('change', () => {
      requested = autoPlay();
      if (!requested) activate(0, true);
      player.classList.toggle('needs-play', !requested);
      updatePlayback();
    });
    if (requested) {
      setButton(play, 'Pause', 'pause');
      const loaded = () => { started = performance.now(); };
      const failed = () => { activate(0); updatePlayback(); };
      if (gif.complete) gif.naturalWidth ? loaded() : failed();
      else {
        gif.addEventListener('load', loaded, {once:true});
        gif.addEventListener('error', failed, {once:true});
      }
    } else activate(0, true);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.intersectionRatio >= 0.4;
        updatePlayback();
      }, {threshold: [0, 0.4]});
      observer.observe(player);
    } else updatePlayback();
    player.classList.toggle('needs-play', !requested);
    player.classList.add('enhanced');
    controls.hidden = false;
    seek.disabled = false;
    progress();
  }
})();
