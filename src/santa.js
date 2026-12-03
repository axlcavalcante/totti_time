// December surprise for the breakfast scene: Santa's sleigh, pulled by two
// reindeer (Rudolph in front), flies across the kitchen window once, then the
// Christmas song plays (config.SANTA.MUSIC through MR.sound.playMusic). The
// SCENE state decides when (config.SANTA: the date window and a random moment
// around the middle of the breakfast timer); test mode plays it at once.
// ES5 only.
//
//   init()              pre-renders the team frames (+ red variants), once
//   inSeason()          today is in the December window (or ?santa=1)
//   pickAt()            a random share of the timer for the pass
//   start() / stop()    start the pass / stop the pass and the song
//   update(dt)          advances the pass; at its end the song starts
//   draw(ctx, pane, red)  draws into the window pane (nothing when idle)
var MR = window.MR = window.MR || {};

(function () {
  var cfg = MR.config.SANTA;
  var frames = null, spark = null, sparkRed = null;
  var active = false, t = 0;
  var LEG_MS = 140;                                // one gallop frame

  // Santa in his sleigh, facing right (the way he flies), sack behind him.
  var SLEIGH = [
    '..........ww..............',
    '.........wwkk.............',
    '..........krrk............',
    '.........krrrrk...........',
    '........kwwwwwwk..........',
    '..kkk....ksssbsk..........',
    '.keeek...kwssssk..........',
    'keeeeek.kwwwwwwk..........',
    'keegeekkrwwwwwkrk.....kk..',
    'keeeeekrrrwwwkrrsk...krrk.',
    'kkkkkkkkkkkkkkkkkkkkkkrrk.',
    'krrrrrrrrrrgrrrrrrrrrrrrk.',
    '.kRRRRRRRRRgRRRRRRRRRRRk..',
    '..kkkkkkkkkkkkkkkkkkkkk...',
    '...g.....g.......g.....gg.',
    'gggggggggggggggggggggggg.g'];

  // Reindeer facing right, body only (legs are separate frames below).
  function deer(nose) {
    return [
      '..........O.O...',
      '...........OO...',
      '..........kook..',
      '.........koobk' + nose + '.',
      '..k.....koook...',
      '.kokkkkkoook....',
      'kooooooooook....',
      '.kttttttttk.....'];
  }
  // 4 gallop frames for the legs, under the body
  var LEGS = [
    ['.ko.......ko....', 'ko.........ok...', 'b...........b...'],
    ['..ko......ok....', '.ko.......ko....', '.b.........b....'],
    ['...ok....ko.....', '...ok...ko......', '....b...b.......'],
    ['..ko......ok....', '..ok.....ok.....', '..b.......b.....']];

  function build(data) { return MR.sprites.buildSprite(data, MR.palette.SANTA); }

  function init() {
    var sleigh, lead, back, i, c, ctx, rein, legs, lift;
    if (frames) { return; }
    sleigh = build(SLEIGH);
    lead = build(deer('n'));
    back = build(deer('k'));
    rein = MR.palette.SANTA.b;
    frames = [];
    for (i = 0; i < LEGS.length; i++) {
      c = MR.sprites.createCanvas(64, 16);
      ctx = c.getContext('2d');
      legs = build(LEGS[i]);
      // reins: from his hands to each reindeer's harness
      ctx.fillStyle = rein;
      ctx.fillRect(16, 8, 16, 1);
      ctx.fillRect(40, 8, 9, 1);
      ctx.drawImage(sleigh, 0, 0);
      // back reindeer, then the lead one, galloping half a cycle apart
      lift = (i === 1 || i === 3) ? 0 : 1;
      ctx.drawImage(back, 29, 3 + lift);
      ctx.drawImage(legs, 29, 11 + lift);
      ctx.drawImage(lead, 47, 3 + 1 - lift);
      ctx.drawImage(build(LEGS[(i + 2) % LEGS.length]), 47, 11 + 1 - lift);
      frames.push(MR.sprites.withRed(c));
    }
    spark = MR.palette.SANTA.y;
    sparkRed = MR.palette.toRed(spark);
  }

  function inSeason() {
    var d = new Date(), day = d.getDate();
    try { if (/[?&]santa=1/.test(window.location.search)) { return true; } } catch (e) { /* ignore */ }
    return d.getMonth() + 1 === cfg.MONTH && day >= cfg.FROM_DAY && day <= cfg.TO_DAY;
  }

  function pickAt() { return cfg.AT_MIN + Math.random() * (cfg.AT_MAX - cfg.AT_MIN); }

  function start() { active = true; t = 0; }

  function stop() {
    active = false;
    t = 0;
    if (MR.sound && MR.sound.stopMusic) { MR.sound.stopMusic(); }
  }

  // dt in ms (not sped up by the scene's anim curve). The song starts the
  // moment the sleigh has left the window.
  function update(dt) {
    if (!active) { return; }
    t += dt;
    if (t >= cfg.CROSS_MS) {
      active = false;
      if (MR.sound && MR.sound.playMusic) { MR.sound.playMusic('noel'); }
    }
  }

  // Drawn between the sky and the kitchen wall layer: the window frame and
  // the wall hide whatever is outside the glass, so no clipping is needed.
  function draw(ctx, pane, red) {
    var f, img, p, x, y, i, sx, sy;
    if (!active || !frames) { return; }
    p = Math.min(1, t / cfg.CROSS_MS);
    f = frames[Math.floor(t / LEG_MS) % frames.length];
    img = red ? f.red : f;
    x = Math.round(pane.x - img.width + p * (pane.w + img.width));
    // the upper panes, above the cross bar, climbing a little as he goes
    y = pane.y + Math.round(2 + (1 - p) * 2 + Math.sin(t * 0.004));
    // a trail of twinkling sparkles behind the sleigh
    ctx.fillStyle = red ? sparkRed : spark;
    for (i = 0; i < 5; i++) {
      if ((Math.floor(t / 90) + i) % 3 === 0) { continue; }
      sx = x - 3 - i * 5;
      sy = y + 13 + Math.round(Math.sin(t * 0.004 - (i + 1) * 0.6) * 2) + (i % 2) * 2 + Math.round(i * 0.8);
      ctx.fillRect(sx, sy, 1, 1);
    }
    ctx.drawImage(img, x, y);
  }

  // Dev only (tools/scene-strip.html): freeze the pass at a given time.
  function setTime(ms) { active = true; t = ms; }

  MR.santa = {
    init: init,
    inSeason: inSeason,
    pickAt: pickAt,
    start: start,
    stop: stop,
    update: update,
    draw: draw,
    setTime: setTime,
    isActive: function () { return active; }
  };
}());
