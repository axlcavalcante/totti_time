// State machine: options, transition, scene, sceneDone (GREAT JOB), gameover, end.
// ES5 only.
//
// A state is an object with any of:
//   enter(params, now), exit(), minHeight(metrics), layout(w, h, metrics),
//   update(now), render(ctx, w, h),
//   pointerDown(x, y, now), pointerMove(x, y, now), pointerUp(x, y, now),
//   pointerCancel(now)
// Coordinates are native buffer pixels. Call MR.states.invalidate() whenever
// the screen needs to be redrawn.
var MR = window.MR = window.MR || {};

(function () {
  var registry = {}, current = null, currentName = '', lastLayout = null;

  function add(name, state) { registry[name] = state; }

  function go(name, params) {
    var now = MR.now();
    if (current && current.exit) { current.exit(); }
    current = registry[name];
    currentName = name;
    if (current.enter) { current.enter(params || {}, now); }
    if (lastLayout && current.layout) { current.layout(lastLayout.w, lastLayout.h, lastLayout.metrics); }
    invalidate();
  }

  // The tallest layout any state needs; main.js uses it to pick one scale
  // for the whole game so the pixel size never jumps between screens.
  function minHeight(metrics) {
    var h = 0, k, v;
    for (k in registry) {
      if (registry.hasOwnProperty(k) && registry[k].minHeight) {
        v = registry[k].minHeight(metrics);
        if (v > h) { h = v; }
      }
    }
    return h;
  }

  function layout(w, h, metrics) {
    lastLayout = { w: w, h: h, metrics: metrics };
    if (current && current.layout) { current.layout(w, h, metrics); }
  }

  function invalidate() { if (MR.main) { MR.main.invalidate(); } }

  function call(method, a, b, c) {
    if (current && current[method]) { current[method](a, b, c); }
  }

  MR.states = {
    add: add,
    go: go,
    minHeight: minHeight,
    layout: layout,
    invalidate: invalidate,
    update: function (now) { call('update', now); },
    render: function (ctx, w, h) { call('render', ctx, w, h); },
    pointerDown: function (x, y, now) { call('pointerDown', x, y, now); },
    pointerMove: function (x, y, now) { call('pointerMove', x, y, now); },
    pointerUp: function (x, y, now) { call('pointerUp', x, y, now); },
    pointerCancel: function (now) { call('pointerCancel', now); },
    currentName: function () { return currentName; },
    get: function (name) { return registry[name]; }
  };
}());

// ------------------------------------------------------------------ settings
(function () {
  var cfg = MR.config;

  function clampSnap(sec) {
    sec = Math.round(sec / cfg.STEP_SEC) * cfg.STEP_SEC;
    return Math.max(cfg.MIN_SEC, Math.min(cfg.MAX_SEC, sec));
  }

  function defaults() {
    var out = [], i;
    for (i = 0; i < cfg.SCENES.length; i++) { out.push(cfg.SCENES[i].defaultSec); }
    return out;
  }

  function load() {
    var d = defaults(), raw, arr, i;
    try {
      raw = window.localStorage.getItem(cfg.STORAGE_KEY);
      if (raw) {
        arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length === d.length) {
          for (i = 0; i < arr.length; i++) {
            if (typeof arr[i] !== 'number' || !isFinite(arr[i])) { return defaults(); }
          }
          for (i = 0; i < arr.length; i++) { d[i] = clampSnap(arr[i]); }
        }
      }
    } catch (e) {
      return defaults();
    }
    return d;
  }

  function save(durations) {
    try {
      window.localStorage.setItem(cfg.STORAGE_KEY, JSON.stringify(durations));
    } catch (e) { /* private mode / storage full: keep going */ }
  }

  // Playlist: which scenes play and in which order. Stored by scene id so it
  // survives edits of config.SCENES; returned as scene indices in play order.
  function indexOf(id) {
    var i;
    for (i = 0; i < cfg.SCENES.length; i++) { if (cfg.SCENES[i].id === id) { return i; } }
    return -1;
  }

  function allScenes() {
    var out = [], i;
    for (i = 0; i < cfg.SCENES.length; i++) { out.push(i); }
    return out;
  }

  // -> { on: [bool per scene], order: [scene indices of the checked scenes] }
  function loadPlaylist() {
    var on = [], order = [], seen = {}, raw, data, i, k;
    for (i = 0; i < cfg.SCENES.length; i++) { on.push(true); }
    try {
      raw = window.localStorage.getItem(cfg.PLAYLIST_KEY);
      data = raw ? JSON.parse(raw) : null;
    } catch (e) { data = null; }
    if (!data || !Array.isArray(data.order) || typeof data.on !== 'object' || !data.on) {
      return { on: on, order: allScenes() };
    }
    for (i = 0; i < cfg.SCENES.length; i++) {
      if (data.on.hasOwnProperty(cfg.SCENES[i].id)) { on[i] = data.on[cfg.SCENES[i].id] !== false; }
    }
    for (i = 0; i < data.order.length; i++) {
      k = indexOf(data.order[i]);
      if (k >= 0 && on[k] && !seen[k]) { seen[k] = true; order.push(k); }
    }
    for (i = 0; i < cfg.SCENES.length; i++) {      // new / missing scenes go last
      if (on[i] && !seen[i]) { order.push(i); }
    }
    return { on: on, order: order };
  }

  function savePlaylist(pl) {
    var data = { on: {}, order: [] }, i;
    for (i = 0; i < cfg.SCENES.length; i++) { data.on[cfg.SCENES[i].id] = !!pl.on[i]; }
    for (i = 0; i < pl.order.length; i++) { data.order.push(cfg.SCENES[pl.order[i]].id); }
    try {
      window.localStorage.setItem(cfg.PLAYLIST_KEY, JSON.stringify(data));
    } catch (e) { /* private mode / storage full: keep going */ }
  }

  // The hero (an id of config.CHARACTERS); unknown or missing -> the first.
  function loadCharacter() {
    var id = null, i;
    try { id = window.localStorage.getItem(cfg.CHARACTER_KEY); } catch (e) { id = null; }
    for (i = 0; i < cfg.CHARACTERS.length; i++) { if (cfg.CHARACTERS[i].id === id) { return id; } }
    return cfg.CHARACTERS[0].id;
  }

  function saveCharacter(id) {
    try {
      window.localStorage.setItem(cfg.CHARACTER_KEY, id);
    } catch (e) { /* private mode / storage full: keep going */ }
  }

  MR.settings = {
    load: load, save: save, clampSnap: clampSnap,
    loadPlaylist: loadPlaylist, savePlaylist: savePlaylist,
    loadCharacter: loadCharacter, saveCharacter: saveCharacter
  };

  // Run params carry { index, pos, order, durations }: `index` is the scene's
  // index in config.SCENES (art, title, duration), `pos` its place in `order`.
  MR.playlist = {
    // Fill order/pos when a caller (test mode, ?scene=) only gave an index.
    normalize: function (p) {
      var i;
      if (!p.order || !p.order.length) { p.order = allScenes(); p.pos = -1; }
      if (typeof p.pos !== 'number' || p.order[p.pos] !== p.index) {
        p.pos = 0;
        for (i = 0; i < p.order.length; i++) { if (p.order[i] === p.index) { p.pos = i; } }
      }
      return p;
    },
    // Params of the next scene's title card, or null after the last one.
    next: function (p) {
      var n = p.pos + 1;
      if (n >= p.order.length) { return null; }
      return { index: p.order[n], pos: n, order: p.order, durations: p.durations };
    },
    isLast: function (p) { return p.pos >= p.order.length - 1; },
    label: function (p) { return (p.pos + 1) + '/' + p.order.length; }
  };
}());

