// Podgląd 3D bez AR: model na swoim rzucie, obracany myszą lub palcem.
// Używany przez podglad.html (prace z wystawy) i dodaj.html (sprawdzenie pracy przed oddaniem).
// Wymaga wcześniej wczytanego A-Frame (aframe.min.js).
import { htmlModelu, DEKODERY } from './wspolne.js';
import './swiatlo.js';

// Półprzezroczystość modelu — do sprawdzenia, czy ściany pokrywają się z rzutem
if (!AFRAME.components.przezroczystosc) AFRAME.registerComponent('przezroczystosc', {
  schema: { type: 'number', default: 1 },
  init() { this.el.addEventListener('model-loaded', () => this.update()); },
  update() {
    const mesh = this.el.getObject3D('mesh'); if (!mesh) return;
    mesh.traverse((o) => {
      if (!o.material) return;
      [].concat(o.material).forEach((m) => {
        if (m.userData.przezr === undefined) m.userData.przezr = { transparent: m.transparent, opacity: m.opacity };
        const p = this.data < 1;
        m.transparent = p || m.userData.przezr.transparent;
        m.opacity = p ? this.data : m.userData.przezr.opacity;
        m.depthWrite = !p; m.needsUpdate = true;
      });
    });
  },
});

// Obracanie kamery wokół znacznika (oś Z = w górę, prostopadle do kartki)
if (!AFRAME.components.orbita) AFRAME.registerComponent('orbita', {
  init() {
    this.az = 0;                 // obrót wokół modelu (0 = patrzymy od dołu kartki, czyli od południa)
    this.el_ = 35;               // wysokość kamery nad kartką, w stopniach
    this.zoom = 1;
    this.fov = 40;
    this.auto = true;            // powolne samoczynne obracanie do pierwszego dotknięcia
    this.wskazniki = new Map();
    const cam = this.el.object3D;
    cam.up.set(0, 0, 1);

    const canvas = this.el.sceneEl.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.auto = false;
      canvas.setPointerCapture(e.pointerId);
      this.wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.wskazniki.get(e.pointerId); if (!p) return;
      if (this.wskazniki.size === 1) {
        this.az -= (e.clientX - p.x) * 0.4;
        this.ustawWysokosc(this.el_ + (e.clientY - p.y) * 0.3);
      } else if (this.wskazniki.size === 2) {
        const [a, b] = [...this.wskazniki.values()];
        const przed = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const po = Math.hypot(a.x - b.x, a.y - b.y);
        if (przed > 0 && po > 0) this.ustawZoom(this.zoom * przed / po);
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const koniec = (e) => this.wskazniki.delete(e.pointerId);
    canvas.addEventListener('pointerup', koniec);
    canvas.addEventListener('pointercancel', koniec);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault(); this.auto = false;
      this.ustawZoom(this.zoom * Math.exp(e.deltaY * 0.001));
    }, { passive: false });
  },
  ustawWysokosc(st) {
    this.el_ = Math.min(89.9, Math.max(5, st));
    if (this.el_ < 89 && this.fov < 10) this.fov = 40; // z widoku "z góry" wracamy do zwykłej perspektywy
  },
  ustawZoom(z) { this.zoom = Math.min(3, Math.max(0.3, z)); },
  widok(nazwa) {
    this.auto = false;
    if (nazwa === 'gora') { this.az = 0; this.el_ = 89.9; this.fov = 2.2; this.zoom = 1; }
    else { this.az = 0; this.el_ = 35; this.fov = 40; this.zoom = 1; }
  },
  tick(t, dt) {
    if (this.auto && dt) this.az += dt * 0.006;
    // Odległość dobrana tak, by kartka mieściła się w kadrze przy każdym kącie widzenia
    const r = 0.75 * this.zoom / Math.tan(THREE.MathUtils.degToRad(this.fov / 2));
    const a = THREE.MathUtils.degToRad(this.az), e = THREE.MathUtils.degToRad(this.el_);
    const cam = this.el.object3D;
    cam.position.set(r * Math.cos(e) * Math.sin(a), -r * Math.cos(e) * Math.cos(a), r * Math.sin(e));
    cam.lookAt(0, 0, 0);
    cam.rotateY(Math.PI); // lookAt zwykłego obiektu kieruje na cel oś +Z, a kamera patrzy wzdłuż −Z
    const c = this.el.components.camera.camera;
    const near = Math.max(0.01, r - 3), far = r + 10;
    if (c.fov !== this.fov || c.near !== near || c.far !== far) {
      c.fov = this.fov; c.near = near; c.far = far; c.updateProjectionMatrix();
    }
  },
});

