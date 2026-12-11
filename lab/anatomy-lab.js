/* Anatomy Lab — mesh-driven viewer. Renders ONLY real GLB meshes listed in assets/models/manifest.json.
   No procedural organs: a missing file is shown as "unavailable". Needs THREE r128 + GLTFLoader + OrbitControls. */
(function () {
  const CDN = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/";
  const SYSTEMS = [["full","Full body","الجسم كاملاً"],["skeletal","Skeletal","الهيكل العظمي"],["muscular","Muscular","العضلي"],["respiratory","Respiratory","التنفسي"],["cardiovascular","Cardiovascular","القلبي الوعائي"],["nervous","Nervous","العصبي"],["digestive","Digestive","الهضمي"],["urinary","Urinary","البولي"],["reproductive","Reproductive","التناسلي"],["endocrine","Endocrine","الصماوي"],["lymphatic","Lymphatic","اللمفاوي"],["integumentary","Integumentary","الجلدي"]];
  const LAYERS = [["skin","Skin","الجلد"],["muscles","Muscles","العضلات"],["skeleton","Skeleton","الهيكل"],["organs","Organs","الأعضاء"],["vessels","Blood vessels","الأوعية"],["nerves","Nervous","الأعصاب"],["respiratory","Respiratory","التنفسية"]];
  const DISSECT = ["skin","muscles","skeleton","respiratory","organs","vessels"]; // removal order outer→inner
  const loadScript = s => new Promise((ok, no) => { const e = document.createElement("script"); e.src = s; e.onload = ok; e.onerror = () => no(new Error("script " + s)); document.head.appendChild(e); });
  const L = { sel: null };

  const Lab = window.AnatomyLab = {
    async mount(root, opts) {
      this.o = opts; this.root = root; this.items = {}; this.layerOp = {}; LAYERS.forEach(l => this.layerOp[l[0]] = 1);
      this.sys = opts.system || "full"; this.explode = 0; this.clip = { axis: null, v: 0 };
      root.innerHTML = this.ui();
      const $ = s => root.querySelector(s); this.$ = $;
      try {
        if (!window.THREE) throw new Error("THREE missing");
        if (!THREE.GLTFLoader) await loadScript(CDN + "loaders/GLTFLoader.js");
        if (!THREE.OrbitControls) await loadScript(CDN + "controls/OrbitControls.js");
        this.initGL();
      } catch (e) { $("#al-status").textContent = "3D engine failed to load (internet needed for Three.js CDN, or vendor it locally): " + e.message; return; }
      this.bind(); await this.loadManifest(); this.setSystem(this.sys);
    },
    ui() {
      const sy = SYSTEMS.map(s => `<button class="al-sys" data-s="${s[0]}">${s[1]}<small>${s[2]}</small></button>`).join("");
      const ly = LAYERS.map(l => `<div class="al-layer"><label><input type="checkbox" data-l="${l[0]}" checked> ${l[1]} <small>${l[2]}</small></label><input type="range" min="0" max="1" step=".05" value="1" data-o="${l[0]}"></div>`).join("");
      return `<div class="al"><aside class="al-left"><input id="al-q" placeholder="Search structure · ابحث"><div id="al-res"></div><h4>Systems · الأجهزة</h4>${sy}<h4>Layers · الطبقات</h4>${ly}</aside>
      <section class="al-view"><div id="al-canvas"></div><div id="al-status"></div><div id="al-bar"></div>
        <div class="al-tools">
          <button data-a="rot">⟳ Auto</button><button data-a="front">Front</button><button data-a="back">Back</button><button data-a="left">Left</button><button data-a="right">Right</button><button data-a="reset">Reset</button><button data-a="labels">Labels</button><button data-a="guide">▶ Guided</button>
          <label>Explode <input type="range" id="al-ex" min="0" max="1" step=".02" value="0"></label>
          <label>Dissect <input type="range" id="al-di" min="0" max="${DISSECT.length}" step=".02" value="0"></label>
          <label>Section <select id="al-ax"><option value="">off</option><option value="x">Sagittal</option><option value="y">Transverse</option><option value="z">Coronal</option></select><input type="range" id="al-cv" min="-1" max="1" step=".01" value="0"></label>
        </div></section>
      <aside class="al-right" id="al-info"><p>Select a structure · اضغط على أي تركيب</p></aside></div>`;
    },
    initGL() {
      const c = this.$("#al-canvas"), w = c.clientWidth || 800, h = c.clientHeight || 560;
      const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(w, h); r.localClippingEnabled = true; r.outputEncoding = THREE.sRGBEncoding;
      c.appendChild(r.domElement);
      const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x070b14);
      const cam = this.cam = new THREE.PerspectiveCamera(40, w / h, 0.01, 100); cam.position.set(0, 0.2, 3.2);
      s.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9));
      const k = new THREE.DirectionalLight(0xffffff, 1.1); k.position.set(2, 3, 4); s.add(k);
      const f = new THREE.DirectionalLight(0x38bdf8, 0.5); f.position.set(-3, 1, -3); s.add(f);
      const oc = this.oc = new THREE.OrbitControls(cam, r.domElement); oc.enableDamping = true; oc.dampingFactor = 0.08;
      this.group = new THREE.Group(); s.add(this.group);
      this.ray = new THREE.Raycaster(); this.tw = [];
      r.domElement.addEventListener("pointerup", e => { if (this.moved) return; const b = r.domElement.getBoundingClientRect(); this.pick((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); });
      r.domElement.addEventListener("pointerdown", () => this.moved = false); oc.addEventListener("change", () => this.moved = true);
      new ResizeObserver(() => { const w = c.clientWidth, h = c.clientHeight; if (w && h) { r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); } }).observe(c);
      const loop = () => { if (!this.root.isConnected) return this.dispose(); this.raf = requestAnimationFrame(loop); const t = performance.now(); this.tw = this.tw.filter(a => a(t)); oc.update(); r.render(s, cam); this.updLabels(); };
      loop();
    },
    async loadManifest() {
      try { const m = await (await fetch("assets/models/manifest.json")).json(); this.man = m.parts; this.sources = m.sources; }
      catch (e) { this.man = []; this.$("#al-status").textContent = "manifest.json not found — serve the project over http(s), not file://."; }
    },
    partsOf(sys) { return this.man.filter(p => sys === "full" || p.system === sys); },
    async setSystem(sys) {
      this.sys = sys; this.$.call; this.root.querySelectorAll(".al-sys").forEach(b => b.classList.toggle("on", b.dataset.s === sys));
      const list = this.partsOf(sys), st = this.$("#al-status"), bar = this.$("#al-bar"); let ok = 0, miss = [];
      for (let i = 0; i < list.length; i++) {
        const p = list[i]; bar.style.width = (i / Math.max(1, list.length) * 100) + "%"; st.textContent = `Loading ${p.id} (${i + 1}/${list.length})…`;
        if (this.items[p.id]) { this.items[p.id].obj.visible = true; ok++; continue; }
        try { await this.loadGLB(p, "assets/models/" + p.file); ok++; } catch (e) { miss.push(p.id); }
      }
      Object.values(this.items).forEach(it => { it.obj.visible = sys === "full" || it.p.system === sys; });
      bar.style.width = "0";
      st.innerHTML = miss.length || !list.length ? `<b>Models unavailable:</b> ${miss.join(", ") || "no structures defined for this system"}.<br>No substitute shape is drawn. Add real GLB files (see README) or drop .glb files here, named by structure id.` : `${ok} structure(s) loaded`;
      this.frame(); this.applyAll(); this.$("#al-res").innerHTML = "";
    },
    loadGLB(p, url, buf) {
      return new Promise((ok, no) => {
        const done = g => { const o = g.scene; o.userData.pid = p.id; o.traverse(m => { if (m.isMesh) { m.userData.pid = p.id; m.material = m.material.clone(); m.material.transparent = true; m.userData.base = m.material.color.clone(); } });
          this.group.add(o); this.items[p.id] = { p, obj: o }; this.recenter(); ok(); };
        const ld = new THREE.GLTFLoader();
        if (buf) ld.parse(buf, "", done, no); else ld.load(url, done, undefined, no);
      });
    },
    recenter() { const b = new THREE.Box3().setFromObject(this.group); if (b.isEmpty()) return; this.size = b.getSize(new THREE.Vector3()); this.ctr = b.getCenter(new THREE.Vector3()); },
    frame() { if (!this.size) return; const d = Math.max(this.size.x, this.size.y, this.size.z) * 1.9; this.oc.target.copy(this.ctr); this.cam.position.set(this.ctr.x, this.ctr.y, this.ctr.z + d); this.cam.near = d / 100; this.cam.far = d * 20; this.cam.updateProjectionMatrix(); },
    layerOf(it) { return it.p.layer; },
    applyAll() {
      const planes = [];
      if (this.clip.axis && this.ctr) { const n = new THREE.Vector3(); n[this.clip.axis] = -1; const ext = this.size[this.clip.axis] / 2; planes.push(new THREE.Plane(n, this.ctr[this.clip.axis] + this.clip.v * ext)); }
      Object.values(this.items).forEach(it => {
        const l = this.layerOf(it), on = this.layerOn(l), op = on ? this.layerOp[l] * (this.dis[l] ?? 1) : 0;
        it.obj.traverse(m => { if (m.isMesh) { m.material.opacity = op; m.visible = op > 0.02; m.material.depthWrite = op > 0.9; m.material.clippingPlanes = planes; m.material.side = planes.length ? THREE.DoubleSide : THREE.FrontSide; } });
        const dir = it.obj.position.clone().set(0, 0, 0); const bc = new THREE.Box3().setFromObject(it.obj).getCenter(new THREE.Vector3());
        if (!it.home) it.home = it.obj.position.clone(), it.c = bc.sub(this.ctr);
        it.obj.position.copy(it.home).add(it.c.clone().multiplyScalar(this.explode * 1.2));
      });
    },
    dis: {}, layerOn(l) { const c = this.root.querySelector(`[data-l="${l}"]`); return !c || c.checked; },
    tween(fn, ms = 600) { const t0 = performance.now(); this.tw.push(t => { const k = Math.min(1, (t - t0) / ms); fn(k * k * (3 - 2 * k)); return k < 1; }); },
    pick(x, y) {
      this.ray.setFromCamera({ x, y }, this.cam); const objs = []; Object.values(this.items).forEach(i => i.obj.visible && i.obj.traverse(m => m.isMesh && m.visible && objs.push(m)));
      const h = this.ray.intersectObjects(objs, false)[0]; if (h) this.select(h.object.userData.pid); 
    },
    select(id) {
      L.sel = id; Object.values(this.items).forEach(it => it.obj.traverse(m => { if (m.isMesh) { m.material.emissive && m.material.emissive.setHex(it.p.id === id ? 0x0e7490 : 0); } }));
      this.o.onSelect && this.o.onSelect(id); this.$("#al-info").innerHTML = this.o.info(id, !!this.items[id]);
      const b = this.$("#al-info"); b.querySelectorAll("[data-act]").forEach(x => x.onclick = () => this.act(x.dataset.act, id));
    },
    act(a, id) {
      const it = this.items[id]; if (!it) return;
      if (a === "isolate") Object.values(this.items).forEach(o => o.obj.visible = o === it);
      if (a === "focus") { const b = new THREE.Box3().setFromObject(it.obj), c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3()).length() * 1.2; this.oc.target.copy(c); this.cam.position.set(c.x, c.y, c.z + d); }
      if (a === "restore") this.setSystem(this.sys);
    },
    view(v) { const d = this.cam.position.distanceTo(this.oc.target), t = this.oc.target, P = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] }[v]; if (!P) return this.frame(); this.cam.position.set(t.x + P[0] * d, t.y, t.z + P[2] * d); },
    guide() { const ids = Object.keys(this.items).filter(i => this.items[i].obj.visible); if (!ids.length) return; this.gi = ((this.gi ?? -1) + 1) % ids.length; this.select(ids[this.gi]); this.act("focus", ids[this.gi]); },
    updLabels() {},
    bind() {
      const R = this.root;
      R.querySelectorAll(".al-sys").forEach(b => b.onclick = () => this.setSystem(b.dataset.s));
      R.querySelectorAll("[data-l]").forEach(c => c.onchange = () => this.applyAll());
      R.querySelectorAll("[data-o]").forEach(s => s.oninput = () => { this.layerOp[s.dataset.o] = +s.value; this.applyAll(); });
      this.$("#al-ex").oninput = e => { this.explode = +e.target.value; this.applyAll(); };
      this.$("#al-di").oninput = e => { const v = +e.target.value; this.dis = {}; DISSECT.forEach((l, i) => this.dis[l] = Math.max(0, Math.min(1, 1 - (v - i)))); this.applyAll(); };
      this.$("#al-ax").onchange = e => { this.clip.axis = e.target.value || null; this.applyAll(); };
      this.$("#al-cv").oninput = e => { this.clip.v = +e.target.value; this.applyAll(); };
      R.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === "rot") this.oc.autoRotate = !(this.oc.autoRotate); else if (a === "reset") { this.explode = 0; this.clip.axis = null; this.dis = {}; R.querySelectorAll("[data-l]").forEach(c => c.checked = true); R.querySelectorAll("[data-o]").forEach(s => { s.value = 1; this.layerOp[s.dataset.o] = 1; }); this.$("#al-ex").value = 0; this.$("#al-di").value = 0; this.$("#al-ax").value = ""; this.frame(); this.applyAll(); } else if (a === "guide") this.guide(); else if (a === "labels") b.classList.toggle("on"); else this.view(a); });
      this.$("#al-q").oninput = e => { const q = e.target.value.trim().toLowerCase(); this.$("#al-res").innerHTML = q ? this.o.search(q).slice(0, 8).map(p => `<button data-id="${p.id}">${p.enName} · ${p.arName}</button>`).join("") : ""; this.$("#al-res").querySelectorAll("button").forEach(b => b.onclick = () => this.select(b.dataset.id)); };
      const cv = this.$("#al-canvas"); cv.ondragover = e => e.preventDefault();
      cv.ondrop = async e => { e.preventDefault(); for (const f of e.dataTransfer.files) { if (!/\.glb$/i.test(f.name)) continue; const id = f.name.replace(/\.glb$/i, ""); const p = (this.man.find(x => x.id === id)) || { id, file: f.name, system: this.sys, layer: "organs" }; if (this.items[id]) { this.group.remove(this.items[id].obj); delete this.items[id]; } try { await this.loadGLB(p, null, await f.arrayBuffer()); } catch (er) { this.$("#al-status").textContent = "Invalid GLB: " + f.name; } } this.frame(); this.applyAll(); };
    },
    dispose() { cancelAnimationFrame(this.raf); Object.values(this.items).forEach(it => it.obj.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } })); this.items = {}; this.r && this.r.dispose(); }
  };
})();
