// Brankas OurCreativity: pintu 3D di atas kertas katalog. Tujuh baut = tujuh edisi, gagangnya tanda OC,
// dan di balik pintu ada bola karya member. Pintu bereaksi pada gulir, tarikan jari, dan tombol "Intip".
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { EDISI, TANDA_BADAN, TANDA_BOX, TANDA_IRIS, TANDA_LENGAN, TANDA_MATA, TANDA_PUPIL, ikonSvg } from './tanda';
import { sebar, type Karya } from './karya';

const TINTA = '#0E0E0F';
const MERAH = '#C4161C';
const R_LUBANG = 1.66;
const JUMLAH_KARTU = 84;
const Z_BOLA = -3.7;
const R_BOLA = 2.05;

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const halus = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export interface OpsiBrankas {
  kanvas: HTMLCanvasElement;
  tenang: () => boolean;
  /** Jarak dari atas layar ke judul (px). Di layar tegak, brankas mengisi ruang di atasnya. */
  atasJudul: () => number;
  /** Tepi kanan paragraf pembuka (px). Di layar lebar, brankas tidak boleh menimpanya. */
  kananTeks: () => number;
  /** Dipanggil saat pintu terbanting di akhir intro. */
  onBanting: () => void;
  /** Jumlah baut yang sedang terbuka (0..7). */
  onBaut: (n: number) => void;
  onIntip: (terbuka: boolean) => void;
  onPilih: (k: Karya | null) => void;
  onKarya: (total: number) => void;
  /** Daftar karya, sudah mulai diambil sebelum three.js selesai diunduh. */
  karya: Promise<Karya[]>;
}

export interface Brankas {
  /** Kemajuan gulir 0..1 pada adegan brankas. */
  gulir: (p: number) => void;
  intip: (buka: boolean) => void;
  /** Gambar ulang sekali (dipakai saat mode tenang berubah). */
  segarkan: () => void;
}

/* ---------- Tekstur yang digambar di kanvas ---------- */

function kanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tekstur(c: HTMLCanvasElement, aniso = 8): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** Wajah pintu: goresan halus melingkar dan tulisan terukir di tepi. */
function wajahPintu(): THREE.CanvasTexture {
  const S = 1536;
  const [c, g] = kanvas(S, S);
  g.fillStyle = '#242427';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  for (let i = 0; i < 260; i++) {
    const r = 40 + ((i * 7919) % 728);
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.07)';
    g.lineWidth = 1 + (i % 3);
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = 'rgba(237,237,235,.3)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, 690, 0, Math.PI * 2);
  g.stroke();
  // Tulisan melingkar di antara baut.
  const kalimat: [string, number][] = [['Katalog OurCreativity', 0], ['Tujuh baut, tujuh edisi', 2], ['Dikunci akhir 2026', 5]];
  g.fillStyle = 'rgba(237,237,235,.78)';
  g.font = '600 38px Archivo, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  kalimat.forEach(([s, sela]) => {
    const pusat = -Math.PI / 2 + (sela * Math.PI * 2) / 7;
    const lebar = [...s].map((h) => g.measureText(h).width + 1.5);
    const total = lebar.reduce((a, b) => a + b, 0);
    let a = pusat - total / 2 / 718;
    [...s].forEach((h, i) => {
      a += lebar[i] / 2 / 718;
      g.save();
      g.rotate(a);
      g.translate(718, 0);
      g.rotate(Math.PI / 2);
      g.fillText(h, 0, 0);
      g.restore();
      a += lebar[i] / 2 / 718;
    });
  });
  return tekstur(c);
}

/** Cincin tahun: 2024 sampai 2027, seperempat putaran per tahun. */
function cincinTahun(): THREE.CanvasTexture {
  const S = 1024;
  const [c, g] = kanvas(S, S);
  g.fillStyle = '#EDEDEB';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  for (let i = 0; i < 96; i++) {
    const besar = i % 24 === 0;
    if (Math.abs(((i + 12) % 24) - 12) < 4 && !besar) continue;
    g.save();
    g.rotate((i / 96) * Math.PI * 2);
    g.fillStyle = TINTA;
    if (!besar) g.fillRect(-2, -500, 4, i % 4 === 0 ? 46 : 26);
    g.restore();
  }
  g.fillStyle = TINTA;
  g.font = '800 74px Archivo, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['2024', '2025', '2026', '2027'].forEach((t, i) => {
    g.save();
    g.rotate((i * Math.PI) / 2);
    g.fillText(t, 0, -466);
    g.restore();
  });
  return tekstur(c);
}