/*
  Wstawia scenę podglądu do elementu kontener (domyślnie cała strona).
  praca: { model, znacznik, szerokoscZnacznika, srodekZnacznika, obrot } — adresy mogą być blob: (pliki z dysku).
  osadzona: true = scena w ramce strony (dodaj.html), false = na cały ekran (podglad.html).
  Zwraca { scena, widok(nazwa), przezroczysty(bool), model: Promise<obiekt THREE modelu> }.
*/
export async function pokazPodglad(praca, { kontener = document.body, osadzona = false } = {}) {
  const img = new Image();
  img.src = praca.znacznik;
  await img.decode();
  const h = img.naturalHeight / img.naturalWidth; // proporcje znacznika (zwykle 1)
  const grubosc = 0.02;                            // grubość podstawki (w szerokościach znacznika)

  kontener.insertAdjacentHTML('beforeend', `
    <a-scene ${osadzona ? 'embedded' : ''} renderer="colorManagement: true; antialias: true; toneMapping: ACESFilmic; exposure: 0.85" otoczenie="jasnosc: 1; gora: z" vr-mode-ui="enabled: false" xr-mode-ui="enabled: false"
             loading-screen="enabled: false" light="defaultLightsEnabled: false" shadow="type: pcfsoft" background="color: #e9e7e2" ${DEKODERY}>
      <a-entity camera look-controls="enabled: false" wasd-controls="enabled: false" orbita></a-entity>

      <!-- Miękkie światło z mapy otoczenia (swiatlo.js) + łagodne słońce rzucające cień -->
      <a-entity light="type: directional; intensity: 1; castShadow: true; shadowMapWidth: 2048; shadowMapHeight: 2048;
                       shadowCameraLeft: -0.8; shadowCameraRight: 0.8; shadowCameraTop: 0.8; shadowCameraBottom: -0.8;
                       shadowCameraNear: 0.1; shadowCameraFar: 5; shadowBias: -0.0005"
                position="0.6 -0.8 1.5"></a-entity>

      <!-- Podstawka: rysunek znacznika na cienkiej płycie -->
      <a-plane width="1" height="${h}" position="0 0 0.0005" shadow="receive: true"
               material="roughness: 1; metalness: 0"></a-plane>
      <a-box width="1" height="${h}" depth="${grubosc}" position="0 0 ${-grubosc / 2}" color="#f4f2ee"></a-box>

      ${htmlModelu(praca, 'przezroczystosc="1" shadow="cast: true; receive: true"')}
    </a-scene>`);
  const scena = kontener.lastElementChild;
  // Teksturę podajemy obiektem, nie przez <a-assets> — działa też z adresem blob:
  scena.querySelector('a-plane').setAttribute('material', 'src', img);
  const ent = scena.querySelector('a-entity[gltf-model]');
  const model = new Promise((ok, blad) => {
    ent.addEventListener('model-loaded', () => ok(ent.getObject3D('mesh')));
    ent.addEventListener('model-error', () => blad(new Error('Nie można wczytać modelu .glb')));
  });
  const orbita = () => scena.querySelector('[orbita]').components.orbita;
  return {
    scena, model, proporcja: h,
    widok: (nazwa) => orbita().widok(nazwa),
    przezroczysty: (tak) => ent.setAttribute('przezroczystosc', tak ? 0.55 : 1),
  };
}
