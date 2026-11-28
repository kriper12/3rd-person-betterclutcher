// ==UserScript==
// @name         Clutcher Third Person
// @namespace    clutcher-third-person
// @version      1.0.0
// @description  Third-person camera with an animated agent body, custom GLB agents and an exact crosshair for the Clutcher browser game.
// @match        https://betterclutcher.duzzlmao.workers.dev/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(async () => {
  if (window.tp2) return console.log("[tp] Already installed. Reload first.");
  const G = () => window.game;
  for (let i = 0; (!G() || !G().renderer || !G().player || !G().camera) && i < 240; i++) await new Promise(r => setTimeout(r, 500));
  if (!G() || !G().renderer) return console.log("[tp] Game object not found.");

  const getAgentClass = () => { const g = G(); return g?.botMgr?.bots?.find(b => b.cs2Agent)?.cs2Agent?.constructor || g?.previewAgent?.constructor || null; };
  let Agent = getAgentClass();
  for (let i = 0; !Agent && i < 120; i++) { await new Promise(r => setTimeout(r, 500)); Agent = getAgentClass(); }
  if (!Agent) return console.log("[tp] Could not find the agent class (no bots and no preview agent). Join a match or open the agent preview, then reload.");
  const proto = Agent.prototype;

  const saved = JSON.parse(localStorage.getItem("tp2_settings") || "{}");
  const tp = window.tp2 = Object.assign({ on:false, dist:3, height:0, conv:25, yOff:0, flip:false, auto:true, allowOnline:false, teamPick:"auto", knifePick:"auto", cScale:1, customRev:0, key:"KeyV" }, saved,
    { a:null, w:null, last:{}, mouse:false, fireAt:0, loading:false, loadedKey:null, rend:null, agentBuf:null, msg:"", T:null, capturing:false, cNow:null, detached:false });
  const save = () => localStorage.setItem("tp2_settings", JSON.stringify({ dist:tp.dist, height:tp.height, conv:tp.conv, yOff:tp.yOff, flip:tp.flip, auto:tp.auto, allowOnline:tp.allowOnline, teamPick:tp.teamPick, knifePick:tp.knifePick, cScale:tp.cScale, customRev:tp.customRev, key:tp.key }));
  const rawOnline = () => { try { const m = window.connectionsmultiplayer; return !!(m && m.isInsideMatch); } catch { return false; } };
  const online = () => rawOnline() && !tp.allowOnline;
  const crouched = () => !!(G().player.crouching || G().player.forceCrouch);
  const keyName = c => String(c).replace(/^Key/, "").replace(/^Digit/, "");

  const idb = () => new Promise((res, rej) => { const r = indexedDB.open("tp2", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbPut = async (k, v) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("f", "readwrite"); t.objectStore("f").put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
  const idbGet = async k => { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction("f").objectStore("f").get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };

  const loadThree = async () => {
    if (tp.T) return tp.T;
    const V = "0.160.0";
    const [core, gl] = await Promise.all([import(`https://esm.sh/three@${V}`), import(`https://esm.sh/three@${V}/examples/jsm/loaders/GLTFLoader.js`)]);
    return tp.T = Object.assign({}, core, { GLTFLoader: gl.GLTFLoader });
  };
  const makeCustom = async buf => {
    const T = await loadThree();
    const gltf = await new T.GLTFLoader().parseAsync(buf.slice(0), "");
    const model = gltf.scene, root = new T.Group();
    root.add(model);
    const size = new T.Vector3(); new T.Box3().setFromObject(model).getSize(size);
    if (size.y > 0) model.scale.multiplyScalar(1.8 / size.y);
    model.updateMatrixWorld(true);
    model.position.y -= new T.Box3().setFromObject(model).min.y;
    model.traverse(o => { if (o.isMesh || o.isSkinnedMesh) o.frustumCulled = false; });
    const mixer = new T.AnimationMixer(model), acts = {};
    gltf.animations.forEach(c => { acts[c.name] = mixer.clipAction(c); });
    const find = re => Object.keys(acts).find(n => re.test(n));
    const names = { idle: find(/idle|stand|breath/i) || Object.keys(acts)[0], walk: find(/walk/i), run: find(/run|sprint|jog/i),
      crouch: find(/crouch|sneak/i), shoot: find(/shoot|fire/i), reload: find(/reload/i), swing: find(/swing|slash|attack|punch|stab/i) };
    console.log("[tp] custom clips:", Object.keys(acts), "mapped:", names);
    let cur = null, oneShot = 0;
    const playN = n => { const a = acts[n]; if (!a || cur === a) return; a.reset().fadeIn(0.2).play(); cur && cur.fadeOut(0.2); cur = a; };
    const once = n => { const a = acts[n]; if (!a) return 0; a.reset().setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; a.fadeIn(0.1).play(); cur && cur !== a && cur.fadeOut(0.1); cur = a; const d = a.getClip().duration; oneShot = performance.now() + d * 1000; return d; };
    return {
      custom: true, root, heldWeapon: null, team: "custom",
      setTransform(x, y, z, yaw) { root.position.set(x, y, z); root.rotation.y = yaw + Math.PI; root.scale.setScalar(tp.cScale); },
      setPitch() {},
      update(dt, s) {
        s = s || {};
        if (performance.now() >= oneShot) {
          const sp = Math.hypot(s.vx || 0, s.vz || 0);
          let n = names.idle;
          if (s.crouch > 0.5 && names.crouch) n = names.crouch;
          else if (sp > 4 && (names.run || names.walk)) n = names.run || names.walk;
          else if (sp > 0.5 && (names.walk || names.run)) n = names.walk || names.run;
          playN(n);
        }
        mixer.update(dt);
      },
      shoot() { return names.shoot ? once(names.shoot) : 0; },
      reload() { return names.reload ? once(names.reload) : 0; },
      knifeAttack() { return names.swing ? once(names.swing) : 0; },
      draw() {}, dead() { return false; },
      dispose() { root.parent && root.parent.remove(root); root.traverse(o => { o.geometry && o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); }
    };
  };

  const KNIVES = ["butterfly","m9","flip","karambit","falchion","gut","kukri","navaja","nomad","push","skeleton","stiletto","huntsman","talon","ursus"];
  const equippedKnife = () => { try { const e = JSON.parse(localStorage.getItem("clutcher_inv_v1") || "{}").equipped || {}; return Object.keys(e).find(k => /^knife_/.test(k)); } catch {} };
  const knifeId = () => tp.knifePick === "auto" ? (equippedKnife() || "knife_m9") : "knife_" + tp.knifePick;

  const learned = {};
  const learn = () => G().botMgr?.bots?.forEach(b => { const c = b.cs2Agent, cls = c && (c._locoClass || c.locoClass); if (cls && b.weapon) learned[b.weapon] = cls; });
  const guess = id => /awp|ssg|scout|g3sg1|scar20/.test(id) ? "sniper"
    : /nova|xm1014|mag7|sawed/.test(id) ? "shotgun"
    : /mp9|mp7|mp5|mac10|ump|p90|bizon/.test(id) ? "smg"
    : /ak|m4|famas|galil|aug|sg5/.test(id) ? "rifle"
    : /m249|negev/.test(id) ? "heavy" : "pistol";
  const equip = async id => {
    const a = tp.a; if (!a || a.custom) return;
    learn();
    try {
      if (id === "knife") {
        for (const k of [knifeId(), "knife_m9"]) {
          a._weaponReq = null;
          await proto.setWeapon.call(a, k, "knife");
          if (a.heldWeapon) break;
        }
        try { a.loco && a.loco.setCarry("knife"); a._carryId = "knife"; } catch {}
        a.draw && a.draw("knife");
        return;
      }
      const cls = learned[id] || guess(id);
      await proto.setWeapon.call(a, id, cls);
      let d = 0;
      for (const args of [[id], [id, cls], [undefined, cls], []]) { try { d = a.draw(...args); } catch {} if (d) break; }
      if (!d) console.log("[tp] draw returned 0 for", id, "class", cls);
    } catch (e) { console.log("[tp] equip failed", id, e); }
  };

  const wantedTeam = () => tp.teamPick === "auto" ? G().player.team : (isNaN(tp.teamPick) ? tp.teamPick : Number(tp.teamPick));
  const curKey = () => tp.teamPick === "custom" ? "custom:" + tp.customRev : String(wantedTeam());
  const buildAgent = async () => {
    if (tp.loading) return;
    tp.loading = true;
    const g = G(), old = tp.a;
    let n = null, key = curKey();
    if (tp.teamPick === "custom") {
      try {
        if (!tp.agentBuf) tp.agentBuf = await idbGet("agent");
        if (!tp.agentBuf) throw new Error("no custom agent uploaded yet");
        n = await makeCustom(tp.agentBuf);
        tp.msg = "custom agent loaded";
      } catch (e) {
        console.log("[tp] custom agent failed:", e);
        tp.msg = "custom failed: " + (e.message || e) + " (using default)";
        tp.teamPick = "auto"; save(); key = curKey();
      }
    }
    if (!n) {
      try { n = new Agent(g.renderer); await n.load(wantedTeam()); console.log("[tp] agent ready, team:", wantedTeam()); }
      catch (e) { console.log("[tp] agent load failed", e); n = null; }
    }
    if (n) {
      n.root.visible = false; g.scene.add(n.root);
      if (old) { try { old.root.parent?.remove(old.root); old.dispose && old.dispose(); } catch {} }
      tp.a = n; tp.rend = g.renderer; tp.w = null;
    }
    tp.loadedKey = key;
    tp.loading = false;
  };
  await buildAgent();
  if (!tp.a) return;

  const attack = stab => {
    const now = performance.now(), a = tp.a, g = G();
    if (!a || now - tp.fireAt < 70) return;
    tp.fireAt = now;
    try { g.weapons.current === "knife" ? a.knifeAttack(stab ? "stab" : "swing") : a.shoot(undefined, { crouched: crouched() }); }
    catch (e) { console.log("[tp] attack failed", e); }
  };
  addEventListener("mousedown", e => {
    if (!tp.on || e.target.closest?.("#tp-panel, #tp-float, #pp-root")) return;
    if (e.button === 0) { tp.mouse = true; if (!G().weapons.reloading) attack(false); }
    if (e.button === 2 && G().weapons.current === "knife") attack(true);
  });
  addEventListener("mouseup", e => { if (e.button === 0) tp.mouse = false; });

  let t0 = performance.now();
  const sync = () => {
    const g = G(), a = tp.a, P = g.player, W = g.weapons, V = g.viewmodel, now = performance.now();
    const dt = Math.min(0.1, (now - t0) / 1000); t0 = now;
    if (W.current !== tp.w) { tp.w = W.current; equip(W.current); }
    if (W.reloading && !tp.last.rl) { try { a.reload(); } catch {} }
    tp.last.rl = !!W.reloading;
    const sig = W.lastShotT + "|" + V.lastKickT;
    if (tp.last.sig !== undefined && sig !== tp.last.sig && W.current !== "knife") attack(false);
    tp.last.sig = sig;
    if (tp.mouse && W.current !== "knife" && !W.reloading && W.nextFire !== tp.last.nf) attack(false);
    tp.last.nf = W.nextFire;
    a.setTransform(P.x, P.y + tp.yOff, P.z, P.yaw + (tp.flip ? Math.PI : 0));
    try { a.setPitch(P.pitch); } catch {}
    try { a.update(dt, { vx:P.vx, vz:P.vz, crouch:crouched() ? 1 : 0, airborne:!P.onGround, pitch:P.pitch, flashed:0 }); }
    catch (e) { if (!tp.err) { tp.err = 1; console.log("[tp] update failed", e); } }
  };

  const hitDist = (g, p, d) => {
    try {
      const h = g.physics.raycast(p.x, p.y, p.z, d.x, d.y, d.z, 120, 3);
      if (h && isFinite(h.x) && isFinite(h.y) && isFinite(h.z)) { const r = Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z); if (r > 0.3) return Math.min(120, r); }
      if (h && isFinite(h.t) && h.t > 0.3) return Math.min(120, h.t);
    } catch {}
    return null;
  };

  const dir = G().camera.position.clone();
  let hooked = null;
  const hook = () => {
    const g = G(), rr = g && g.renderer;
    if (!rr || rr === hooked) return;
    hooked = rr;
    const o = rr.render.bind(rr);
    rr.render = function (scene, camera, ...rest) {
      const g = G(), a = tp.a;
      if (!tp.on || online() || !a || tp.loading) { if (a) a.root.visible = false; tp.cNow = null; return o(scene, camera, ...rest); }
      if (scene === g.viewmodel?.scene) return;
      if (camera !== g.camera) return o(scene, camera, ...rest);
      if (a.root.parent !== g.scene) { g.scene.add(a.root); tp.w = null; }
      const p = camera.position.clone(), q = camera.quaternion.clone();
      a.root.visible = g.player.alive;
      sync();
      camera.updateMatrixWorld(true);
      camera.getWorldDirection(dir);
      let D = tp.conv;
      if (tp.auto) D = hitDist(g, p, dir) ?? 100;
      tp.cNow = tp.cNow == null ? D : tp.cNow + (D - tp.cNow) * 0.35;
      const aim = p.clone().addScaledVector(dir, tp.cNow);
      camera.translateZ(tp.dist);
      camera.position.y += tp.height;
      camera.updateMatrixWorld(true);
      if (tp.height !== 0) { camera.lookAt(aim); camera.updateMatrixWorld(true); }
      try { return o(scene, camera, ...rest); }
      finally { camera.position.copy(p); camera.quaternion.copy(q); camera.updateMatrixWorld(true); a.root.visible = false; }
    };
  };
  hook();
  setInterval(() => {
    const g = G(); if (!g) return;
    hook();
    if (!tp.loading && (tp.rend !== g.renderer || tp.loadedKey !== curKey())) buildAgent();
  }, 500);

  // ---------- panel docked to the existing menu (#pp-root)
  const css = document.createElement("style");
  css.textContent = `
  #tp-panel{font-size:13px}
  #tp-panel .row{margin:10px 0}
  #tp-panel h4{margin:0 0 6px;font-size:14px;color:var(--ppacc,#8b5cf6)}
  #tp-panel label{display:flex;justify-content:space-between;margin-bottom:4px;opacity:.75;font-size:12px}
  #tp-panel label b{opacity:1;font-weight:600}
  #tp-panel input[type=range]{width:100%;accent-color:var(--ppacc,#8b5cf6)}
  #tp-panel select,#tp-panel button.tpb{width:100%;padding:7px;border-radius:8px;border:1px solid #ffffff25;background:#00000055;color:inherit;font:inherit;font-size:12px;cursor:pointer}
  #tp-panel button.tpb:hover{border-color:var(--ppacc,#8b5cf6)}
  #tp-panel select option{background:#1d212c;color:#fff}
  #tp-panel .chk{display:flex;align-items:center;gap:8px}
  #tp-panel .note{font-size:11px;opacity:.6;line-height:1.4;margin-top:8px}
  #tp-float{position:fixed;width:270px;z-index:100001;padding:14px;box-sizing:border-box;overflow:auto;display:none}`;
  document.head.appendChild(css);

  const panel = document.createElement("div"); panel.id = "tp-panel";
  panel.innerHTML = `<h4>Third person</h4>
    <div class="row chk"><input type="checkbox" id="tp-on"><span>Enabled</span><span id="tp-st" style="margin-left:auto;font-size:11px;opacity:.6"></span></div>
    <div class="row chk"><input type="checkbox" id="tp-online"><span>Allow online (HvH servers only)</span></div>
    <div class="row"><label>Toggle key</label><button class="tpb" id="tp-key"></button></div>
    <div class="row chk"><input type="checkbox" id="tp-auto"><span>Exact crosshair (aim at hit point)</span></div>
    <div id="tp-sliders"></div>
    <div class="row"><label>Agent model</label><select id="tp-team"></select></div>
    <div class="row"><button class="tpb" id="tp-up">Upload custom agent (.glb)</button><input type="file" id="tp-file" accept=".glb" style="display:none"></div>
    <div class="row"><label>Knife model</label><select id="tp-knife"></select></div>
    <div class="row chk"><input type="checkbox" id="tp-flip"><span>Flip body direction</span></div>
    <div class="row"><button class="tpb" id="tp-reset">Reset to defaults</button></div>
    <div class="note" id="tp-msg"></div>
    <div class="note">Left click: shoot or swing. Right click: stab. [ ] change distance. This panel shows beside your menu; \\ shows it on its own. "Allow online" is for servers where cheats are permitted; leave it off elsewhere. Custom agents hold no weapon.</div>`;
  ["keydown", "keyup", "keypress"].forEach(ev => panel.addEventListener(ev, e => e.stopPropagation()));
  const $ = id => panel.querySelector("#" + id);

  const defs = [["dist","Distance",1,10,0.1],["height","Height",-0.5,1.5,0.05],["conv","Fallback aim distance",5,60,1],["yOff","Body height fix",-1.5,1.5,0.05],["cScale","Custom agent scale",0.5,2,0.05]];
  defs.forEach(([k, label, mn, mx, st]) => {
    const row = document.createElement("div"); row.className = "row";
    row.innerHTML = `<label>${label}<b id="tp-v-${k}"></b></label><input type="range" id="tp-s-${k}" min="${mn}" max="${mx}" step="${st}">`;
    $("tp-sliders").appendChild(row);
    const s = row.querySelector("input"), v = row.querySelector("b");
    s.value = tp[k]; v.textContent = (+tp[k]).toFixed(2);
    s.oninput = () => { tp[k] = +s.value; v.textContent = (+s.value).toFixed(2); save(); };
  });
  const refreshUI = () => {
    defs.forEach(([k]) => { const s = $("tp-s-" + k); if (document.activeElement !== s) s.value = tp[k]; $("tp-v-" + k).textContent = (+tp[k]).toFixed(2); });
    $("tp-on").checked = tp.on; $("tp-flip").checked = tp.flip; $("tp-auto").checked = tp.auto; $("tp-online").checked = tp.allowOnline;
    $("tp-st").textContent = rawOnline() ? (tp.allowOnline ? "online: allowed" : "blocked online") : (tp.loading ? "loading…" : "ready");
    $("tp-msg").textContent = tp.msg;
    $("tp-key").textContent = tp.capturing ? "press a key… (Esc cancels)" : keyName(tp.key);
  };
  const fillTeams = () => {
    const g = G(), vals = new Set(["T", "CT"]);
    if (g.player.team !== undefined) vals.add(String(g.player.team));
    g.botMgr?.bots?.forEach(b => b.cs2Agent?.team !== undefined && b.cs2Agent.team !== "custom" && vals.add(String(b.cs2Agent.team)));
    const sel = $("tp-team");
    sel.innerHTML = `<option value="auto">Auto (my team: ${g.player.team})</option>` + [...vals].map(v => `<option value="${v}">${v}</option>`).join("") + `<option value="custom">Custom (uploaded)</option>`;
    sel.value = tp.teamPick;
    const ks = $("tp-knife");
    ks.innerHTML = `<option value="auto">Auto (equipped: ${equippedKnife() || "none"})</option>` + KNIVES.map(k => `<option value="${k}">${k}</option>`).join("");
    ks.value = tp.knifePick;
  };
  $("tp-team").onchange = e => { tp.teamPick = e.target.value; save(); buildAgent(); };
  $("tp-knife").onchange = e => { tp.knifePick = e.target.value; save(); if (tp.a && !tp.a.custom) tp.a._weaponReq = null; tp.w = null; };
  $("tp-on").onchange = e => { if (online()) { e.target.checked = false; return; } tp.on = e.target.checked; };
  $("tp-online").onchange = e => { tp.allowOnline = e.target.checked; save(); };
  $("tp-flip").onchange = e => { tp.flip = e.target.checked; save(); };
  $("tp-auto").onchange = e => { tp.auto = e.target.checked; save(); };
  $("tp-key").onclick = () => { tp.capturing = true; refreshUI(); };
  $("tp-up").onclick = () => $("tp-file").click();
  $("tp-file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      tp.msg = "loading " + f.name + "…"; refreshUI();
      const buf = await f.arrayBuffer();
      await idbPut("agent", buf);
      tp.agentBuf = buf; tp.customRev++; tp.teamPick = "custom"; save(); fillTeams();
      await buildAgent();
    } catch (err) { tp.msg = "upload failed: " + (err.message || err); }
    e.target.value = "";
    refreshUI();
  };
  $("tp-reset").onclick = () => { Object.assign(tp, { dist:3, height:0, conv:25, yOff:0, flip:false, auto:true, allowOnline:false, teamPick:"auto", knifePick:"auto", cScale:1, key:"KeyV" }); save(); fillTeams(); refreshUI(); buildAgent(); };

  const box = document.createElement("div"); box.id = "tp-float"; box.appendChild(panel);
  document.body.appendChild(box);

  // The host menu is #pp-root. It counts as open if it has the "open" class, or if it is actually visible on screen.
  const menuState = () => {
    const root = document.querySelector("#pp-root");
    if (!root) return { root: null, open: false };
    const cs = getComputedStyle(root), r = root.getBoundingClientRect();
    const onScreen = r.width > 100 && r.height > 100 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
    const hasOpen = root.classList.contains("open");
    const visible = cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) > 0.5 && cs.pointerEvents !== "none" && !root.classList.contains("closing");
    return { root, cs, r, hasOpen, visible, onScreen, open: onScreen && (hasOpen || visible) };
  };
  tp.debugDock = () => {
    const s = menuState();
    console.log("[tp] dock debug:", s.root ? { class: s.root.className, hasOpen: s.hasOpen, visible: s.visible, onScreen: s.onScreen, zoom: s.cs.zoom, opacity: s.cs.opacity, display: s.cs.display, pointerEvents: s.cs.pointerEvents, rect: s.r && [s.r.left, s.r.top, s.r.width, s.r.height].map(Math.round) } : "no #pp-root");
    console.log("[tp] panel:", { display: box.style.display, left: box.style.left, top: box.style.top, zoom: box.style.zoom, detached: tp.detached });
  };

  let wasShown = false, logged = false;
  const dock = () => {
    try {
      const s = menuState();
      if (!s.open && !tp.detached) { box.style.display = "none"; wasShown = false; requestAnimationFrame(dock); return; }
      if (!wasShown) { fillTeams(); refreshUI(); wasShown = true; }
      box.style.display = "block";
      if (s.open && !tp.detached) {
        const cs = s.cs, z = parseFloat(cs.zoom) || 1, r = s.r, w = 270 * z;
        if (!logged) { logged = true; console.log("[tp] menu detected, docking panel. zoom:", z, "rect:", [r.left, r.top, r.width, r.height].map(Math.round)); }
        ["--ppacc", "--ppaccD", "--ppbg1", "--ppbg2"].forEach(v => box.style.setProperty(v, cs.getPropertyValue(v)));
        box.style.zoom = z;
        box.style.backgroundColor = cs.backgroundColor; box.style.backgroundImage = cs.backgroundImage;
        box.style.border = cs.border; box.style.borderRadius = cs.borderRadius; box.style.boxShadow = cs.boxShadow;
        box.style.color = cs.color; box.style.fontFamily = cs.fontFamily;
        let left = r.right + 8; if (left + w > innerWidth) left = r.left - 8 - w;
        left = Math.min(Math.max(0, left), Math.max(0, innerWidth - w));
        const top = Math.min(Math.max(0, r.top), Math.max(0, innerHeight - 200));
        box.style.left = left / z + "px"; box.style.top = top / z + "px"; box.style.bottom = "auto";
        box.style.maxHeight = Math.max(200, Math.min(r.height, innerHeight - top - 8)) / z + "px";
      } else {
        box.style.zoom = 1; box.style.left = "12px"; box.style.top = "auto"; box.style.bottom = "12px"; box.style.maxHeight = "80vh";
        box.style.background = "#12141af2"; box.style.border = "1px solid #ffffff22"; box.style.borderRadius = "14px"; box.style.color = "#e8eaf0"; box.style.fontFamily = "system-ui";
        box.style.boxShadow = "0 12px 40px #0009";
      }
    } catch (e) { if (!tp.dockErr) { tp.dockErr = 1; console.log("[tp] dock error", e); } }
    requestAnimationFrame(dock);
  };
  requestAnimationFrame(dock);
  setInterval(() => { if (box.style.display === "block") refreshUI(); }, 400);

  addEventListener("keydown", e => {
    if (tp.capturing) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== "Escape") { tp.key = e.code; save(); }
      tp.capturing = false; refreshUI(); return;
    }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || "")) return;
    if (e.code === tp.key) { if (online()) return console.log("[tp] blocked online; tick 'Allow online' for HvH servers"); tp.on = !tp.on; }
    if (e.code === "Backslash") { tp.detached = !tp.detached; if (tp.detached) { try { document.exitPointerLock(); } catch {} } }
    if (e.code === "BracketRight") { tp.dist = Math.min(10, tp.dist + 0.5); save(); }
    if (e.code === "BracketLeft") { tp.dist = Math.max(1, tp.dist - 0.5); save(); }
  }, true);
  console.log("[tp] ready. Toggle key:", keyName(tp.key), "| open your menu (P); panel docks beside it. \\ shows it on its own. tp2.debugDock() prints dock info.");
})();
