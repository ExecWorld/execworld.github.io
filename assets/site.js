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
    var key = bar.querySelector('[data-act=lock]');
    var length = function (video) { return video.duration || Number(video.getAttribute('data-duration')) || 0; };
    // Locked, the other videos are paced to the first one (the input video), so that all start and end together:
    // each plays at its own length over the input's, and a moment is the same share of every video.
    var locked = false, first = videos[0];
    var share = function (video) { return locked && length(first) && length(video) ? length(video) / length(first) : 1; };
    var pace = function () {
      videos.forEach(function (video) { video.defaultPlaybackRate = video.playbackRate = share(video); });
    };
    var longest = function () { return (locked ? length(first) : Math.max.apply(null, videos.map(length))) || 1; };
    var clock = function () {
      var best = videos[0];
      if (!locked) videos.forEach(function (video) { if (length(video) > length(best)) best = video; });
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
      videos.forEach(function (video) { video.currentTime = Math.min(time * share(video), Math.max(0, length(video) - 0.04)); });
      show();
    };
    var lock = function (on) {
      var at = first.currentTime || 0;
      locked = !!on;
      pace();
      if (key) {
        key.setAttribute('aria-pressed', String(locked));
        key.title = locked
          ? 'Sync play is on: the rendered video is paced to the input video, so both start and end together. Press to play each at its own speed.'
          : 'Sync play is off: each video plays at its own speed. Press to pace the rendered video to the input video.';
        key.querySelector('span').textContent = locked ? 'Sync play on' : 'Sync play off';
      }
      seek(at);
    };
    // An action on the shared bar takes back a video that was paused on its own; it says whether any was playing.
    var together = function () {
      var going = videos.some(function (video) { return !video.paused; });
      videos.forEach(function (video) { video.removeAttribute('data-alone'); });
      return going;
    };
    bar.addEventListener('click', function (event) {
      event.stopPropagation();
      var button = event.target.closest('button');
      if (!button) return;
      var going = together();
      var act = button.getAttribute('data-act');
      if (act === 'restart') { seek(0); run(); }
      if (act === 'toggle') { load(); if (going) hold(); else run(); }
      // Moved together, the videos also go on together.
      if (act === 'back') { seek((clock().currentTime || 0) - 2); if (going) run(); }
      if (act === 'forward') { seek((clock().currentTime || 0) + 2); if (going) run(); }
      if (act === 'lock') { lock(!locked); if (going) run(); }
      show();
    });
    slider.addEventListener('input', function () {
      var going = together();
      seek(Number(slider.value) / 1000 * longest());
      if (going) run();
    });
    videos.forEach(function (video) {
      video.loop = false;
      video.addEventListener('ended', function () {
        if (video !== clock() || holder.hasAttribute('data-held')) return;
        if (!videos.some(function (other) { return other.hasAttribute('data-alone'); })) { seek(0); run(); return; }
        // A video that was paused on its own stays where it is; the others start over.
        videos.forEach(function (other) {
          if (other.hasAttribute('data-alone')) return;
          other.currentTime = 0;
          var started = other.play();
          if (started && started.catch) started.catch(function () {});
        });
        show();
      });
    });
    videos.forEach(function (video) {
      ['timeupdate', 'play', 'pause', 'seeked'].forEach(function (name) { video.addEventListener(name, show); });
      // The lengths are exact once a file is read.
      video.addEventListener('loadedmetadata', pace);
    });
    var looping = false;
    var tick = function () { if (!looping) return; show(); requestAnimationFrame(tick); };
    holder.addEventListener('pointerenter', function () { if (!looping) { looping = true; requestAnimationFrame(tick); } });
    holder.addEventListener('pointerleave', function () { looping = false; });
    return { show: show, run: run, seek: seek, together: together, lock: lock, stop: function () { looping = false; } };
  }

  // One video's own controls: play or pause it and move through it, whatever the videos beside it do.
  function icon(path) {
    var space = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(space, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var shape = document.createElementNS(space, 'path');
    shape.setAttribute('d', path);
    svg.appendChild(shape);
    return svg;
  }
  function solo(video, name, peers, holder) {
    var bar = document.createElement('div');
    bar.className = 'solo-bar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Playback of ' + name);
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.setAttribute('data-act', 'toggle');
    toggle.appendChild(icon('M7 5h3.5v14H7zM13.5 5H17v14h-3.5z'));
    toggle.appendChild(icon('M8 5v14l11-7z'));
    var slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = '0';
    slider.setAttribute('aria-label', 'Time in ' + name);
    var now = document.createElement('span');
    now.className = 'ex-now';
    var rate = document.createElement('span');
    rate.className = 'solo-rate';
    rate.hidden = true;
    bar.appendChild(toggle); bar.appendChild(slider); bar.appendChild(rate); bar.appendChild(now);

    var length = function () { return video.duration || Number(video.getAttribute('data-duration')) || 0; };
    var load = function () { if (!video.src && video.getAttribute('data-src')) video.src = video.getAttribute('data-src'); };
    var play = function () { var started = video.play(); if (started && started.catch) started.catch(function () {}); };
    var show = function () {
      var time = video.currentTime || 0, whole = length();
      slider.value = String(whole ? Math.round(1000 * time / whole) : 0);
      now.textContent = time.toFixed(1) + ' s';
      if (video.paused) bar.setAttribute('data-paused', ''); else bar.removeAttribute('data-paused');
      toggle.setAttribute('aria-label', (video.paused ? 'Play ' : 'Pause ') + name);
      toggle.title = video.paused ? 'Play' : 'Pause';
      if (holder) holder.style.setProperty('--played', whole ? (time / whole).toFixed(4) : '0');
    };
    var flip = function () {
      load();
      if (video.paused) {
        video.removeAttribute('data-alone');
        if (holder) holder.removeAttribute('data-held');
        if (length() && video.currentTime >= length() - 0.05) video.currentTime = 0;
        play();
      } else {
        // Paused by hand, it is not started again by the page or by the videos beside it.
        video.setAttribute('data-alone', '');
        if (holder) holder.setAttribute('data-held', '');
        video.pause();
      }
    };
    bar.addEventListener('click', function (event) {
      event.stopPropagation();
      if (event.target.closest('button')) flip();
    });
    video.addEventListener('click', function (event) { event.stopPropagation(); flip(); });
    slider.addEventListener('input', function () {
      load();
      if (length()) video.currentTime = Math.min(Number(slider.value) / 1000 * length(), Math.max(0, length() - 0.04));
      show();
    });
    ['timeupdate', 'pause', 'seeked', 'loadedmetadata', 'emptied'].forEach(function (name) { video.addEventListener(name, show); });
    video.addEventListener('ratechange', function () {
      // Not at its own speed: the bar says by how much.
      rate.hidden = Math.abs(video.playbackRate - 1) < 0.005;
      rate.textContent = '\u00d7' + video.playbackRate.toFixed(2);
      rate.title = 'Played at ' + video.playbackRate.toFixed(2) + ' times its own speed';
    });
    var tick = function () { if (video.paused) return; show(); requestAnimationFrame(tick); };
    video.addEventListener('play', function () { show(); requestAnimationFrame(tick); });
    video.addEventListener('ended', function () {
      // Played to its end while the others stand still, it starts over on its own.
      if (peers.some(function (other) { return !other.paused; })) return;
      video.currentTime = 0;
      play();
    });
    show();
    return bar;
  }

  // The input video of a 3D scene has its own controls; a line along its lower edge shows where it is.
  Array.prototype.forEach.call(document.querySelectorAll('.scene .clip'), function (clip) {
    var video = clip.querySelector('video');
    if (!video) return;
    var line = document.createElement('i');
    line.className = 'clip-line';
    clip.appendChild(line);
    clip.appendChild(solo(video, 'the input video', [], clip));
  });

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
    var both = box.querySelector('.lb-body > .ex-bar');
    var label = document.createElement('span');
    label.className = 'lb-both';
    label.textContent = 'Both';
    both.insertBefore(label, both.firstChild);
    // Sync play paces the rendered video to the input video; the enlarged pair opens with it on.
    var key = document.createElement('button');
    key.type = 'button';
    key.className = 'lb-lock';
    key.setAttribute('data-act', 'lock');
    key.setAttribute('aria-pressed', 'false');
    key.appendChild(icon('M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z'));
    key.appendChild(document.createElement('span'));
    both.insertBefore(key, label.nextSibling);
    var big = playback(box.querySelector('.lb-body'), both, players);
    // Each of the two videos also has controls of its own above it; the bar below moves both.
    players.forEach(function (player, i) {
      var others = players.filter(function (other) { return other !== player; });
      player.parentNode.insertBefore(solo(player, i ? 'the ExecWorld video' : 'the input video', others, null), player);
    });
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
      big.together();
      // Opened, the pair is locked; while browsing it keeps what was chosen. The pace is that of this pair.
      big.lock(box.open ? key.getAttribute('aria-pressed') === 'true' : true);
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

  var sharedSpeed = 2;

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
    // A scene may ask for its last frame to be held before the clip starts over (data-rest, in clip seconds):
    // the feedback returned at the end of the episode is listed during that time.
    var rested = 0;
    var rest = function () { return Number(root.getAttribute('data-rest')) || 0; };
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

    function setRunning(now) {
      running = now;
      play.textContent = running ? 'Pause' : 'Play';
      root.dispatchEvent(new CustomEvent('scene:state', { bubbles: true, detail: { running: running } }));
    }

    // Parts of the scene that a feedback item names are outlined with a box that follows them.
    var parts = {}, outlines = [];
    function outline(list) {
      outlines.forEach(function (box) { scene.remove(box); box.geometry.dispose(); box.material.dispose(); });
      outlines = [];
      (list || []).forEach(function (entry) {
        var part = parts[entry.node];
        if (!part) return;
        var box = new THREE.BoxHelper(part, new THREE.Color(entry.color));
        box.material.depthTest = false;
        box.material.transparent = true;
        box.material.toneMapped = false;
        box.renderOrder = 5;
        scene.add(box);
        outlines.push(box);
      });
    }
    var wanted = null;
    root.addEventListener('scene:focus', function (event) {
      wanted = event.detail;
      if (mixer) outline(wanted);
    });
    root.addEventListener('scene:seek', function (event) {
      time = duration ? Math.max(0, Math.min(event.detail.time, duration - 1e-3)) : event.detail.time;
      rested = 0;
      if (event.detail.pause) setRunning(false);
      if (mixer) mixer.setTime(time);
      show();
    });

    function frame(now) {
      if (!visible) return;
      requestAnimationFrame(frame);
      var step = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (mixer && running && !dragging) {
        var end = duration - 1e-3;
        if (time < end) {
          time = Math.min(time + step * speed, end);
          rested = 0;
          mixer.setTime(time);
          show();
        } else if (rested < rest()) {
          rested += step * speed;
          root.dispatchEvent(new CustomEvent('scene:rest', { detail: Math.min(rested / rest(), 1) }));
        } else {
          time = rested = 0;
          mixer.setTime(0);
          show();
        }
      }
      controls.update();
      for (var i = 0; i < outlines.length; i++) outlines[i].update();
      renderer.render(scene, camera);
    }

    function build(gltf) {
      scene.add(gltf.scene);
      var shown = new THREE.Box3();
      gltf.scene.traverse(function (node) {
        if (node.name) parts[node.name] = node;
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
        setRunning(false);
      }
      time = Math.min(time, duration - 1e-3);
      mixer.setTime(time);
      show();
      if (wanted) outline(wanted);
      wait.hidden = true;
      root.classList.add('is-ready');
    }

    play.addEventListener('click', function () { setRunning(!running); });
    slider.addEventListener('input', function () {
      dragging = true;
      rested = 0;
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
      time = rested = 0;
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

  // Execution feedback at key frames: assets/feedback.js holds, per scene, records quoted from the run.
  var KINDS = {
    V: { name: 'Visual consistency', token: '--fv' },
    P: { name: 'Physical validity', token: '--fp' },
    T: { name: 'Task constraints', token: '--ft' }
  };
  var STATES = { pass: 'pass', met: 'met', warn: 'warn', fail: 'fail', unmet: 'unmet', not_measured: 'not measured' };
  var CHANGED = { world: 'world model', policy: 'policy' };
  // While the panel follows the clip, an entry is shown for at least this long, in seconds of the clip.
  var DWELL = 0.9;
  // Between two pictures, and under a picture for its label (px; assets/style.css keeps the same).
  var GAP = 8, LABEL = 20;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function seconds(value) { return value.toFixed(2) + ' s'; }

  function codeLine(line) {
    var row = el('span', 'ln');
    row.style.setProperty('--d', line[0]);
    line[1].forEach(function (token) {
      var span = el('span', 't-' + token[0] + (token[1] === 'null' ? ' t-null' : ''));
      // A prim path may break after a slash, never inside a name.
      token[1].split('/').forEach(function (piece, i) {
        if (i) { span.appendChild(document.createTextNode('/')); span.appendChild(document.createElement('wbr')); }
        span.appendChild(document.createTextNode(piece));
      });
      row.appendChild(span);
    });
    return row;
  }

  // A record is read a page at a time. A page is a run of rendered lines; costs[k] is what it costs to start a page
  // at line k. The pages are as few as the box allows; among those, the cuts are the cheapest, and the pages are
  // filled evenly.
  function paginate(costs, room) {
    var count = costs.length, best = [];
    best[count] = [0, 0, 0, count];
    for (var i = count - 1; i >= 0; i--) {
      for (var j = i + 1; j <= Math.min(count, i + room); j++) {
        var rest = best[j], spare = room - (j - i);
        var plan = [rest[0] + 1, rest[1] + (j === count ? 0 : costs[j]), rest[2] + spare * spare, j];
        var old = best[i];
        if (!old || plan[0] < old[0] || (plan[0] === old[0] && (plan[1] < old[1] || (plan[1] === old[1] && plan[2] < old[2])))) best[i] = plan;
      }
    }
    var pages = [];
    for (var start = 0; start < count; start = best[start][3]) pages.push([start, best[start][3]]);
    return pages.length ? pages : [[0, 0]];
  }

  function gauge(data) {
    // The measured value against its limit, on one scale; the tick is the limit.
    var over = data.value > data.limit;
    var top = over ? data.value : data.limit / 0.8;
    var box = el('div', 'fb-gauge' + (over ? ' over' : ''));
    var bar = el('span', 'fb-bar');
    var fill = el('i');
    fill.style.width = (100 * data.value / top).toFixed(2) + '%';
    var tick = el('b');
    tick.style.left = (100 * data.limit / top).toFixed(2) + '%';
    bar.appendChild(fill);
    bar.appendChild(tick);
    box.appendChild(bar);
    var text = el('span', 'fb-ratio');
    text.appendChild(el('b', '', String(data.shown[0])));
    text.appendChild(document.createTextNode(' / ' + data.shown[1]));
    text.title = 'Measured value / limit';
    box.appendChild(text);
    return box;
  }

  // What the padding and the border of a box take from its height, and from its width.
  function frameOf(node) {
    var space = getComputedStyle(node), size = function (name) { return parseFloat(space[name]) || 0; };
    return {
      high: size('paddingTop') + size('paddingBottom') + size('borderTopWidth') + size('borderBottomWidth'),
      wide: size('paddingLeft') + size('paddingRight') + size('borderLeftWidth') + size('borderRightWidth')
    };
  }

  function swatch(kind) {
    var node = el('i');
    node.style.background = 'var(' + KINDS[kind].token + ')';
    return node;
  }

  function feedback(panel) {
    var id = panel.getAttribute('data-feedback');
    var data = window.EXECWORLD_FEEDBACK && window.EXECWORLD_FEEDBACK[id];
    var slide = panel.closest('.scene');
    var root = slide && slide.querySelector('.viewer');
    if (!data || !root) return;
    var frames = data.frames;
    var side = panel.parentNode;
    var style = getComputedStyle(document.documentElement);
    var colour = function (kind) { return style.getPropertyValue(KINDS[kind].token).trim() || '#888'; };

    // What a key frame holds, in reading order: each feedback item, and after it the revision made on that point.
    // Every one of them is shown alone.
    var entries = frames.map(function (frame) {
      var list = [];
      frame.items.forEach(function (item) {
        var caps = item.blocks.map(function (part) { return part.cap; });
        var parts = item.blocks, first = Math.max(0, caps.indexOf('measured'));
        if (item.figs) {
          // The pictures the record was measured on come first; the record is then one tab among them.
          var record = item.blocks.map(function (part) { return part.cap ? part : { cap: 'measured', lines: part.lines }; });
          parts = [item.figs[0]].concat(record, item.figs.slice(1));
          first = 0;
        }
        list.push({ item: item, parts: parts, part: first, change: null });
        if (item.revise) list.push({ item: item, parts: item.revise.parts, part: 0, change: item.revise });
      });
      return list;
    });
    var title = function (change) { return change.planned ? 'Planned revision' : 'Revision'; };

    // While the clip plays, the entries of a key frame take turns until the next key frame; when that is too
    // short for all of them, the first ones are shown. Those of the last key frame take their turns while the
    // clip rests on its last frame.
    var last = frames.length - 1;
    var turns = frames.map(function (frame, f) {
      if (f === last) return { from: frame.at, each: Infinity, shown: 1 };
      var room = frames[f + 1].at - frame.at;
      var shown = Math.max(1, Math.min(entries[f].length, Math.floor(room / DWELL)));
      return { from: frame.at, each: room / shown, shown: shown };
    });
    root.setAttribute('data-rest', Math.min(9, Math.max(4.8, entries[last].length * 2 * DWELL)).toFixed(1));

    // Beside the input video: the key frame, and the list of what was returned there.
    var nav = el('div', 'fb-nav');
    var key = el('div', 'fb-key');
    key.appendChild(el('span', 'fb-title', 'Key frame'));
    var sync = el('span', 'fb-sync live');
    var syncWord = el('span', '', 'following');
    sync.appendChild(syncWord);
    key.appendChild(sync);
    var stepper = el('div', 'fb-step');
    var back = el('button', '', '‹'), next = el('button', '', '›'), count = el('span', 'fb-count');
    back.type = next.type = 'button';
    back.setAttribute('aria-label', 'Previous key frame');
    next.setAttribute('aria-label', 'Next key frame');
    stepper.appendChild(back); stepper.appendChild(count); stepper.appendChild(next);
    key.appendChild(stepper);
    nav.appendChild(key);

    // The lists of all key frames share one cell, so the block keeps the height of the longest of them.
    var stack = el('div', 'fb-frames');
    var panes = frames.map(function (frame, f) {
      var pane = el('div', 'fb-frame' + (entries[f].length < 3 ? ' few' : ''));
      pane.appendChild(el('p', 'fb-label', frame.label));
      var list = el('div', 'fb-index');
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-orientation', 'vertical');
      list.setAttribute('aria-label', 'Feedback at key frame ' + (f + 1) + ', ' + frame.label);
      entries[f].forEach(function (entry, e) {
        var tab = el('button', 'fb-entry' + (entry.change ? ' is-rev' : ''));
        tab.type = 'button';
        tab.tabIndex = -1;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', 'false');
        if (entry.change) {
          tab.appendChild(el('span', 'fb-rev-mark', '↳'));
          tab.appendChild(el('span', 'nm', title(entry.change) + ' · ' + CHANGED[entry.change.target]));
        } else {
          tab.appendChild(swatch(entry.item.type));
          tab.appendChild(el('span', 'nm', entry.item.name));
          tab.title = entry.item.name;
          if (entry.item.status) {
            var mini = el('span', 'fb-state mini is-' + entry.item.status);
            mini.setAttribute('aria-label', STATES[entry.item.status] || entry.item.status);
            tab.appendChild(mini);
          }
        }
        tab.addEventListener('click', function () { select(f, e); pin(); });
        entry.tab = tab;
        list.appendChild(tab);
      });
      pane.appendChild(list);
      stack.appendChild(pane);
      return pane;
    });
    nav.appendChild(stack);
    side.insertBefore(nav, panel);

    var clip = side.querySelector('.clip');
    var shape = clip && /([\d.]+)\s*\/\s*([\d.]+)/.exec(clip.style.aspectRatio || '');
    if (shape) side.style.setProperty('--ar', (Number(shape[1]) / Number(shape[2])).toFixed(4));
    side.classList.add('has-fb');
    // The video's box is as tall as this block, and as wide as its shape then asks for.
    var fit = function () { side.style.setProperty('--row', nav.offsetHeight + 'px'); };
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(nav);

    var view = el('div', 'fb-view');
    view.setAttribute('role', 'tabpanel');
    panel.appendChild(view);

    // Marks on the viewer's time slider, one group per key frame, one square per kind of feedback returned there.
    var slider = root.querySelector('.bar input[type=range]');
    var track = el('div', 'track');
    slider.parentNode.insertBefore(track, slider);
    track.appendChild(slider);
    var marks = frames.map(function (frame, index) {
      var mark = el('button', 'mark');
      mark.type = 'button';
      mark.tabIndex = -1;
      mark.style.setProperty('--at', (frame.seek / data.duration).toFixed(4));
      mark.title = frame.label;
      mark.setAttribute('aria-label', 'Key frame ' + (index + 1) + ': ' + frame.label);
      var seen = {};
      frame.items.forEach(function (item) {
        if (seen[item.type]) return;
        seen[item.type] = true;
        mark.appendChild(swatch(item.type));
      });
      mark.addEventListener('click', function () { choose(index); });
      track.appendChild(mark);
      return mark;
    });

    var at = -1, pick = 0, running = true, relay = null;

    function focus() {
      syncWord.textContent = running ? 'following' : 'paused';
      sync.classList.toggle('live', running);
      back.disabled = at <= 0;
      next.disabled = at >= frames.length - 1;
      // Outline what the shown record names, but not while the clip plays past it.
      var list = [];
      if (at >= 0 && !running) {
        var item = entries[at][pick].item;
        item.nodes.forEach(function (node) { list.push({ node: node, color: colour(item.type) }); });
      }
      root.dispatchEvent(new CustomEvent('scene:focus', { detail: list }));
    }

    // The record card: one feedback item or one revision, and of its records one, a page at a time.
    function render() {
      var entry = entries[at][pick], item = entry.item, change = entry.change;
      view.textContent = '';
      view.setAttribute('aria-label', (change ? title(change) + ', ' : '') + item.name);
      view.classList.toggle('is-rev', !!change);
      view.setAttribute('data-kind', change ? 'R' : item.type);

      var top = el('div', 'fb-top');
      top.appendChild(el('span', 'fb-what', change ? title(change) : 'Feedback'));
      var kind = el('span', 'fb-kind');
      if (change) {
        kind.appendChild(el('span', 'fb-rev-mark', '↳'));
        kind.appendChild(document.createTextNode(CHANGED[change.target]));
      } else {
        kind.appendChild(swatch(item.type));
        kind.appendChild(document.createTextNode(KINDS[item.type].name));
      }
      top.appendChild(kind);
      if (!change && item.t !== null && item.t !== undefined) {
        var when = el('span', 'fb-when', seconds(item.t));
        when.title = 'Simulation time of this record';
        top.appendChild(when);
      }
      if (!change && item.status) top.appendChild(el('span', 'fb-state is-' + item.status, STATES[item.status] || item.status));
      view.appendChild(top);
      view.appendChild(el('h4', 'fb-name', item.name));
      var rule = el('p', 'fb-rule');
      if (change) {
        rule.textContent = change.planned
          ? 'The agent’s record of the change it planned next on this point.'
          : 'The agent’s record of a change it made on this point earlier in the run.';
      } else if (item.rule) {
        rule.innerHTML = item.rule;
      }
      if (rule.firstChild) view.appendChild(rule);
      if (!change && item.gauge) view.appendChild(gauge(item.gauge));

      var named = entry.parts.some(function (part) { return part.cap; });
      var drawn = entry.parts.some(function (part) { return part.pages; });
      var tools = el('div', 'fb-tools');
      var tabs = el('div', 'fb-tabs');
      tabs.setAttribute('role', 'tablist');
      var pager = el('div', 'fb-pager');
      var range = el('span', 'fb-range');
      var up = el('button', '', '‹'), down = el('button', '', '›');
      up.type = down.type = 'button';
      up.setAttribute('aria-label', 'Previous page of this record');
      down.setAttribute('aria-label', 'Next page of this record');
      pager.appendChild(range); pager.appendChild(up); pager.appendChild(down);
      if (named) tools.appendChild(tabs);
      tools.appendChild(pager);
      view.appendChild(tools);
      var box = el('div', 'fb-code' + (named ? ' has-tabs' : ''));
      var pane = el('div', 'fb-page');
      var pre = el('pre');
      pane.appendChild(pre);
      box.appendChild(pane);
      var fig = el('div', 'fb-fig');
      fig.hidden = true;
      // The box is as tall as the page it shows; the room is what a page may take.
      var room = el('div', 'fb-room');
      room.appendChild(box);
      room.appendChild(fig);
      view.appendChild(room);

      // When the room holds all the records of the entry, they are shown together, each under its name;
      // otherwise one is shown and the others are a click away.
      var stack = null;
      function together() {
        if (!named || drawn) return false;
        if (!stack) {
          stack = el('div', 'fb-stack');
          entry.parts.forEach(function (part) {
            var group = el('div', 'fb-part');
            group.appendChild(el('span', 'fb-cap', part.cap));
            var whole = el('div', 'fb-code has-tabs');
            var text = el('pre');
            part.lines.forEach(function (line) { text.appendChild(codeLine(line)); });
            whole.appendChild(text);
            group.appendChild(whole);
            stack.appendChild(group);
          });
          room.appendChild(stack);
        }
        tools.hidden = box.hidden = true;
        stack.hidden = false;
        if (stack.getBoundingClientRect().height <= room.clientHeight + 0.5) return true;
        stack.hidden = true;
        box.hidden = false;
        return false;
      }

      // A record in text is laid out once; a page is a window onto it, cut between rendered lines.
      function text(lines) {
        var rows = lines.map(codeLine), owner = [0], pages = [[0, 0]], page = 0, unit = 18;
        pre.textContent = '';
        rows.forEach(function (row) { pre.appendChild(row); });
        function turn(to) {
          page = Math.max(0, Math.min(pages.length - 1, to));
          var from = pages[page][0], upto = pages[page][1];
          pane.style.height = ((upto - from) * unit) + 'px';
          pre.style.marginTop = (-from * unit) + 'px';
          var first = owner[from] + 1, last = owner[Math.max(from, upto - 1)] + 1;
          range.textContent = (first === last ? 'line ' + first : 'lines ' + first + '–' + last) + ' of ' + lines.length;
          up.disabled = page === 0;
          down.disabled = page === pages.length - 1;
        }
        function lay() {
          fig.hidden = true;
          box.hidden = false;
          if (together()) return;
          var first = pages[page][0];
          unit = parseFloat(getComputedStyle(pre).lineHeight) || 18;
          var edge = frameOf(box).high;
          // Closing a bracket at the top of a page, or cutting through a wrapped string, is what a cut avoids most.
          var costs = [];
          owner = [];
          rows.forEach(function (row, i) {
            var spans = Math.max(1, Math.round(row.getBoundingClientRect().height / unit));
            for (var k = 0; k < spans; k++) {
              owner.push(i);
              costs.push(lines[i][0] + (k ? 6 : /^[\]}]/.test(lines[i][1][0][1]) ? 8 : 0));
            }
          });
          var cut = function () { return paginate(costs, Math.max(1, Math.floor((room.clientHeight - edge) / unit + 0.02))); };
          // The page turner takes a row of its own only when the record does not fit without it.
          pager.hidden = true;
          tools.hidden = !named;
          pages = cut();
          if (pages.length > 1) {
            pager.hidden = tools.hidden = false;
            pages = cut();
          }
          page = 0;
          for (var i = 0; i < pages.length; i++) if (pages[i][0] <= first) page = i;
          turn(page);
        }
        return { lay: lay, turn: function (by) { turn(page + by); } };
      }

      // A record in pictures: files the run's tool calls wrote, a page for each call.
      function pictures(part) {
        var page = -1, sheet = null, head = null, shots = null, cells = [];
        function fit() {
          // The pictures of a page share one height, in as many rows as shows them largest.
          var edge = frameOf(fig);
          var wide = room.clientWidth - edge.wide;
          var high = room.clientHeight - edge.high - head.offsetHeight - GAP;
          var views = sheet.views, best = null;
          for (var rows = 1; rows <= views.length; rows++) {
            var per = Math.ceil(views.length / rows);
            var height = (high - (rows - 1) * GAP) / rows - LABEL;
            for (var k = 0; k < views.length; k += per) {
              var shape = 0, count = 0;
              for (var m = k; m < Math.min(views.length, k + per); m++) { shape += views[m].w / views[m].h; count++; }
              height = Math.min(height, (wide - (count - 1) * GAP) / shape);
            }
            if (!best || height > best.height + 0.5) best = { height: height, per: per };
          }
          var natural = Math.max.apply(null, views.map(function (shot) { return shot.h; }));
          var tall = Math.max(36, Math.floor(Math.min(best.height, natural * 1.25)));
          shots.textContent = '';
          var row = null;
          cells.forEach(function (cell, i) {
            if (i % best.per === 0) { row = el('div', 'fb-row'); shots.appendChild(row); }
            var img = cell.querySelector('img');
            img.style.height = tall + 'px';
            img.style.width = cell.style.width = Math.floor(tall * views[i].w / views[i].h) + 'px';
            row.appendChild(cell);
          });
        }
        function turn(to) {
          to = Math.max(0, Math.min(part.pages.length - 1, to));
          if (to !== page) {
            page = to;
            sheet = part.pages[page];
            fig.textContent = '';
            head = el('p', 'fb-call');
            head.appendChild(el('b', '', part.call));
            if (sheet.code) {
              var code = el('code');
              sheet.code.forEach(function (token) { code.appendChild(el('span', 't-' + token[0], token[1])); });
              head.appendChild(code);
            } else if (sheet.note) {
              head.appendChild(el('span', '', sheet.note));
            }
            fig.appendChild(head);
            shots = el('div', 'fb-shots');
            fig.appendChild(shots);
            cells = sheet.views.map(function (shot) {
              var cell = el('figure', 'fb-shot');
              var link = el('a');
              link.href = shot.src;
              link.target = '_blank';
              link.rel = 'noopener';
              link.title = 'Open the picture';
              var img = new Image();
              img.alt = part.call + ', ' + shot.label;
              img.decoding = 'async';
              img.src = shot.src;
              link.appendChild(img);
              cell.appendChild(link);
              cell.appendChild(el('figcaption', '', shot.label));
              return cell;
            });
          }
          fit();
          range.textContent = (page + 1) + ' / ' + part.pages.length;
          up.disabled = page === 0;
          down.disabled = page === part.pages.length - 1;
        }
        function lay() {
          if (stack) stack.hidden = true;
          box.hidden = true;
          fig.hidden = tools.hidden = false;
          pager.hidden = part.pages.length < 2;
          turn(Math.max(page, 0));
        }
        return { lay: lay, turn: function (by) { turn(page + by); } };
      }

      var reader = null;
      function open(index) {
        entry.part = index;
        Array.prototype.forEach.call(tabs.children, function (tab, i) { tab.setAttribute('aria-selected', String(i === index)); });
        var part = entry.parts[index];
        reader = part.pages ? pictures(part) : text(part.lines);
        reader.lay();
      }
      if (named) entry.parts.forEach(function (part, i) {
        var tab = el('button', '', part.cap);
        tab.type = 'button';
        tab.setAttribute('role', 'tab');
        tab.addEventListener('click', function () { open(i); pin(); });
        tabs.appendChild(tab);
      });
      up.addEventListener('click', function () { reader.turn(-1); pin(); if (up.disabled) down.focus(); });
      down.addEventListener('click', function () { reader.turn(1); pin(); if (down.disabled) up.focus(); });
      relay = function () { reader.lay(); };
      open(entry.part);
    }

    function select(frame, entry) {
      if (frame !== at) {
        at = frame;
        count.textContent = (frame + 1) + ' / ' + frames.length;
        panes.forEach(function (pane, i) { pane.classList.toggle('is-on', i === frame); });
        marks.forEach(function (mark, i) { mark.classList.toggle('on', i === frame); });
      }
      pick = Math.max(0, Math.min(entries[at].length - 1, entry));
      entries[at].forEach(function (other, i) {
        other.tab.setAttribute('aria-selected', String(i === pick));
        other.tab.tabIndex = i === pick ? 0 : -1;
      });
      render();
      focus();
    }

    // Reading a record stops the clip at its key frame. The clip's own report of that jump is not followed.
    var mine = false;
    function seek(time) {
      mine = true;
      root.dispatchEvent(new CustomEvent('scene:seek', { detail: { time: time, pause: true } }));
      mine = false;
    }

    function pin() {
      if (running) seek(frames[at].seek);
    }

    function choose(index) {
      index = Math.max(0, Math.min(frames.length - 1, index));
      seek(frames[index].seek);
      select(index, 0);
    }

    back.addEventListener('click', function () { choose(at - 1); if (back.disabled) next.focus(); });
    next.addEventListener('click', function () { choose(at + 1); if (next.disabled) back.focus(); });
    nav.addEventListener('keydown', function (event) {
      var inList = event.target.classList.contains('fb-entry');
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        choose(at + (event.key === 'ArrowLeft' ? -1 : 1));
        if (inList) entries[at][pick].tab.focus();
      } else if (inList && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        select(at, pick + (event.key === 'ArrowUp' ? -1 : 1));
        pin();
        entries[at][pick].tab.focus();
      }
    });

    // The panel follows the clip. Paused, it keeps the record being read until another key frame is reached.
    root.addEventListener('scene:state', function (event) {
      running = event.detail.running;
      focus();
    });
    var loaded = false;
    slide.addEventListener('scene:time', function (event) {
      if (mine) return;
      if (!loaded) {
        // The pictures the clip will pass are fetched ahead, so that a turn does not show an empty frame.
        loaded = true;
        entries.forEach(function (list) {
          list.forEach(function (entry) {
            var part = entry.parts[entry.part];
            if (part.pages) part.pages[0].views.forEach(function (shot) { new Image().src = shot.src; });
          });
        });
      }
      var now = event.detail * data.duration + 1e-3, frame = 0;
      for (var i = 0; i < frames.length; i++) if (frames[i].at <= now) frame = i;
      if (!running && frame === at) return;
      var turn = turns[frame];
      var entry = Math.max(0, Math.min(turn.shown - 1, Math.floor((now - turn.from) / turn.each)));
      // Within a key frame the turns only go on: an entry chosen by hand is not left for an earlier one.
      if (frame !== at || entry > pick) select(frame, entry);
    });
    root.addEventListener('scene:rest', function (event) {
      var count = entries[last].length, entry = Math.min(count - 1, Math.floor(event.detail * count));
      if (at !== last || entry > pick) select(last, entry);
    });

    panel.hidden = false;
    select(0, 0);
    // The pages depend on the room the card has; they are cut again when that changes.
    if ('ResizeObserver' in window) new ResizeObserver(function () { if (relay) relay(); }).observe(panel);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (relay) relay(); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.fb[data-feedback]'), feedback);

  function deck(root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('.deck-tab'));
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

(function () {
  'use strict';
  // The model a method ran on is marked with the colour of its maker.
  var makers = [[/^claude\b/i, 'anthropic'], [/^(chat)?gpt\b/i, 'openai']];
  Array.prototype.forEach.call(document.querySelectorAll('.viz-label small, .rtable tbody th small'), function (tag) {
    var name = tag.textContent.trim();
    makers.forEach(function (maker) { if (maker[0].test(name)) tag.setAttribute('data-maker', maker[1]); });
  });
})();

(function () {
  'use strict';
  // A level of feedback opens its feedback items.
  Array.prototype.forEach.call(document.querySelectorAll('.level-open'), function (button) {
    var box = document.getElementById(button.getAttribute('data-level'));
    if (!box || !box.showModal) { button.hidden = true; return; }
    button.addEventListener('click', function () {
      box.showModal();
      box.querySelector('.lev-body').scrollTop = 0;
    });
    box.querySelector('.lev-close').addEventListener('click', function () { box.close(); });
    box.addEventListener('click', function (event) { if (event.target === box) box.close(); });
  });
})();

(function () {
  'use strict';
  // Decoration: a few plain shapes in the margins beside the page column, below the abstract. Where they go is
  // read off the page: a window as high as the viewport is moved down the page, and the share of it that real or
  // rendered pictures fill (images, videos, the 3D scenes) is measured. Shapes go where that share is smallest,
  // at least a viewport apart, on alternating sides, and never on content. Which shape comes where is drawn from a fixed seed; change SEED for another draw.
  var SEED = 20261214, MOST = 7, DENSE = 0.12;
  var PICTURES = 'img, video, canvas, .stage';
  var SHAPES = ['square', 'tri', 'hatch', 'dots', 'plus', 'arcs', 'zig', 'axis', 'half', 'ring', 'bars'];
  var page = document.querySelector('.page'), above = document.getElementById('abstract');
  if (!page || !above || !document.getElementById('deco-globe')) return;
  var state = SEED;
  var random = function () {  // mulberry32
    state = (state + 0x6D2B79F5) | 0;
    var t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  var pick = function (list) { return list[Math.floor(random() * list.length)]; };
  var bag = SHAPES.slice();
  for (var i = bag.length - 1; i > 0; i--) { var k = Math.floor(random() * (i + 1)); var held = bag[i]; bag[i] = bag[k]; bag[k] = held; }
  var NS = 'http://www.w3.org/2000/svg';
  // The shapes are made once; a pass over the page only moves them. The globe with its satellite comes first.
  var pool = ['globe'].concat(bag).slice(0, MOST).map(function (shape) {
    var art = document.createElementNS(NS, 'svg'), size = shape === 'globe' ? 84 : pick([44, 52, 60]);
    art.setAttribute('viewBox', '0 0 64 64');
    art.setAttribute('aria-hidden', 'true');
    art.setAttribute('focusable', 'false');
    art.setAttribute('class', 'deco');
    art.style.setProperty('--size', size + 'px');
    art.style.setProperty('--gap', pick([20, 28, 36]) + 'px');
    art.style.setProperty('--turn', shape === 'globe' ? '0deg' : pick([-12, -6, 0, 0, 6, 12]) + 'deg');
    art.style.visibility = 'hidden';
    // The drawing is copied in, not referenced, so that the satellite's animation runs in every browser.
    Array.prototype.forEach.call(document.getElementById('deco-' + shape).childNodes, function (node) { art.appendChild(node.cloneNode(true)); });
    page.appendChild(art);
    return { art: art, size: size };
  });
  var ROW = 16, COLS = 24;
  var arrange = function () {
    var frame = page.getBoundingClientRect(), view = window.innerHeight;
    var style = getComputedStyle(page), left = frame.left + parseFloat(style.paddingLeft), right = frame.right - parseFloat(style.paddingRight);
    var rows = Math.ceil(frame.height / ROW), cell = (right - left) / COLS;
    // 1. Where the pictures are: a grid over the column, a cell is taken when a picture covers it.
    var taken = new Uint8Array(rows * COLS), wide = [];
    Array.prototype.forEach.call(page.querySelectorAll(PICTURES), function (node) {
      var box = node.getBoundingClientRect();
      if (box.width < 24 || box.height < 24) return;
      var r0 = Math.max(0, Math.floor((box.top - frame.top) / ROW)), r1 = Math.min(rows, Math.ceil((box.bottom - frame.top) / ROW));
      var c0 = Math.max(0, Math.floor((box.left - left) / cell)), c1 = Math.min(COLS, Math.ceil((box.right - left) / cell));
      for (var r = r0; r < r1; r++) for (var c = c0; c < c1; c++) taken[r * COLS + c] = 1;
    });
    var sum = new Float64Array(rows + 1);
    for (var r = 0; r < rows; r++) { var n = 0; for (var c = 0; c < COLS; c++) n += taken[r * COLS + c]; sum[r + 1] = sum[r] + n; }
    var density = function (y) {  // share of the viewport-high window around y that pictures fill
      var r0 = Math.max(0, Math.round((y - view / 2) / ROW)), r1 = Math.min(rows, Math.round((y + view / 2) / ROW));
      return r1 > r0 ? (sum[r1] - sum[r0]) / ((r1 - r0) * COLS) : 1;
    };
    // Anything that reaches out of the column is in a shape's way.
    Array.prototype.forEach.call(page.querySelectorAll('section *'), function (node) {
      if (node.namespaceURI === NS || !node.offsetWidth) return;
      var box = node.getBoundingClientRect();
      if (box.left < left - 2 || box.right > right + 2) wide.push(box);
    });
    // 2. Where a shape may stand: anywhere below the abstract, tried every 60 px.
    var spots = [];
    for (var y = above.getBoundingClientRect().bottom - frame.top + 72; y < frame.height - 200; y += 60) spots.push({ y: y, density: density(y + 30) });
    // 3. The emptiest places first, a viewport apart.
    var chosen = [];
    spots.sort(function (a, b) { return a.density - b.density || a.y - b.y; }).forEach(function (spot) {
      if (chosen.length >= pool.length || spot.density > DENSE) return;
      if (chosen.some(function (other) { return Math.abs(other.y - spot.y) < view * 1.05; })) return;
      chosen.push(spot);
    });
    chosen.sort(function (a, b) { return a.y - b.y; });
    var side = 'r';
    pool.forEach(function (item, index) {
      var art = item.art, spot = chosen[index];
      if (!spot) { art.style.visibility = 'hidden'; return; }
      art.style.top = Math.round(spot.y) + 'px';
      var free = function () {
        var a = art.getBoundingClientRect();
        return a.width > 0 && !wide.some(function (b) { return a.left < b.right + 16 && b.left < a.right + 16 && a.top < b.bottom + 16 && b.top < a.bottom + 16; });
      };
      side = side === 'l' ? 'r' : 'l';  // sides take turns down the page
      art.setAttribute('class', 'deco is-' + side);
      if (!free()) art.setAttribute('class', 'deco is-' + (side === 'l' ? 'r' : 'l'));
      art.style.visibility = free() ? '' : 'hidden';
    });
  };
  var timer = 0;
  var later = function () { clearTimeout(timer); timer = setTimeout(arrange, 150); };
  window.addEventListener('resize', later);
  window.addEventListener('load', later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(page);
  later();
})();