// ------------------------------------------------------------------ OPTIONS
(function () {
  var cfg = MR.config, C = MR.palette.UI, ui = MR.ui, font = MR.font;

  var MARGIN = 4, ROW_GAP = 2, ROW_PAD = 3, LABEL_H = 8, FLOOR_H = 3;
  var NAME_H = 10;        // hero name under the stage floor
  var CHAR_ARROW_W = 18;  // hero picker arrows, on each side of the kid
  var DIGIT_SCALE = 2;

  var ARROW_W = 22, ARROW_GAP = 2, STEP_GAP = 6;  // up/down arrow buttons, stepper spacing

  var durations = [];
  var playlist = null;    // { on: [bool per scene], order: [scene indices] }
  var rows = [];          // per scene index: { check, up, down, minus, plus, y, h, ctrlY, ctrlH }
  var buttons = [];       // all buttons, for hit-testing
  var startBtn = null, testBtn = null, soundBtn = null;
  var charPrev = null, charNext = null;   // hero picker
  var active = null;      // button currently held
  var nextRepeat = 0, holdStart = 0;

  var L = null;           // current layout
  var t0 = 0, waveStart = -1e9, poseKey = '';
  var poses = {};         // idle pose key -> pose object (pre-baked)

  // ----- idle animation

  function poseFor(breath, blink, arm) {
    var key = breath + '|' + blink + '|' + arm;
    if (!poses[key]) {
      poses[key] = {
        outfit: 'ready',
        armR: arm,
        eyes: blink ? 'closed' : 'open',
        offsets: breath ? { torso: [0, 1] } : null
      };
    }
    return key;
  }

  function prebake() {
    var arms = ['down', 'waveUp', 'waveMid'], a, b, e;
    for (a = 0; a < arms.length; a++) {
      for (b = 0; b < 2; b++) {
        for (e = 0; e < 2; e++) { MR.character.bake(poses[poseFor(b, e, arms[a])]); }
      }
    }
  }

  function idleKey(now) {
    var t = now - t0, waveDur = cfg.IDLE_WAVE_FRAME_MS * 2 * cfg.IDLE_WAVE_CYCLES,
      breath = Math.floor(t / cfg.IDLE_BREATH_MS) % 2,
      blink = ((t + 1500) % cfg.IDLE_BLINK_EVERY) < cfg.IDLE_BLINK_MS ? 1 : 0,
      waveT = -1, ct, arm = 'down';
    if (now - waveStart < waveDur) {
      waveT = now - waveStart;
    } else {
      ct = t % cfg.IDLE_WAVE_EVERY;
      if (ct >= cfg.IDLE_WAVE_EVERY - waveDur) { waveT = ct - (cfg.IDLE_WAVE_EVERY - waveDur); }
    }
    if (waveT >= 0) {
      arm = Math.floor(waveT / cfg.IDLE_WAVE_FRAME_MS) % 2 === 0 ? 'waveMid' : 'waveUp';
    }
    return poseFor(breath, blink, arm);
  }

  // ----- values

  // Arrows only where a move is possible: checked rows, no up on the first
  // one, no down on the last one (so a single checked scene has none).
  // Disabled buttons are skipped by ui.hitTest and not drawn.
  function refreshEnabled() {
    var i, pos, n = playlist.order.length;
    for (i = 0; i < rows.length; i++) {
      pos = playlist.order.indexOf(i);
      rows[i].minus.enabled = durations[i] > cfg.MIN_SEC;
      rows[i].plus.enabled = durations[i] < cfg.MAX_SEC;
      rows[i].up.enabled = pos > 0;
      rows[i].down.enabled = pos >= 0 && pos < n - 1;
    }
    startBtn.enabled = n > 0;
  }

  // ----- playlist (checkbox = play this scene, arrows = its place)

  // Rows top to bottom: the checked scenes in play order, then the
  // unchecked ones (greyed) in config order.
  function displayOrder() {
    var out = playlist.order.slice(), i;
    for (i = 0; i < cfg.SCENES.length; i++) { if (!playlist.on[i]) { out.push(i); } }
    return out;
  }

  function savePlaylist() {
    MR.settings.savePlaylist(playlist);
    refreshEnabled();
    placeRows();
    MR.states.invalidate();
  }

  function toggle(i) {
    var at = playlist.order.indexOf(i);
    playlist.on[i] = !playlist.on[i];
    if (!playlist.on[i] && at >= 0) { playlist.order.splice(at, 1); }   // sinks to the bottom
    if (playlist.on[i] && at < 0) { playlist.order.push(i); }           // last checked row
    savePlaylist();
  }

  // Swaps scene i with its neighbour above (dir -1) or below (dir +1).
  function move(i, dir) {
    var at = playlist.order.indexOf(i), to = at + dir;
    if (at < 0 || to < 0 || to >= playlist.order.length) { return; }
    playlist.order[at] = playlist.order[to];
    playlist.order[to] = i;
    savePlaylist();
  }

  function change(i, delta) {
    var v = MR.settings.clampSnap(durations[i] + delta);
    if (v !== durations[i]) {
      durations[i] = v;
      refreshEnabled();
      MR.states.invalidate();
    }
  }

  // Hero picker: the arrows wrap around the config.CHARACTERS list.
  function cycleCharacter(dir) {
    var list = cfg.CHARACTERS, n = list.length, at = 0, i;
    for (i = 0; i < n; i++) { if (list[i].id === MR.character.getSkin()) { at = i; } }
    at = (at + dir + n) % n;
    MR.character.setSkin(list[at].id);
    MR.settings.saveCharacter(list[at].id);
    prebake();
    waveStart = MR.now();   // the new hero says hello
    MR.states.invalidate();
  }

  function characterLabel() {
    var i;
    for (i = 0; i < cfg.CHARACTERS.length; i++) {
      if (cfg.CHARACTERS[i].id === MR.character.getSkin()) { return cfg.CHARACTERS[i].label; }
    }
    return '';
  }

  function totalSec() {
    var s = 0, i;
    for (i = 0; i < durations.length; i++) { if (playlist.on[i]) { s += durations[i]; } }
    return s;
  }

  function buildButtons() {
    var i;
    function stepper(index, delta, label) {
      return ui.button({
        label: label, fireOnDown: true, repeat: true,
        onPress: function () { change(index, delta); }
      });
    }
    function checkbox(index) {
      return ui.button({ onPress: function () { toggle(index); } });
    }
    function arrow(index, dir) {
      return ui.button({ onPress: function () { move(index, dir); } });
    }
    rows = [];
    buttons = [];
    for (i = 0; i < cfg.SCENES.length; i++) {
      rows.push({
        check: checkbox(i),
        up: arrow(i, -1),
        down: arrow(i, 1),
        minus: stepper(i, -cfg.STEP_SEC, '-'),
        plus: stepper(i, cfg.STEP_SEC, '+')
      });
      buttons.push(rows[i].check, rows[i].up, rows[i].down, rows[i].minus, rows[i].plus);
    }
    startBtn = ui.button({
      label: 'START', style: 'start',
      onPress: function () {
        var order = playlist.order.slice();
        if (!order.length) { return; }
        MR.settings.save(durations);
        MR.settings.savePlaylist(playlist);
        MR.states.go('transition', { index: order[0], pos: 0, order: order, durations: durations.slice() });
      }
    });
    buttons.push(startBtn);
    // sound ON/OFF (speaker icon) in the header; turning it on plays the bells
    soundBtn = ui.button({ onPress: function () {
      MR.sound.setEnabled(!MR.sound.isEnabled());
      MR.sound.play('bells');
    } });
    buttons.push(soundBtn);
    // small entry to the test mode (parents / development), top-right header
    testBtn = ui.button({ label: 'TEST MODE', labelScale: 1, onPress: function () { MR.states.go('testMenu'); } });
    if (cfg.SHOW_TEST_BUTTON) { buttons.push(testBtn); }
    charPrev = ui.button({ onPress: function () { cycleCharacter(-1); } });
    charNext = ui.button({ onPress: function () { cycleCharacter(1); } });
    buttons.push(charPrev, charNext);
  }

  // ----- layout

  // The stage box fits the biggest hero (antennae, long hair, tail), so the
  // layout doesn't move when the hero changes. ax/ay: the ground point.
  function kidSize() {
    var out = { w: 0, h: 0, ax: 0, ay: 0 }, i, b, right = 0, below = 0;
    for (i = 0; i < cfg.CHARACTERS.length; i++) {
      b = MR.character.bake({ outfit: 'ready', skin: cfg.CHARACTERS[i].id });
      out.ax = Math.max(out.ax, b.ax);
      out.ay = Math.max(out.ay, b.ay);
      right = Math.max(right, b.canvas.width - b.ax);
      below = Math.max(below, b.canvas.height - b.ay);
    }
    out.w = out.ax + right;
    out.h = out.ay + below;
    return out;
  }

  function sizes(metrics) {
    var ctrlH = Math.max(metrics.minTouch, 22);
    return {
      ctrlH: ctrlH,
      rowH: ROW_PAD + LABEL_H + ROW_PAD + ctrlH + ROW_PAD,
      startH: Math.max(metrics.minTouch + 8, 28),
      totalH: 12,
      headerH: kidSize().h + FLOOR_H + 6 + NAME_H
    };
  }

  function minHeight(metrics) {
    var s = sizes(metrics), n = cfg.SCENES.length;
    return MARGIN + s.headerH + MARGIN + n * s.rowH + (n - 1) * ROW_GAP +
      MARGIN + s.totalH + s.startH + MARGIN;
  }

  function layout(w, h, metrics) {
    var s = sizes(metrics), n = cfg.SCENES.length, kid = kidSize(),
      spare = h - minHeight(metrics), kidScale = 1, grow, gap, y, i,
      btnW, digitsW, ctrlW, cx, panelW = w - MARGIN * 2, cbX, arX, stepX, stepW;

    // Spend spare height on: a 2x kid, then taller rows, then even gaps.
    if (spare >= kid.h + 8) { kidScale = 2; spare -= kid.h; s.headerH += kid.h; }
    grow = Math.max(0, Math.min(10, Math.floor(spare / (n + 1))));
    s.ctrlH += grow;
    s.rowH += grow;
    s.startH += grow;
    spare -= grow * (n + 1);
    gap = Math.max(0, Math.floor(spare / 4));

    L = { w: w, h: h, kidScale: kidScale, kid: kid };

    y = MARGIN + gap;
    L.headerY = y;
    L.headerH = s.headerH;
    L.floorY = y + s.headerH - NAME_H - FLOOR_H - 2;
    // [<] kid [>] on the stage, the hero's name under the floor
    L.kidRect = { x: MARGIN + CHAR_ARROW_W + 2, y: y, w: (kid.w + 4) * kidScale, h: L.floorY - y };
    L.kidX = L.kidRect.x + 2 * kidScale + kid.ax * kidScale;
    L.nameX = L.kidRect.x + Math.round(L.kidRect.w / 2);
    L.nameY = L.floorY + FLOOR_H + 3;
    i = Math.max(y, Math.round(L.floorY - kid.ay * kidScale / 2 - s.ctrlH / 2));
    ui.setRect(charPrev, MARGIN, i, CHAR_ARROW_W, s.ctrlH);
    ui.setRect(charNext, L.kidRect.x + L.kidRect.w + 2, i, CHAR_ARROW_W, s.ctrlH);
    L.textX = charNext.x + CHAR_ARROW_W + 4;
    y += s.headerH + MARGIN + gap;

    // [x] [^][v]   [-] mm:ss [+]   (checkbox, move arrows, steppers)
    cbX = MARGIN + 4;
    arX = cbX + s.ctrlH + 4;
    stepX = arX + ARROW_W * 2 + ARROW_GAP + 6;
    stepW = MARGIN + panelW - 4 - stepX;
    digitsW = font.measure('00:00', DIGIT_SCALE) - DIGIT_SCALE;
    btnW = Math.min(Math.max(s.ctrlH + 8, 40), Math.floor((stepW - digitsW - STEP_GAP * 2) / 2));
    ctrlW = btnW * 2 + digitsW + STEP_GAP * 2;
    cx = stepX + Math.floor((stepW - ctrlW) / 2);
    L.rowsY = y;
    L.rowH = s.rowH;
    L.ctrlH = s.ctrlH;
    L.cbX = cbX;
    L.arX = arX;
    L.cx = cx;
    L.btnW = btnW;
    L.ctrlW = ctrlW;
    placeRows();
    y += n * (s.rowH + ROW_GAP) + MARGIN - ROW_GAP + gap;
    L.panelX = MARGIN;
    L.panelW = panelW;
    L.totalY = y + 2;
    y += s.totalH;
    ui.setRect(startBtn, MARGIN, y, panelW, s.startH);
    startBtn.labelScale = s.startH >= 40 ? 3 : 2;
    ui.setRect(testBtn, w - MARGIN - 66, L.floorY - 22, 66, 19);
    ui.setRect(soundBtn, cfg.SHOW_TEST_BUTTON ? testBtn.x - 3 - 26 : w - MARGIN - 26, L.floorY - 22, 26, 19);
  }

  // Puts each scene's row in its display slot (play order, unchecked last).
  // Re-run after every toggle / move so the rows jump to their new place.
  function placeRows() {
    var order, slot, r, y, ctrlH;
    if (!L || !playlist) { return; }
    order = displayOrder();
    ctrlH = L.ctrlH;
    for (slot = 0; slot < order.length; slot++) {
      r = rows[order[slot]];
      y = L.rowsY + slot * (L.rowH + ROW_GAP);
      r.y = y;
      r.h = L.rowH;
      r.ctrlY = y + ROW_PAD + LABEL_H + ROW_PAD;
      r.ctrlH = ctrlH;
      // the whole left column toggles; the square sits beside the arrows
      ui.setRect(r.check, MARGIN, y, L.cbX - MARGIN + ctrlH + 2, L.rowH);
      r.check.box = { x: L.cbX, y: r.ctrlY, w: ctrlH, h: ctrlH };
      ui.setRect(r.up, L.arX, r.ctrlY, ARROW_W, ctrlH);
      ui.setRect(r.down, L.arX + ARROW_W + ARROW_GAP, r.ctrlY, ARROW_W, ctrlH);
      ui.setRect(r.minus, L.cx, r.ctrlY, L.btnW, ctrlH);
      ui.setRect(r.plus, L.cx + L.ctrlW - L.btnW, r.ctrlY, L.btnW, ctrlH);
      r.digitsX = L.cx + L.btnW + STEP_GAP;
      r.digitsY = r.ctrlY + Math.round((ctrlH - font.CAP_H * DIGIT_SCALE) / 2);
    }
  }

  // ----- drawing

  function render(ctx, w, h) {
    var i, r, sc, label, titleW, titleScale, blockH, ty, subW, on;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    if (!L) { return; }

    // Header: stage floor, the kid, title.
    ctx.fillStyle = C.floor;
    ctx.fillRect(0, L.floorY, w, FLOOR_H);
    ctx.fillStyle = C.floorDark;
    ctx.fillRect(0, L.floorY + FLOOR_H, w, 1);
    MR.character.draw(ctx, poses[poseKey], L.kidX, L.floorY + 1, L.kidScale);
    ui.drawArrow(ctx, charPrev, 'left');
    ui.drawArrow(ctx, charNext, 'right');
    font.drawCentered(ctx, characterLabel(), L.nameX, L.nameY, 'white', 1);

    titleScale = 2;
    titleW = font.measure('MORNING ROUTINE', titleScale);
    if (L.textX + titleW > w - MARGIN) { titleScale = 1; titleW = font.measure('MORNING ROUTINE', 1); }
    blockH = font.CAP_H * titleScale + 6 + font.CAP_H;
    ty = L.headerY + Math.round((L.floorY - L.headerY - blockH) / 2);
    sc = L.textX + Math.round((w - MARGIN - L.textX) / 2);
    font.drawCentered(ctx, 'MORNING ROUTINE', sc, ty, 'yellow', titleScale);
    // keep the subtitle clear of the header buttons (sound, TEST MODE)
    subW = font.measure('SET THE TIMERS', 1);
    if (sc + subW / 2 > soundBtn.x - 4 &&
        ty + font.CAP_H * titleScale + 6 + font.CAP_H > soundBtn.y) {
      sc = Math.round(soundBtn.x - 6 - subW / 2);
    }
    font.drawCentered(ctx, 'SET THE TIMERS', sc, ty + font.CAP_H * titleScale + 6, 'dim', 1);

    // One panel per scene: "1 SHOWER", then [x] [^][v]  [-] mm:ss [+]
    // (rows are placed in play order by placeRows; unchecked ones are last)
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      on = playlist.on[i];
      ui.drawPanel(ctx, L.panelX, r.y, L.panelW, r.h);
      label = cfg.SCENES[i].label;
      if (on) { label = (playlist.order.indexOf(i) + 1) + ' ' + label; }
      font.drawCaps(ctx, label, L.panelX + 4, r.y + ROW_PAD + 1, on ? 'white' : 'grey', 1);
      ui.drawCheckbox(ctx, r.check, on);
      if (r.up.enabled) { ui.drawArrow(ctx, r.up, -1); }
      if (r.down.enabled) { ui.drawArrow(ctx, r.down, 1); }
      ui.drawButton(ctx, r.minus);
      ui.drawButton(ctx, r.plus);
      font.drawCaps(ctx, ui.formatTime(durations[i]), r.digitsX, r.digitsY, on ? 'white' : 'dim', DIGIT_SCALE);
    }

    font.drawCentered(ctx, playlist.order.length ? 'TOTAL ' + ui.formatTime(totalSec()) : 'PICK AT LEAST ONE SCENE',
      Math.round(w / 2), L.totalY, 'dim', 1);
    ui.drawButton(ctx, startBtn);
    ui.drawSpeaker(ctx, soundBtn, MR.sound.isEnabled());
    if (cfg.SHOW_TEST_BUTTON) { ui.drawButton(ctx, testBtn); }
  }

  // ----- input

  function release(fire, x, y) {
    var b = active;
    if (!b) { return; }
    active = null;
    if (fire && !b.fireOnDown && b.pressed && ui.contains(b, x, y)) {
      b.pressed = false;
      b.onPress();
    }
    b.pressed = false;
    if (b.repeat) { MR.settings.save(durations); }
    MR.states.invalidate();
  }

  MR.states.add('options', {
    enter: function (params, now) {
      if (!rows.length) { buildButtons(); prebake(); }
      durations = MR.settings.load();
      playlist = MR.settings.loadPlaylist();
      refreshEnabled();
      placeRows();
      active = null;
      t0 = now;
      poseKey = idleKey(now);
    },

    minHeight: minHeight,
    layout: layout,

    update: function (now) {
      var key = idleKey(now), interval;
      if (key !== poseKey) { poseKey = key; MR.states.invalidate(); }

      if (active && active.repeat && active.pressed && active.enabled && now >= nextRepeat) {
        active.onPress();
        interval = now - holdStart > cfg.REPEAT_ACCEL_AFTER ? cfg.REPEAT_FAST : cfg.REPEAT_SLOW;
        nextRepeat += interval;
        if (nextRepeat < now) { nextRepeat = now + interval; }  // after a long frame
      }
    },

    render: render,

    pointerDown: function (x, y, now) {
      var b = ui.hitTest(buttons, x, y);
      if (L && !b && ui.contains(L.kidRect, x, y)) { waveStart = now; return; }
      if (!b) { return; }
      active = b;
      b.pressed = true;
      if (b.fireOnDown) { b.onPress(); }
      if (b.repeat) { holdStart = now; nextRepeat = now + cfg.REPEAT_DELAY; }
      MR.states.invalidate();
    },

    pointerMove: function (x, y) {
      var inside;
      if (!active) { return; }
      inside = ui.contains(active, x, y);
      if (inside !== active.pressed) {
        active.pressed = inside;
        MR.states.invalidate();
      }
    },

    pointerUp: function (x, y) { release(true, x, y); },
    pointerCancel: function () { release(false, 0, 0); }
  });
}());