/** Dinding belakang brankas: lemari laci arsip. */
function dindingLaci(): THREE.CanvasTexture {
  const [c, g] = kanvas(512, 512);
  g.fillStyle = '#0B0B0C';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 2; x++) {
      const X = x * 256;
      const Y = y * 128;
      g.fillStyle = '#19191B';
      g.fillRect(X + 5, Y + 5, 246, 118);
      g.fillStyle = '#232326';
      g.fillRect(X + 5, Y + 5, 246, 3);
      g.fillStyle = '#29292C';
      g.fillRect(X + 92, Y + 34, 72, 26);
      g.fillStyle = '#0B0B0C';
      g.fillRect(X + 104, Y + 76, 48, 12);
    }
  const t = tekstur(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function bayanganKertas(): THREE.CanvasTexture {
  const [c, g] = kanvas(256, 256);
  const r = g.createRadialGradient(128, 128, 76, 128, 128, 127);
  r.addColorStop(0, 'rgba(14,14,15,.5)');
  r.addColorStop(0.4, 'rgba(14,14,15,.14)');
  r.addColorStop(1, 'rgba(14,14,15,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return tekstur(c, 1);
}

function teksturIkon(i: number, segar: () => void): THREE.Texture {
  const [c, g] = kanvas(128, 128);
  const t = tekstur(c);
  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 8, 8, 112, 112);
    t.needsUpdate = true;
    segar();
  };
  img.src = `data:image/svg+xml;utf8,${encodeURIComponent(ikonSvg(EDISI[i], TINTA))}`;
  return t;
}

/* ---------- Bola karya ---------- */

const KOLOM = 12;
const BARIS = 7;
const SEL_W = 168;
const SEL_H = 210;

const VERT = /* glsl */ `
  attribute vec3 iPos; attribute vec4 iUv; attribute vec2 iUkur; attribute float iAda;
  uniform float uSorot; uniform float uUkur;
  varying vec2 vUv; varying float vJauh; varying float vAda; varying vec2 vNdc;
  void main() {
    vUv = iUv.xy + uv * iUv.zw;
    vAda = iAda;
    vec4 pusat = modelViewMatrix * vec4(iPos, 1.0);
    vec3 n = normalize((modelViewMatrix * vec4(iPos, 0.0)).xyz);
    vJauh = n.z;
    float besar = uUkur * iAda * (abs(float(gl_InstanceID) - uSorot) < 0.5 ? 1.35 : 1.0);
    pusat.xy += position.xy * iUkur * besar;
    gl_Position = projectionMatrix * pusat;
    vNdc = gl_Position.xy / max(gl_Position.w, 0.0001);
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uPeta; uniform float uDalam; uniform float uRasio;
  varying vec2 vUv; varying float vJauh; varying float vAda; varying vec2 vNdc;
  void main() {
    vec4 t = texture2D(uPeta, vUv);
    // Dari luar: sisi belakang bola meredup. Dari dalam: bagian tengah meredup supaya teks terbaca.
    float luar = mix(0.16, 1.0, smoothstep(-0.5, 0.45, vJauh));
    vec2 q = vec2(vNdc.x * min(1.0, uRasio * 0.62), vNdc.y);
    float dalam = mix(0.05, 0.92, smoothstep(0.62, 1.12, length(q)));
    float terang = mix(luar, dalam, uDalam);
    gl_FragColor = vec4(mix(vec3(0.0045), t.rgb, terang), 1.0);
    #include <colorspace_fragment>
  }`;

