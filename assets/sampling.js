'use strict';
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.sampling-player').forEach(connect);

  // Use a page layer for the inline comparison. A native video overlay may be
  // missing in embedded browser snapshots, even while the decoder is playing.
  function showInlineFrames(clip) {
    if (!clip.requestVideoFrameCallback) return;
    const frame = document.createElement('canvas');
    const ctx = frame.getContext('2d');
    if (!ctx) return;
    frame.width = 1040;
    frame.height = 540;
    frame.className = 'sampling-frame';
    frame.setAttribute('aria-hidden', 'true');
    const poster = new Image();
    let hasFrame = false;
    function draw(source) {
      ctx.drawImage(source, 542, 66, 1040, 540, 0, 0, 1040, 540);
      if (!frame.isConnected) clip.after(frame);
    }
    poster.onload = () => { if (!hasFrame) draw(poster); };
    poster.src = clip.poster;
    function paint() {
      if (clip.readyState < 2 || clip.seeking || document.fullscreenElement) return;
      try {
        draw(clip);
        hasFrame = true;
      } catch {
        // Preserve native playback on browsers that can't paint video frames.
        frame.remove();
      }
    }
    for (const event of ['loadeddata', 'seeked', 'pause', 'playing']) clip.addEventListener(event, paint);
    document.addEventListener('fullscreenchange', paint);
    const next = () => {
      paint();
      clip.requestVideoFrameCallback(next);
    };
    clip.requestVideoFrameCallback(next);
  }

  function connect(player) {
    const clip = player.querySelector('video');
    const comparison = player.querySelector('.step-comparison');
    const surface = clip || player.querySelector('.memory-demo');
    const video = clip || unlearningDemo(surface, motion.matches);
    const controls = player.querySelector('.sampling-controls');
    const play = controls.querySelector('[data-action="play"]');
    const expand = controls.querySelector('[data-action="expand"]');
    const seek = controls.querySelector('input');
    const time = controls.querySelector('.sampling-time');
    let requested = !motion.matches && !navigator.connection?.saveData;
    let visible = !('IntersectionObserver' in window);
    let pendingSeek = null;

    const labels = {Play:'播放', Pause:'暂停', 'Full screen':'全屏', 'Exit full screen':'退出全屏'};
    function setButton(button, label, icon) {
      if (document.documentElement.lang.startsWith('zh')) label = labels[label] || label;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.firstElementChild.className = 'fas fa-' + icon;
    }
    const clock = seconds => Math.floor(seconds / 60) + ':' +
      String(Math.floor(seconds % 60)).padStart(2, '0');
    function progress() {
      if (!Number.isFinite(video.duration)) return;
      seek.disabled = false;
      seek.max = video.duration;
      const position = pendingSeek ?? video.currentTime;
      if (comparison) comparison.hidden = position < video.duration - 3;
      seek.value = position;
      seek.style.setProperty('--progress', (position / video.duration) * 100 + '%');
      time.textContent = clock(position) + ' / ' + clock(video.duration);
      seek.setAttribute('aria-valuetext', time.textContent);
    }
    function updatePlayback() {
      if (!requested || document.hidden || (!visible && document.fullscreenElement !== player)
          || (document.fullscreenElement && document.fullscreenElement !== player)) {
        video.pause();
        return;
      }
      video.play().catch(() => {
        setButton(play, 'Play', 'play');
        if (visible && video.paused) player.classList.add('needs-play');
      });
    }
    function toggle() {
      requested = video.paused;
      visible = true;
      updatePlayback();
    }
    const fullscreen = document.fullscreenEnabled && player.requestFullscreen;
    if (!fullscreen && !video.webkitEnterFullscreen) expand.hidden = true;
    expand.addEventListener('click', () => {
      if (document.fullscreenElement === player) document.exitFullscreen();
      else if (fullscreen) player.requestFullscreen();
      else video.webkitEnterFullscreen();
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
    surface.addEventListener('click', () => {
      if (touch && !document.fullscreenElement) showBriefly();
      else toggle();
    });
    video.addEventListener('play', () => {
      player.classList.remove('needs-play');
      setButton(play, 'Pause', 'pause');
    });
    video.addEventListener('pause', () => setButton(play, 'Play', 'play'));
    video.addEventListener('loadedmetadata', progress);
    video.addEventListener('timeupdate', progress);
    if (clip) {
      clip.addEventListener('seeked', progress);
      clip.addEventListener('emptied', () => { comparison.hidden = true; });
    }
    seek.addEventListener('input', async () => {
      const position = Number(seek.value);
      if (pendingSeek !== null) {
        pendingSeek = position;
      } else if (!clip || (video.seekable.length && video.seekable.end(0) > 0)) {
        video.currentTime = position;
      } else {
        // Some hosts serve the MP4 without byte ranges. Load a seekable copy
        // only if the viewer tries to scrub on one of those hosts.
        pendingSeek = position;
        const source = video.src;
        try {
          const response = await fetch(source, {cache: 'force-cache'});
          if (!response.ok) throw new Error('Video unavailable');
          const url = URL.createObjectURL(await response.blob());
          video.addEventListener('error', () => {
            URL.revokeObjectURL(url);
            pendingSeek = null;
            video.src = source;
            updatePlayback();
          }, {once: true});
          video.addEventListener('loadedmetadata', () => {
            if (pendingSeek === null) return;
            video.currentTime = pendingSeek;
            pendingSeek = null;
            updatePlayback();
          }, {once: true});
          video.src = url;
          video.load();
        } catch {
          pendingSeek = null;
        }
      }
      progress();
    });
    document.addEventListener('visibilitychange', updatePlayback);
    motion.addEventListener('change', () => {
      requested = !motion.matches && !navigator.connection?.saveData;
      player.classList.toggle('needs-play', !requested);
      updatePlayback();
    });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.intersectionRatio >= 0.4;
        updatePlayback();
      }, {threshold: [0, 0.4]});
      observer.observe(player);
    } else updatePlayback();
    if (clip) {
      clip.muted = true;
      clip.controls = false;
      showInlineFrames(clip);
    }
    player.classList.toggle('needs-play', !requested);
    player.classList.add('enhanced');
    surface.style.cursor = 'pointer';
    controls.hidden = false;
    progress();
  }
})();