// ------------------------------------------------------------------ TRANSITION
// Stand-alone title card before each scene (TRANSITION_MS, ~4 s). The timer
// is not running. Letterbox bars slide in, "SCENE n/5" types out, the title
// letters drop in one by one with a bounce, an underline grows, a shine
// sweeps across, then the bars close to black and the scene starts.
(function () {
  var cfg = MR.config, C = MR.palette.UI, font = MR.font, title = MR.font.title;
  var params = {}, t0 = 0, L = null, bg = null, done = false;
  var info = null;          // { size, lines, x[], capY[], count, lineH }

  var BAR_H = 28, BARS_MS = 400, SUB_AT = 300, SUB_MS = 45,
    DROP_AT = 600, DROP_STEP = 90, DROP_MS = 350, DROP_H = 40,
    LINE_MS = 400, SHINE_MIN_AT = 2650, SHINE_MS = 750, CLOSE_AT = 3400;

  function easeOutBack(k) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  }
  function easeInOut(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

  // Pre-rendered background: navy with subtle darker scanline bands.
  function buildBg(w, h) {
    var c = MR.sprites.createCanvas(w, h), ctx = c.getContext('2d'), y;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.bevelDark;
    for (y = 0; y < h; y += 4) { ctx.fillRect(0, y, w, 1); }
    return c;
  }

  function prepare() {
    var t = cfg.SCENES[params.index].title || cfg.SCENES[params.index].label,
      lay = title.layout(t, L.w - 8), capH = title.capH(lay.size), gap = lay.size === 'L' ? 10 : 6,
      blockH, top, i, n = 0;
    info = { size: lay.size, lines: lay.lines, x: [], capY: [], start: [], capH: capH };
    blockH = lay.lines.length * capH + (lay.lines.length - 1) * gap;
    top = Math.round((L.h - blockH) / 2);
    for (i = 0; i < lay.lines.length; i++) {
      info.x.push(Math.round((L.w - title.measure(lay.lines[i], lay.size)) / 2));
      info.capY.push(top + i * (capH + gap));
      info.start.push(n);                       // global letter index of the line
      n += lay.lines[i].length;
    }
    info.count = n;
    info.top = top;
    info.bottom = top + blockH;
    info.landed = DROP_AT + (n - 1) * DROP_STEP + DROP_MS;
    info.shineAt = Math.max(info.landed + LINE_MS, SHINE_MIN_AT);
  }

  function render(ctx, w, h) {
    var t = MR.now() - t0, i, j, bars, sub, n, lineW, s, k, cx = Math.round(w / 2), close, uy, sw;
    if (!L || !info) { return; }
    ctx.drawImage(bg, 0, 0);

    // "SCENE 1/5", typed
    sub = 'SCENE ' + MR.playlist.label(params);
    n = Math.max(0, Math.min(sub.length, Math.floor((t - SUB_AT) / SUB_MS) + 1));
    if (n > 0) {
      font.drawCaps(ctx, sub.substr(0, n), Math.round(cx - (font.measure(sub, 1) - 1) / 2),
        info.top - 22, 'dim', 1);
    }

    // title letters drop in with a bounce; the shine sweeps left to right
    s = (t - info.shineAt) / SHINE_MS * (info.count + 3) - 1.5;
    for (i = 0; i < info.lines.length; i++) {
      (function (line) {
        title.draw(ctx, info.lines[line], info.x[line], info.capY[line], info.size, function (j2) {
          var gi = info.start[line] + j2, st = DROP_AT + gi * DROP_STEP, kk;
          if (t < st) { return { hidden: true }; }
          kk = Math.min(1, (t - st) / DROP_MS);
          return { dy: -(1 - easeOutBack(kk)) * DROP_H, shine: t >= info.shineAt && Math.abs(gi - s) < 1.5 };
        });
      }(i));
    }

    // underline grows outward from the center once every letter landed
    if (t > info.landed) {
      k = Math.min(1, (t - info.landed) / LINE_MS);
      lineW = 0;
      for (j = 0; j < info.lines.length; j++) { lineW = Math.max(lineW, title.measure(info.lines[j], info.size)); }
      sw = Math.round(lineW * easeInOut(k));
      uy = info.bottom + (info.size === 'L' ? 10 : 7);
      ctx.fillStyle = MR.palette.TITLE.ramp[1];
      ctx.fillRect(cx - Math.round(sw / 2), uy, sw, 2);
      ctx.fillStyle = MR.palette.TITLE.ramp[3];
      ctx.fillRect(cx - Math.round(sw / 2), uy + 2, sw, 1);
    }

    // twinkling stars around the title during the shine
    if (t > info.shineAt) {
      for (j = 0; j < 4; j++) {
        if ((Math.floor(t / 180) + j) % 3 !== 0) {
          font.drawCentered(ctx, '+', [20, w - 20, 36, w - 36][j],
            [info.top - 6, info.top + 4, info.bottom + 2, info.bottom - 10][j], j % 2 ? 'white' : 'yellow', 1);
        }
      }
    }

    // letterbox bars: slide in, then close to black at the end
    bars = Math.round(BAR_H * easeInOut(Math.min(1, t / BARS_MS)));
    if (t > CLOSE_AT) {
      close = easeInOut(Math.min(1, (t - CLOSE_AT) / (cfg.TRANSITION_MS - CLOSE_AT)));
      bars = Math.round(BAR_H + (Math.ceil(h / 2) - BAR_H) * close);
    }
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, bars);
    ctx.fillRect(0, h - bars, w, bars);
  }

  MR.states.add('transition', {
    enter: function (p, now) {
      params = MR.playlist.normalize(p);
      t0 = now;
      done = false;
      if (L) { prepare(); }
    },
    layout: function (w, h) {
      L = { w: w, h: h };
      bg = buildBg(w, h);
      prepare();
    },
    update: function (now) {
      MR.states.invalidate();
      if (!done && now - t0 >= cfg.TRANSITION_MS) {
        done = true;
        MR.states.go('scene', params);
      }
    },
    render: render
    // taps are ignored so the card can't be skipped by accident
  });
}());

