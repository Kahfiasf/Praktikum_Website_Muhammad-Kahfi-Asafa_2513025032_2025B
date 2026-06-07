/**
 * ============================================================
 *  TRAIN SNAKE 3D — game.js
 *  Grafika Komputer — Three.js Project
 *  Universitas Lampung — FKIP Pendidikan Teknologi Informasi
 * ============================================================
 */

// Tunggu DOM siap
window.addEventListener("load", function () {
  // ==============================
  // KONSTANTA & KONFIGURASI
  // ==============================
  const GRID_SIZE = 18;
  const CELL_SIZE = 2;
  const BOARD_HALF = (GRID_SIZE * CELL_SIZE) / 2;
  const SPEED_STEPS = [400, 280, 180, 110]; // ms per langkah
  const SPEED_LABELS = ["LAMBAT", "NORMAL", "CEPAT", "TURBO"];
  const ITEM_TYPES = ["coal", "star", "diamond"];

  // ==============================
  // STATE GAME
  // ==============================
  const state = {
    running: false,
    paused: false,
    score: 0,
    level: 1,
    speedIdx: 0,
    direction: { x: 1, z: 0 },
    nextDir: { x: 1, z: 0 },
    segments: [],
    items: [],
    cameraMode: "free",
  };

  // ==============================
  // THREE.JS SETUP
  // ==============================
  const canvas = document.getElementById("gameCanvas");
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x0a0e1a);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0e1a, 35, 90);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    200,
  );
  camera.position.set(0, 30, 30);
  camera.lookAt(0, 0, 0);

  // ==============================
  // PENCAHAYAAN
  // ==============================
  scene.add(new THREE.AmbientLight(0x334466, 1.0));

  var dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
  dirLight.position.set(20, 40, 20);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 120;
  dirLight.shadow.camera.left = -BOARD_HALF - 2;
  dirLight.shadow.camera.right = BOARD_HALF + 2;
  dirLight.shadow.camera.top = BOARD_HALF + 2;
  dirLight.shadow.camera.bottom = -BOARD_HALF - 2;
  scene.add(dirLight);

  var pl1 = new THREE.PointLight(0xf5a623, 2.0, 50);
  pl1.position.set(-12, 12, -12);
  scene.add(pl1);

  var pl2 = new THREE.PointLight(0x4a90d9, 1.5, 50);
  pl2.position.set(12, 10, 12);
  scene.add(pl2);

  // ==============================
  // MATERIAL
  // ==============================
  function mat(color, rough, metal, emissive, emissInt, transparent, opacity) {
    var m = new THREE.MeshStandardMaterial({
      color: color,
      roughness: rough !== undefined ? rough : 0.7,
      metalness: metal !== undefined ? metal : 0.0,
    });
    if (emissive !== undefined) {
      m.emissive = new THREE.Color(emissive);
      m.emissiveIntensity = emissInt || 0.5;
    }
    if (transparent) {
      m.transparent = true;
      m.opacity = opacity || 0.8;
    }
    return m;
  }

  var MAT = {
    ground: mat(0x111827, 0.95, 0.05),
    grid: mat(0x1e2d45, 0.9, 0.05),
    wall: mat(0x0d1e38, 0.8, 0.2),
    rail: mat(0xaabbcc, 0.3, 0.9), // rel barat-timur (terang)
    railV: mat(0x88aacc, 0.3, 0.9), // rel utara-selatan (sedikit lebih gelap)
    sleeper: mat(0x6b4c28, 0.95, 0.0), // bantalan kayu
    // Lokomotif
    loco: mat(0xe74c3c, 0.5, 0.3),
    locoTop: mat(0xb03030, 0.5, 0.3),
    chimney: mat(0x2c3e50, 0.7, 0.5),
    lamp: mat(0xffee88, 0.1, 0.0, 0xffee88, 2.0),
    winGL: mat(0x7ecfff, 0.1, 0.0, 0x4499cc, 0.5, true, 0.8),
    wheel: mat(0x1c2b3a, 0.6, 0.8),
    wheelRm: mat(0xcccccc, 0.2, 1.0),
    // Gerbong
    wagon: mat(0x2980b9, 0.5, 0.3),
    wagonD: mat(0x1a5276, 0.5, 0.3),
    wRoof: mat(0x154360, 0.6, 0.2),
    // Item
    coal: mat(0x1a1a1a, 0.95, 0.05),
    star: mat(0xf5a623, 0.3, 0.4, 0xf5a623, 0.8),
    diamond: mat(0x00e5ff, 0.05, 0.0, 0x00b5cf, 0.8),
    // Asap
    smoke: mat(0xaaaaaa, 1.0, 0.0, undefined, undefined, true, 0.4),
  };

  // ==============================
  // HELPER
  // ==============================
  function gridToWorld(gx, gz) {
    return {
      x: (gx - GRID_SIZE / 2 + 0.5) * CELL_SIZE,
      z: (gz - GRID_SIZE / 2 + 0.5) * CELL_SIZE,
    };
  }

  function box(w, h, d, material) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  }

  function addTo(parent, mesh, x, y, z) {
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // ==============================
  // PAPAN PERMAINAN
  // ==============================
  var boardGroup = new THREE.Group();
  scene.add(boardGroup);

  function buildBoard() {
    // Lantai dasar
    var gGeo = new THREE.PlaneGeometry(
      GRID_SIZE * CELL_SIZE,
      GRID_SIZE * CELL_SIZE,
    );
    var ground = new THREE.Mesh(gGeo, MAT.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    boardGroup.add(ground);

    // Tile checker (lantai kotak-kotak)
    for (var gx = 0; gx < GRID_SIZE; gx++) {
      for (var gz = 0; gz < GRID_SIZE; gz++) {
        if ((gx + gz) % 2 === 0) {
          var tGeo = new THREE.PlaneGeometry(
            CELL_SIZE - 0.06,
            CELL_SIZE - 0.06,
          );
          var tile = new THREE.Mesh(tGeo, MAT.grid);
          tile.rotation.x = -Math.PI / 2;
          tile.position.y = 0.01;
          var wp = gridToWorld(gx, gz);
          tile.position.x = wp.x;
          tile.position.z = wp.z;
          boardGroup.add(tile);
        }
      }
    }

    // Dinding batas
    var wallH = 1.4,
      wt = 0.35,
      wl = GRID_SIZE * CELL_SIZE + wt * 2;
    [
      [0, -BOARD_HALF - wt / 2, wl, wt],
      [0, BOARD_HALF + wt / 2, wl, wt],
      [-BOARD_HALF - wt / 2, 0, wt, wl],
      [BOARD_HALF + wt / 2, 0, wt, wl],
    ].forEach(function (w) {
      var m = box(w[2], wallH, w[3], MAT.wall);
      m.position.set(w[0], wallH / 2, w[1]);
      m.receiveShadow = true;
      boardGroup.add(m);
    });

    // ============================================
    // REL GRID PENUH — Utara-Selatan & Barat-Timur
    // Setiap baris (gz) punya 2 rel horizontal (barat-timur)
    // Setiap kolom (gx) punya 2 rel vertikal (utara-selatan)
    // ============================================
    var railW = 0.09; // lebar rel
    var railH = 0.09; // tinggi rel
    var railLen = GRID_SIZE * CELL_SIZE; // panjang satu jalur penuh
    var railOff = 0.38; // jarak dua rel dari tengah jalur
    var slpW = 0.9; // lebar bantalan
    var slpH = 0.06; // tinggi bantalan
    var slpD = 1.1; // panjang bantalan (melewati dua rel)

    for (var gz = 0; gz < GRID_SIZE; gz++) {
      var wpz = gridToWorld(0, gz);
      var centerZ = wpz.z;

      // -- REL BARAT-TIMUR (horizontal, sepanjang sumbu X) --
      // 2 rel sejajar per baris gz
      [-railOff, railOff].forEach(function (oz) {
        var r = box(railLen, railH, railW, MAT.rail);
        r.position.set(0, railH / 2 + 0.02, centerZ + oz);
        boardGroup.add(r);
      });

      // Bantalan untuk rel horizontal (tegak lurus = arah Z)
      for (var gx = 0; gx < GRID_SIZE; gx++) {
        var wpx = gridToWorld(gx, gz);
        var sl = box(slpW, slpH, slpD, MAT.sleeper);
        sl.position.set(wpx.x, slpH / 2 + 0.01, centerZ);
        boardGroup.add(sl);
      }
    }

    for (var gx = 0; gx < GRID_SIZE; gx++) {
      var wpx2 = gridToWorld(gx, 0);
      var centerX = wpx2.x;

      // -- REL UTARA-SELATAN (vertikal, sepanjang sumbu Z) --
      // 2 rel sejajar per kolom gx
      [-railOff, railOff].forEach(function (ox) {
        var r = box(railW, railH, railLen, MAT.railV);
        r.position.set(centerX + ox, railH / 2 + 0.04, 0);
        boardGroup.add(r);
      });

      // Bantalan untuk rel vertikal (tegak lurus = arah X)
      for (var gz2 = 0; gz2 < GRID_SIZE; gz2++) {
        var wpz2 = gridToWorld(gx, gz2);
        var sl2 = box(slpD, slpH, slpW, MAT.sleeper);
        sl2.position.set(centerX, slpH / 2 + 0.03, wpz2.z);
        boardGroup.add(sl2);
      }
    }
  }

  // ==============================
  // OBJEK KERETA
  // ==============================
  function buildLocomotive() {
    var g = new THREE.Group();

    // Badan utama
    addTo(g, box(1.6, 0.7, 1.0, MAT.loco), 0, 0.55, 0);

    // Atap kabin
    addTo(g, box(1.0, 0.25, 0.88, MAT.locoTop), 0.08, 1.0, 0);

    // Nose/kepala
    addTo(g, box(0.4, 0.55, 0.88, MAT.locoTop), 0.85, 0.47, 0);

    // Cerobong
    var chimGeo = new THREE.CylinderGeometry(0.12, 0.17, 0.48, 8);
    var chim = new THREE.Mesh(chimGeo, MAT.chimney);
    chim.position.set(0.5, 1.22, 0);
    chim.castShadow = true;
    g.add(chim);

    // Lampu depan
    var lampGeo = new THREE.SphereGeometry(0.11, 8, 8);
    var lamp = new THREE.Mesh(lampGeo, MAT.lamp);
    lamp.position.set(1.05, 0.6, 0);
    g.add(lamp);
    // Point light dari lampu
    var lLight = new THREE.PointLight(0xffee88, 1.5, 6);
    lLight.position.set(1.1, 0.6, 0);
    g.add(lLight);

    // Jendela
    [-0.44, 0.44].forEach(function (z) {
      addTo(g, box(0.38, 0.28, 0.04, MAT.winGL), 0.08, 0.83, z);
    });

    // Roda
    var wheels = [];
    [
      [-0.38, 0.38],
      [-0.38, -0.38],
      [0.38, 0.38],
      [0.38, -0.38],
    ].forEach(function (p) {
      var wGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12);
      var w = new THREE.Mesh(wGeo, MAT.wheel);
      w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.22, p[1]);
      w.castShadow = true;
      g.add(w);
      // Rim
      var rGeo = new THREE.TorusGeometry(0.18, 0.025, 6, 12);
      var rim = new THREE.Mesh(rGeo, MAT.wheelRm);
      rim.rotation.x = Math.PI / 2;
      rim.position.copy(w.position);
      g.add(rim);
      wheels.push(w);
    });

    g.userData.wheels = wheels;
    g.userData.isLoco = true;
    return g;
  }

  function buildWagon(idx) {
    var g = new THREE.Group();
    var bodyMat = idx % 2 === 0 ? MAT.wagon : MAT.wagonD;

    addTo(g, box(1.3, 0.55, 0.9, bodyMat), 0, 0.47, 0);
    addTo(g, box(1.2, 0.15, 0.88, MAT.wRoof), 0, 0.82, 0);

    // Jendela kecil
    [-0.43, 0.43].forEach(function (z) {
      [-0.3, 0.3].forEach(function (x) {
        addTo(g, box(0.22, 0.2, 0.04, MAT.winGL), x, 0.55, z);
      });
    });

    var wheels = [];
    [
      [-0.32, 0.35],
      [-0.32, -0.35],
      [0.32, 0.35],
      [0.32, -0.35],
    ].forEach(function (p) {
      var wGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10);
      var w = new THREE.Mesh(wGeo, MAT.wheel);
      w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.18, p[1]);
      w.castShadow = true;
      g.add(w);
      wheels.push(w);
    });

    g.userData.wheels = wheels;
    return g;
  }

  // ==============================
  // ITEM
  // ==============================
  function buildItem(type) {
    var g = new THREE.Group();

    if (type === "coal") {
      addTo(g, box(0.6, 0.55, 0.6, MAT.coal), 0, 0, 0);
      addTo(g, box(0.35, 0.35, 0.35, MAT.coal), 0.1, 0.2, 0.1);
    } else if (type === "star") {
      var arms = [0, Math.PI / 3, -Math.PI / 3];
      arms.forEach(function (angle) {
        var m = box(0.72, 0.16, 0.16, MAT.star);
        m.rotation.y = angle;
        g.add(m);
      });
      var cGeo = new THREE.SphereGeometry(0.14, 8, 8);
      g.add(new THREE.Mesh(cGeo, MAT.star));
    } else {
      // diamond
      var dGeo = new THREE.OctahedronGeometry(0.38);
      var dm = new THREE.Mesh(dGeo, MAT.diamond);
      dm.castShadow = true;
      g.add(dm);
      // Inner glow box
      var igm = box(0.2, 0.2, 0.2, MAT.diamond);
      igm.rotation.y = Math.PI / 4;
      g.add(igm);
    }

    g.userData.itemType = type;
    g.userData.floatPhase = Math.random() * Math.PI * 2;
    return g;
  }

  // ==============================
  // ASAP
  // ==============================
  var smokeList = [];

  function spawnSmoke(px, py, pz) {
    for (var i = 0; i < 2; i++) {
      var sGeo = new THREE.SphereGeometry(0.13 + Math.random() * 0.12, 6, 6);
      var sMat = MAT.smoke.clone();
      var sm = new THREE.Mesh(sGeo, sMat);
      sm.position.set(
        px + (Math.random() - 0.5) * 0.25,
        py + 1.25,
        pz + (Math.random() - 0.5) * 0.25,
      );
      sm.userData.vx = (Math.random() - 0.5) * 0.015;
      sm.userData.vy = 0.03 + Math.random() * 0.025;
      sm.userData.vz = (Math.random() - 0.5) * 0.015;
      sm.userData.life = 1.0;
      scene.add(sm);
      smokeList.push(sm);
    }
  }

  function updateSmoke() {
    for (var i = smokeList.length - 1; i >= 0; i--) {
      var p = smokeList[i];
      p.userData.life -= 0.018;
      p.position.x += p.userData.vx;
      p.position.y += p.userData.vy;
      p.position.z += p.userData.vz;
      p.material.opacity = 0.4 * p.userData.life;
      var s = 1 + (1 - p.userData.life) * 1.8;
      p.scale.setScalar(s);
      if (p.userData.life <= 0) {
        scene.remove(p);
        smokeList.splice(i, 1);
      }
    }
  }

  // ==============================
  // TRAIN MESH MANAGEMENT
  // ==============================
  var trainGroup = new THREE.Group();
  scene.add(trainGroup);
  var trainMeshes = [];

  function setSegmentMesh(mesh, gx, gz, dirX, dirZ) {
    var wp = gridToWorld(gx, gz);
    // TRANSLASI
    mesh.position.set(wp.x, 0, wp.z);
    // ROTASI berdasarkan arah
    mesh.rotation.y = Math.atan2(-dirZ, dirX);
  }

  function rebuildTrainMeshes() {
    // Hapus semua
    for (var i = 0; i < trainMeshes.length; i++) {
      trainGroup.remove(trainMeshes[i]);
    }
    trainMeshes = [];

    for (var i = 0; i < state.segments.length; i++) {
      var seg = state.segments[i];
      var mesh = i === 0 ? buildLocomotive() : buildWagon(i - 1);

      // Hitung arah segmen
      var dx = state.direction.x;
      var dz = state.direction.z;
      if (i < state.segments.length - 1) {
        dx = state.segments[i].x - state.segments[i + 1].x;
        dz = state.segments[i].z - state.segments[i + 1].z;
      }

      setSegmentMesh(mesh, seg.x, seg.z, dx, dz);
      trainGroup.add(mesh);
      trainMeshes.push(mesh);
    }
  }

  // ==============================
  // ITEM MANAGEMENT
  // ==============================
  var itemGroup = new THREE.Group();
  scene.add(itemGroup);
  var itemMeshes = {}; // id -> mesh
  var itemDataMap = {}; // id -> {x,z,type}
  var itemIdList = [];

  function spawnItem() {
    if (itemIdList.length >= 4) return;

    var gx,
      gz,
      tries = 0;
    do {
      gx = Math.floor(Math.random() * GRID_SIZE);
      gz = Math.floor(Math.random() * GRID_SIZE);
      tries++;
    } while (
      tries < 60 &&
      (state.segments.some(function (s) {
        return s.x === gx && s.z === gz;
      }) ||
        itemIdList.some(function (id) {
          return itemDataMap[id].x === gx && itemDataMap[id].z === gz;
        }))
    );
    if (tries >= 60) return;

    var type = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
    var id = "item_" + Date.now() + "_" + Math.floor(Math.random() * 9999);
    var wp = gridToWorld(gx, gz);

    var mesh = buildItem(type);
    mesh.position.set(wp.x, 0.55, wp.z);
    itemGroup.add(mesh);

    itemMeshes[id] = mesh;
    itemDataMap[id] = { x: gx, z: gz, type: type };
    itemIdList.push(id);
  }

  function removeItem(id) {
    if (itemMeshes[id]) {
      itemGroup.remove(itemMeshes[id]);
      delete itemMeshes[id];
    }
    delete itemDataMap[id];
    itemIdList = itemIdList.filter(function (i) {
      return i !== id;
    });
  }

  function clearItems() {
    itemIdList.slice().forEach(function (id) {
      removeItem(id);
    });
  }

  // ==============================
  // HUD
  // ==============================
  var scoreEl = document.getElementById("scoreDisplay");
  var lengthEl = document.getElementById("lengthDisplay");
  var levelEl = document.getElementById("levelDisplay");
  var speedEl = document.getElementById("speedDisplay");

  function updateHUD() {
    scoreEl.textContent = state.score;
    lengthEl.textContent = state.segments.length;
    levelEl.textContent = state.level;
    speedEl.textContent = SPEED_LABELS[state.speedIdx];
  }

  function addScore(pts) {
    state.score += pts;
    scoreEl.textContent = state.score;
    scoreEl.classList.remove("pulse");
    void scoreEl.offsetWidth;
    scoreEl.classList.add("pulse");

    // Popup skor
    var pop = document.createElement("div");
    pop.className = "score-popup";
    pop.textContent = "+" + pts;
    pop.style.left = Math.random() * 200 + window.innerWidth / 2 - 100 + "px";
    pop.style.top =
      window.innerHeight / 2 - 40 + (Math.random() - 0.5) * 60 + "px";
    document.body.appendChild(pop);
    setTimeout(function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 1000);

    // Level naik
    var newLevel = Math.min(4, Math.floor(state.score / 60) + 1);
    if (newLevel > state.level) {
      state.level = newLevel;
      state.speedIdx = Math.min(newLevel - 1, SPEED_STEPS.length - 1);
      levelEl.textContent = state.level;
      speedEl.textContent = SPEED_LABELS[state.speedIdx];
    }
  }

  // ==============================
  // FLASH EFFECT
  // ==============================
  function flashEffect(gx, gz) {
    var wp = gridToWorld(gx, gz);
    var fl = new THREE.PointLight(0x2ecc71, 10, 7);
    fl.position.set(wp.x, 1.5, wp.z);
    scene.add(fl);
    var t = 0;
    (function fade() {
      t += 0.08;
      fl.intensity = 10 * (1 - t);
      if (t < 1) requestAnimationFrame(fade);
      else scene.remove(fl);
    })();
  }

  // ==============================
  // STEP GAME
  // ==============================
  function stepGame() {
    if (!state.running || state.paused) return;

    state.direction = { x: state.nextDir.x, z: state.nextDir.z };

    var head = state.segments[0];
    var newHead = {
      x: head.x + state.direction.x,
      z: head.z + state.direction.z,
    };

    // Batas papan → GAME OVER
    if (
      newHead.x < 0 ||
      newHead.x >= GRID_SIZE ||
      newHead.z < 0 ||
      newHead.z >= GRID_SIZE
    ) {
      triggerGameOver();
      return;
    }
    // Tabrakan diri sendiri → GAME OVER
    for (var k = 0; k < state.segments.length; k++) {
      if (
        state.segments[k].x === newHead.x &&
        state.segments[k].z === newHead.z
      ) {
        triggerGameOver();
        return;
      }
    }

    // Cek makan item
    var eatenId = null;
    for (var j = 0; j < itemIdList.length; j++) {
      var d = itemDataMap[itemIdList[j]];
      if (d.x === newHead.x && d.z === newHead.z) {
        eatenId = itemIdList[j];
        break;
      }
    }

    var grow = false;
    if (eatenId !== null) {
      var type = itemDataMap[eatenId].type;
      var pts = type === "diamond" ? 30 : type === "star" ? 20 : 10;
      addScore(pts);
      flashEffect(newHead.x, newHead.z);
      removeItem(eatenId);
      spawnItem();
      grow = true;
    }

    state.segments.unshift(newHead);
    if (!grow) state.segments.pop();

    rebuildTrainMeshes();
    lengthEl.textContent = state.segments.length;

    // Asap dari lokomotif
    if (trainMeshes.length > 0) {
      var lp = trainMeshes[0].position;
      spawnSmoke(lp.x, lp.y, lp.z);
    }
  }

  // ==============================
  // GAME OVER
  // ==============================
  function triggerGameOver() {
    state.running = false;
    document.getElementById("finalScore").textContent = state.score;
    document.getElementById("finalLength").textContent = state.segments.length;
    document.getElementById("gameOverScreen").classList.remove("hidden");
  }

  // ==============================
  // INIT / RESTART GAME
  // ==============================
  function initGame() {
    // Bersihkan
    for (var i = 0; i < trainMeshes.length; i++)
      trainGroup.remove(trainMeshes[i]);
    trainMeshes = [];
    clearItems();
    for (var i = smokeList.length - 1; i >= 0; i--) {
      scene.remove(smokeList[i]);
    }
    smokeList = [];

    // Reset state
    state.running = true;
    state.paused = false;
    state.score = 0;
    state.level = 1;
    state.speedIdx = 0;
    state.direction = { x: 1, z: 0 };
    state.nextDir = { x: 1, z: 0 };
    state.segments = [
      { x: 10, z: 9 },
      { x: 9, z: 9 },
      { x: 8, z: 9 },
    ];

    updateHUD();
    rebuildTrainMeshes();
    for (var i = 0; i < 3; i++) spawnItem();

    // Tutup semua overlay
    document.getElementById("gameOverScreen").classList.add("hidden");
    document.getElementById("pauseScreen").classList.add("hidden");
  }

  // ==============================
  // KEYBOARD (Keyboard Interaction)
  // ==============================
  document.addEventListener("keydown", function (e) {
    if (!state.running) return;
    switch (e.key) {
      case "ArrowUp":
      case "w":
      case "W":
        if (!(state.direction.x === 0 && state.direction.z === 1))
          state.nextDir = { x: 0, z: -1 };
        break;
      case "ArrowDown":
      case "s":
      case "S":
        if (!(state.direction.x === 0 && state.direction.z === -1))
          state.nextDir = { x: 0, z: 1 };
        break;
      case "ArrowLeft":
      case "a":
      case "A":
        if (!(state.direction.x === 1 && state.direction.z === 0))
          state.nextDir = { x: -1, z: 0 };
        break;
      case "ArrowRight":
      case "d":
      case "D":
        if (!(state.direction.x === -1 && state.direction.z === 0))
          state.nextDir = { x: 1, z: 0 };
        break;
      case " ":
        togglePause();
        break;
    }
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)
    )
      e.preventDefault();
  });

  function togglePause() {
    if (!state.running) return;
    state.paused = !state.paused;
    document
      .getElementById("pauseScreen")
      .classList.toggle("hidden", !state.paused);
  }

  // ==============================
  // MOUSE DRAG → KAMERA (Drag Interaction)
  // ==============================
  var isDragging = false;
  var prevMX = 0,
    prevMY = 0;
  var camTheta = 0.8;
  var camPhi = 0.6;
  var camRadius = 42;

  canvas.addEventListener("mousedown", function (e) {
    if (state.cameraMode !== "free") return;
    isDragging = true;
    prevMX = e.clientX;
    prevMY = e.clientY;
  });
  window.addEventListener("mousemove", function (e) {
    if (!isDragging) return;
    var dx = e.clientX - prevMX;
    var dy = e.clientY - prevMY;
    camTheta += dx * 0.006;
    camPhi = Math.max(0.12, Math.min(Math.PI / 2 - 0.05, camPhi + dy * 0.006));
    prevMX = e.clientX;
    prevMY = e.clientY;
  });
  window.addEventListener("mouseup", function () {
    isDragging = false;
  });

  canvas.addEventListener(
    "wheel",
    function (e) {
      camRadius = Math.max(12, Math.min(75, camRadius + e.deltaY * 0.06));
    },
    { passive: true },
  );

  // Touch
  var prevTX = null,
    prevTY = null;
  canvas.addEventListener(
    "touchstart",
    function (e) {
      prevTX = e.touches[0].clientX;
      prevTY = e.touches[0].clientY;
    },
    { passive: true },
  );
  canvas.addEventListener(
    "touchmove",
    function (e) {
      if (prevTX === null) return;
      var dx = e.touches[0].clientX - prevTX;
      var dy = e.touches[0].clientY - prevTY;
      camTheta += dx * 0.006;
      camPhi = Math.max(
        0.12,
        Math.min(Math.PI / 2 - 0.05, camPhi + dy * 0.006),
      );
      prevTX = e.touches[0].clientX;
      prevTY = e.touches[0].clientY;
    },
    { passive: true },
  );
  canvas.addEventListener(
    "touchend",
    function () {
      prevTX = null;
      prevTY = null;
    },
    { passive: true },
  );

  // ==============================
  // HOVER RAYCASTER (Hover Interaction)
  // ==============================
  var raycaster = new THREE.Raycaster();
  var mouseNDC = new THREE.Vector2();
  var hoverInfoEl = document.getElementById("hoverInfo");
  var hoverTextEl = document.getElementById("hoverText");

  window.addEventListener("mousemove", function (e) {
    mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  function checkHover() {
    var allItemMeshes = itemIdList
      .map(function (id) {
        return itemMeshes[id];
      })
      .filter(Boolean);
    if (allItemMeshes.length === 0) {
      hoverInfoEl.classList.add("hidden");
      return;
    }

    raycaster.setFromCamera(mouseNDC, camera);
    var hits = raycaster.intersectObjects(allItemMeshes, true);

    if (hits.length > 0) {
      // Cari grup induk item
      var obj = hits[0].object;
      while (obj.parent && obj.parent !== itemGroup) obj = obj.parent;
      var itype = obj.userData.itemType;
      var labels = {
        coal: "🪨 Batu Bara  +10",
        star: "⭐ Bintang  +20",
        diamond: "💎 Diamond  +30",
      };
      hoverTextEl.textContent = labels[itype] || "Item";
      hoverInfoEl.classList.remove("hidden");
      // SKALA membesar saat di-hover (Transformasi Skala)
      obj.scale.setScalar(1.2);
    } else {
      hoverInfoEl.classList.add("hidden");
      allItemMeshes.forEach(function (m) {
        m.scale.setScalar(1);
      });
    }
  }

  // ==============================
  // TOMBOL HTML (HTML Button Interaction)
  // ==============================
  document.getElementById("btnStart").addEventListener("click", function () {
    document.getElementById("startScreen").classList.add("hidden");
    initGame();
  });
  document.getElementById("btnRestart").addEventListener("click", function () {
    initGame();
  });
  document
    .getElementById("btnHomeFromGameOver")
    .addEventListener("click", function () {
      goHome();
    });
  document
    .getElementById("btnHomeFromPause")
    .addEventListener("click", function () {
      goHome();
    });
  document.getElementById("btnResume").addEventListener("click", function () {
    state.paused = false;
    document.getElementById("pauseScreen").classList.add("hidden");
  });
  document.getElementById("btnPause").addEventListener("click", function () {
    togglePause();
  });
  document.getElementById("btnHome").addEventListener("click", function () {
    goHome();
  });

  function goHome() {
    // Hentikan game
    state.running = false;
    state.paused = false;

    // Bersihkan mesh
    for (var i = 0; i < trainMeshes.length; i++)
      trainGroup.remove(trainMeshes[i]);
    trainMeshes = [];
    clearItems();
    for (var i = smokeList.length - 1; i >= 0; i--) {
      scene.remove(smokeList[i]);
    }
    smokeList = [];

    // Tutup semua overlay game
    document.getElementById("gameOverScreen").classList.add("hidden");
    document.getElementById("pauseScreen").classList.add("hidden");

    // Tampilkan start screen
    document.getElementById("startScreen").classList.remove("hidden");

    // Reset kamera ke posisi awal
    state.cameraMode = "free";
    camTheta = 0.8;
    camPhi = 0.6;
    camRadius = 42;
  }

  document.getElementById("btnCamTop").addEventListener("click", function () {
    state.cameraMode = "top";
    camera.position.set(0, 60, 0.001);
    camera.lookAt(0, 0, 0);
  });
  document
    .getElementById("btnCamFollow")
    .addEventListener("click", function () {
      state.cameraMode = "follow";
    });
  document.getElementById("btnCamFree").addEventListener("click", function () {
    state.cameraMode = "free";
  });
  document.getElementById("btnSpeedUp").addEventListener("click", function () {
    state.speedIdx = Math.min(state.speedIdx + 1, SPEED_STEPS.length - 1);
    speedEl.textContent = SPEED_LABELS[state.speedIdx];
  });
  document.getElementById("btnSlowDown").addEventListener("click", function () {
    state.speedIdx = Math.max(state.speedIdx - 1, 0);
    speedEl.textContent = SPEED_LABELS[state.speedIdx];
  });

  // ==============================
  // KAMERA UPDATE
  // ==============================
  function updateCamera() {
    if (state.cameraMode === "free") {
      camera.position.x = camRadius * Math.sin(camTheta) * Math.cos(camPhi);
      camera.position.y = camRadius * Math.sin(camPhi);
      camera.position.z = camRadius * Math.cos(camTheta) * Math.cos(camPhi);
      camera.lookAt(0, 0, 0);
    } else if (state.cameraMode === "follow" && state.segments.length > 0) {
      var head = state.segments[0];
      var wp = gridToWorld(head.x, head.z);
      var tx = wp.x - state.direction.x * 9;
      var tz = wp.z - state.direction.z * 9;
      camera.position.x += (tx - camera.position.x) * 0.1;
      camera.position.y += (7 - camera.position.y) * 0.1;
      camera.position.z += (tz - camera.position.z) * 0.1;
      camera.lookAt(wp.x, 0, wp.z);
    }
  }

  // ==============================
  // ANIMASI RODA (Rotasi Terus-menerus)
  // ==============================
  function animateWheels(delta) {
    var rotSpeed = (delta / SPEED_STEPS[state.speedIdx]) * Math.PI * 5;
    for (var i = 0; i < trainMeshes.length; i++) {
      var wheels = trainMeshes[i].userData.wheels;
      if (!wheels) continue;
      for (var j = 0; j < wheels.length; j++) {
        wheels[j].rotation.z += rotSpeed;
      }
    }
  }

  // ==============================
  // ANIMASI ITEM (Float + Rotate)
  // ==============================
  function animateItems(time) {
    for (var i = 0; i < itemIdList.length; i++) {
      var id = itemIdList[i];
      var mesh = itemMeshes[id];
      if (!mesh) continue;
      var phase = mesh.userData.floatPhase || 0;
      // TRANSLASI vertikal (float)
      mesh.position.y = 0.55 + Math.sin(time * 2.2 + phase) * 0.22;
      // ROTASI item
      mesh.rotation.y += 0.022;
    }
  }

  // ==============================
  // RESIZE
  // ==============================
  window.addEventListener("resize", function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ==============================
  // GAME LOOP
  // ==============================
  var lastTime = 0;
  var stepAccum = 0;

  function animate(time) {
    requestAnimationFrame(animate);
    var delta = time - lastTime;
    if (delta > 200) delta = 200; // clamp jika tab tidak aktif
    lastTime = time;

    if (state.running && !state.paused) {
      stepAccum += delta;
      var interval = SPEED_STEPS[state.speedIdx];
      while (stepAccum >= interval) {
        stepAccum -= interval;
        stepGame();
      }
      animateWheels(delta);
      updateSmoke();
      checkHover();
    }

    animateItems(time / 1000);
    updateCamera();
    renderer.render(scene, camera);
  }

  // ==============================
  // MULAI
  // ==============================
  buildBoard();
  animate(0);
}); // end window.load
