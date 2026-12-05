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

// Orientacja telefonu z czujników (deviceorientation, jak w DeviceOrientationControls z three.js).
// delta() zwraca obrót świata widziany z kamery od poprzedniej klatki — model „trzyma się” kartki,
// gdy tracker nie nadąża albo zgubi znacznik (np. pod ostrym kątem).
class Zyroskop {
  constructor(wlaczony) {
    this.aktywny = false;
    this.q = new THREE.Quaternion(); this.poprzedni = null; this.zdarzenie = null;
    if (!wlaczony || !window.DeviceOrientationEvent) return;
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null || e.beta === null) return;
      this.zdarzenie = e;
      if (!this.aktywny) { this.aktywny = true; document.getElementById('zgoda-zyro')?.remove(); }
    });
    // iPhone (a nowsze przeglądarki też) pytają o zgodę na czujniki — można o nią poprosić tylko po stuknięciu
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const popros = () => DeviceOrientationEvent.requestPermission().catch(() => {});
      popros();
      window.addEventListener('pointerup', popros, { once: true });
      setTimeout(() => {
        if (this.aktywny || document.getElementById('zgoda-zyro')) return;
        document.getElementById('info')?.insertAdjacentHTML('beforeend',
          '<span class="wskazowka" id="zgoda-zyro">Stuknij ekran, aby model stabilniej trzymał się kartki (zgoda na czujniki ruchu).</span>');
      }, 1500);
    }
  }
  orientacja(e) {
    const r = THREE.MathUtils.degToRad;
    const ekran = r((screen.orientation && screen.orientation.angle) || window.orientation || 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'));
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));          // kamera patrzy z tyłu telefonu
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ekran));
    return q;
  }
  delta() {
    if (!this.aktywny) return null;
    const teraz = this.orientacja(this.zdarzenie);
    const pop = this.poprzedni || teraz;
    this.poprzedni = teraz;
    // punkt stały w świecie: p_kamera = q⁻¹ · p_świat  →  p_teraz = q_teraz⁻¹ · q_pop · p_pop
    return new THREE.Matrix4().makeRotationFromQuaternion(teraz.clone().invert().multiply(pop));
  }
}