// ------------------------------------------------------------------ timer FX
// End-of-timer math and drawing shared by the real SCENE state and the test
// mode's END OF TIMER simulation, so both behave exactly the same.
(function () {
  var cfg = MR.config;
  var NORMAL = { red: false }, RED = { red: true };
  var PULSE_COLOR = 'rgb(' + MR.palette.RED_RAMP[1].join(',') + ')';

  MR.timerFx = {
    // Animation speed multiplier: 1 until SPEED_RAMP_START, then eases in to
    // MAX_SPEED at the end. Applied to the clock's dt, never to elapsed time.
    speed: function (p) {
      var r0 = cfg.SPEED_RAMP_START, k;
      if (p < r0) { return 1; }
      k = (p - r0) / (1 - r0);
      return 1 + (cfg.MAX_SPEED - 1) * k * k;
    },

    // Red alert window (ms): the last 2% of the timer, but at least ~5 s so
    // short timers still get a noticeable warning, and never over 25% of it.
    alertWindow: function (d) {
      return Math.max((1 - cfg.RED_ALERT) * d, Math.min(cfg.RED_ALERT_MIN_MS, cfg.RED_ALERT_MAX_FRAC * d));
    },

    // Pulse speed: RED_PULSE_HZ_MIN -> MAX as time runs out, hard-capped at
    // FLASH_HZ (photosensitivity: never more than 3 flashes per second).
    pulseHz: function (remainingMs, windowMs) {
      var k = 1 - Math.max(0, Math.min(1, remainingMs / windowMs));
      return Math.min(cfg.FLASH_HZ, cfg.RED_PULSE_HZ_MIN + (cfg.RED_PULSE_HZ_MAX - cfg.RED_PULSE_HZ_MIN) * k);
    },

    // Draws a scene module normally, cross-fading into (or fully in) red.
    drawScene: function (ctx, draw, alertOn, fade) {
      if (!alertOn) {
        draw(ctx, NORMAL);
      } else if (fade < 1) {
        draw(ctx, NORMAL);                  // smooth entry: red fades in on top
        ctx.globalAlpha = fade;
        draw(ctx, RED);
        ctx.globalAlpha = 1;
      } else {
        draw(ctx, RED);
      }
    },

    // Smooth "breathing" deep-red pulse over (x, y, w, h).
    drawPulse: function (ctx, x, y, w, h, phase, fade) {
      ctx.globalAlpha = (0.10 + 0.35 * (1 - Math.cos(2 * Math.PI * phase)) / 2) * fade;
      ctx.fillStyle = PULSE_COLOR;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    }
  };
  MR.speedAt = MR.timerFx.speed;
}());

