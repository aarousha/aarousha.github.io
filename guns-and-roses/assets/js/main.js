(function(){
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* marquee */
  var acts = ["FASHION SHOW","DANCE COMPETITION","THEYYAM & KALARI","LIVE MUSIC","LED WATER DRUMS","DJ FRIZBEE","30 DEC 2026","CHITTOOR"];
  var seq = acts.map(function(a){return "<span>"+a+"</span><i>✦</i>";}).join("");
  document.getElementById("marqueeTrack").innerHTML = seq + seq;

  /* countdown */
  var target = new Date("2026-12-30T17:00:00+05:30").getTime();
  function pad(n){return (n<10?"0":"")+n;}
  function tick(){
    if(document.body.classList.contains("entry-locked")) return;
    var diff = target - Date.now();
    if(diff < 0) diff = 0;
    var d = Math.floor(diff/86400000),
        h = Math.floor(diff%86400000/3600000),
        m = Math.floor(diff%3600000/60000),
        s = Math.floor(diff%60000/1000);
    document.getElementById("cd-d").textContent = d;
    document.getElementById("cd-h").textContent = pad(h);
    document.getElementById("cd-m").textContent = pad(m);
    var secEl = document.getElementById("cd-s");
    if(secEl.textContent !== pad(s)){ secEl.textContent = pad(s);
      secEl.classList.remove("tick"); void secEl.offsetWidth; secEl.classList.add("tick"); }
  }
  tick(); setInterval(tick,1000);

  /* scroll reveal — with a fallback so content is never stuck hidden */
  var revealEls = document.querySelectorAll(".reveal");
  function revealAll(){ revealEls.forEach(function(el){ el.classList.add("in"); }); }
  var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target);} });
  },{threshold:.05, rootMargin:"0px 0px 18% 0px"}) : null;
  revealEls.forEach(function(el){
    if(io && !reduced) io.observe(el); else el.classList.add("in");
  });
  var userScrolled = false;
  window.addEventListener("scroll",function(){ userScrolled = true; },{passive:true,once:true});
  setTimeout(function(){ if(!userScrolled) revealAll(); },2600);
  setTimeout(revealAll,12000);


  document.querySelectorAll(".act.reveal").forEach(function(el,i){
    el.style.transitionDelay = (i%2)*0.12 + "s";
  });
  if("IntersectionObserver" in window){
    var actIO = new IntersectionObserver(function(es){
      es.forEach(function(e){ e.target.classList.toggle("in-view", e.isIntersecting); });
    },{threshold:.08});
    document.querySelectorAll(".act").forEach(function(el){ actIO.observe(el); });
  } else {
    document.querySelectorAll(".act").forEach(function(el){ el.classList.add("in-view"); });
  }
  if(!reduced && !document.documentElement.classList.contains("lite-intro")){
    document.querySelectorAll(".act:not(.act-static), .ticket").forEach(function(card){
      var raf = null;
      function move(ev){
        var r = card.getBoundingClientRect();
        var px = ((ev.clientX - r.left)/r.width - .5), py = ((ev.clientY - r.top)/r.height - .5);
        if(raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function(){
          card.style.transform = "perspective(950px) rotateY(" + (px*5).toFixed(2) + "deg) rotateX(" + (-py*5).toFixed(2) + "deg) translateY(-3px)";
        });
      }
      function reset(){ if(raf) cancelAnimationFrame(raf); card.style.transform = ""; }
      card.addEventListener("pointermove", move, {passive:true});
      card.addEventListener("pointerleave", reset, {passive:true});
      card.addEventListener("pointerup", reset, {passive:true});
      card.addEventListener("pointercancel", reset, {passive:true});
    });
  }

  /* booking — Booking ID is fixed from the mobile number:
     same 10-digit mobile always gives the same GR-XXXXXX,
     on every visit and every device. No randomness. */
  var qty = 2;
  function normalizeMobile(v){
    var d = String(v || "").replace(/\D/g,"");
    if(d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
    else if(d.length === 11 && d.charAt(0) === "0") d = d.slice(1);
    return d;
  }
  function bookingIdFor(mob){
    var s = "guns-roses-2026:" + mob, h = 2166136261, i;
    for(i = 0; i < s.length; i++){
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16; h = Math.imul(h, 2246822507);
    h ^= h >>> 13; h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    var code = ((h >>> 0) % 2176782336).toString(36).toUpperCase();
    while(code.length < 6) code = "0" + code;
    return "GR-" + code;
  }
  var mobInput = document.getElementById("fMobile");
  function currentBid(){
    var mob = normalizeMobile(mobInput.value);
    return /^[6-9]\d{9}$/.test(mob) ? bookingIdFor(mob) : null;
  }
  function updateBid(){
    document.getElementById("bidVal").textContent = currentBid() || "GR-••••••";
  }
  mobInput.addEventListener("input", updateBid);
  updateBid();
  var typeSel = document.getElementById("fType");
  function price(){ return parseInt(typeSel.options[typeSel.selectedIndex].getAttribute("data-price"),10); }
  function render(){
    document.getElementById("qVal").textContent = qty;
    document.getElementById("totalVal").textContent = "₹" + (price()*qty).toLocaleString("en-IN");
  }
  document.getElementById("qMinus").addEventListener("click",function(){ if(qty>1){qty--;render();} });
  document.getElementById("qPlus").addEventListener("click",function(){ if(qty<10){qty++;render();} });
  typeSel.addEventListener("change",render);
  render();

  document.getElementById("bookForm").addEventListener("submit",function(ev){
    ev.preventDefault();
    var name = document.getElementById("fName"),
        mob = document.getElementById("fMobile"),
        ok = true;
    var nameVal = name.value.trim();
    var mobVal = normalizeMobile(mob.value);
    if(!nameVal){ name.classList.add("err"); document.getElementById("eName").classList.add("show"); ok=false; }
    else { name.classList.remove("err"); document.getElementById("eName").classList.remove("show"); }
    if(!/^[6-9]\d{9}$/.test(mobVal)){ mob.classList.add("err"); document.getElementById("eMobile").classList.add("show"); ok=false; }
    else { mob.classList.remove("err"); document.getElementById("eMobile").classList.remove("show"); }
    if(!ok) return;
    var bid = bookingIdFor(mobVal);
    document.getElementById("bidVal").textContent = bid;
    var total = price()*qty;
    var msg = [
      "Hello! I want to book tickets for The Guns & Roses — Year End Celebration.",
      "",
      "Name: " + nameVal,
      "Mobile: " + mobVal,
      "Ticket: " + typeSel.value + " (₹" + price() + ")",
      "Quantity: " + qty,
      "Total: ₹" + total.toLocaleString("en-IN"),
      "Booking ID: " + bid,
      "",
      "Event: Wed 30 Dec 2026, 5:00 PM – Midnight",
      "Venue: HYPE Cafe & Bistro, Murakambattu, Chittoor",
      "",
      "Please confirm my booking. Thank you!"
    ].join("\n");
    window.open("https://wa.me/917892674861?text=" + encodeURIComponent(msg), "_blank");
  });

  window.__gr = { reduced: reduced, tick: tick };
})();

