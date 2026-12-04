// Komponenty A-Frame dla ar.html: lżejsze renderowanie, przełączanie fragmentów znacznika, przycisk „Zatrzymaj”.
// Plik trzeba zaimportować przed wstawieniem <a-scene> (komponenty muszą być zarejestrowane wcześniej).
import { FRAGMENTY, transformacjaFragmentu } from './wspolne.js';

const THREE = AFRAME.THREE;

// Gęstość płótna: A-Frame renderuje w natywnej gęstości ekranu (na telefonie 3×, przycięte do 1920 px),
// czyli kilka razy więcej pikseli, niż widać. Ograniczenie zostawia GPU dla trackera.
// Obraz z kamery to osobny element <video>, więc jego ostrość się nie zmienia.
// Wbudowany limit A-Frame (maxCanvasWidth/Height) jest w ar.html wyłączony, żeby oba limity się nie mnożyły.
AFRAME.registerComponent('gestosc-ekranu', {
  schema: { type: 'number', default: 1.5 },
  init() {
    const ustaw = () => {
      const r = this.el.renderer;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.data));
      this.el.resize();
    };
    if (this.el.renderer) ustaw(); else this.el.addEventListener('renderstart', ustaw, { once: true });
  },
});

// Szkło z Rhino (KHR_materials_transmission z transmisją > 0) zmusza three.js do renderowania
// sceny dwa razy na klatkę. Zamieniamy je na zwykłą przezroczystość.
AFRAME.registerComponent('lekkie-materialy', {
  init() {
    this.el.addEventListener('model-loaded', (e) => e.detail.model.traverse((o) => {
      [].concat(o.material || []).forEach((m) => {
        if (m.transmission > 0) {
          m.transmission = 0; m.transparent = true;
          m.opacity = Math.min(m.opacity, 0.35); m.depthWrite = false; m.needsUpdate = true;
        }
      });
    }));
  },
});