// ------------------------------------------------------------------ SCENE
// Generic scene player: timestamp timer, shrinking time bar, STOP button and
// the animation clock. The scene art lives in src/scenes/<id>.js as
// MR.scenes[id] = { init(), render(ctx, clock) } drawing a 256x224 frame.
// The timer starts on enter (the title card is the separate 'transition').
(function () {
  var cfg = MR.config, C = MR.palette.UI, ui = MR.ui, font = MR.font;

  var index = 0, durations = [], mod = null, run = null;
  var cues = MR.sound.cues();   // bells at 50%, hurry at 90% (config.SOUND)
  var startTime = 0, duration = 1, last = 0, clock = 0, progress = 0, finished = false;
  var active = null, L = null;
  // red alert
  var alertOn = false, alertStart = 0, alertWindow = 0, pulsePhase = 0, pulseHz = 0, fade = 0;
  var FX = MR.timerFx;
  // December: Santa flies past the breakfast window at this share of the
  // timer (2 = never), see src/santa.js
  var santaAt = 2;
  // STOP: GREAT JOB, or the END screen after the last scene
  var stopBtn = ui.button({ label: 'STOP', style: 'stop', onPress: function () {
    if (finished) { return; }
    MR.sound.play('levelUp');
    finish(MR.playlist.isLast(run) ? 'end' : 'sceneDone');
  } });

  function finish(next) {
    if (finished) { return; }
    finished = true;
    MR.states.go(next, { index: index, pos: run.pos, order: run.order, durations: durations });
  }

  function stopMin(metrics) { return Math.max(metrics.minTouch + 8, 28); }

  function fixedHeight() {
    return cfg.SCENE_PAD + cfg.SCENE_H + cfg.SCENE_PAD + cfg.SCENE_READOUT_H +
      cfg.SCENE_BAR_H + cfg.SCENE_PAD + cfg.SCENE_PAD;
  }

  function minHeight(metrics) { return fixedHeight() + stopMin(metrics); }

  function layout(w, h, metrics) {
    var stopH = Math.min(cfg.SCENE_STOP_MAX_H, Math.max(stopMin(metrics), h - fixedHeight())),
      top = Math.max(0, Math.floor((h - fixedHeight() - stopH) / 2));
    L = { w: w };
    L.viewY = top + cfg.SCENE_PAD;
    L.readoutY = L.viewY + cfg.SCENE_H + cfg.SCENE_PAD;
    L.barY = L.readoutY + cfg.SCENE_READOUT_H;
    ui.setRect(stopBtn, 4, L.barY + cfg.SCENE_BAR_H + cfg.SCENE_PAD, w - 8, stopH);
    stopBtn.labelScale = stopH >= 40 ? 3 : 2;
  }

  function renderPlaceholder(ctx) {
    ctx.fillStyle = C.panel;
    ctx.fillRect(0, 0, cfg.NATIVE_W, cfg.SCENE_H);
    font.drawCentered(ctx, cfg.SCENES[index].label, cfg.NATIVE_W / 2, 90, 'yellow', 2);
    font.drawCentered(ctx, 'SCENE COMING SOON', cfg.NATIVE_W / 2, 120, 'dim', 1);
  }

  function renderScene(ctx, alert) {
    if (mod) { mod.render(ctx, clock, alert); } else { renderPlaceholder(ctx); }
  }

  function render(ctx, w, h) {
    var remaining, redUI = alertOn && fade >= 0.5;
    ui.setPalette(redUI);
    ctx.fillStyle = redUI ? MR.palette.UI_RED.bevelDark : C.bevelDark;
    ctx.fillRect(0, 0, w, h);
    if (!L) { ui.setPalette(false); return; }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.viewY, cfg.NATIVE_W, cfg.SCENE_H);
    ctx.clip();
    ctx.translate(0, L.viewY);
    FX.drawScene(ctx, renderScene, alertOn, fade);
    ctx.restore();

    remaining = Math.ceil(duration * (1 - progress) / 1000);
    font.drawCaps(ctx, MR.playlist.label(run) + ' ' + cfg.SCENES[index].label,
      4, L.readoutY + 1, 'dim', 1);
    font.drawCaps(ctx, ui.formatTime(remaining), w - 4 - (font.measure('00:00', 1) - 1),
      L.readoutY + 1, 'white', 1);
    ui.drawTimeBar(ctx, 4, L.barY, w - 8, cfg.SCENE_BAR_H, progress);
    ui.drawButton(ctx, stopBtn);

    // smooth "breathing" deep-red pulse over the whole screen
    if (alertOn) { FX.drawPulse(ctx, 0, 0, w, h, pulsePhase, fade); }
    ui.setPalette(false);
  }

  MR.states.add('scene', {
    enter: function (params, now) {
      index = params.index || 0;
      params.index = index;
      run = MR.playlist.normalize(params);
      durations = params.durations || MR.settings.load();
      cues.reset();
      MR.santa.stop();
      santaAt = (cfg.SCENES[index].id === 'breakfast' && MR.santa.inSeason()) ? MR.santa.pickAt() : 2;
      mod = MR.scenes && MR.scenes[cfg.SCENES[index].id] || null;
      if (mod && !mod.ready) { mod.init(); mod.ready = true; }
      startTime = now;
      last = now;
      duration = Math.max(1, durations[index]) * 1000;
      clock = 0;
      progress = 0;
      finished = false;
      alertWindow = FX.alertWindow(duration);
      alertOn = false;
      pulsePhase = 0;
      pulseHz = 0;
      fade = 0;
      active = null;
      stopBtn.pressed = false;
    },

    minHeight: minHeight,
    layout: layout,

    update: function (now) {
      var dt;
      if (finished) { return; }
      // Timer: from timestamps only, so dropped frames never skew it.
      progress = Math.min(1, Math.max(0, (now - startTime) / duration));
      // Animation: clamp dt so a stall (tab hidden) doesn't jump the loop.
      dt = Math.min(Math.max(now - last, 0), cfg.MAX_DT);
      last = now;
      clock += dt * FX.speed(progress);
      // Santa: once, then the song (raw dt: his flight never speeds up)
      if (progress >= santaAt) { santaAt = 2; MR.santa.start(); }
      MR.santa.update(dt);

      // red alert: fade in, then a pulse whose phase is integrated so a
      // change of speed never jumps
      if (!alertOn && duration - (now - startTime) <= alertWindow) { alertOn = true; alertStart = now; }
      if (alertOn) {
        fade = Math.min(1, (now - alertStart) / cfg.RED_FADE_MS);
        pulseHz = FX.pulseHz(duration - (now - startTime), alertWindow);
        pulsePhase += dt / 1000 * pulseHz;
      }
      MR.states.invalidate();
      if (progress >= 1) { finish('gameover'); return; }
      cues.update(progress);
    },

    render: render,

    pointerDown: function (x, y) {
      if (ui.contains(stopBtn, x, y)) { active = stopBtn; stopBtn.pressed = true; }
    },
    pointerMove: function (x, y) {
      if (active) { active.pressed = ui.contains(active, x, y); }
    },
    pointerUp: function (x, y) {
      var b = active;
      active = null;
      if (b) {
        b.pressed = false;
        if (ui.contains(b, x, y)) { b.onPress(); }
      }
    },
    pointerCancel: function () {
      if (active) { active.pressed = false; active = null; }
    },

    exit: function () { ui.setPalette(false); MR.santa.stop(); },   // STOP / GAME OVER silence the song

    // For tests / debugging.
    debug: function () {
      return { santaAt: santaAt, progress: progress, clock: clock, index: index, alert: alertOn, pulseHz: pulseHz, fade: fade };
    }
  });
}());