// Cały rzut + wycinki (FRAGMENTY) w jednym pliku .mind. Pod każdym znacznikiem stoi pusta kotwica;
// jeden wspólny model ustawiamy według kotwicy, która jest właśnie śledzona.
// Do tego zamrażanie obrazu i oglądanie modelu palcami.
AFRAME.registerComponent('ar-sterowanie', {
  schema: {
    model: { type: 'selector' },
    zyroskop: { default: true },   // fuzja z żyroskopem
    zaufanie: { default: 0.3 },    // 0–1: jak mocno każdy pomiar trackera poprawia pozycję (mniej = gładziej)
    trzymaj: { default: 1.5 },     // sekundy: jak długo model zostaje po zgubieniu znacznika (tylko z żyroskopem)
  },

  init() {
    this.aktywny = -1;
    this.zamrozone = false;
    this.kotwice = [...this.el.querySelectorAll('[mindar-image-target]')];
    this.modelObj = this.data.model.object3D;
    this.modelObj.visible = false;
    this.modelObj.matrixAutoUpdate = false;
    this.poza = new THREE.Matrix4();
    this.widoczny = false;
    this.ostatniPomiar = 0;
    this.nowyPomiar = this.kotwice.map(() => false);
    this.kotwice.forEach((k, i) => k.addEventListener('targetUpdate', () => (this.nowyPomiar[i] = true)));
    this.zyro = new Zyroskop(this.data.zyroskop);
    this.przycisk = document.getElementById('zatrzymaj');
    this.pomoc = document.getElementById('pomoc-gesty');
    this.przycisk.onclick = () => (this.zamrozone ? this.wznow() : this.zamroz());
    this.gesty();
  },

  mindar() { return this.el.systems['mindar-image-system']; },

  // Który znacznik prowadzi model: najpierw ten, który jest naprawdę śledzony w tej klatce,
  // potem ten, który jeszcze „trzyma” model po chwilowej utracie (klatkiDoUkrycia).
  // Pozycję modelu liczymy sami (fuzja z żyroskopem), więc model nie siedzi w kotwicy, tylko obok niej.
  tick(t) {
    if (this.zamrozone) return;
    const sys = this.mindar(), c = sys.controller;
    const st = c && c.trackingStates;
    if (!st) return;
    let akt = st.findIndex((s) => s.showing && s.isTracking);
    if (akt === -1) akt = st[this.aktywny] && st[this.aktywny].showing ? this.aktywny : st.findIndex((s) => s.showing);
    if (akt !== -1 && akt !== this.aktywny) this.fragment = this.macierzFragmentu(akt, c);
    if (akt !== -1) this.aktywny = akt;

    const sledzony = akt !== -1 && st[akt].isTracking;
    const nowyPomiar = sledzony && this.nowyPomiar[akt];
    this.nowyPomiar.fill(false);
    const R = this.zyro.delta();             // obrót telefonu od poprzedniej klatki (null = brak żyroskopu)

    if (nowyPomiar) {
      const pomiar = this.kotwice[akt].object3D.matrix.clone().multiply(this.fragment);
      if (!this.widoczny || !R) this.poza.copy(pomiar);
      else this.poza.premultiply(R), this.polacz(this.poza, pomiar);
      this.ostatniPomiar = t;
    } else if (this.widoczny && R) {
      this.poza.premultiply(R);              // brak nowego pomiaru: model trzyma się kartki dzięki żyroskopowi
    } else if (this.widoczny && akt !== -1) {
      this.poza.copy(this.kotwice[akt].object3D.matrix).multiply(this.fragment); // bez żyroskopu: jak dotąd
    }

    // Ukrywanie: z żyroskopem po czasie trzymaniaPoZgubieniu, bez niego — jak MindAR (klatkiDoUkrycia)
    const widoczny = this.zyro.aktywny
      ? (sledzony || (this.widoczny && t - this.ostatniPomiar < this.data.trzymaj * 1000))
      : akt !== -1;
    if (widoczny && !this.widoczny && !nowyPomiar) { /* czekamy na pierwszy pomiar */ }
    else this.widoczny = widoczny;
    this.ustawModel();
    if (this.widoczny) sys.ui.hideScanning(); else if (akt === -1) sys.ui.showScanning();
    this.przycisk.hidden = !this.widoczny;
  },

  ustawModel() {
    this.modelObj.visible = this.widoczny;
    this.modelObj.matrix.copy(this.poza);
    this.modelObj.matrixWorldNeedsUpdate = true;
  },

  // Filtr komplementarny: żyroskop daje szybki, gładki obrót, tracker poprawia go powoli.
  // Mały błąd (drgania) → mała poprawka; duży (np. pierwszy pomiar po zgubieniu) → od razu pomiar.
  polacz(poza, pomiar) {
    const p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3();
    const p2 = new THREE.Vector3(), q2 = new THREE.Quaternion(), s2 = new THREE.Vector3();
    poza.decompose(p1, q1, s1); pomiar.decompose(p2, q2, s2);
    const blad = Math.max(p1.distanceTo(p2) / p2.length(), q1.angleTo(q2) / 0.5);
    const a = Math.min(1, this.data.zaufanie + blad * 2);
    p1.lerp(p2, a); q1.slerp(q2, a); s1.lerp(s2, a);
    poza.compose(p1, q1, s1);
  },

  macierzFragmentu(i, controller) {
    const [w0, h0] = controller.markerDimensions[0];
    const t = transformacjaFragmentu(FRAGMENTY[i] || FRAGMENTY[0], h0 / w0);
    return new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, 0), new THREE.Quaternion(), new THREE.Vector3(t.skala, t.skala, t.skala));
  },

  zamroz() {
    if (!this.widoczny) return;
    this.mindar().pause();                 // zatrzymuje wideo i śledzenie; model zostaje w ostatniej pozycji
    this.zamrozone = true;
    this.m0 = this.poza.clone();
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
    this.widoczny = false; this.aktywny = -1;
    this.ustawModel();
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
    this.modelObj.matrix.copy(m);
    this.modelObj.matrixWorldNeedsUpdate = true;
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