// Cały rzut + wycinki (FRAGMENTY) w jednym pliku .mind. Pod każdym znacznikiem stoi pusta kotwica;
// jeden wspólny model przenosimy do kotwicy, która jest właśnie śledzona.
// Do tego zamrażanie obrazu i oglądanie modelu palcami.
AFRAME.registerComponent('ar-sterowanie', {
  schema: { model: { type: 'selector' } },

  init() {
    this.aktywny = -1;
    this.zamrozone = false;
    this.kotwice = [...this.el.querySelectorAll('[mindar-image-target]')];
    this.modelObj = this.data.model.object3D;
    this.modelObj.visible = false;
    this.przycisk = document.getElementById('zatrzymaj');
    this.pomoc = document.getElementById('pomoc-gesty');
    this.przycisk.onclick = () => (this.zamrozone ? this.wznow() : this.zamroz());
    this.gesty();
  },

  mindar() { return this.el.systems['mindar-image-system']; },

  // Który znacznik pokazuje model: najpierw ten, który jest naprawdę śledzony w tej klatce,
  // potem ten, który jeszcze „trzyma” model po chwilowej utracie (klatkiDoUkrycia).
  tick() {
    if (this.zamrozone) return;
    const c = this.mindar().controller;
    const st = c && c.trackingStates;
    if (!st) return;
    let akt = st.findIndex((s) => s.showing && s.isTracking);
    if (akt === -1) akt = st[this.aktywny] && st[this.aktywny].showing ? this.aktywny : st.findIndex((s) => s.showing);
    if (akt !== this.aktywny) this.przenies(akt, c);
    this.przycisk.hidden = akt === -1;
  },

  przenies(i, controller) {
    this.aktywny = i;
    if (i === -1) { this.modelObj.visible = false; return; }
    const [w0, h0] = controller.markerDimensions[0];
    const t = transformacjaFragmentu(FRAGMENTY[i] || FRAGMENTY[0], h0 / w0);
    this.modelObj.position.set(t.x, t.y, 0);
    this.modelObj.scale.setScalar(t.skala);
    this.kotwice[i].object3D.add(this.modelObj);
    this.modelObj.visible = true;
  },

  zamroz() {
    if (this.aktywny === -1) return;
    this.mindar().pause();                 // zatrzymuje wideo i śledzenie; kotwica zostaje w ostatniej pozycji
    this.zamrozone = true;
    this.kotwica = this.kotwice[this.aktywny].object3D;
    this.m0 = this.kotwica.matrix.clone();
    this.az = 0; this.nachylenie = 0; this.zoom = 1;
    this.przycisk.textContent = 'Wznów';
    this.przycisk.disabled = true; setTimeout(() => (this.przycisk.disabled = false), 500); // podwójne stuknięcie psuje pętlę MindAR
    this.pomoc.hidden = false;
    this.el.canvas.style.touchAction = 'none';
  },

  wznow() {
    this.zamrozone = false;
    this.wskazniki.clear();
    // Ukryj kotwice: MindAR po wznowieniu zaczyna wyszukiwanie od nowa i sam ich nie wyzeruje.
    this.kotwice.forEach((k) => k.components['mindar-image-target'].updateWorldMatrix(null));
    this.przenies(-1);
    this.przycisk.textContent = 'Zatrzymaj';
    this.przycisk.disabled = true; setTimeout(() => (this.przycisk.disabled = false), 500);
    this.pomoc.hidden = true;
    this.el.canvas.style.touchAction = '';
    this.mindar().unpause();
  },

  // Obrót: przeciąganie w poziomie obraca model wokół osi prostopadłej do kartki,
  // w pionie przechyla go. Dwa palce (lub kółko myszy) przybliżają.
  odswiez() {
    const m = this.m0.clone();
    m.multiply(new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(this.az)));
    const srodek = new THREE.Vector3().setFromMatrixPosition(this.m0);
    const przechyl = new THREE.Matrix4().makeTranslation(srodek.x, srodek.y, srodek.z)
      .multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(this.nachylenie)))
      .multiply(new THREE.Matrix4().makeTranslation(-srodek.x, -srodek.y, -srodek.z));
    m.premultiply(przechyl);
    // Przybliżenie: przesuwamy model wzdłuż promienia do kamery — środek zostaje w tym samym miejscu ekranu.
    m.elements[12] /= this.zoom; m.elements[13] /= this.zoom; m.elements[14] /= this.zoom;
    this.kotwica.matrix.copy(m);
  },

  gesty() {
    this.wskazniki = new Map();
    const canvas = this.el.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.zamrozone) return;
      canvas.setPointerCapture(e.pointerId);
      this.wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.wskazniki.get(e.pointerId);
      if (!p || !this.zamrozone) return;
      if (this.wskazniki.size === 1) {
        this.az += (e.clientX - p.x) * 0.4;
        this.nachylenie = Math.max(-80, Math.min(80, this.nachylenie + (e.clientY - p.y) * 0.3));
      } else if (this.wskazniki.size === 2) {
        const [a, b] = [...this.wskazniki.values()];
        const przed = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const po = Math.hypot(a.x - b.x, a.y - b.y);
        if (przed > 0 && po > 0) this.zoom = Math.max(0.5, Math.min(4, this.zoom * po / przed));
      }
      p.x = e.clientX; p.y = e.clientY;
      this.odswiez();
    });
    const koniec = (e) => this.wskazniki.delete(e.pointerId);
    canvas.addEventListener('pointerup', koniec);
    canvas.addEventListener('pointercancel', koniec);
    canvas.addEventListener('wheel', (e) => {
      if (!this.zamrozone) return;
      e.preventDefault();
      this.zoom = Math.max(0.5, Math.min(4, this.zoom * Math.exp(-e.deltaY * 0.001)));
      this.odswiez();
    }, { passive: false });
  },
});

// Licznik klatek śledzenia (ile obrazów z kamery na sekundę przetwarza MindAR) — tylko z ?stats=1.
AFRAME.registerComponent('licznik-sledzenia', {
  init() {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:0;right:0;z-index:20;padding:4px 8px;background:rgba(0,0,0,.6);color:#0f0;font:12px monospace';
    document.body.appendChild(el);
    this.el.addEventListener('arReady', () => {
      const c = this.el.systems['mindar-image-system'].controller;
      const oryginal = c.onUpdate;
      let n = 0, t0 = performance.now();
      c.onUpdate = (d) => {
        if (d.type === 'processDone' && ++n && performance.now() - t0 > 1000) {
          const st = c.trackingStates.findIndex((s) => s.isTracking);
          el.textContent = `śledzenie: ${(n * 1000 / (performance.now() - t0)).toFixed(1)} kl/s · znacznik: ${st === -1 ? '—' : st}`;
          n = 0; t0 = performance.now();
        }
        oryginal(d);
      };
    });
  },
});