// ------------------------------------------------------------------ GREAT JOB
// After STOP: the kid crouches, jumps with both arms up, lands and claps
// three times, under falling confetti. After GREAT_JOB_MS it moves on by
// itself to the next scene's title card (OPTIONS after the last scene, until
// END exists). Taps are ignored so it can't be skipped by accident.
(function () {
  var cfg = MR.config, C = MR.palette.UI, T = MR.palette.TEXT, font = MR.font;
  var params = {}, t0 = 0, L = null, done = false;

  var SCALE = 2, JUMP_H = 16;
  var STEPS = [
    { dur: 160, armL: 'down',       armR: 'down',       mouth: 'smile', crouch: true },
    { dur: 520, armL: 'waveUp',     armR: 'waveUp',     mouth: 'open',  jump: true },
    { dur: 140, armL: 'down',       armR: 'down',       mouth: 'open',  crouch: true },
    { dur: 150, armL: 'clapOpen',   armR: 'clapOpen',   mouth: 'open' },
    { dur: 150, armL: 'clapClosed', armR: 'clapClosed', mouth: 'open',  clap: true },
    { dur: 150, armL: 'clapOpen',   armR: 'clapOpen',   mouth: 'open' },
    { dur: 150, armL: 'clapClosed', armR: 'clapClosed', mouth: 'open',  clap: true },
    { dur: 150, armL: 'clapOpen',   armR: 'clapOpen',   mouth: 'open' },
    { dur: 150, armL: 'clapClosed', armR: 'clapClosed', mouth: 'open',  clap: true },
    { dur: 380, armL: 'down',       armR: 'down',       mouth: 'smile' }
  ];
  var LOOP_MS = 0, i;
  for (i = 0; i < STEPS.length; i++) {
    LOOP_MS += STEPS[i].dur;
    STEPS[i].pose = {
      outfit: 'ready', armL: STEPS[i].armL, armR: STEPS[i].armR,
      eyes: 'happy', mouth: STEPS[i].mouth,
      offsets: STEPS[i].crouch ? { torso: [0, 1] } : null
    };
  }

  var CONFETTI_COLORS = [T.yellow, C.stopFace, C.startLight, C.btnFace, C.stopLight, T.white];

  function stepAt(t) {
    var k = t % LOOP_MS, j;
    for (j = 0; j < STEPS.length; j++) {
      if (k < STEPS[j].dur) { return { step: STEPS[j], f: k / STEPS[j].dur }; }
      k -= STEPS[j].dur;
    }
    return { step: STEPS[0], f: 0 };
  }

  function drawConfetti(ctx, w, h, t) {
    var j, x, y, v, flip;
    for (j = 0; j < 20; j++) {
      v = 0.03 + (j % 5) * 0.008;
      y = ((t * v + j * 37) % (h + 20)) - 10;
      x = (j * 53 + 11) % w + Math.round(Math.sin(t * 0.004 + j) * 4);
      flip = Math.floor(t / 120 + j) % 2;              // flutter
      ctx.fillStyle = CONFETTI_COLORS[j % CONFETTI_COLORS.length];
      ctx.fillRect(Math.round(x), Math.round(y), flip ? 3 : 2, flip ? 2 : 3);
    }
  }

  function render(ctx, w, h) {
    var cx = Math.round(w / 2), t = MR.now() - t0, a = stepAt(t), st = a.step,
      lift = 0, b, handY, nextRun = MR.playlist.next(params), shadowW, k,
      next = nextRun ? cfg.SCENES[nextRun.index] : null;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    if (!L) { return; }
    drawConfetti(ctx, w, h, t);

    font.drawCentered(ctx, 'GREAT JOB!', cx, L.titleY, 'yellow', 3);

    if (st.jump) { lift = Math.round(JUMP_H * 4 * a.f * (1 - a.f)); }
    // floor and a shadow that shrinks while he is in the air
    ctx.fillStyle = C.floor;
    ctx.fillRect(0, L.groundY, w, 3);
    shadowW = 36 - lift;
    ctx.fillStyle = C.floorDark;
    ctx.fillRect(cx - Math.round(shadowW / 2), L.groundY, shadowW, 2);

    MR.character.draw(ctx, st.pose, cx, L.groundY - lift, SCALE);

    if (st.clap) {                                     // sparkles at the hands
      b = MR.character.bake(st.pose);
      handY = L.groundY - (b.ay - b.points['torso.neck'][1] - 4) * SCALE;
      font.drawCentered(ctx, '+', cx - 22, handY - 6, 'yellow', 1);
      font.drawCentered(ctx, '+', cx + 22, handY - 10, 'white', 1);
      font.drawCentered(ctx, '+', cx + 26, handY + 2, 'yellow', 1);
    }

    font.drawCentered(ctx, next ? 'NEXT: ' + next.label : 'ALL DONE!', cx, L.groundY + 16, 'white', 1);

    // a thin bar fills up until the next scene starts on its own
    k = Math.min(1, t / cfg.GREAT_JOB_MS);
    ctx.fillStyle = C.bevelDark;
    ctx.fillRect(cx - 50, L.groundY + 30, 100, 4);
    ctx.fillStyle = T.yellow;
    ctx.fillRect(cx - 49, L.groundY + 31, Math.round(98 * k), 2);
  }

  MR.states.add('sceneDone', {
    enter: function (p, now) {
      var j;
      params = MR.playlist.normalize(p);
      t0 = now;
      done = false;
      for (j = 0; j < STEPS.length; j++) { MR.character.bake(STEPS[j].pose); }   // pre-bake
    },
    layout: function (w, h) {
      L = { titleY: 28 };
      L.groundY = Math.min(h - 80, Math.max(150, Math.round(h / 2) + 40));
    },
    update: function (now) {
      var n;
      MR.states.invalidate();
      if (!done && now - t0 >= cfg.GREAT_JOB_MS) {
        done = true;
        n = MR.playlist.next(params);
        if (n) { MR.states.go('transition', n); } else { MR.states.go('options'); }
      }
    },
    render: render
  });
}());