export function buatBrankas(o: OpsiBrankas): Brankas {
  const renderer = new THREE.WebGLRenderer({ canvas: o.kanvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;

  const matahari = new THREE.DirectionalLight('#ffffff', 2.4);
  matahari.position.set(-3.2, 4.6, 6);
  matahari.castShadow = true;
  matahari.shadow.mapSize.set(1024, 1024);
  matahari.shadow.radius = 5;
  matahari.shadow.bias = -0.0008;
  matahari.shadow.normalBias = 0.02;
  Object.assign(matahari.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 });
  scene.add(matahari);

  const akar = new THREE.Group();
  scene.add(akar);

  let perluGambar = true;
  const segar = () => {
    perluGambar = true;
  };

  const logam = (color: string, roughness: number, metalness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const gelap = logam('#26262A', 0.42);
  const gelapKasar = logam('#1B1B1E', 0.6, 0.7);
  const baja = logam('#E4E4E0', 0.24, 0.95);
  const bajaRedup = logam('#A9A9A6', 0.34, 0.95);

  const tambah = (induk: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    induk.add(m);
    return m;
  };
  // Lathe berputar di sumbu Y; putar supaya sumbunya menghadap kamera (Z).
  const bubut = (titik: [number, number][], seg = 128) => {
    const g = new THREE.LatheGeometry(titik.map(([r, z]) => new THREE.Vector2(r, z)), seg);
    g.rotateX(Math.PI / 2);
    return g;
  };

  /* Kertas: penutup tak terlihat yang menulis kedalaman, supaya isi brankas hanya tampak lewat lubang. */
  const penutup = new THREE.Mesh(new THREE.RingGeometry(R_LUBANG, 60, 96), new THREE.MeshBasicMaterial({ colorWrite: false }));
  penutup.position.z = -0.02;
  penutup.renderOrder = -5;
  akar.add(penutup);

  const bayang = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.95, 96), new THREE.MeshBasicMaterial({ map: bayanganKertas(), transparent: true, depthWrite: false }));
  bayang.position.set(0.1, -0.2, 0);
  akar.add(bayang);

  /* Ruang dalam */
  const ruang = new THREE.Group();
  akar.add(ruang);
  const petaLaci = dindingLaci();
  petaLaci.repeat.set(9, 5);
  const petaLaci2 = petaLaci.clone();
  petaLaci2.repeat.set(5, 5);
  const matRuang = new THREE.MeshBasicMaterial({ map: petaLaci, side: THREE.BackSide, toneMapped: false });
  const sisi = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 13, 48, 1, true), matRuang);
  sisi.rotation.x = Math.PI / 2;
  sisi.position.z = -6.6;
  const belakang = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshBasicMaterial({ map: petaLaci2, toneMapped: false }));
  belakang.position.z = -12;
  ruang.add(sisi, belakang);
  tambah(akar, new THREE.CylinderGeometry(R_LUBANG, R_LUBANG, 0.7, 128, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8c8c88', roughness: 0.35, metalness: 0.95, side: THREE.BackSide }), 0, 0, -0.33);

  /* Kusen */
  tambah(akar, bubut([[2.14, 0], [2.14, 0.13], [2.1, 0.17], [1.7, 0.17], [1.66, 0.12], [1.66, 0]]), gelap);
  tambah(akar, bubut([[2.085, 0.17], [2.075, 0.185], [2.055, 0.185], [2.045, 0.17]]), bajaRedup);

  /* Pintu, berengsel di kanan */
  const engsel = new THREE.Group();
  engsel.position.set(1.98, 0, 0.14);
  akar.add(engsel);
  const pintu = new THREE.Group();
  pintu.position.set(-1.98, 0, -0.14);
  engsel.add(pintu);
  tambah(pintu, bubut([[0, -0.46], [1.38, -0.46], [1.44, -0.42], [1.44, -0.3], [1.6, -0.3], [1.6, 0], [1.655, 0.02], [1.655, 0.2], [1.58, 0.26], [1.5, 0.26], [1.49, 0.23], [0, 0.23]]), gelap);
  tambah(pintu, bubut([[1.2, -0.47], [1.22, -0.49], [1.28, -0.49], [1.3, -0.47]]), bajaRedup);
  const wajah = new THREE.MeshStandardMaterial({ map: wajahPintu(), roughness: 0.5, metalness: 0.6 });
  tambah(pintu, new THREE.CircleGeometry(1.49, 128), wajah, 0, 0, 0.234).castShadow = false;
  // Batang engsel
  [-0.62, 0.62].forEach((y) => {
    tambah(akar, new THREE.CylinderGeometry(0.1, 0.1, 0.5, 32), bajaRedup, 2.0, y, 0.22);
    tambah(pintu, new THREE.BoxGeometry(0.62, 0.24, 0.09), gelapKasar, 1.7, y, 0.27);
  });

  // Cincin tahun
  const cincin = new THREE.Group();
  cincin.position.z = 0.3;
  pintu.add(cincin);
  tambah(pintu, bubut([[1.03, 0.23], [1.03, 0.26], [1.0, 0.29], [0.6, 0.29], [0.6, 0.23]]), gelapKasar);
  tambah(cincin, new THREE.RingGeometry(0.72, 0.99, 128), new THREE.MeshStandardMaterial({ map: cincinTahun(), roughness: 0.6, metalness: 0.05 }), 0, 0, -0.005).castShadow = false;
  const penunjuk = new THREE.Shape([new THREE.Vector2(0, 0.95), new THREE.Vector2(-0.055, 1.075), new THREE.Vector2(0.055, 1.075)]);
  tambah(pintu, new THREE.ExtrudeGeometry(penunjuk, { depth: 0.05, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: MERAH, roughness: 0.45, metalness: 0.1 }), 0, 0, 0.3);

  // Tujuh baut
  const batang: THREE.Group[] = [];
  EDISI.forEach((e, i) => {
    const arah = new THREE.Group();
    arah.rotation.z = Math.PI / 2 - Math.PI / 7 - (i * Math.PI * 2) / 7;
    pintu.add(arah);
    tambah(arah, new THREE.BoxGeometry(0.13, 0.25, 0.13), gelapKasar, 1.13, 0, 0.29);
    tambah(arah, new THREE.BoxGeometry(0.1, 0.25, 0.13), gelapKasar, 1.42, 0, 0.29);
    const b = new THREE.Group();
    arah.add(b);
    const silinder = (r: number, p: number) => new THREE.CylinderGeometry(r, r, p, 28).rotateZ(Math.PI / 2);
    tambah(b, silinder(0.058, 0.42), baja, 1.26, 0, 0.32);
    tambah(b, silinder(0.0585, 0.36), new THREE.MeshStandardMaterial({ color: e.key === 'tulis' ? '#F4F4F0' : e.warna, roughness: 0.42, metalness: 0.1 }), 1.65, 0, 0.32);
    tambah(b, silinder(0.05, 0.05), baja, 1.85, 0, 0.32);
    batang.push(b);

    // Rumah baut di kusen, bertanda ikon edisi
    const rumah = new THREE.Group();
    rumah.rotation.z = arah.rotation.z;
    akar.add(rumah);
    const plat = new THREE.Shape();
    plat.absarc(0, 0, 0.19, 0, Math.PI * 2, false);
    tambah(rumah, new THREE.ExtrudeGeometry(plat, { depth: 0.24, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 40 }), new THREE.MeshStandardMaterial({ color: '#E9E9E6', roughness: 0.5, metalness: 0.15 }), 1.93, 0, 0.16);
    const ikon = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.235), new THREE.MeshBasicMaterial({ map: teksturIkon(i, segar), transparent: true }));
    ikon.position.set(Math.cos(rumah.rotation.z) * 1.93, Math.sin(rumah.rotation.z) * 1.93, 0.42);
    akar.add(ikon);
  });

  // Gagang: tanda OC di dalam lingkaran
  const gagang = new THREE.Group();
  gagang.position.z = 0.6;
  pintu.add(gagang);
  tambah(pintu, new THREE.CylinderGeometry(0.17, 0.24, 0.32, 48).rotateX(Math.PI / 2), bajaRedup, 0, 0, 0.42);
  tambah(gagang, new THREE.TorusGeometry(0.66, 0.05, 24, 128), baja);
  const skala = 1.28 / TANDA_BOX.w;
  const bentuk = (d: string) => new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap((p) => p.toShapes());
  const badan = bentuk(TANDA_BADAN)[0];
  badan.holes.push(new THREE.Path(bentuk(TANDA_MATA)[0].getPoints(40)));
  const iris = bentuk(TANDA_IRIS)[0];
  iris.holes.push(new THREE.Path(bentuk(TANDA_PUPIL)[0].getPoints(24)));
  [badan, iris, bentuk(TANDA_LENGAN)[0]].forEach((s) => {
    const g = new THREE.ExtrudeGeometry(s, { depth: 26, bevelEnabled: true, bevelThickness: 5, bevelSize: 4, bevelOffset: -4, bevelSegments: 4, curveSegments: 48 });
    g.translate(-(TANDA_BOX.x + TANDA_BOX.w / 2), -(TANDA_BOX.y + TANDA_BOX.h / 2), -13);
    g.scale(skala, -skala, skala);
    // Skala negatif membalik arah segitiga; balikkan lagi supaya normalnya benar.
    const idx = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < idx.count; i += 3) {
      for (const a of [idx, nrm]) {
        const [x, y, z] = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
        a.setXYZ(i + 2, x, y, z);
      }
    }
    tambah(gagang, g, baja);
  });

  /* Bola karya: satu draw call, semua gambar di satu atlas */
  const [atlas, ga] = kanvas(KOLOM * SEL_W, BARIS * SEL_H);
  const petaAtlas = tekstur(atlas, 4);
  const geo = new THREE.InstancedBufferGeometry();
  const kotak = new THREE.PlaneGeometry(1, 1);
  geo.index = kotak.index;
  geo.setAttribute('position', kotak.getAttribute('position'));
  geo.setAttribute('uv', kotak.getAttribute('uv'));
  geo.instanceCount = JUMLAH_KARTU;
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(JUMLAH_KARTU * 3), 3);
  const aUv = new THREE.InstancedBufferAttribute(new Float32Array(JUMLAH_KARTU * 4), 4);
  const aUkur = new THREE.InstancedBufferAttribute(new Float32Array(JUMLAH_KARTU * 2), 2);
  const aAda = new THREE.InstancedBufferAttribute(new Float32Array(JUMLAH_KARTU), 1);
  // Kartu baru muncul setelah fotonya siap, jadi kotak warna polos tidak terlihat selama menunggu.
  const siapKartu = new Uint8Array(JUMLAH_KARTU);
  let jumlahSiap = 0;
  const setKartu = (i: number, w: number, h: number) => {
    // Gambar diletakkan utuh di sel (tanpa potong); ukuran kartu mengikuti rasio aslinya.
    const s = Math.min((SEL_W - 4) / w, (SEL_H - 4) / h);
    const [W, H] = [w * s, h * s];
    const X = (i % KOLOM) * SEL_W + (SEL_W - W) / 2;
    const Y = Math.floor(i / KOLOM) * SEL_H + (SEL_H - H) / 2;
    aUv.setXYZW(i, X / atlas.width, 1 - (Y + H) / atlas.height, W / atlas.width, H / atlas.height);
    const luas = Math.sqrt((0.56 * 0.7) / (w * h));
    aUkur.setXY(i, w * luas, h * luas);
    aUv.needsUpdate = aUkur.needsUpdate = true;
    return [X, Y, W, H] as const;
  };
  for (let i = 0; i < JUMLAH_KARTU; i++) {
    const y = 1 - ((i + 0.5) / JUMLAH_KARTU) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = i * Math.PI * (3 - Math.sqrt(5));
    aPos.setXYZ(i, Math.cos(t) * r * R_BOLA, y * R_BOLA, Math.sin(t) * r * R_BOLA);
    ga.fillStyle = EDISI[i % 7].warna;
    ga.fillRect(...setKartu(i, 4, 5));
  }
  geo.setAttribute('iPos', aPos);
  geo.setAttribute('iUv', aUv);
  geo.setAttribute('iUkur', aUkur);
  geo.setAttribute('iAda', aAda);
  const matBola = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, toneMapped: false,
    uniforms: { uPeta: { value: petaAtlas }, uSorot: { value: -1 }, uUkur: { value: 1 }, uDalam: { value: 0 }, uRasio: { value: 1 } },
  });
  const bola = new THREE.Mesh(geo, matBola);
  bola.frustumCulled = false;
  bola.position.z = Z_BOLA;
  bola.rotation.x = 0.18;
  akar.add(bola);

  let isi: Karya[] = [];
  const munculkan = (i: number) => {
    if (siapKartu[i]) return;
    siapKartu[i] = 1;
    jumlahSiap++;
    segar();
  };
  /** Kembangkan kartu yang fotonya sudah siap. `laju` 1 = langsung penuh. */
  const kembangkan = (laju: number) => {
    let berubah = false;
    for (let i = 0; i < JUMLAH_KARTU; i++) {
      const a = aAda.getX(i);
      if (!siapKartu[i] || a === 1) continue;
      const b = a + (1 - a) * laju;
      aAda.setX(i, b > 0.995 ? 1 : b);
      berubah = true;
    }
    if (berubah) aAda.needsUpdate = true;
  };
  const muatFoto = (url: string): Promise<HTMLImageElement | null> =>
    new Promise((selesai) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const batas = window.setTimeout(() => {
        img.onload = img.onerror = null;
        img.src = '';
        selesai(null);
      }, 15000);
      img.onload = () => {
        window.clearTimeout(batas);
        selesai(img);
      };
      img.onerror = () => {
        window.clearTimeout(batas);
        selesai(null);
      };
      img.src = url;
    });
  const muatKarya = async () => {
    const semua = await o.karya;
    if (!semua.length) {
      // Katalog tidak bisa dibaca: isi dengan kartu warna edisi.
      for (let i = 0; i < JUMLAH_KARTU; i++) munculkan(i);
      return;
    }
    o.onKarya(semua.length);
    isi = sebar(semua, JUMLAH_KARTU);
    // Foto yang sudah digambar baru dimunculkan setelah atlas dikirim ke GPU.
    let digambar: number[] = [];
    const kirim = () => {
      if (!digambar.length) return;
      petaAtlas.needsUpdate = true;
      digambar.forEach(munculkan);
      digambar = [];
    };
    const unggah = window.setInterval(kirim, 250);
    // Kartu yang menghadap pengunjung dimuat lebih dulu.
    const antre = isi.map((k, i) => ({ k, i })).sort((a, b) => aPos.getZ(b.i) - aPos.getZ(a.i));
    const pekerja = async () => {
      for (let j = antre.shift(); j; j = antre.shift()) {
        const { k, i } = j;
        let img = await muatFoto(k.gambar);
        if (!img) {
          await new Promise((z) => window.setTimeout(z, 900));
          img = await muatFoto(k.gambar);
        }
        if (img) {
          ga.clearRect((i % KOLOM) * SEL_W, Math.floor(i / KOLOM) * SEL_H, SEL_W, SEL_H);
          ga.drawImage(img, ...setKartu(i, img.naturalWidth, img.naturalHeight));
        }
        digambar.push(i); // gagal dua kali: kartu warnanya tetap dipakai supaya bola tidak bolong
      }
    };
    await Promise.all(Array.from({ length: 24 }, pekerja));
    window.clearInterval(unggah);
    kirim();
  };
  void muatKarya();

  /* ---------- Keadaan ---------- */
  const s = {
    pTuju: 0, p: 0, // gulir
    kunci: 1, // buka kunci dari intro/tarikan: 0 terkunci, 1 terbuka
    pintu: 0.62, // bukaan pintu dari intro/intip
    putar: 0, kecepatan: 0.0022,
    intip: false, tarik: false, sudutLalu: 0, bekasIntip: 0,
    miringX: 0, miringY: 0, tujuX: 0, tujuY: 0,
    guncang: 0, baut: -1,
    goda: 0, sorotGagang: false, godaLagi: 0,
    fase: 'intro' as 'intro' | 'siap',
    t0: performance.now(),
  };
  if (o.tenang()) {
    s.fase = 'siap';
    s.kunci = 0;
    s.pintu = 0;
  }

  const ukuran = { w: 1, h: 1, x: 0, y: 0, skala: 1 };
  const atur = () => {
    const w = o.kanvas.clientWidth || 1;
    const h = o.kanvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tinggi = 2 * 7.7 * Math.tan((18 * Math.PI) / 180);
    const lebar = tinggi * camera.aspect;
    ukuran.w = w;
    ukuran.h = h;
    if (camera.aspect > 1.05) {
      ukuran.skala = Math.min(1, (lebar * 0.55) / 4.3, (((w - o.kananTeks()) / w) * lebar) / 4.3);
      ukuran.x = lebar / 2 - 2.2 * ukuran.skala - Math.max(0, lebar * 0.012);
      ukuran.y = -0.1;
    } else {
      const kepala = 58;
      const ruangPx = Math.max(170, o.atasJudul() - kepala);
      ukuran.skala = Math.min((lebar * 0.94) / 4.4, ((ruangPx / h) * tinggi) / 4.4);
      ukuran.x = 0;
      ukuran.y = tinggi * (0.5 - (kepala + ruangPx / 2) / h);
    }
    matBola.uniforms.uRasio.value = camera.aspect;
    segar();
  };
  new ResizeObserver(atur).observe(o.kanvas);
  atur();

  /* ---------- Tarikan gagang dan pilihan karya ---------- */
  const v = new THREE.Vector3();
  const pusatLayar = () => {
    v.set(0, 0, 0.6).applyMatrix4(akar.matrixWorld).project(camera);
    return { x: (v.x * 0.5 + 0.5) * ukuran.w, y: (-v.y * 0.5 + 0.5) * ukuran.h };
  };
  const pxPerUnit = () => (ukuran.h / (2 * 7.7 * Math.tan((18 * Math.PI) / 180))) * ukuran.skala;
  const posisi = (e: PointerEvent) => {
    const b = o.kanvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const diGagang = (e: PointerEvent) => {
    if (s.fase !== 'siap' || s.p > 0.05 || s.pintu > 0.02) return false;
    const c = pusatLayar();
    const q = posisi(e);
    return Math.hypot(q.x - c.x, q.y - c.y) < 1.05 * pxPerUnit();
  };
  const karyaDi = (e: PointerEvent): number => {
    if (s.pintu < 0.85 || s.p > 0.05) return -1;
    const c = pusatLayar();
    const q = posisi(e);
    if (Math.hypot(q.x - c.x, q.y - c.y) > R_LUBANG * pxPerUnit() * 1.02) return -1;
    let pilih = -1;
    let zDepan = Infinity;
    for (let i = 0; i < JUMLAH_KARTU; i++) {
      if (!siapKartu[i]) continue;
      v.fromBufferAttribute(aPos, i).applyMatrix4(bola.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const z = -v.z;
      const f = (0.5 * ukuran.h) / Math.tan((camera.fov * Math.PI) / 360) / z;
      const dx = Math.abs(v.x * f + ukuran.w / 2 - q.x);
      const dy = Math.abs(-v.y * f + ukuran.h / 2 - q.y);
      if (dx < aUkur.getX(i) * 0.5 * f && dy < aUkur.getY(i) * 0.5 * f && z < zDepan) {
        zDepan = z;
        pilih = i;
      }
    }
    return pilih;
  };

  const sudut = (e: PointerEvent) => {
    const c = pusatLayar();
    const q = posisi(e);
    return Math.atan2(q.y - c.y, q.x - c.x);
  };
  const intip = (buka: boolean) => {
    if (s.fase !== 'siap') return;
    s.intip = buka;
    if (!buka) o.onPilih(null);
    if (o.tenang()) {
      s.kunci = s.pintu = buka ? 1 : 0;
      segar();
    }
    o.onIntip(buka);
  };

  o.kanvas.addEventListener('pointerdown', (e) => {
    if (diGagang(e)) {
      s.tarik = true;
      s.sudutLalu = sudut(e);
      o.kanvas.setPointerCapture(e.pointerId);
      o.kanvas.style.cursor = 'grabbing';
      return;
    }
    const k = karyaDi(e);
    if (k < 0 || !isi[k]) return;
    o.onPilih(isi[k]);
    // Di layar sentuh, ketukan pertama menampilkan nama kreator; tautannya ada di label.
    const tautan = isi[k].tautan;
    if (e.pointerType === 'mouse' && e.button === 0 && tautan) window.open(tautan, '_blank', 'noopener,noreferrer');
  });
  o.kanvas.addEventListener('pointermove', (e) => {
    s.tujuX = (e.clientX / window.innerWidth) * 2 - 1;
    s.tujuY = (e.clientY / window.innerHeight) * 2 - 1;
    if (s.tarik) {
      const a = sudut(e);
      let d = a - s.sudutLalu;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      s.sudutLalu = a;
      s.kunci = clamp(s.kunci + d / (Math.PI * 1.5));
      segar();
      if (s.kunci >= 1) {
        lepas(e);
        intip(true);
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const k = karyaDi(e);
      matBola.uniforms.uSorot.value = k;
      s.sorotGagang = diGagang(e);
      o.kanvas.style.cursor = k >= 0 && isi[k] ? 'pointer' : s.sorotGagang ? 'grab' : '';
      if (k >= 0 && isi[k]) o.onPilih(isi[k]);
    }
  });
  o.kanvas.addEventListener('pointerleave', () => (s.sorotGagang = false));
  const lepas = (e: PointerEvent) => {
    if (!s.tarik) return;
    s.tarik = false;
    o.kanvas.style.cursor = '';
    if (o.kanvas.hasPointerCapture(e.pointerId)) o.kanvas.releasePointerCapture(e.pointerId);
    if (o.tenang() && s.kunci < 1) {
      s.kunci = 0;
      segar();
    }
  };
  o.kanvas.addEventListener('pointerup', lepas);
  o.kanvas.addEventListener('pointercancel', lepas);
  // Di layar sentuh, gestur di atas gagang memutar gagang; di luar itu halaman tetap bisa digulir.
  o.kanvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t && diGagang({ clientX: t.clientX, clientY: t.clientY } as PointerEvent)) e.preventDefault();
  }, { passive: false });

  /* ---------- Gelung gambar ---------- */
  let tampak = true;
  new IntersectionObserver((en) => {
    tampak = en[0]?.isIntersecting ?? true;
    segar();
  }).observe(o.kanvas);

  let lalu = performance.now();
  const gambar = () => {
    const p = s.p;
    const bukaKunci = Math.max(s.kunci, halus(0.05, 0.28, p));
    const bukaPintu = Math.max(s.pintu, halus(0.26, 0.54, p));
    const masuk = halus(0.42, 0.8, p);
    const tengah = halus(0.02, 0.34, p);

    let terbuka = 0;
    batang.forEach((b, i) => {
      const k = halus(0, 1, clamp(bukaKunci * 2.4 - i * 0.2));
      b.position.x = -0.36 * k;
      if (k > 0.9) terbuka++;
    });
    if (terbuka !== s.baut) {
      s.baut = terbuka;
      o.onBaut(terbuka);
    }
    gagang.rotation.z = -bukaKunci * Math.PI * 1.5 - s.goda;
    cincin.rotation.z = Math.PI + bukaKunci * (Math.PI / 2);
    engsel.rotation.y = bukaPintu * 2.02;

    const sk = mix(ukuran.skala, 1, halus(0.2, 0.6, p));
    akar.scale.setScalar(sk);
    akar.position.set(ukuran.x * (1 - tengah), ukuran.y * (1 - tengah) + s.guncang * 0.03, 0);
    akar.rotation.set(s.miringY * 0.05 * (1 - masuk), s.miringX * 0.07 * (1 - masuk), 0);
    bayang.material.opacity = 1 - masuk;

    camera.position.z = mix(7.7, Z_BOLA, masuk);
    camera.fov = mix(36, 64, halus(0.55, 0.85, p));
    camera.updateProjectionMatrix();
    bola.rotation.y = s.putar + p * 2.2;
    bola.position.z = Z_BOLA + s.pintu * 0.9 * (1 - masuk);
    matBola.uniforms.uDalam.value = halus(0.62, 0.8, p);
    matBola.uniforms.uUkur.value = mix(1, 0.86, halus(0.62, 0.8, p));
    renderer.render(scene, camera);
  };

  const langkah = (now: number) => {
    requestAnimationFrame(langkah);
    const dt = Math.min(50, now - lalu) / 16.67;
    lalu = now;
    if (!tampak || document.hidden) return;
    const tenang = o.tenang();
    if (tenang) {
      if (s.fase === 'intro') {
        s.fase = 'siap';
        s.kunci = s.pintu = 0;
        o.onBanting();
        segar();
      }
      s.p = 0;
      s.guncang = s.miringX = s.miringY = 0;
      if (!perluGambar) return;
      perluGambar = false;
      kembangkan(1);
      gambar();
      return;
    }
    const k = (r: number) => 1 - Math.pow(1 - r, dt);
    kembangkan(k(0.14));
    if (s.fase === 'intro') {
      // Pintu menunggu sampai karya di depan terlihat, paling lama 2,2 detik.
      if (jumlahSiap < 18 && now - mulai < 2200) s.t0 = now;
      const t = (now - s.t0) / 1000;
      // Pintu menutup dengan berat, membanting, lalu gagang berputar dan tujuh baut mengunci.
      const tutup = clamp((t - 0.5) / 0.95);
      s.pintu = 0.62 * (1 - tutup * tutup * tutup);
      if (tutup >= 1 && s.guncang === 0 && s.kunci === 1) {
        s.guncang = 1;
        o.onBanting();
      }
      s.kunci = 1 - halus(1.6, 2.7, t);
      if (t > 2.7 || s.pTuju > 0.02) {
        if (s.pintu > 0) o.onBanting();
        s.fase = 'siap';
        s.kunci = s.pintu = 0;
      }
    } else if (s.intip) {
      s.kunci += (1 - s.kunci) * k(0.12);
      if (s.kunci > 0.96) s.pintu += (1 - s.pintu) * k(0.055);
      if (s.p > 0.08) intip(false);
    } else if (!s.tarik) {
      s.pintu += (0 - s.pintu) * k(0.1);
      if (s.pintu < 0.03) {
        if (s.pintu > 0) s.guncang = 0.5;
        s.pintu = 0;
        s.kunci += (0 - s.kunci) * k(0.09);
        if (s.kunci < 0.002) s.kunci = 0;
      }
    }
    // Gagang bergeser sedikit saat didekati, dan sesekali berderik sendiri selama belum disentuh.
    if (!s.godaLagi) s.godaLagi = now + 5500;
    const sisa = s.godaLagi - now;
    const derik = sisa < 0 && s.kunci === 0 && s.p < 0.03 ? Math.sin(-sisa / 45) * 0.075 * clamp(1 + sisa / 620) : 0;
    if (sisa < -620) s.godaLagi = now + 7000;
    s.goda += ((s.sorotGagang && !s.tarik && !s.intip ? 0.2 : 0) + derik - s.goda) * k(0.2);
    s.guncang *= -Math.pow(0.78, dt);
    if (Math.abs(s.guncang) < 0.01) s.guncang = 0;
    s.p += (s.pTuju - s.p) * k(0.13);
    s.miringX += (s.tujuX - s.miringX) * k(0.06);
    s.miringY += (s.tujuY - s.miringY) * k(0.06);
    s.putar += s.kecepatan * dt;
    gambar();
  };

  // Kerangka pertama digambar setelah font siap, karena angka tahun dan ukiran memakai Archivo.
  const mulai = performance.now();
  s.t0 = mulai;
  requestAnimationFrame(langkah);

  return {
    gulir: (p) => {
      s.pTuju = p;
    },
    intip,
    segarkan: () => {
      segar();
    },
  };
}
