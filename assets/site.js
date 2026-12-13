(function () {
  'use strict';

  var clips = Array.prototype.slice.call(document.querySelectorAll('video[data-src]'));
  function start(video) {
    if (video.closest('[data-held]')) return;
    if (video.ended) return;
    if (!video.src) video.src = video.getAttribute('data-src');
    var playing = video.play();
    if (playing && playing.catch) playing.catch(function () {  });
  }
  if ('IntersectionObserver' in window) {
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) start(entry.target); else entry.target.pause();
      });
    }, { rootMargin: '120px 0px', threshold: 0.1 });
    clips.forEach(function (video) { watcher.observe(video); });
  } else {
    clips.forEach(start);
  }

  function playback(holder, bar, videos) {
    var slider = bar.querySelector('input[type=range]');
    var now = bar.querySelector('.ex-now');
    var toggle = bar.querySelector('[data-act=toggle]');
    var length = function (video) { return video.duration || Number(video.getAttribute('data-duration')) || 0; };
    var longest = function () { return Math.max.apply(null, videos.map(length)) || 1; };
    var clock = function () {
      var best = videos[0];
      videos.forEach(function (video) { if (length(video) > length(best)) best = video; });
      return best;
    };
    var load = function () { videos.forEach(function (video) { if (!video.src && video.getAttribute('data-src')) video.src = video.getAttribute('data-src'); }); };
    var show = function () {
      var time = clock().currentTime || 0;
      slider.value = String(Math.round(1000 * time / longest()));
      now.textContent = time.toFixed(1) + ' s';
      var paused = videos.every(function (video) { return video.paused; });
      if (paused) bar.setAttribute('data-paused', ''); else bar.removeAttribute('data-paused');
      toggle.setAttribute('aria-label', paused ? 'Play' : 'Pause');
      toggle.title = paused ? 'Play' : 'Pause';
    };
    var run = function () {
      holder.removeAttribute('data-held');
      videos.forEach(function (video) {
        if (video !== clock() && video.currentTime >= length(video) - 0.05) return;
        var started = video.play();
        if (started && started.catch) started.catch(function () {});
      });
    };
    var hold = function () { holder.setAttribute('data-held', ''); videos.forEach(function (video) { video.pause(); }); };
    var seek = function (time) {
      load();
      time = Math.max(0, Math.min(time, longest()));
      videos.forEach(function (video) { video.currentTime = Math.min(time, Math.max(0, length(video) - 0.04)); });
      show();
    };
    bar.addEventListener('click', function (event) {
      event.stopPropagation();
      var button = event.target.closest('button');
      if (!button) return;
      var act = button.getAttribute('data-act');
      if (act === 'restart') { seek(0); run(); }
      if (act === 'toggle') { load(); if (videos.every(function (video) { return video.paused; })) run(); else hold(); }
      if (act === 'back') seek((clock().currentTime || 0) - 2);
      if (act === 'forward') seek((clock().currentTime || 0) + 2);
      show();
    });
    slider.addEventListener('input', function () { seek(Number(slider.value) / 1000 * longest()); });
    videos.forEach(function (video) {
      video.loop = false;
      video.addEventListener('ended', function () { if (video === clock() && !holder.hasAttribute('data-held')) { seek(0); run(); } });
    });
    videos.forEach(function (video) {
      ['timeupdate', 'play', 'pause', 'seeked'].forEach(function (name) { video.addEventListener(name, show); });
    });
    var looping = false;
    var tick = function () { if (!looping) return; show(); requestAnimationFrame(tick); };
    holder.addEventListener('pointerenter', function () { if (!looping) { looping = true; requestAnimationFrame(tick); } });
    holder.addEventListener('pointerleave', function () { looping = false; });
    return { show: show, run: run, seek: seek, stop: function () { looping = false; } };
  }

  var cards = Array.prototype.slice.call(document.querySelectorAll('.ex'));
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.filters [role=tab]'));
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var chosen = tab.getAttribute('data-source');
      tabs.forEach(function (other) { other.setAttribute('aria-selected', String(other === tab)); });
      cards.forEach(function (card) { card.hidden = chosen !== 'all' && card.getAttribute('data-source') !== chosen; });
    });
  });
  cards.forEach(function (card) {
    var media = card.querySelector('.ex-media');
    playback(media, media.querySelector('.ex-bar'), Array.prototype.slice.call(media.querySelectorAll('video')));
  });
  var box = document.querySelector('.lightbox');
  if (box && box.showModal) {
    var players = Array.prototype.slice.call(box.querySelectorAll('.lb-body video'));
    var big = playback(box.querySelector('.lb-body'), box.querySelector('.lb-body .ex-bar'), players);
    var at = -1;
    var shown = function () { return cards.filter(function (card) { return !card.hidden; }); };
    var open = function (card) {
      var list = shown();
      at = list.indexOf(card);
      var clips = card.querySelectorAll('video');
      box.querySelector('.lb-title .ex-source').textContent = card.querySelector('.ex-source').textContent;
      box.querySelector('.lb-task').textContent = card.querySelector('.ex-task').textContent;
      box.querySelector('.lb-count').textContent = (at + 1) + ' / ' + list.length;
      players.forEach(function (player, i) {
        player.src = clips[i].getAttribute('data-src');
        player.poster = clips[i].getAttribute('poster');
        player.setAttribute('data-duration', clips[i].getAttribute('data-duration'));
      });
      big.seek(0);
      big.run();
      if (!box.open) box.showModal();
    };
    var step = function (by) { var list = shown(); if (list.length) open(list[(at + by + list.length) % list.length]); };
    cards.forEach(function (card) {
      var media = card.querySelector('.ex-media');
      media.addEventListener('click', function () { open(card); });
      media.querySelector('[data-act=enlarge]').addEventListener('click', function () { open(card); });
    });
    box.querySelector('.lb-close').addEventListener('click', function () { box.close(); });
    Array.prototype.forEach.call(box.querySelectorAll('.lb-step'), function (button) {
      button.addEventListener('click', function () { step(Number(button.getAttribute('data-step'))); });
    });
    box.addEventListener('keydown', function (event) {
      if (event.target.matches && event.target.matches('input[type=range]')) return;
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    });
    box.addEventListener('click', function (event) { if (event.target === box) box.close(); });
    box.addEventListener('close', function () { big.stop(); players.forEach(function (player) { player.pause(); player.removeAttribute('src'); player.load(); }); });
  }

  function bytes(base64) {
    var text = atob(base64), out = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out.buffer;
  }

  function loadScript(src, done, failed) {
    var tag = document.createElement('script');
    tag.src = src;
    tag.onload = done;
    tag.onerror = failed;
    document.head.appendChild(tag);
  }

  var sharedSpeed = 3;

  function viewer(root) {
    var id = root.getAttribute('data-model');
    var view = JSON.parse(root.getAttribute('data-view'));
    var stage = root.querySelector('.stage');
    var wait = root.querySelector('.wait');
    var note = wait.querySelector('span');
    var play = root.querySelector('.play');
    var slider = root.querySelector('input[type=range]');
    var clock = root.querySelector('.time');
    var reset = root.querySelector('.reset');

    function fail(message) { note.textContent = message; }
    if (!window.THREE || !window.WebGLRenderingContext) return fail('This browser cannot show the 3D scene.');

    var THREE = window.THREE;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (error) {
      return fail('This browser cannot show the 3D scene.');
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    var canvas = renderer.domElement;
    stage.insertBefore(canvas, wait);

    var scene = new THREE.Scene();
    var room = new THREE.PMREMGenerator(renderer);
    scene.environment = room.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    var key = new THREE.DirectionalLight(0xfff1e0, 1.45);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 4;
    scene.add(key, key.target);
    scene.add(new THREE.HemisphereLight(0xeef3ff, 0x5c534a, 0.32));

    var camera = new THREE.PerspectiveCamera(view.fov_deg, 4 / 3, 0.02, 60);
    var controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;

    var mixer = null, duration = 0, time = 0, running = true, visible = false, dragging = false, last = 0, speed = sharedSpeed;
    var asked = /[?&]time=([0-9.]+)/.exec(location.search);
    var home = { eye: new THREE.Vector3(), target: new THREE.Vector3() };

    function resize() {
      var width = stage.clientWidth, height = stage.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      var vertical = THREE.MathUtils.degToRad(view.fov_deg);
      var horizontal = 2 * Math.atan(Math.tan(vertical / 2) * view.aspect);
      camera.fov = THREE.MathUtils.radToDeg(Math.max(vertical, 2 * Math.atan(Math.tan(horizontal / 2) / camera.aspect)));
      camera.updateProjectionMatrix();
    }

    function goHome() {
      camera.position.copy(home.eye);
      camera.up.set(0, 1, 0);
      controls.target.copy(home.target);
      controls.update();
    }

    function show() {
      clock.textContent = time.toFixed(1) + ' / ' + duration.toFixed(1) + ' s';
      if (!dragging) slider.value = duration ? String(Math.round(time / duration * 1000)) : '0';
      root.dispatchEvent(new CustomEvent('scene:time', { bubbles: true, detail: duration ? time / duration : 0 }));
    }

    function frame(now) {
      if (!visible) return;
      requestAnimationFrame(frame);
      var step = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (mixer && running && !dragging) {
        time = (time + step * speed) % duration;
        mixer.setTime(time);
        show();
      }
      controls.update();
      renderer.render(scene, camera);
    }

    function build(gltf) {
      scene.add(gltf.scene);
      var shown = new THREE.Box3();
      gltf.scene.traverse(function (node) {
        if (!node.isMesh) return;
        var roomPart = /^room_/.test(node.name) || (node.parent && /^room_/.test(node.parent.name));
        node.castShadow = !roomPart;
        node.receiveShadow = true;
        if (node.material) node.material.envMapIntensity = roomPart ? 0.22 : 0.55;
        if (!roomPart) shown.expandByObject(node);
      });
      var box = new THREE.Box3().setFromObject(gltf.scene);
      var centre = shown.isEmpty() ? box.getCenter(new THREE.Vector3()) : shown.getCenter(new THREE.Vector3());
      var eye = new THREE.Vector3().fromArray(view.eye);
      var ahead = new THREE.Vector3().fromArray(view.ahead).normalize();
      var offset = eye.clone().sub(centre);
      offset.y = 0;
      offset.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(40));
      var reachOut = box.getSize(new THREE.Vector3()).length();
      key.position.copy(centre).addScaledVector(offset, reachOut * 0.6).add(new THREE.Vector3(0, reachOut * 0.9, 0));
      key.target.position.copy(centre);
      var shade = key.shadow.camera;
      shade.left = shade.bottom = -reachOut * 0.6;
      shade.right = shade.top = reachOut * 0.6;
      shade.near = 0.05;
      shade.far = reachOut * 3;
      shade.updateProjectionMatrix();
      var reach = Math.max(centre.clone().sub(eye).dot(ahead), 0.3);
      home.eye.copy(eye);
      home.target.copy(eye).addScaledVector(ahead, reach);
      controls.maxDistance = box.getSize(new THREE.Vector3()).length() * 3 + reach;
      controls.minDistance = 0.05;
      goHome();

      mixer = new THREE.AnimationMixer(gltf.scene);
      gltf.animations.forEach(function (clip) {
        duration = Math.max(duration, clip.duration);
        var action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
      });
      if (asked) {
        time = Math.min(Number(asked[1]), duration - 1e-3);
        running = false;
        play.textContent = 'Play';
      }
      mixer.setTime(time);
      show();
      wait.hidden = true;
      root.classList.add('is-ready');
    }

    play.addEventListener('click', function () {
      running = !running;
      play.textContent = running ? 'Pause' : 'Play';
    });
    slider.addEventListener('input', function () {
      dragging = true;
      time = duration * Number(slider.value) / 1000;
      if (mixer) mixer.setTime(Math.min(time, duration - 1e-4));
      show();
    });
    slider.addEventListener('change', function () { dragging = false; });
    reset.addEventListener('click', goHome);

    var speedBox = root.querySelector('.speed');
    if (speedBox) {
      var speedBtn = speedBox.querySelector('.speed-btn');
      var speedItems = Array.prototype.slice.call(speedBox.querySelectorAll('[data-speed]'));
      var setOpen = function (open) {
        speedBox.classList.toggle('open', open);
        speedBtn.setAttribute('aria-expanded', String(open));
        if (!open) speedBox.classList.add('shut');
      };
      var applySpeed = function (value) {
        speed = value;
        speedBtn.textContent = value + '×';
        speedBtn.setAttribute('aria-label', 'Playback speed, ' + value + '×');
        speedBox.classList.toggle('fast', value !== 1);
        speedItems.forEach(function (item) { item.setAttribute('aria-checked', String(Number(item.getAttribute('data-speed')) === value)); });
      };
      applySpeed(speed);
      document.addEventListener('scene:speed', function (event) { applySpeed(event.detail); });
      speedBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        speedBox.classList.remove('shut');
        setOpen(!speedBox.classList.contains('open'));
      });
      speedItems.forEach(function (item) {
        item.addEventListener('click', function (event) {
          event.stopPropagation();
          sharedSpeed = Number(item.getAttribute('data-speed'));
          document.dispatchEvent(new CustomEvent('scene:speed', { detail: sharedSpeed }));
          setOpen(false);
          speedBtn.focus();
        });
      });
      speedBox.addEventListener('mouseleave', function () {
        if (speedBox.classList.contains('open')) setOpen(false);
        speedBox.classList.remove('shut');
      });
      speedBox.addEventListener('focusout', function (event) {
        if (!speedBox.contains(event.relatedTarget)) { setOpen(false); speedBox.classList.remove('shut'); }
      });
      speedBox.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { setOpen(false); speedBtn.focus(); }
      });
      document.addEventListener('click', function () { if (speedBox.classList.contains('open')) setOpen(false); });
    }
    var slide = root.closest('.scene');
    if (slide) slide.addEventListener('deck:enter', function () {
      if (!running || asked) return;
      time = 0;
      if (mixer) { mixer.setTime(0); show(); }
    });
    window.addEventListener('resize', resize);
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);

    var requested = false;
    function request() {
      if (requested) return;
      requested = true;
      note.textContent = 'Loading the scene…';
      loadScript('assets/models/' + id + '.js', function () {
        var data = window.EXECWORLD_MODELS && window.EXECWORLD_MODELS[id];
        if (!data) return fail('The scene file is missing.');
        new THREE.GLTFLoader().parse(bytes(data), '', build, function () { fail('The scene could not be read.'); });
        delete window.EXECWORLD_MODELS[id];
      }, function () { fail('The scene file is missing.'); });
    }

    function seen(now) {
      visible = now;
      if (now) {
        request();
        resize();
        last = performance.now();
        requestAnimationFrame(frame);
      }
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { seen(entries[entries.length - 1].isIntersecting); },
        { rootMargin: '200px 0px' }).observe(root);
    } else {
      seen(true);
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll('.viewer'), viewer);

  function deck(root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role=tab]'));
    var slides = Array.prototype.slice.call(root.querySelectorAll('.deck-track > .scene'));
    var track = root.querySelector('.deck-track');
    var frame = root.querySelector('.deck-window');
    var current = -1;

    function go(index, focus) {
      index = (index + slides.length) % slides.length;
      if (index === current) return;
      current = index;
      track.style.setProperty('--at', String(index));
      tabs.forEach(function (tab, i) {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
      });
      slides.forEach(function (slide, i) {
        slide.setAttribute('aria-hidden', String(i !== index));
        slide.inert = i !== index;
      });
      if (focus) tabs[index].focus();
      var row = tabs[index].parentNode;
      if (row.scrollWidth > row.clientWidth) {
        var tab = tabs[index];
        var left = tab.offsetLeft - row.offsetLeft, right = left + tab.offsetWidth;
        if (left < row.scrollLeft) row.scrollTo({ left: left, behavior: 'smooth' });
        else if (right > row.scrollLeft + row.clientWidth) row.scrollTo({ left: right - row.clientWidth, behavior: 'smooth' });
      }
      slides[index].dispatchEvent(new CustomEvent('deck:enter'));
    }

    tabs.forEach(function (tab, i) { tab.addEventListener('click', function () { go(i); }); });
    slides.forEach(function (slide, i) {
      slide.addEventListener('scene:time', function (event) { tabs[i].style.setProperty('--played', event.detail.toFixed(4)); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('.deck-step'), function (button) {
      button.addEventListener('click', function () { go(current + Number(button.getAttribute('data-step'))); });
    });
    root.querySelector('[role=tablist]').addEventListener('keydown', function (event) {
      var to = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: slides.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      go(to, true);
    });
    var from = null;
    frame.addEventListener('pointerdown', function (event) {
      from = event.pointerType === 'mouse' || event.target.closest('canvas, input, button') ? null : { x: event.clientX, y: event.clientY };
    });
    frame.addEventListener('pointerup', function (event) {
      if (!from) return;
      var dx = event.clientX - from.x, dy = event.clientY - from.y;
      from = null;
      if (Math.abs(dx) > 56 && Math.abs(dx) > 1.6 * Math.abs(dy)) go(current + (dx < 0 ? 1 : -1));
    });
    frame.addEventListener('scroll', function () { frame.scrollLeft = 0; });

    var wanted = /[?&]scene=([\w-]+)/.exec(location.search);
    var start = wanted ? slides.findIndex(function (slide) { return slide.getAttribute('data-scene') === wanted[1]; }) : 0;
    track.style.transition = 'none';
    go(Math.max(start, 0));
    requestAnimationFrame(function () { track.style.transition = ''; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.deck'), deck);
})();

(function () {
  'use strict';
  Array.prototype.forEach.call(document.querySelectorAll('.copy-btn[data-copy]'), function (btn) {
    var label = btn.querySelector('span');
    var timer;
    function done(text) {
      label.textContent = text;
      btn.classList.toggle('copied', text === 'Copied');
      clearTimeout(timer);
      timer = setTimeout(function () { label.textContent = 'Copy'; btn.classList.remove('copied'); }, 1800);
    }
    btn.addEventListener('click', function () {
      var src = document.getElementById(btn.getAttribute('data-copy'));
      if (!src) return;
      var text = src.textContent;
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { done('Copied'); }, fallback);
      } else fallback();
      function fallback() {
        var area = document.createElement('textarea');
        area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
        document.body.appendChild(area); area.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(area);
        done(ok ? 'Copied' : 'Press Ctrl+C');
        if (!ok) { var r = document.createRange(); r.selectNodeContents(src); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
      }
    });
  });
})();

(function () {
  'use strict';
  // Segmented controls: show the panel whose data-key matches the selected tab.
  Array.prototype.forEach.call(document.querySelectorAll('.seg[data-group]'), function (seg) {
    var group = seg.getAttribute('data-group');
    var tabs = Array.prototype.slice.call(seg.querySelectorAll('button[data-key]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('.seg-panel[data-group="' + group + '"]'));
    function select(key) {
      tabs.forEach(function (tab) { tab.setAttribute('aria-selected', String(tab.getAttribute('data-key') === key)); });
      panels.forEach(function (panel) { panel.hidden = panel.getAttribute('data-key') !== key; });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab.getAttribute('data-key')); });
      tab.addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        var next = tabs[(i + step + tabs.length) % tabs.length];
        next.focus();
        select(next.getAttribute('data-key'));
      });
    });
  });

  // Chart tooltips for bars carrying data-tip.
  var tip = document.createElement('div');
  tip.className = 'viz-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  function place(x, y) {
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(Math.max(8, x - w / 2), document.documentElement.clientWidth - w - 8);
    var top = y - h - 12;
    if (top < 8) top = y + 18;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function showFor(el, x, y) {
    tip.textContent = el.getAttribute('data-tip');
    tip.classList.add('on');
    if (x === undefined) {
      var r = el.getBoundingClientRect();
      x = r.left + r.width / 2; y = r.top;
    }
    place(x, y);
  }
  function hide() { tip.classList.remove('on'); }
  Array.prototype.forEach.call(document.querySelectorAll('.viz-bar[data-tip]'), function (bar) {
    bar.addEventListener('pointermove', function (event) { showFor(bar, event.clientX, event.clientY); });
    bar.addEventListener('pointerleave', hide);
    bar.addEventListener('focus', function () { showFor(bar); });
    bar.addEventListener('blur', hide);
  });
  window.addEventListener('scroll', hide, { passive: true });
})();

(function () {
  'use strict';
  var bar = document.getElementById('topbar');
  var hero = document.querySelector('.links-row');
  if (!bar) return;
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      bar.classList.toggle('on', !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0);
    }).observe(hero);
  } else {
    bar.classList.add('on');
  }
  var links = Array.prototype.slice.call(bar.querySelectorAll('.topbar-nav a[href^="#"]'));
  var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var seen = new Set();
  function mark() {
    var best = -1;
    targets.forEach(function (t, i) { if (t && seen.has(t) && (best < 0 || t.offsetTop >= targets[best].offsetTop)) best = i; });
    links.forEach(function (a, i) { a.classList.toggle('active', i === best); });
    var on = links[best];
    if (on && on.scrollIntoView && bar.classList.contains('on')) {
      var nav = on.parentNode;
      var left = on.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2;
      nav.scrollTo({ left: left, behavior: 'smooth' });
    }
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
      mark();
    }, { rootMargin: '-40% 0px -55% 0px' });
    targets.forEach(function (t) { if (t) io.observe(t); });
  }
})();