// ------------------------------------------------------------------ GAME OVER
// Time ran out before STOP. The same kid (bigger) cries: sad brows, eyes shut
// tight, wailing, sobbing dips, and tears that well up in the corners of his
// eyes, roll down his cheeks and drip off his chin. CONTINUE (after CONTINUE_AT) goes to
// the next scene's title card so the routine is never blocked.
(function () {
  var cfg = MR.config, G = cfg.GAMEOVER, C = MR.palette.UI, ui = MR.ui, font = MR.font,
    title = MR.font.title, FX = MR.palette.FX;
  var params = {}, t0 = 0, L = null, bg = null, active = null, scale = 3;
  var BAR_H = 16, SOB_MS = 225, WELL_MS = 400, TEAR_LIFE = 2200;
  var continueBtn = ui.button({ label: 'CONTINUE', onPress: next });

  // tears (kid pixels, drawn at the kid's scale)
  var TEAR = {
    bead: MR.sprites.buildSprite(['q'], FX),
    small: MR.sprites.buildSprite(['.q.', 'qwq', '.q.'], FX),
    drop: MR.sprites.buildSprite(['.q.', 'qwq', 'qQq', '.j.'], FX)
  };

  // 4 sob steps per loop: wail/tremble x eyes shut/sob, body dips on 2 of them
  var STEPS = [
    { eyes: 'cryA', mouth: 'wailA', dip: false },
    { eyes: 'cryA', mouth: 'wailB', dip: true },
    { eyes: 'cryB', mouth: 'wailA', dip: false },
    { eyes: 'cryB', mouth: 'wailB', dip: true }
  ];
  var i;
  for (i = 0; i < STEPS.length; i++) {
    STEPS[i].pose = {
      outfit: 'ready', eyes: STEPS[i].eyes, mouth: STEPS[i].mouth,
      offsets: STEPS[i].dip ? { torso: [0, 1] } : null
    };
  }

  function next() {
    var n = MR.playlist.next(params);
    if (n) { MR.states.go('transition', n); } else { MR.states.go('options'); }
  }

  function easeOutBounce(k) {
    var n1 = 7.5625, d1 = 2.75;
    if (k < 1 / d1) { return n1 * k * k; }
    if (k < 2 / d1) { k -= 1.5 / d1; return n1 * k * k + 0.75; }
    if (k < 2.5 / d1) { k -= 2.25 / d1; return n1 * k * k + 0.9375; }
    k -= 2.625 / d1;
    return n1 * k * k + 0.984375;
  }

  // Background: navy with a soft dithered spotlight behind the kid.
  function buildBg(w, h, cx, cy, r) {
    var c = MR.sprites.createCanvas(w, h), ctx = c.getContext('2d'), x, y, d;
    ctx.fillStyle = C.bevelDark;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.bg;
    for (y = Math.max(0, cy - r); y < Math.min(h, cy + r); y++) {
      for (x = Math.max(0, cx - r); x < Math.min(w, cx + r); x++) {
        d = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (r * r);
        if (d < 0.55 || (d < 0.8 && (x + y) % 2 === 0) || (d < 1 && x % 2 === 0 && y % 2 === 0)) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.fillStyle = C.panel;                            // brighter core
    for (y = Math.max(0, cy - r); y < Math.min(h, cy + r); y++) {
      for (x = Math.max(0, cx - r); x < Math.min(w, cx + r); x++) {
        d = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (r * r);
        if (d < 0.25 || (d < 0.4 && (x + y) % 2 === 0)) { ctx.fillRect(x, y, 1, 1); }
      }
    }
    return c;
  }

  function layout(w, h, metrics) {
    var b = MR.character.bake(STEPS[0].pose), btnH = Math.max(metrics.minTouch + 8, 36),
      top, bottom, kh;
    L = { w: w, h: h };
    L.titleCap = BAR_H + 14;
    L.btnY = h - BAR_H - 8 - btnH;
    ui.setRect(continueBtn, 8, L.btnY, w - 16, btnH);
    continueBtn.labelScale = btnH >= 40 ? 3 : 2;
    top = L.titleCap + title.capH('L') + 30;
    bottom = L.btnY - 22;                                // "TIME'S UP..." line
    // largest scale up to KID_SCALE that fits between the title and the button
    for (scale = G.KID_SCALE; scale > 2 && b.canvas.height * scale > bottom - top; scale--) { /* shrink */ }
    kh = b.canvas.height * scale;
    L.groundY = Math.round(top + (bottom - top + kh) / 2);
    L.textY = L.groundY + 8;
    L.cx = Math.round(w / 2);
    bg = buildBg(w, h, L.cx, L.groundY - Math.round(kh * 0.62), Math.round(kh * 0.62));
  }

  // Screen position of a kid-pixel point in the drawn pose.
  function kidPoint(b, p) {
    return [L.cx - b.ax * scale + p[0] * scale, L.groundY - b.ay * scale + p[1] * scale];
  }

  // One tear's life: wells up gently at the eye corner, then rolls down the
  // cheek (slowly speeding up) and drips off below the chin.
  function drawTear(ctx, corner, chinY, age) {
    var img, y, tt, ts = Math.max(1, Math.round(scale / 2));   // tears at half the kid's scale
    if (age < WELL_MS) {
      img = age < 130 ? TEAR.bead : (age < 260 ? TEAR.small : TEAR.drop);
      ctx.drawImage(img, Math.round(corner[0] - img.width * ts / 2), Math.round(corner[1] - img.height * ts / 3),
        img.width * ts, img.height * ts);
      return;
    }
    tt = age - WELL_MS;
    y = corner[1] + 0.02 * tt + 0.5 * 0.00008 * tt * tt;
    if (y > chinY + 8 * scale) { return; }             // dripped onto the shirt
    img = TEAR.drop;
    ctx.drawImage(img, Math.round(corner[0] - img.width * ts / 2), Math.round(y), img.width * ts, img.height * ts);
  }

  function drawTears(ctx, t, corner, chinY, offset) {
    var P = G.TEAR_PERIOD, k = Math.floor((t - offset) / P), j, age;
    for (j = k; j >= k - 3; j--) {
      age = t - (j * P + offset);
      if (j >= 0 && age >= 0 && age < TEAR_LIFE) { drawTear(ctx, corner, chinY, age); }
    }
  }

  // wet trails running down the cheeks, with moving dashes
  function drawTrail(ctx, corner, t) {
    var len = 4 * scale, y, phase = Math.floor(t / 90);
    ctx.fillStyle = FX.q;
    for (y = 0; y < len; y += scale) {
      if ((y / scale + phase) % 3 !== 0) {
        ctx.fillRect(Math.round(corner[0] - scale / 2), Math.round(corner[1] + scale + y), scale, scale);
      }
    }
  }

  function render(ctx, w, h) {
    var t = MR.now() - t0, st = STEPS[Math.floor(t / SOB_MS) % STEPS.length], b, eyes, tl, tr, k, dy, chinY;
    if (!L) { return; }
    ctx.drawImage(bg, 0, 0);

    // GAME OVER: red title letters thud in one by one
    title.draw(ctx, 'GAME OVER', Math.round((w - title.measure('GAME OVER', 'L')) / 2), L.titleCap, 'L',
      function (j) {
        var start = 300 + j * 110, kk;
        if (t < start) { return { hidden: true }; }
        kk = Math.min(1, (t - start) / 450);
        return { dy: -(1 - easeOutBounce(kk)) * 50 };
      }, 'red');

    // the kid, crying
    MR.character.draw(ctx, st.pose, L.cx, L.groundY, scale);
    b = MR.character.bake(st.pose);
    eyes = b.points['head.eyes'];
    tl = kidPoint(b, [eyes[0] - 2, eyes[1] + 2]);      // outer eye corners
    tr = kidPoint(b, [eyes[0] + 7, eyes[1] + 2]);
    drawTrail(ctx, tl, t);
    drawTrail(ctx, tr, t + 45);
    chinY = kidPoint(b, b.points['head.mouth'])[1] + 3 * scale;
    drawTears(ctx, t, tl, chinY, 0);
    drawTears(ctx, t, tr, chinY, G.TEAR_PERIOD / 2);

    font.drawCentered(ctx, 'TIME\'S UP...', L.cx, L.textY, 'dim', 1);

    // CONTINUE slides up once it becomes available
    if (t >= G.CONTINUE_AT) {
      k = Math.min(1, (t - G.CONTINUE_AT) / 300);
      dy = Math.round((1 - k) * 20);
      continueBtn.y = L.btnY + dy;
      ui.drawButton(ctx, continueBtn);
      continueBtn.y = L.btnY;
    }

    // letterbox
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, BAR_H);
    ctx.fillRect(0, h - BAR_H, w, BAR_H);
  }

  function ready() { return MR.now() - t0 >= G.CONTINUE_AT; }

  MR.states.add('gameover', {
    enter: function (p, now) {
      var j;
      params = MR.playlist.normalize(p);
      t0 = now;
      active = null;
      continueBtn.pressed = false;
      for (j = 0; j < STEPS.length; j++) { MR.character.bake(STEPS[j].pose); }   // pre-bake
    },
    layout: layout,
    update: function () { MR.states.invalidate(); },
    render: render,
    pointerDown: function (x, y) {
      if (ready() && ui.contains(continueBtn, x, y)) { active = continueBtn; continueBtn.pressed = true; }
    },
    pointerMove: function (x, y) {
      if (active) { active.pressed = ui.contains(active, x, y); }
    },
    pointerUp: function (x, y) {
      var b = active;
      active = null;
      if (b) {
        b.pressed = false;
        if (ui.contains(b, x, y)) { b.onPress(); }
      }
    },
    pointerCancel: function () {
      if (active) { active.pressed = false; active = null; }
    }
  });
}());

// ------------------------------------------------------------------ END
// The routine is finished (STOP on the last scene in time). In front of the
// house, the same kid, fully dressed with his shoes on, waves goodbye with
// his wheeled school bag (art: src/scenes/end.js). "ALL DONE!" drops in, a
// shine sweeps it, confetti falls. Taps are accepted after END.TAP_AT and go
// back to OPTIONS.
(function () {
  var cfg = MR.config, C = MR.palette.UI, T = MR.palette.TEXT, font = MR.font, title = MR.font.title;
  var t0 = 0, L = null, mod = null;
  var CONFETTI = [T.yellow, C.stopFace, C.startLight, C.btnFace, C.stopLight, T.white];

  function easeOutBounce(k) {
    var n1 = 7.5625, d1 = 2.75;
    if (k < 1 / d1) { return n1 * k * k; }
    if (k < 2 / d1) { k -= 1.5 / d1; return n1 * k * k + 0.75; }
    if (k < 2.5 / d1) { k -= 2.25 / d1; return n1 * k * k + 0.9375; }
    k -= 2.625 / d1;
    return n1 * k * k + 0.984375;
  }

  function render(ctx, w, h) {
    var t = MR.now() - t0, text = 'ALL DONE!', tx, s, j, x, y, v;
    ctx.fillStyle = C.bevelDark;
    ctx.fillRect(0, 0, w, h);
    if (!L || !mod) { return; }
    ctx.save();
    ctx.translate(0, L.artY);
    mod.render(ctx, t);
    ctx.restore();

    // ALL DONE! drops in letter by letter, then a shine sweeps it every 3 s
    tx = Math.round((w - title.measure(text, 'L')) / 2);
    s = ((t - 1800) % 3000) / 700 * (text.length + 3) - 1.5;
    title.draw(ctx, text, tx, L.artY + 5, 'L', function (i) {
      var start = 200 + i * 110, k;
      if (t < start) { return { hidden: true }; }
      k = Math.min(1, (t - start) / 450);
      return { dy: -(1 - easeOutBounce(k)) * 40, shine: t > 1800 && Math.abs(i - s) < 1.5 };
    });

    // light confetti
    for (j = 0; j < 18; j++) {
      v = 0.025 + (j % 5) * 0.007;
      y = ((t * v + j * 41) % (h + 20)) - 10;
      x = (j * 57 + 13) % w + Math.round(Math.sin(t * 0.004 + j) * 4);
      ctx.fillStyle = CONFETTI[j % CONFETTI.length];
      ctx.fillRect(Math.round(x), Math.round(y), (Math.floor(t / 120 + j) % 2) ? 3 : 2, (Math.floor(t / 120 + j) % 2) ? 2 : 3);
    }

    if (t >= cfg.END.TAP_AT) {
      font.drawCentered(ctx, 'TAP TO PLAY AGAIN', Math.round(w / 2), L.tapY, 'white', 1);
    }
  }

  MR.states.add('end', {
    enter: function (p, now) {
      t0 = now;
      mod = MR.scenes && MR.scenes.end;
      if (mod && !mod.ready) { mod.init(); mod.ready = true; }
    },
    layout: function (w, h) {
      L = { artY: Math.max(0, Math.floor((h - cfg.SCENE_H - 20) / 2)) };
      L.tapY = Math.min(h - 12, L.artY + cfg.SCENE_H + 8);
    },
    update: function () { MR.states.invalidate(); },
    render: render,
    pointerUp: function () {
      if (MR.now() - t0 >= cfg.END.TAP_AT) { MR.states.go('options'); }
    }
  });
}());