(function(){
  "use strict";
/* falling rose petals */
  var reduced = window.__gr && window.__gr.reduced;
  if(reduced) return;
  var cv = document.getElementById("petals"), ctx = cv.getContext("2d");
  var W,H,petals=[];
  function resize(){
    W = cv.width = window.innerWidth; H = cv.height = window.innerHeight;
    var n = W <= 768 ? 16 : Math.min(52, Math.max(22, Math.floor(W/30)));
    petals = [];
    for(var i=0;i<n;i++) petals.push(spawn(true));
  }
  function spawn(anywhere){
    return {
      x: Math.random()*W,
      y: anywhere ? Math.random()*H : -30,
      s: 6 + Math.random()*10,
      vy: .55 + Math.random()*1.05,
      sway: Math.random()*Math.PI*2,
      swaySp: .008 + Math.random()*.016,
      rot: Math.random()*Math.PI*2,
      vr: (Math.random()-.5)*.03,
      color: Math.random() < 0.28 ? "rgba(232,182,76,.85)"
             : "hsla(" + (338 + Math.random()*16) + ",85%,48%,.85)",
      a: .45 + Math.random()*.45
    };
  }
  function draw(){
    if(document.body.classList.contains("entry-locked")){ setTimeout(draw, 300); return; }
    ctx.clearRect(0,0,W,H);
    petals.forEach(function(p,i){
      p.sway += p.swaySp; p.rot += p.vr;
      p.y += p.vy; p.x += Math.sin(p.sway)*1.1;
      if(p.y > H+30) petals[i] = spawn(false);
      ctx.save();
      ctx.translate(p.x,p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0,-p.s);
      ctx.bezierCurveTo(p.s*.85,-p.s*.55,p.s*.7,p.s*.6,0,p.s);
      ctx.bezierCurveTo(-p.s*.7,p.s*.6,-p.s*.85,-p.s*.55,0,-p.s);
      ctx.fill();
      ctx.restore();
    });
    requestAnimationFrame(draw);
  }
  resize(); draw();
  var rz; window.addEventListener("resize",function(){ clearTimeout(rz); rz=setTimeout(resize,200); });
})();
