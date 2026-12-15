/* Opening sequence + music. Depends on window.__gr from main.js. */
(function(){
  "use strict";
  var reduced = !!(window.__gr && window.__gr.reduced);
  var tick = (window.__gr && window.__gr.tick) || function(){};

    var audio = document.getElementById("bgMusic");
    var btn = document.getElementById("musicToggle");
    var label = document.getElementById("musicLabel");
    var LITE = document.documentElement.classList.contains("lite-intro");
    var overlay = document.getElementById("entryOverlay");
    var entryBtn = document.getElementById("entryBtn");
    var entryCopy = document.getElementById("entryCopy");
    if(!audio || !btn){
      if(overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.classList.remove("entry-locked");
      return;
    }
    /* Music plays once for 30 seconds — never on loop — fading out over
       the final 2 seconds. The toggle can then replay those 30 seconds. */
    var TARGET = 0.55, MUSIC_SECONDS = 30, FADE_OUT_SECONDS = 2,
        started = false, finished = false, userMuted = false, wasPlaying = false,
        fadeTimer = null, limitTimer = null, wantPlay = false, fadingOut = false,
        playSeq = 0, ready = false, playing = false, entered = false;
    audio.loop = false;
    audio.volume = 0;
    /* Single-file export inlines the mp3 as data:application/octet-stream,
       which mobile browsers refuse to play as audio. Rebuild it as a Blob
       typed audio/mpeg and point the element at the object URL instead.
       Runs before any play attempt; on any failure the original src stays. */
    var musicObjectUrl = null, audioSrcFixed = false;
    function ensureAudioSrc(){
      if(audioSrcFixed) return;
      audioSrcFixed = true;
      try{
        var raw = audio.getAttribute("src") || audio.src || "";
        if(raw.slice(0,5) !== "data:") return;
        var comma = raw.indexOf(",");
        if(comma < 0) return;
        var meta = raw.slice(5, comma).toLowerCase();
        var payload = raw.slice(comma + 1);
        var mime = meta.split(";")[0];
        if(!mime || mime.indexOf("audio/") !== 0) mime = "audio/mpeg";
        var bytes;
        if(meta.indexOf("base64") !== -1){
          var binary = atob(payload.replace(/\s/g, ""));
          bytes = new Uint8Array(binary.length);
          for(var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        } else {
          var text = decodeURIComponent(payload);
          bytes = new Uint8Array(text.length);
          for(var j = 0; j < text.length; j++) bytes[j] = text.charCodeAt(j) & 0xff;
        }
        if(!bytes.length) return;
        var blob = new Blob([bytes], {type: mime});
        musicObjectUrl = URL.createObjectURL(blob);
        audio.src = musicObjectUrl;
        audio.load();
      }catch(err){
        if(musicObjectUrl){ try{ URL.revokeObjectURL(musicObjectUrl); }catch(e){} musicObjectUrl = null; }
      }
    }
    function setUI(playingNow){
      btn.classList.toggle("playing", playingNow);
      btn.setAttribute("aria-pressed", playingNow ? "true" : "false");
      btn.setAttribute("aria-label", playingNow ? "Turn music off" :
        (finished ? "Replay music for 30 seconds" : "Turn music on"));
      label.textContent = playingNow ? "Music on" :
        (finished ? "Replay music" : (started ? "Music off" : "Tap for music"));
    }
    function fadeTo(target, ms, done){
      if(fadeTimer) clearInterval(fadeTimer);
      var from = audio.volume, t0 = Date.now();
      fadeTimer = setInterval(function(){
        var p = Math.min(1, (Date.now() - t0) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (target - from) * p));
        if(p >= 1){ clearInterval(fadeTimer); fadeTimer = null; if(done) done(); }
      }, 50);
    }
    function clearLimitWatch(){
      if(limitTimer){ clearInterval(limitTimer); limitTimer = null; }
    }
    function finishMusic(){
      playSeq++;
      wantPlay = false; finished = true; fadingOut = false; wasPlaying = false;
      clearLimitWatch();
      if(fadeTimer){ clearInterval(fadeTimer); fadeTimer = null; }
      audio.pause();
      try{ audio.currentTime = 0; }catch(e){}
      audio.volume = 0;
      setUI(false);
    }
    /* Watch the track position, not wall-clock time, so pausing while the
       tab is hidden does not eat into the 30 seconds of music. */
    function startLimitWatch(){
      clearLimitWatch();
      limitTimer = setInterval(function(){
        if(!wantPlay || audio.paused) return;
        var t = audio.currentTime;
        if(t >= MUSIC_SECONDS){ finishMusic(); return; }
        if(t >= MUSIC_SECONDS - FADE_OUT_SECONDS && !fadingOut){
          fadingOut = true;
          fadeTo(0, Math.max(50, (MUSIC_SECONDS - t) * 1000));
        }
      }, 50);
    }
    function onPlayStarted(seq){
      if(!wantPlay){ audio.pause(); return; }
      if(seq !== playSeq) return;
      started = true; setUI(true); startLimitWatch();
      var remaining = MUSIC_SECONDS - audio.currentTime;
      if(remaining <= FADE_OUT_SECONDS){
        /* Resumed inside the fade-out window: keep fading, never jump up. */
        fadingOut = true;
        audio.volume = Math.min(audio.volume,
          TARGET * Math.max(0, remaining / FADE_OUT_SECONDS));
        fadeTo(0, Math.max(50, remaining * 1000));
      } else {
        fadeTo(TARGET, 1600);
      }
    }
    function play(fromStart){
      if(userMuted) return;
      ensureAudioSrc();
      if(wantPlay && !audio.paused && !fromStart) return;
      var seq = ++playSeq;
      wantPlay = true; finished = false; fadingOut = false;
      if(fadeTimer){ clearInterval(fadeTimer); fadeTimer = null; }
      if(fromStart){
        try{ audio.currentTime = 0; }catch(e){}
        audio.volume = 0;
      }
      var promise = audio.play();
      if(promise && promise.then){
        promise.then(function(){ onPlayStarted(seq); })
               .catch(function(){
                 if(seq !== playSeq) return;
                 wantPlay = false; clearLimitWatch();
                 if(started) finished = true;
                 setUI(false);
               });
      } else {
        onPlayStarted(seq);
      }
    }
    audio.addEventListener("ended", function(){ if(wantPlay) finishMusic(); });
    btn.addEventListener("pointerdown", function(ev){ ev.stopPropagation(); });
    btn.addEventListener("click", function(ev){
      ev.stopPropagation();
      if(wantPlay){
        /* Pressed while playing: stop. */
        wantPlay = false; userMuted = true; wasPlaying = false;
        playSeq++; clearLimitWatch(); fadingOut = false;
        fadeTo(0, 450, function(){ if(!wantPlay) audio.pause(); });
        setUI(false);
      } else {
        /* Pressed after the 30 seconds finished: replay them once.
           Pressed after a manual stop: resume where it left off. */
        var replay = finished;
        userMuted = false; started = true;
        audio.volume = 0; play(replay);
      }
    });
    document.addEventListener("visibilitychange", function(){
      if(document.hidden){
        if(!audio.paused && !userMuted){ wasPlaying = true; audio.pause(); }
      } else if(wasPlaying && !userMuted){
        wasPlaying = false;
        if(!fadingOut) audio.volume = 0;
        play(false);
      }
    });
    setUI(false);

    if(!overlay || !entryBtn){ finishIntro(); return; }

    /* ---------- particles (built once, seeded so the smoke is even) ---------- */
    var puffParts = [], wisps = [];
    var seed = 987654321;
    function rnd(){ seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    (function buildParticles(){
      if(LITE) return;   /* canvas intro: no DOM particles */
      var embers = document.getElementById("introEmbers");
      var puff = document.getElementById("introPuff");
      var wispBox = document.getElementById("introWisps");
      var i, el, ang, dist;
      if(embers){
        for(i = 0; i < (LITE ? 8 : 34); i++){
          el = document.createElement("i");
          var size = 2.5 + rnd() * 6;
          el.style.width = size + "px";
          el.style.height = size + "px";
          el.style.left = (3 + rnd() * 94) + "%";
          el.style.setProperty("--ez", Math.round(-180 + rnd() * 460) + "px");
          el.style.setProperty("--ex", Math.round(-70 + rnd() * 140) + "px");
          el.style.setProperty("--ed", (2.4 + rnd() * 2.6).toFixed(2) + "s");
          el.style.setProperty("--edelay", (-rnd() * 4).toFixed(2) + "s");
          embers.appendChild(el);
        }
      }
      /* smoke wisps that stream past the camera for the whole advance */
      if(wispBox){
        for(i = 0; i < (LITE ? 0 : 26); i++){
          el = document.createElement("i");
          var ww = 90 + rnd() * 130;
          el.style.width = ww + "px";
          el.style.height = Math.round(ww * 0.55) + "px";
          wispBox.appendChild(el);
          var side = rnd() < 0.5 ? -1 : 1;
          var y0 = -14 + rnd() * 34;
          wisps.push({ el: el,
            x0: -16 + rnd() * 32, x1: side * (40 + rnd() * 34),
            y0: y0, y1: y0 - 8 - rnd() * 18,
            z0: -170 + rnd() * 240, z1: 300 + rnd() * 170,
            sc0: 0.45 + rnd() * 0.35, sc1: 1.7 + rnd() * 0.9,
            rot: -14 + rnd() * 28,
            dur: 1.7 + rnd() * 1.3, phase: rnd(),
            op: 0.2 + rnd() * 0.26 });
        }
      }
      if(puff){
        /* staged PUFF: fast burst wave, slower expand wave, big core */
        var waves = LITE ? [
          { n: 9, tag: "i", size: [60, 130], dist: [90, 330], sc: [2.4, 4.2], delay: [0, 0.1],     dur: [1.0, 1.3],  peak: 0.92 },
          { n: 5, tag: "b", size: [190, 320],dist: [30, 140], sc: [2.0, 2.9], delay: [0.05, 0.2],  dur: [1.4, 1.7],  peak: 0.9 }
        ] : [
          { n: 26, tag: "i", size: [38, 96],  dist: [130, 470], sc: [2.4, 4.6], delay: [0, 0.09],    dur: [0.95, 1.2],  peak: 0.92 },
          { n: 18, tag: "i", size: [70, 150], dist: [90, 360],  sc: [2.2, 3.8], delay: [0.14, 0.36], dur: [1.25, 1.55], peak: 0.85 },
          { n: 7,  tag: "b", size: [200, 350],dist: [40, 170],  sc: [2.0, 3.0], delay: [0, 0.14],    dur: [1.45, 1.75], peak: 0.9 }
        ];
        for(var w = 0; w < waves.length; w++){
          var W = waves[w];
          for(i = 0; i < W.n; i++){
            el = document.createElement(W.tag);
            ang = (i / W.n) * Math.PI * 2 + rnd() * 0.55;
            dist = W.dist[0] + rnd() * (W.dist[1] - W.dist[0]);
            var ps = W.size[0] + rnd() * (W.size[1] - W.size[0]);
            el.style.width = ps + "px";
            el.style.height = ps + "px";
            puff.appendChild(el);
            puffParts.push({ el: el, tx: Math.cos(ang) * dist, ty: Math.sin(ang) * dist * 0.72,
                             sc: W.sc[0] + rnd() * (W.sc[1] - W.sc[0]),
                             delay: W.delay[0] + rnd() * (W.delay[1] - W.delay[0]),
                             dur: W.dur[0] + rnd() * (W.dur[1] - W.dur[0]),
                             rot: -26 + rnd() * 52, peak: W.peak });
          }
        }
      }
    })();

    /* ---------- interpolation helpers ---------- */
    function clamp01(v){ return v < 0 ? 0 : (v > 1 ? 1 : v); }
    function seg(t, a, b){ return clamp01((t - a) / (b - a)); }
    function smooth(p){ return p * p * (3 - 2 * p); }            /* smoothstep */
    function easeOut(p){ return 1 - Math.pow(1 - p, 3); }
    function lerp(a, b, p){ return a + (b - a) * p; }
    /* keyframe track: [[time, value], ...] with smoothstep between keys —
       every display frame lands on a fresh interpolated value. Key arrays
       are preallocated once (below) so posing a frame allocates nothing
       but the transform strings: no GC pauses mid-sequence. */
    function track(t, keys){
      if(t <= keys[0][0]) return keys[0][1];
      for(var i = 1; i < keys.length; i++){
        if(t <= keys[i][0]){
          var p = smooth((t - keys[i-1][0]) / (keys[i][0] - keys[i-1][0]));
          return lerp(keys[i-1][1], keys[i][1], p);
        }
      }
      return keys[keys.length - 1][1];
    }
    /* 3-decimal precision: sub-pixel steps, no visible quantisation */
    function r3(v){ return Math.round(v * 1000) / 1000; }

    var L = {
      spot:    document.getElementById("spotCone"),
      fogBgA:  document.getElementById("fogBgA"),
      fogBgB:  document.getElementById("fogBgB"),
      midA:    document.getElementById("fogMidA"),
      theyyam: document.getElementById("theyyamWrap"),
      midB:    document.getElementById("fogMidB"),
      bankL:   document.getElementById("fogBankL"),
      bankR:   document.getElementById("fogBankR"),
      midC:    document.getElementById("fogMidC"),
      frontA:  document.getElementById("fogFrontA"),
      frontB:  document.getElementById("fogFrontB"),
      frontC:  document.getElementById("fogFrontC"),
      flash:   document.getElementById("fogFlash")
    };
    var TOTAL = 6.1;      /* seconds, click to page fully revealed */
    var PUFF_T = 4.52;    /* the puff moment */
    var heroShown = false;

    /* dense keyframes — a stage every ~0.3s so acceleration, parting and
       clearing all read as continuous video motion, never a few big steps */
    var K = {
      spotOp:  [[0,.42],[.8,.55],[1.6,.68],[2.8,.72],[4,.68],[4.52,.56],[5.2,.26],[5.9,0]],
      bgAOp:   [[0,.34],[.7,.48],[1.4,.6],[2.6,.56],[3.8,.52],[4.52,.48],[5.2,.3],[5.95,0]],
      bgAX:    [[0,-4],[1.5,-1],[3,2],[4.5,4.5],[6.1,7]],
      bgBOp:   [[0,.5],[.7,.62],[1.4,.68],[2.6,.62],[3.8,.57],[4.52,.52],[5.2,.32],[5.95,0]],
      bgBX:    [[0,4],[1.5,1],[3,-2],[4.5,-4.5],[6.1,-7]],
      midAOp:  [[0,.2],[.8,.36],[1.6,.44],[2.8,.38],[4,.34],[4.52,.44],[5.3,.2],[6,0]],
      midAX:   [[0,3],[1.6,0],[3.2,-3],[4.8,-5],[6.1,-8]],
      midAZ:   [[0,-320],[2,-285],[4,-240],[6.1,-160]],
      midBOp:  [[0,0],[.6,.22],[1.4,.3],[2.6,.21],[3.8,.16],[4.52,.5],[5.4,.18],[6.05,0]],
      midBX:   [[0,6],[1.4,2],[2.8,-3],[4.2,-6],[5.2,-9],[6.1,-13]],
      midBZ:   [[0,-40],[1.8,30],[3.6,105],[4.52,175],[6.1,300]],
      midCOp:  [[0,0],[.7,.25],[1.6,.32],[2.8,.26],[4,.22],[4.52,.5],[5.4,.2],[6.05,0]],
      midCX:   [[0,-6],[1.6,-2],[3.2,3],[4.8,7],[6.1,12]],
      midCZ:   [[0,30],[1.8,95],[3.6,175],[4.52,245],[6.1,380]],
      /* Theyyam advance: slow emergence, gradual acceleration, loom, puff */
      thZ:     [[0,-640],[.4,-632],[.75,-600],[1.1,-552],[1.45,-492],[1.8,-425],[2.15,-352],
                [2.5,-275],[2.85,-195],[3.2,-112],[3.55,-28],[3.85,48],[4.1,118],[4.32,178],
                [4.52,232],[4.7,292],[4.95,368]],
      thOp:    [[0,0],[.5,0],[.85,.28],[1.2,.58],[1.55,.82],[1.9,.96],[2.3,1],[4.52,1],[4.66,.55],[4.8,0],[6.1,0]],
      thSc:    [[0,.9],[1.2,.94],[2.2,.98],[3.2,1.02],[4,1.07],[4.52,1.12],[4.95,1.2]],
      thY:     [[0,5],[1.2,4.2],[2.4,3.2],[3.6,2],[4.52,.8],[4.95,-1.2]],
      thX:     [[0,0],[1.4,-.6],[2.8,.4],[4.52,0],[4.95,.6]],
      bankOp:  [[0,0],[.6,.34],[1.2,.46],[2,.34],[3,.24],[3.9,.19],[4.35,.34],[4.62,.85],[5.1,.52],[5.6,.25],[6.05,0]],
      bankX:   [[0,19],[.6,14],[1.2,6],[2,-8],[3,-20],[3.9,-30],[4.35,-18],[4.62,7],[5.2,-12],[6.05,-58]],
      bankZ:   [[0,-70],[1.8,-20],[3.6,35],[4.35,95],[4.62,165],[5.4,225],[6.05,290]],
      bankSc:  [[0,1.1],[2,1.18],[3.9,1.26],[4.62,1.38],[6.05,1.5]],
      frontAOp:[[0,0],[.7,.26],[1.6,.32],[2.8,.26],[4,.21],[4.8,.13],[5.5,0]],
      frontAX: [[0,-7],[1.8,-2],[3.6,5],[5,11],[6.1,16]],
      frontAY: [[0,7],[2,3],[4,-2],[6.1,-7]],
      frontAZ: [[0,90],[2,210],[4,360],[6.1,560]],
      frontASc:[[0,1],[2,1.22],[4,1.48],[6.1,1.74]],
      frontBOp:[[0,0],[.8,.22],[1.8,.27],[3,.21],[4.2,.17],[5,.08],[5.6,0]],
      frontBX: [[0,8],[2,2],[4,-6],[6.1,-15]],
      frontBY: [[0,-6],[2,-2],[4,3],[6.1,7]],
      frontBZ: [[0,60],[2,175],[4,330],[6.1,530]],
      frontBSc:[[0,1],[2,1.2],[4,1.44],[6.1,1.7]],
      frontCOp:[[0,0],[.9,.19],[2,.24],[3.4,.19],[4.6,.24],[5.5,0]],
      frontCX: [[0,-4],[2,3],[4,9],[6.1,18]],
      frontCY: [[0,2],[2,-3],[4,-7],[6.1,-11]],
      frontCZ: [[0,140],[2,260],[4,420],[6.1,610]],
      frontCSc:[[0,1.05],[2,1.28],[4,1.54],[6.1,1.82]],
      wispEnv: [[0,0],[.5,.55],[1.2,1],[4.3,1],[4.9,.55],[5.6,0],[6.1,0]],
      flashOp: [[0,0],[4.5,0],[4.62,.55],[4.78,.96],[5,.9],[5.35,.62],[5.75,.28],[6.1,0]],
      flashX:  [[4.5,0],[5.3,-4],[6.1,-8]],
      flashY:  [[4.5,0],[6.1,-2.5]],
      flashSc: [[4.5,.82],[4.78,1.05],[5.4,1.18],[6.1,1.3]]
    };

    function setFog(el, op, x, y, z, sc){
      if(!el) return;
      el.style.opacity = r3(op);
      el.style.transform = "translate3d(" + r3(x) + "%," + r3(y) + "%," + r3(z) + "px) scale(" + r3(sc) + ")";
    }

    var quality = 0;   /* 0 full, 1/2 = decorative layers dropped mid-flight */
    function applyDegrade(){
      if(LITE){
        if(quality >= 2) sizeIntroCanvas(0.8);
        return;
      }
      var embers = document.getElementById("introEmbers");
      if(quality >= 1){
        if(embers) embers.style.display = "none";
        var w = document.getElementById("introWisps");
        if(w) w.style.display = "none";
      }
      if(quality >= 2 && L.frontB) L.frontB.style.display = "none";
      if(quality >= 2 && L.frontC) L.frontC.style.display = "none";
    }

    /* ===== LITE INTRO — single canvas, no DOM layers, no visible edges =====
       Theyyam is pre-feathered into a sprite (radial alpha), smoke is soft
       pre-rendered sprites in dark tones at low alpha, the puff/flash are
       radial gradients filling the whole canvas. Nothing has a rectangle
       edge to show. One image + ~10 sprite draws per frame at capped
       resolution: smooth on a mid-range phone. */
    var introCanvas = document.getElementById("introCanvas");
    var ictx = (LITE && introCanvas) ? introCanvas.getContext("2d") : null;
    var CW = 0, CH = 0, canvasFactor = 1.25;
    function sizeIntroCanvas(factor){
      if(!ictx) return;
      if(factor) canvasFactor = factor;
      var w = overlay.clientWidth || window.innerWidth;
      var h = overlay.clientHeight || window.innerHeight;
      var f = Math.min(canvasFactor, window.devicePixelRatio || 1, 560 / Math.max(1, w));
      CW = Math.max(2, Math.round(w * f));
      CH = Math.max(2, Math.round(h * f));
      if(introCanvas.width !== CW) introCanvas.width = CW;
      if(introCanvas.height !== CH) introCanvas.height = CH;
    }
    function makeSmokeSprite(tone){
      var c = document.createElement("canvas"); c.width = c.height = 256;
      var x = c.getContext("2d");
      for(var i = 0; i < 16; i++){
        var bx = 128 + (rnd() - 0.5) * 130, by = 128 + (rnd() - 0.5) * 110;
        var br = 42 + rnd() * 78;
        var g = x.createRadialGradient(bx, by, 0, bx, by, br);
        g.addColorStop(0, "rgba(" + tone + "," + (0.025 + rnd() * 0.04).toFixed(3) + ")");
        g.addColorStop(0.65, "rgba(" + tone + ",0.016)");
        g.addColorStop(1, "rgba(" + tone + ",0)");
        x.fillStyle = g;
        x.beginPath(); x.arc(bx, by, br, 0, 6.2832); x.fill();
      }
      return c;
    }
    var smokeSprites = [], emberSprite = null, theyyamSprite = null;
    var smokePuffs = [], canvasEmbers = [], canvasPuff = [];
    if(ictx){
      smokeSprites = [makeSmokeSprite("104,112,124"), makeSmokeSprite("88,96,108"),
                      makeSmokeSprite("118,124,134")];
      emberSprite = (function(){
        var c = document.createElement("canvas"); c.width = c.height = 32;
        var x = c.getContext("2d");
        var g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, "rgba(255,243,176,1)");
        g.addColorStop(0.35, "rgba(255,176,32,.85)");
        g.addColorStop(1, "rgba(244,81,10,0)");
        x.fillStyle = g; x.fillRect(0, 0, 32, 32);
        return c;
      })();
      var si, layer, count;
      var layerCounts = [3, 3, 3];   /* back, mid, front */
      for(layer = 0; layer < 3; layer++){
        for(si = 0; si < layerCounts[layer]; si++){
          smokePuffs.push({
            layer: layer, sprite: (layer + si) % 3,
            x: 0.08 + rnd() * 0.84,
            y: layer === 2 ? 0.72 + rnd() * 0.3 : 0.18 + rnd() * 0.62,
            w: (layer === 0 ? 1.05 : layer === 1 ? 0.9 : 1.1) + rnd() * 0.5,
            phase: rnd() * 6.283, speed: 0.12 + rnd() * 0.22,
            alpha: 0.55 + rnd() * 0.45
          });
        }
      }
      for(si = 0; si < 8; si++){
        canvasEmbers.push({ x: 0.06 + rnd() * 0.88, dur: 2.6 + rnd() * 2.4,
                            phase: rnd(), size: 7 + rnd() * 9, sway: rnd() * 6.283 });
      }
      for(si = 0; si < 12; si++){
        var ang = (si / 12) * 6.283 + rnd() * 0.5;
        canvasPuff.push({ tx: Math.cos(ang) * (0.1 + rnd() * 0.42),
                          ty: Math.sin(ang) * (0.08 + rnd() * 0.3),
                          size: 0.55 + rnd() * 0.75, delay: rnd() * 0.22,
                          dur: 1.05 + rnd() * 0.55, sprite: si % 3,
                          peak: 0.5 + rnd() * 0.3 });
      }
      sizeIntroCanvas();
      window.addEventListener("resize", function(){ if(!entered) sizeIntroCanvas(); });
    }
    function makeTheyyamSprite(){
      if(!ictx || theyyamSprite) return;
      var img = document.getElementById("theyyamImg");
      if(!img || !img.complete || !img.naturalWidth) return;
      var w = 540, h = 1080;
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var x = c.getContext("2d");
      x.drawImage(img, 0, 0, w, h);
      /* feather every edge into transparency — no image box, ever */
      x.globalCompositeOperation = "destination-in";
      x.save();
      x.translate(w / 2, h * 0.44);
      x.scale(1, 1.55);
      var g = x.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.66, "rgba(0,0,0,1)");
      g.addColorStop(0.88, "rgba(0,0,0,.5)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.fillRect(-w, -h, w * 2, h * 2);
      x.restore();
      theyyamSprite = c;
    }
    function drawSmokeLayer(layer, t, emerge, env){
      if(env <= 0.003) return;
      for(var i = 0; i < smokePuffs.length; i++){
        var s = smokePuffs[i];
        if(s.layer !== layer) continue;
        var grow = 1 + emerge * (layer === 0 ? 0.25 : layer === 1 ? 0.55 : 0.8);
        var dw = s.w * CW * grow, dh = dw * 0.62;
        var drift = Math.sin(t * s.speed + s.phase) * 0.035;
        var stream = (s.x - 0.5) * emerge * (layer === 0 ? 0.06 : layer === 1 ? 0.22 : 0.34);
        var x = (s.x + drift + stream) * CW - dw / 2;
        var y = (s.y - emerge * (layer === 2 ? 0.05 : 0.02)) * CH - dh / 2;
        ictx.globalAlpha = Math.min(1, env * s.alpha);
        ictx.drawImage(smokeSprites[s.sprite], x, y, dw, dh);
      }
      ictx.globalAlpha = 1;
    }
    function drawScene(t, ambient){
      if(!ictx) return;
      if(!CW) sizeIntroCanvas();
      var emerge = ambient ? 0 : easeOut(seg(t, 0.45, PUFF_T));
      ictx.globalAlpha = 1;
      ictx.fillStyle = "#030202";
      ictx.fillRect(0, 0, CW, CH);
      /* back smoke — dark, low alpha, never a grey wash */
      drawSmokeLayer(0, t, emerge, ambient ? 0.3 : track(t, K.bgBOp) * 0.55);
      /* THEYYAM — feathered sprite zooming out of the smoke */
      if(!ambient && !theyyamSprite) makeTheyyamSprite();
      if(!ambient && theyyamSprite){
        var thAlpha = track(t, K.thOp);
        if(thAlpha > 0.003){
          var coverW = Math.max(CW, CH * 0.5);
          var dw = coverW * (0.6 + 0.58 * emerge), dh = dw * 2;
          var sway = Math.sin(t * 1.55) * CW * 0.012 * (1 - emerge * 0.75) * seg(t, 0.6, 1.8);
          var cx = CW / 2 + sway;
          var cy = CH * 0.46 + lerp(CH * 0.035, -CH * 0.012, emerge);
          ictx.globalAlpha = thAlpha;
          ictx.drawImage(theyyamSprite, cx - dw / 2, cy - dh / 2, dw, dh);
          ictx.globalAlpha = 1;
        }
      }
      if(quality < 2)
        drawSmokeLayer(1, t, emerge, ambient ? 0.2 : track(t, K.midBOp) * 0.95);
      /* embers, softened by the front smoke drawn over them */
      if(quality < 1){
        for(var i = 0; i < canvasEmbers.length; i++){
          var e = canvasEmbers[i];
          var p = (t / e.dur + e.phase) % 1;
          var ex = (e.x + Math.sin(t * 0.9 + e.sway) * 0.014) * CW;
          var ey = (1.02 - p * 0.92) * CH;
          var es = e.size * (CW / 390);
          ictx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
          ictx.drawImage(emberSprite, ex - es / 2, ey - es / 2, es, es);
        }
        ictx.globalAlpha = 1;
      }
      if(quality < 1)
        drawSmokeLayer(2, t, emerge, ambient ? 0.34 : track(t, K.frontAOp) * 1.25);
      if(ambient) return;
      /* PUFF — smoke sprites bursting outward, then the flash clear */
      if(t > PUFF_T - 0.05){
        for(var j = 0; j < canvasPuff.length; j++){
          if(quality >= 2 && j % 2) continue;
          var pp = canvasPuff[j];
          var q = easeOut(seg(t, PUFF_T + pp.delay, PUFF_T + pp.delay + pp.dur));
          if(q <= 0 || q >= 1) continue;
          var pw = pp.size * CW * lerp(0.35, 1.9, q), ph = pw * 0.72;
          var px = CW / 2 + pp.tx * CW * q - pw / 2;
          var py = CH * 0.42 + pp.ty * CH * q - ph / 2;
          ictx.globalAlpha = (q < 0.14 ? (q / 0.14) : 1 - seg(q, 0.4, 1)) * pp.peak;
          ictx.drawImage(smokeSprites[pp.sprite], px, py, pw, ph);
        }
        ictx.globalAlpha = 1;
        var flash = track(t, K.flashOp);
        if(flash > 0.003){
          var fg = ictx.createRadialGradient(CW / 2, CH * 0.42, 0,
                                             CW / 2, CH * 0.42, Math.max(CW, CH) * 0.78);
          fg.addColorStop(0, "rgba(226,231,236," + (0.88 * flash).toFixed(3) + ")");
          fg.addColorStop(0.6, "rgba(205,212,220," + (0.72 * flash).toFixed(3) + ")");
          fg.addColorStop(1, "rgba(190,198,208," + (0.6 * flash).toFixed(3) + ")");
          ictx.fillStyle = fg;
          ictx.fillRect(0, 0, CW, CH);
        }
      }
    }
    /* gentle ambient smoke behind Click to Enter (~30fps, canvas only) */
    if(ictx){
      var ambientStart = performance.now(), ambientLast = 0;
      (function ambientFrame(now){
        if(playing || entered) return;
        requestAnimationFrame(ambientFrame);
        if(now - ambientLast < 33) return;
        ambientLast = now;
        drawScene((now - ambientStart) / 1000, true);
      })(ambientStart);
    }
    function poseLite(t){
      var out = easeOut(seg(t, 0, 0.6));
      if(entryCopy && out < 1){
        entryCopy.style.opacity = r3(1 - out);
        entryCopy.style.transform = "translate3d(0," + r3(out * 30) + "px,0)";
      } else if(entryCopy && entryCopy.style.visibility !== "hidden"){
        entryCopy.style.opacity = "0";
        entryCopy.style.visibility = "hidden";
      }
      drawScene(t, false);
      if(t >= 4.85) document.body.classList.add("intro-revealing");
      if(t >= 5.45 && !heroShown){
        heroShown = true;
        document.body.classList.add("intro-done");
      }
      overlay.style.opacity = r3(1 - smooth(seg(t, 5.35, TOTAL)));
    }

    function pose(t){
      if(LITE){ poseLite(t); return; }
      var i, pp, p;
      /* copy + button animate out first */
      var out = easeOut(seg(t, 0, 0.6));
      if(entryCopy){
        entryCopy.style.opacity = r3(1 - out);
        entryCopy.style.transform = "translate3d(0," + r3(out * 30) + "px,0) scale(" + r3(1 - out * 0.04) + ")";
        if(out >= 1) entryCopy.style.visibility = "hidden";
      }
      /* spotlight brightens as he comes, dies as the fog clears */
      if(L.spot){
        L.spot.style.opacity = r3(track(t, K.spotOp));
        L.spot.style.transform = "translateZ(-190px) rotate(" +
          r3(Math.sin(t * 0.75) * 2.2 + Math.sin(t * 1.7) * 0.5) + "deg)";
      }
      /* deep + mid fog: thickens, drifts at several depths, clears away */
      setFog(L.fogBgA, track(t, K.bgAOp), track(t, K.bgAX),
             Math.sin(t * 0.6) * 1.6, -390, 1.58);
      setFog(L.fogBgB, track(t, K.bgBOp), track(t, K.bgBX),
             Math.cos(t * 0.55) * 1.6, -250, 1.38);
      setFog(L.midA, track(t, K.midAOp), track(t, K.midAX),
             Math.sin(t * 0.5 + 1.3) * 1.4, track(t, K.midAZ), 1.48);
      setFog(L.midB, track(t, K.midBOp), track(t, K.midBX),
             Math.cos(t * 0.65 + 0.6) * 1.5, track(t, K.midBZ), 1.3);
      setFog(L.midC, track(t, K.midCOp), track(t, K.midCX),
             Math.sin(t * 0.7 + 2.1) * 1.3, track(t, K.midCZ), 1.34);
      /* THEYYAM — deep in the smoke, advancing in 3D toward the viewer,
         swaying/bobbing on two frequencies so no two frames repeat,
         then gone in the puff */
      if(L.theyyam){
        var damp = 1 - seg(t, 3.7, 4.45);           /* sway settles as he looms */
        var rise = seg(t, 0.6, 1.8);
        var sway = (Math.sin(t * 1.55) * 4.4 + Math.sin(t * 2.9 + 0.8) * 1.1) * damp * rise;
        var bob  = track(t, K.thY) +
          (Math.sin(t * 2.3) * 0.6 + Math.sin(t * 3.7 + 1.2) * 0.22) * damp * rise;
        var driftX = track(t, K.thX) + Math.sin(t * 1.1) * 1.0 * damp * rise;
        L.theyyam.style.opacity = r3(track(t, K.thOp));
        L.theyyam.style.transform = "translate3d(" + r3(driftX) + "%," + r3(bob) + "%," +
          r3(track(t, K.thZ)) + "px) rotateY(" + r3(sway) + "deg) rotateX(" +
          r3((Math.sin(t * 1.3) * 1.5 + Math.sin(t * 2.6) * 0.4) * damp * rise) +
          "deg) rotateZ(" + r3(Math.sin(t * 0.9 + 0.5) * 0.8 * damp * rise) +
          "deg) scale(" + r3(track(t, K.thSc)) + ")";
      }
      /* smoke banks part around him, rush back in for the puff, sweep away */
      var bankOp = track(t, K.bankOp), bankX = track(t, K.bankX);
      var bankZ = track(t, K.bankZ), bankSc = track(t, K.bankSc);
      setFog(L.bankL, bankOp, bankX, Math.sin(t * 0.8) * 1.5, bankZ, bankSc);
      setFog(L.bankR, bankOp, -bankX, Math.cos(t * 0.8) * 1.5, bankZ, bankSc);
      /* foreground smoke streaming past the camera, three depths */
      setFog(L.frontA, track(t, K.frontAOp), track(t, K.frontAX),
             track(t, K.frontAY), track(t, K.frontAZ), track(t, K.frontASc));
      setFog(L.frontB, track(t, K.frontBOp), track(t, K.frontBX),
             track(t, K.frontBY), track(t, K.frontBZ), track(t, K.frontBSc));
      setFog(L.frontC, track(t, K.frontCOp), track(t, K.frontCX),
             track(t, K.frontCY), track(t, K.frontCZ), track(t, K.frontCSc));
      /* wisps: continuous smoke streaming outward past the camera */
      var env = quality >= 1 ? 0 : track(t, K.wispEnv);
      for(i = 0; i < wisps.length; i++){
        var wp = wisps[i];
        if(env <= 0){ if(wp.el.style.opacity !== "0") wp.el.style.opacity = "0"; continue; }
        p = (t / wp.dur + wp.phase) % 1;
        var e = Math.pow(p, 1.35);                  /* accelerates as it nears */
        wp.el.style.opacity = r3(Math.sin(p * Math.PI) * wp.op * env);
        wp.el.style.transform = "translate3d(calc(-50% + " + r3(lerp(wp.x0, wp.x1, e)) +
          "vw),calc(-50% + " + r3(lerp(wp.y0, wp.y1, e)) + "vh)," +
          r3(lerp(wp.z0, wp.z1, e)) + "px) rotate(" + r3(wp.rot * e) +
          "deg) scale(" + r3(lerp(wp.sc0, wp.sc1, e)) + ")";
      }
      /* PUFF — staged burst / expand / dissipate */
      for(i = 0; i < puffParts.length; i++){
        pp = puffParts[i];
        p = easeOut(seg(t, PUFF_T + pp.delay, PUFF_T + pp.delay + pp.dur));
        if(p <= 0 || p >= 1){
          if(pp.el.style.opacity !== "0") pp.el.style.opacity = "0";
          continue;
        }
        var pop = p < 0.12 ? (p / 0.12) * pp.peak
                           : pp.peak * (1 - seg(p, 0.42, 1));
        pp.el.style.opacity = r3(pop);
        pp.el.style.transform = "translate3d(calc(-50% + " + r3(pp.tx * p) + "px),calc(-50% + " +
          r3(pp.ty * p) + "px)," + r3(250 + 130 * p) + "px) rotate(" + r3(pp.rot * p) +
          "deg) scale(" + r3(lerp(0.32, pp.sc, p)) + ")";
      }
      /* white fog flash of the puff, then a long smooth clear */
      setFog(L.flash, track(t, K.flashOp), track(t, K.flashX),
             track(t, K.flashY), 320, track(t, K.flashSc));
      /* page paints again under the white flash, hero settles as fog clears */
      if(t >= 4.85) document.body.classList.add("intro-revealing");
      if(t >= 5.45 && !heroShown){
        heroShown = true;
        document.body.classList.add("intro-done");
      }
      overlay.style.opacity = r3(1 - smooth(seg(t, 5.35, TOTAL)));
    }
    /* prime the t=0 pose under the ambient CSS, so handing over to JS on
       click never shows a single un-posed frame */
    pose(0);

    var watchdog = null;
    function finishIntro(){
      if(entered) return;
      entered = true;
      if(watchdog){ clearTimeout(watchdog); watchdog = null; }
      document.body.classList.remove("entry-locked");
      document.body.classList.remove("intro-revealing");
      document.body.classList.add("intro-done");
      if(overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      tick();
    }

    function runSequence(){
      overlay.classList.add("playing");   /* CSS ambient hands over to JS poses */
      pose(0);                            /* first JS frame, no gap */
      /* Real-time timeline: the sequence always finishes in ~6.1s of wall
         clock, even on a slow phone — poses are sampled at whatever frame
         rate the device can hold, never stretched into a hang. If frames
         run long, decorative layers are dropped mid-flight (quality 1/2)
         so the Theyyam himself keeps moving smoothly. A watchdog reveals
         the page even if rAF stalls entirely. */
      var start = performance.now(), last = start, slow = 0;
      watchdog = setTimeout(finishIntro, (TOTAL + 1.6) * 1000);
      function frame(now){
        if(entered) return;
        var dt = now - last;
        last = now;
        if(dt > 34){
          if(++slow >= 6 && quality < 2){ quality++; applyDegrade(); slow = 0; }
        } else if(dt < 20 && slow > 0) slow--;
        var elapsed = (now - start) / 1000;
        if(elapsed >= TOTAL){ pose(TOTAL); finishIntro(); return; }
        pose(elapsed);
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    /* the one and only way in */
    entryBtn.addEventListener("click", function(){
      if(!ready || playing || entered) return;
      playing = true;
      entryBtn.disabled = true;
      entryBtn.classList.remove("ready");
      userMuted = false;
      audio.volume = 0;
      play(true);                          /* inside the click: sound allowed */
      if(reduced){
        overlay.style.transition = "opacity .35s ease";
        overlay.classList.add("entry-gone");
        setTimeout(finishIntro, 380);
        return;
      }
      runSequence();
    });
    /* taps anywhere else do nothing — before entry they nudge the button,
       during the sequence they are simply ignored (never a skip) */
    overlay.addEventListener("pointerdown", function(ev){
      if(playing || entered){ ev.preventDefault(); return; }
      if(ev.target !== entryBtn && !(ev.target.closest && ev.target.closest("#entryBtn"))){
        entryBtn.classList.remove("nudge");
        void entryBtn.offsetWidth;
        entryBtn.classList.add("nudge");
      }
    });
    overlay.addEventListener("click", function(ev){
      if(playing || entered){ ev.preventDefault(); ev.stopPropagation(); }
    }, true);

    /* enable the button only when the Theyyam image is decoded and ready
       to move without a hitch (with a safety timeout so a slow network
       can never lock anyone out) */
    function markReady(){
      if(ready) return;
      ready = true;
      makeTheyyamSprite();
      entryBtn.disabled = false;
      entryBtn.classList.add("ready");
      try{ entryBtn.focus({preventScroll:true}); }catch(e){ /* nicety only */ }
    }
    var introImg = document.getElementById("theyyamImg");
    if(introImg && introImg.decode){
      introImg.decode().then(markReady).catch(markReady);
      setTimeout(markReady, 3500);
    } else if(introImg && !introImg.complete){
      introImg.addEventListener("load", markReady);
      introImg.addEventListener("error", markReady);
      setTimeout(markReady, 3500);
    } else {
      requestAnimationFrame(markReady);
    }
  
})();
