/* FlipStax - the mothership intro (Oct 25): the landing page and the 18 s portrait video that plays on ENTER.

   Landing (overnight job 6): the video's twilight sky (data/intro/sky.webp - its first frame with the ship painted out, framed like the video),
   twinkling CSS stars, the real FlipStax logo, 'Galactic Game Night' and a gold pulsing ENTER button; on ENTER the saucer flies in (flyShip).
   ENTER (a user gesture): the video plays full screen (muted, playsinline, object-fit cover; preloaded while the landing shows), a small
   SKIP appears after 1 s; when it ends or is skipped, one soft cyan flash, then the show's own curtains and Flip's four intro lines.
   If the video can't play (autoplay blocked, an error, lite mode, reduced motion) the poster (the video's last frame) shows for 1.5 s and
   the show goes on. The intro never blocks the game: a watchdog ends it if the video stalls. It has played once -> flipstax_intro_seen_v1
   in localStorage (in try/catch); on repeat visits ENTER skips the video (flash, curtains) and a small 'Watch intro' link plays it again.
   Off in the test modes (?replay=1, ?debug=...); ?intro=1 forces it; ?oldintro=1 brings back the old landing (kept, behind this flag).
   Transform and opacity only; no animated shadows; one flash. */
(function(root){
  if (typeof document === 'undefined') return;
  const DIR = 'data/intro/', SEEN_KEY = 'flipstax_intro_seen_v1';
  // (launch safety: ?intro and ?oldintro are test switches - ignored on a production host)
  const q = (()=>{ try{ return new URLSearchParams(root.FLIPSTAX_TEST_HOST === true ? root.location.search : ''); }catch(e){ return new URLSearchParams(''); } })();
  const doc = document.documentElement;
  let land = null, player = null, video = null, flashEl = null, warpEl = null, blastEl = null, coverEl = null, edgeTop = null, edgeBot = null, flightCleanup = null, blastRaf = 0, blastDone = false, skipBtn = null, linkEl = null, busy = false, opts = {}, timers = [];
  const later = (ms, f)=>{ const t = setTimeout(f, ms); timers.push(t); return t; };
  const clearAll = ()=>{ timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(blastRaf); blastRaf = 0; };
  const seen = ()=>{ try{ return !!localStorage.getItem(SEEN_KEY); }catch(e){ return false; } };
  const markSeen = ()=>{ try{ localStorage.setItem(SEEN_KEY, '1'); }catch(e){} };
  const quiet = ()=> doc.classList.contains('lite') || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) || doc.classList.contains('rm');
  const enabled = ()=> !q.has('oldintro') && !!land;
  // the test modes skip the video (every test taps ENTER and goes on); ?intro=1 plays it anyway
  const testing = ()=> !q.has('intro') && !!(opts.testing && opts.testing());

  // polish2 item 3: the landing's line, from the rundown (data/rundown.js) so it can't go stale - the rounds, and the games: each round's game plus the
  // Word Warp finale (the VS picks and Brain Beam quizzes are not counted as games). The running time was measured in real-time play-throughs
  // (Nov 19 2026, tools/touch-episode.py): a fast player 7.7 min, an average one 10.0, a slow one 11.5 - so 'about 10 minutes'.
  const SHOW_MINUTES = 10;
  function showLine(){
    try{ const acts = root.FLIPSTAX_RUNDOWN.acts, rounds = acts.filter(a=> a.round).length, games = acts.reduce((n, a)=> n + (a.steps || []).filter(s=> s.game || s.wordWarp).length, 0);
      return (rounds ? rounds + ' rounds \u00B7 ' : '') + games + ' games \u00B7 about ' + SHOW_MINUTES + ' minutes'; }
    catch(e){ return 'A new episode every day \u00B7 about ' + SHOW_MINUTES + ' minutes'; }
  }
  function build(host){
    land = document.createElement('div'); land.id = 'introLand'; land.setAttribute('aria-hidden', 'true');
    let stars = ''; for (let k = 0; k < 34; k++){ const r = (n)=> ((k * 9301 + n * 49297) % 233280) / 233280;
      stars += '<i style="left:' + (r(1) * 100).toFixed(1) + '%;top:' + (r(2) * 62).toFixed(1) + '%;width:' + (1.5 + r(3) * 2.5).toFixed(1) + 'px;height:' + (1.5 + r(3) * 2.5).toFixed(1) + 'px;animation-delay:' + (-r(4) * 4).toFixed(2) + 's;animation-duration:' + (1.6 + r(5) * 2.4).toFixed(2) + 's"></i>'; }
    // (overnight job 6: no Flip on the landing - the twilight sky of the video's first frame with the ship painted out, framed exactly like the
    // video (cover, centred), the real logo, the tagline, the stars; the ship flies in on ENTER)
    land.innerHTML = '<div class="il-pic"><img class="il-bg" alt="" src="images/enter-bg.webp" width="900" height="1612"><i class="il-beampulse"></i><p class="il-tagline"><b>A NEW GAME SHOW EVERY DAY</b><span>' + showLine() + '</span></p></div><i class="il-enterglow" aria-hidden="true"></i>' +
      '<div class="il-shipwrap" aria-hidden="true"><i class="il-shipglow"></i><img class="il-ship" alt="" src="images/saucer-purple.webp"></div>';
    host.insertBefore(land, host.firstChild);
    // the player: the video, the poster, SKIP, and the flash
    player = document.createElement('div'); player.id = 'introPlayer'; player.setAttribute('role', 'dialog'); player.setAttribute('aria-label', 'Intro');
    player.innerHTML = '<video id="introVideo" muted playsinline preload="auto" poster="' + DIR + 'poster.webp"></video><img class="ip-poster" alt="" src="' + DIR + 'poster.webp"><button type="button" class="ip-skip" aria-label="Skip the intro">TAP TO SKIP</button>';
    document.body.appendChild(player);
    video = player.querySelector('video'); skipBtn = player.querySelector('.ip-skip');
    blastEl = document.createElement('div'); blastEl.id = 'introBlast'; blastEl.setAttribute('aria-hidden', 'true'); blastEl.innerHTML = '<i></i>'; player.insertBefore(blastEl, skipBtn);
    coverEl = document.createElement('div'); coverEl.id = 'introCover'; coverEl.setAttribute('aria-hidden', 'true'); player.insertBefore(coverEl, blastEl);
    // the picture's own top and bottom edges (see EDGE): two 1-pixel canvases stretched over the bands outside the picture
    edgeTop = document.createElement('canvas'); edgeBot = document.createElement('canvas');
    [edgeTop, edgeBot].forEach((c, k)=>{ c.width = 8; c.height = 1; c.className = 'ip-edge ' + (k ? 'bot' : 'top'); c.setAttribute('aria-hidden', 'true'); player.insertBefore(c, blastEl); });
    placeCover(0);
    video.muted = true; video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
    warpEl = document.createElement('div'); warpEl.id = 'introWarp'; warpEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(warpEl);
    flashEl = document.createElement('div'); flashEl.id = 'introFlash'; flashEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(flashEl);
    flashEl.addEventListener('animationend', ()=> flashEl.classList.remove('go'));   // (polish3: its full-screen layer is let go when the pulse ends, even if a skip cancelled the timer below)
    // preload while the landing shows (a repeat visit loads it only for the 'Watch intro' link: after the first paint)
    // (girls pass: the opener is the show's own data/intro/intro-saucer.mp4 now; the landing only warms the cache for a first visit - the old CGI video loads when the test host's 'Watch intro' is tapped)
    const load = ()=>{ try{ if (!seen() && !testing()) fetch(DIR + 'intro-saucer.mp4').catch(()=>{}); }catch(e){} };
    (root.requestIdleCallback || ((f)=> setTimeout(f, 600)))(()=>{ if (!quiet()) load(); });
    // the 'Watch intro' link (repeat visits)
    linkEl = document.createElement('button'); linkEl.type = 'button'; linkEl.id = 'introWatch'; linkEl.textContent = 'Watch intro'; linkEl.hidden = true;
    linkEl.addEventListener('click', (e)=>{ e.stopPropagation(); Intro.run(null, { force:true }); });
    host.appendChild(linkEl);
    refreshLink();
  }
  function refreshLink(){ if (linkEl) linkEl.hidden = !seen() || root.FLIPSTAX_TEST_HOST !== true; }   // (the landing's 'Watch intro' is a test-host control: hidden on production)

  // one soft cyan flash (a single pulse: it never repeats); `then` runs while it is at its brightest
  function flash(then){
    if (!flashEl){ then && then(); return; }
    flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
    later(quiet() ? 0 : 230, ()=>{ then && then(); });
    later(700, ()=> flashEl.classList.remove('go'));
  }
  // the last frame (or the poster) fades into the stage over 0.8 s (opacity); lite and reduced motion cut
  function fadeOut(){
    if (!player) return;
    if (quiet()){ player.classList.remove('on', 'poster', 'fade'); return; }
    later(120, ()=>{ player.classList.add('fade'); later(860, ()=> player.classList.remove('on', 'poster', 'fade')); });
  }
  function stop(){ clearAll(); if (flightCleanup) flightCleanup(); busy = false; if (player) player.classList.remove('on', 'poster'); try{ video.pause(); }catch(e){} }

  // Cuts on the video's clock (measured frame by frame at 30 fps; review-shots/aplus/blast/ has the frames). All opacity and transform only, one pulse at a time.
  //  - 3.65 s: Flip's face in the cockpit pulls back to the ship from outside (mega 3: a plain 0.48 s fade through black, no blue)
  //  - 8.27 to 8.60 s: the video's OWN dissolve from the close-up of the saucer firing its beam to the wider shot: the saucer is on screen twice (a doubled dome) from frame 248
  //            (8.27 s) to frame 258 (8.60 s), the middle at frame 253 (8.43 s). THE one blast of this section: a cyan-white glow ramping from nothing to the full screen
  //            over the 0.3 s before the doubled frames, at 100 percent from 8.235 to 8.635 s (the doubled frames are all under it), then fading over 0.28 s - 0.98 s in all.
  //            Nothing else flashes between 4 s and 12 s (the orb ignition at 5.3 s and the beam flash that was there before are gone).
  //  - 12.72 s: the beam over the stage cuts to the curtains (mega 3: a plain 0.56 s fade through black)
  // Lite mode and reduced motion never play the video (its poster shows instead), so they never see any of this. Watched by a rAF loop.
  const CUES = [ { at:3.65, in:220, hold:0, out:260, bar:false }, { at:8.435, in:300, hold:400, out:280, bar:false, glow:true }, { at:12.72, in:260, hold:0, out:300, bar:false } ];
  // The video's own first 3 s have a hard horizon edge near the top (a dark band with a pale glow above it, the edge climbing from about 34% to
  // 12% of the height) - a flaw in the picture itself, so the video is full-bleed but that band is hidden by a soft dark cover that rides the edge
  // (transform only) and fades out by 3.2 s. Edge positions measured by frame differences (fractions of the height).
  const EDGE = [[0, 0.344], [0.5, 0.32], [1.0, 0.286], [1.1, 0.30], [1.5, 0.28], [2.0, 0.23], [2.3, 0.14], [2.5, 0.12], [2.7, 0.095], [3.0, 0.05], [3.2, 0.0]];
  // The video is a landscape picture zooming inside a portrait frame: above and below it are bands of extended sky and ground, and the picture's top and bottom
  // edges (symmetric about the middle: the bottom edge is 1 - the top edge) grow out to the frame's edges by 3.2 s. The edge is hidden by stretching the
  // picture's own row, just inside the edge, over the band (two 1-pixel canvases, scaleY only): the picture seems to go on to the screen edge. It is done
  // on the video's own coordinates, so it lines up at any screen shape (390x844, 412x915, 824x1830, ...).
  function placeCover(t){
    if (!player) return;
    const off = ()=>{ if (coverEl) coverEl.style.opacity = '0'; [edgeTop, edgeBot].forEach(c=>{ if (c) c.style.opacity = '0'; }); };
    if (t >= 3.3 || !video || !edgeTop){ off(); return; }
    let f = EDGE[EDGE.length - 1][1]; for (let i = 1; i < EDGE.length; i++){ if (t <= EDGE[i][0]){ const a = EDGE[i - 1], b = EDGE[i]; f = a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); break; } }
    const W = player.clientWidth || root.innerWidth, H = player.clientHeight || root.innerHeight, k = Math.max(W / 540, H / 960), oy = (H - 960 * k) / 2, m = 0.024 * 960;   // m: video pixels of the picture the cover reaches into
    if (coverEl) coverEl.style.opacity = '0';
    try{
      const sy1 = Math.min(959, f * 960 + m), sy2 = Math.max(0, (1 - f) * 960 - m);
      const g1 = edgeTop.getContext('2d'), g2 = edgeBot.getContext('2d'); g1.imageSmoothingQuality = g2.imageSmoothingQuality = 'high';   // (eight pixels across: a soft wash, never streaks; the inner edge is feathered in CSS)
      g1.drawImage(video, 0, sy1, 540, 1, 0, 0, 8, 1); g2.drawImage(video, 0, sy2, 540, 1, 0, 0, 8, 1);
      edgeTop.style.transform = 'scaleY(' + Math.max(0, Math.min(1, (oy + sy1 * k) / H)).toFixed(4) + ')';
      edgeBot.style.transform = 'scaleY(' + Math.max(0, Math.min(1, (H - (oy + sy2 * k)) / H)).toFixed(4) + ')';
      edgeTop.style.opacity = edgeBot.style.opacity = t > 3.0 ? String(Math.max(0, (3.3 - t) / 0.3)) : '1';
    }catch(e){ off(); }
  }
  function blastWatch(){
    cancelAnimationFrame(blastRaf); blastDone = false;
    if (!blastEl || !blastEl.animate) return;
    const done = CUES.map(()=> false);
    const tick = ()=>{
      blastRaf = requestAnimationFrame(tick);
      const t = video.currentTime || 0;
      placeCover(t);
      if (video.paused) return;
      CUES.forEach((c, i)=>{
        if (done[i]) return;
        const start = c.at - c.hold / 2000 - c.in / 1000;
        if (t >= start && t < start + 0.25){
          done[i] = true;
          const bar = blastEl.firstChild, plain = quiet(), lead = Math.max(0, (start + c.in / 1000 - t) * 1000), total = lead + c.hold + c.out;
          blastEl.classList.toggle('plain', plain); blastEl.classList.toggle('diss', !c.bar && !c.glow); blastEl.classList.toggle('glow', !!c.glow);
          const o = lead / total, hold = (lead + c.hold) / total;
          const pk = plain && c.glow ? 1 : (c.peak || 1);
          blastEl.animate([{ opacity:0, easing:'ease-in' }, { opacity:pk, offset:Math.max(o, 0.001) }, { opacity:pk, offset:hold, easing:'ease-out' }, { opacity:0 }], { duration:total, fill:'none' });
          if (!plain && c.bar) bar.animate([{ transform:'scaleX(1)', easing:'ease-in' }, { transform:'scaleX(9)', offset:Math.max(o, 0.001) }, { transform:'scaleX(9)' }], { duration:total });
        }
      });
      if (done.every(Boolean) || t > 13.2){ cancelAnimationFrame(blastRaf); blastRaf = 0; }
    };
    blastRaf = requestAnimationFrame(tick);
  }

  // ENTER to the close-up: the landing fades in 0.45 s and the saucer flies in for FLIGHT_MS (0.9 s, it was 3 s of an empty dark sky with a small ship), then the
  // video crossfades in over 0.35 s - about 1.2 s from the tap to the close-up, and never more than a moment of empty dark frame
  const FLIGHT_MS = 1000;
  // fixes 5: the first-visit welcome is short - the video plays from SHORT_FROM (the beam lands in the studio, Flip appears and waves: 3.2 s), straight from
  // the landing with a crossfade (no ship flight), then the curtains and Flip's one welcome sentence - about 8 s from ENTER to the show. ?intro=full (on any
  // host - it only picks the long version) plays the whole 18 s video with the ship flight, as before.
  const SHORT_FROM = 15.0;
  const fullIntro = ()=>{ try{ return new URLSearchParams(root.location.search).get('intro') === 'full'; }catch(e){ return false; } };
  function flyShip(then){
    const wrap = land.querySelector('.il-shipwrap'), ship = land.querySelector('.il-ship'); if (!wrap || !ship || !warpEl) return false;
    const W = root.innerWidth, H = root.innerHeight, k = Math.max(W / 540, H / 960), ox = (W - 540 * k) / 2, oy = (H - 960 * k) / 2;
    const fx = ox + 270 * k, fy = oy + 473 * k, fw = 334 * k;   // the video's ship in its first frame: centre (270, 473), 334 px wide of 540 x 960
    wrap.style.width = fw.toFixed(1) + 'px'; doc.classList.add('il-leaving'); wrap.classList.add('on');
    const at = (x, y, s, r)=> 'translate(' + (x - fw / 2).toFixed(1) + 'px,' + (y - fw * 0.226).toFixed(1) + 'px) scale(' + s + ') rotate(' + r + 'deg)';
    // straight in from the centre, small to full size (no sideways drift)
    const a = wrap.animate([
      { transform: at(fx, fy, 0.08, 0), opacity:0 },
      { transform: at(fx, fy, 0.2, 0), opacity:1, offset:0.15 },
      { transform: at(fx, fy, 1, 0), opacity:1 }], { duration:FLIGHT_MS, easing:'cubic-bezier(.4,.1,.3,1)', fill:'forwards' });
    // the ship's last moments end in one short bright warp flash (0.4 s, opacity only): at its fully opaque peak the silver ship is removed and
    // the video (whose ship is purple) starts underneath, then the flash fades away over it - the swap is never seen
    warpEl.classList.remove('go'); void warpEl.offsetWidth;
    // (no white warp flash any more: the video starts under the landing and crossfades in once its first frame is painted)
    flightCleanup = ()=>{ wrap.classList.remove('on'); doc.classList.remove('il-leaving'); try{ a.cancel(); }catch(e){} flightCleanup = null; };
    later(FLIGHT_MS - 20, ()=>{ then(); });
    later(FLIGHT_MS + 1300, ()=>{ if (flightCleanup) flightCleanup(); });
    return true;
  }
  const Intro = {
    // opts.testing(): true in the test modes (no video there)
    init(o){ opts = o || {}; if (q.has('oldintro')) return; const host = document.getElementById('homeOverlay'); if (!host || land) return; build(host); doc.classList.add('intro-new'); },
    get enabled(){ return enabled(); },
    get busy(){ return busy; },
    // a returning visitor (the intro played before, not a test mode): lands straight on the Play Today screen
    get returning(){ return enabled() && seen() && !testing() && !q.has('intro'); },
    // The ENTER tap: play the intro (first visit), then a flash, then done() - the curtains. force: 'Watch intro' - play it, flash, nothing after.
    run(done, o){
      o = o || {};
      if (o.force && root.__watchIntro && root.__watchIntro()) return;   // (fix pass item 2: 'Watch intro' plays the show's own opener - intro-saucer.mp4 and the logo card - not the old CGI video below)
      if (busy) return; busy = true;
      const go = ()=>{ stop(); if (done) done(); };
      if (!o.force && !fullIntro() && (testing() || (seen() && !q.has('intro')))){ flash(go); return; }   // repeat visits and the test modes: no video
      // Solo pass: the first-visit welcome is no longer the video - it is the saucer intro the show itself draws in CSS (flipstax.html showColdOpen, lib/intro.css
      // THE SAUCER INTRO; under 6 s, tap to skip). __introSaucer tells it this is a first visit (or ?intro=1), so it plays the full version with Flip's greeting
      // line. The video plays only for ?intro=full (the whole 18 s, as before) and the test host's 'Watch intro' link.
      if (!o.force){ root.__introSaucer = true; markSeen(); refreshLink(); flash(go); return; }   // (girls pass: the opener is the video the show itself plays now, intro-saucer.mp4 - first visit and ?intro=full alike; only the test host's 'Watch intro' plays the old CGI video below)
      let finished = false, started = false;   // ('seen' is saved only once the intro has really played or been skipped - see finish / the skip button - never by loading the page or tapping ENTER)
      // The video's last frame is held (no black dip: the player stays on, the video paused on its final frame), the stage is built underneath, and after a moment to
      // paint the held frame crossfades into the stage over 0.5 s (opacity only; the same plain fade in lite mode and reduced motion, where the poster is the last frame).
      const finish = ()=>{ if (finished) return; finished = true; clearAll(); try{ video.pause(); }catch(e){} busy = false;
        if (started) { markSeen(); refreshLink(); }   // (it played)
        skipBtn.classList.remove('show');
        root.__introCurtainsOpen = true; if (done) done();
        later(120, ()=>{ player.classList.add('fade'); if (root.__introOpen) root.__introOpen(); later(660, ()=>{ player.classList.remove('on', 'poster', 'fade', 'dip'); if (flightCleanup) flightCleanup(); }); }); };
      const posterThenGo = ()=>{ if (finished) return; clearAll(); try{ video.pause(); }catch(e){} player.classList.add('on', 'poster'); skipBtn.classList.remove('show'); later(Math.round(1500 * ((root.FLIPSTAX_PACE && root.FLIPSTAX_PACE.PACE) || 1)), finish); };   // (A+ pacing: PACE x the poster hold)
      const startVideo = (xfade)=>{
      player.classList.add('on'); player.classList.remove('poster'); skipBtn.classList.remove('show');
      // the video is full-bleed from its very first frame (the poster, the same picture, sits under it); when the landing is still showing (the ship flight)
      // the player starts invisible and crossfades in over 0.35 s once the first frame has been painted - never an empty frame
      let xinOff = ()=>{}; if (xfade){ player.classList.add('xin'); let off = false; xinOff = ()=>{ if (off) return; off = true; requestAnimationFrame(()=> player.classList.remove('xin')); }; later(700, xinOff); }
      skipBtn.onclick = (e)=>{ e.stopPropagation(); markSeen(); refreshLink(); finish(); };   // (the player chose to skip it)
      later(120, ()=> skipBtn.classList.add('show'));   // (the opener can be skipped from its first moment)
      if (quiet()){ markSeen(); refreshLink(); posterThenGo(); return; }   // (lite / reduced motion: the still intro is the intro)
      try{
        if (!video.getAttribute('src')){ video.src = DIR + 'mothership-intro.mp4'; video.load(); }
        const from = (o.force || fullIntro()) ? 0 : SHORT_FROM; video.muted = true;
        if (video.readyState >= 1) video.currentTime = from; else { video.currentTime = from; video.addEventListener('loadedmetadata', ()=>{ try{ if (video.currentTime < from - 0.5) video.currentTime = from; }catch(e){} }, { once:true }); }
        video.onended = finish; video.onerror = posterThenGo; video.onplaying = ()=>{ started = true; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(()=> xinOff()); else later(120, xinOff); };
        const p = video.play(); if (p && p.catch) p.catch(posterThenGo);
        blastWatch();
      }catch(e){ posterThenGo(); return; }
      later(4500, ()=>{ if (!started) posterThenGo(); });          // never stuck on a stalled load
      later(26000, finish);                                          // the whole intro is 18 s: a hard cap
      };
      // Overnight job 6: on ENTER (first visit) the logo and button fade, the saucer comes in small from the side edge, banks along a curve and
      // grows toward the camera (about 3 s, a soft glow), landing exactly where the video's own ship sits in its first frame; the video then
      // crossfades in. Lite / reduced motion / no animation support: straight to the video as before.
      if (!o.force && done && !quiet() && fullIntro() && land && land.animate && flyShip(()=> startVideo(true))) return;
      startVideo(!o.force && !!done && !quiet());   // (the short version crossfades straight in from the landing)
    },
    stop,
    __cover: (t)=> placeCover(t),   // (test hook)
  };
  root.Intro = Intro;
})(typeof window !== 'undefined' ? window : globalThis);
