// Komponenty A-Frame dla ar.html: lżejsze renderowanie, przełączanie fragmentów znacznika, przycisk „Zatrzymaj”.
// Plik trzeba zaimportować przed wstawieniem <a-scene> (komponenty muszą być zarejestrowane wcześniej).
import { FRAGMENTY, transformacjaFragmentu } from './wspolne.js';

const THREE = AFRAME.THREE;
// Zmieniaj przy każdej zmianie — widać ją w ar.html?...&stats=1, więc wiadomo, czy telefon nie trzyma starej wersji
export const WERSJA = '2026-12-05e';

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
// Trzymamy historię z ostatnich 2 s, bo obraz z kamery (i pomiar trackera) jest spóźniony względem
// czujników — porównujemy więc pomiar z orientacją telefonu z chwili, gdy klatka była nagrana.
// Opóźnienie kamery i zgodność osi kalibrują się same z ruchu telefonu (kalibruj()).
const OPOZNIENIA = [0, 25, 50, 75, 100, 125, 150, 200, 250];  // ms — kandydaci na opóźnienie kamery
class Zyroskop {
  constructor(wlaczony) {
    this.aktywny = false;      // przychodzą dane z czujników
    this.niezgodny = false;    // czujniki nie zgadzają się z trackerem — fuzja wyłączona
    this.opoznienie = 50;      // ms, poprawiane przez kalibruj()
    this.historia = [];        // { t, q }
    this.pomiary = [];         // { t, q } — obroty z trackera do kalibracji
    this.bledy = OPOZNIENIA.map(() => 0); this.obrot = 0; this.probki = 0;
    if (!wlaczony || !window.DeviceOrientationEvent) return;
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null || e.beta === null) return;
      // Czas odbioru, nie e.timeStamp — Safari bywa niezgodny z performance.now()
      const t = performance.now();
      if (window.DIAG) window.DIAG.zyro.push([+t.toFixed(1), e.timeStamp, e.alpha, e.beta, e.gamma, (screen.orientation && screen.orientation.angle) ?? window.orientation]);
      this.historia.push({ t, q: this.orientacja(e) });
      while (this.historia.length > 2 && t - this.historia[0].t > 2000) this.historia.shift();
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

  get dziala() { return this.aktywny && !this.niezgodny; }

  orientacja(e) {
    const r = THREE.MathUtils.degToRad;
    const ekran = r((screen.orientation && screen.orientation.angle) || window.orientation || 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'));
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));          // kamera patrzy z tyłu telefonu
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ekran));
    return q;
  }

  // Orientacja telefonu w chwili t (ms, jak performance.now), z interpolacją
  w(t) {
    const h = this.historia;
    if (!h.length) return new THREE.Quaternion();
    if (t <= h[0].t) return h[0].q.clone();
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].t <= t) {
        if (i === h.length - 1) return h[i].q.clone();
        const k = (t - h[i].t) / (h[i + 1].t - h[i].t);
        return h[i].q.clone().slerp(h[i + 1].q, k);
      }
    }
  }

  // Obrót punktów w układzie kamery między orientacjami qa → qb (punkt stały w świecie: p = q⁻¹·p_świat)
  static obrot(qa, qb) { return qb.clone().invert().multiply(qa); }

  // Kalibracja z par pomiarów trackera: obrót kartki widziany przez tracker musi się zgadzać
  // z obrotem telefonu z czujników. Wybieramy opóźnienie, przy którym zgadza się najlepiej;
  // jeśli nie zgadza się wcale (np. złe osie w danej przeglądarce), wyłączamy fuzję.
  kalibruj(t, qPomiaru) {
    this.pomiary.push({ t, q: qPomiaru.clone() });
    while (this.pomiary.length && t - this.pomiary[0].t > 600) this.pomiary.shift();
    const a = this.pomiary.find((p) => t - p.t >= 150);
    if (!a || !this.aktywny) return;
    const sledzony = qPomiaru.clone().multiply(a.q.clone().invert());   // Q_b · Q_a⁻¹
    const katSled = 2 * Math.acos(Math.min(1, Math.abs(sledzony.w)));
    if (katSled < THREE.MathUtils.degToRad(3)) return;                  // za mały ruch, nic nie wnosi
    const zanik = 0.9;
    OPOZNIENIA.forEach((L, i) => {
      const zyro = Zyroskop.obrot(this.w(a.t - L), this.w(t - L));
      this.bledy[i] = this.bledy[i] * zanik + zyro.angleTo(sledzony);
    });
    this.obrot = this.obrot * zanik + katSled;
    this.probki++;
    this.pomiary = this.pomiary.filter((p) => p.t > a.t);               // pary się nie nakładają
    if (this.probki < 8) return;
    let najl = 0;
    this.bledy.forEach((b, i) => { if (b < this.bledy[najl]) najl = i; });
    this.opoznienie = OPOZNIENIA[najl];
    this.zgodnosc = 1 - this.bledy[najl] / this.obrot;                  // 1 = idealnie, 0 = brak związku
    if (this.zgodnosc < 0.4) this.niezgodny = true;
    else if (this.zgodnosc > 0.6) this.niezgodny = false;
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
    this.czasKlatki = 0;
    this.mRef = null; this.qRef = new THREE.Quaternion();
    this.nowyPomiar = this.kotwice.map(() => 0);   // czas odczytu klatki, z której pochodzi nowy pomiar (0 = brak)
    this.kotwice.forEach((k, i) => k.addEventListener('targetUpdate', () => (this.nowyPomiar[i] = this.czasKlatki || performance.now())));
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
  tick() {
    if (this.zamrozone) return;
    const sys = this.mindar(), c = sys.controller;
    const st = c && c.trackingStates;
    if (!st) return;
    this.podepnij(c);
    const zyro = this.zyro, fuzja = zyro.dziala;
    this.filtrMindAR(st, !fuzja);

    let akt = st.findIndex((s) => s.showing && s.isTracking);
    if (akt === -1) akt = st[this.aktywny] && st[this.aktywny].showing ? this.aktywny : st.findIndex((s) => s.showing);
    if (akt !== -1 && akt !== this.aktywny) this.fragment = this.macierzFragmentu(akt, c);
    if (akt !== -1) this.aktywny = akt;

    const sledzony = akt !== -1 && st[akt].isTracking;
    const czasPomiaru = sledzony ? this.nowyPomiar[akt] : 0;
    this.nowyPomiar.fill(0);
    const teraz = performance.now();

    if (czasPomiaru) {
      const pomiar = this.kotwice[akt].object3D.matrix.clone().multiply(this.fragment);
      const qPomiaru = new THREE.Quaternion();
      pomiar.decompose(new THREE.Vector3(), qPomiaru, new THREE.Vector3());   // macierz ma też skalę
      zyro.kalibruj(czasPomiaru, qPomiaru);
      if (window.DIAG) window.DIAG.pomiary.push([+czasPomiaru.toFixed(1), +teraz.toFixed(1), akt, fuzja,
        [...this.kotwice[akt].object3D.matrix.elements].map((v) => +v.toFixed(4))]);
      const qKlatki = zyro.w(czasPomiaru - zyro.opoznienie);   // orientacja telefonu, gdy klatka była nagrana
      if (fuzja && this.widoczny && this.fuzjaPoprzednio) {
        const przewidziana = this.mRef.clone().premultiply(new THREE.Matrix4().makeRotationFromQuaternion(Zyroskop.obrot(this.qRef, qKlatki)));
        this.mRef = this.polacz(przewidziana, pomiar);
      } else this.mRef = pomiar;
      this.qRef = qKlatki;
      this.ostatniPomiar = teraz;
    }
    this.fuzjaPoprzednio = fuzja;

    // Widoczność: z żyroskopem model zostaje jeszcze „trzymaj” s po zgubieniu; bez niego — jak w MindAR
    const widoczny = this.mRef && (fuzja
      ? sledzony || (this.widoczny && teraz - this.ostatniPomiar < this.data.trzymaj * 1000)
      : akt !== -1);
    this.widoczny = !!widoczny && (this.widoczny || !!czasPomiaru);
    if (this.widoczny) {
      if (fuzja) {
        // Model przesunięty o obrót telefonu od ostatniego pomiaru — z tym samym opóźnieniem co obraz kamery
        const R = Zyroskop.obrot(this.qRef, zyro.w(teraz - zyro.opoznienie));
        this.poza.copy(this.mRef).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(R));
      } else if (akt !== -1) {
        this.poza.copy(this.kotwice[akt].object3D.matrix).multiply(this.fragment);
      }
    }
    this.ustawModel();
    if (this.widoczny) sys.ui.hideScanning(); else if (akt === -1) sys.ui.showScanning();
    this.przycisk.hidden = !this.widoczny;
  },

  // Czas odczytu klatki z kamery: MindAR czyta klatkę na początku obiegu, a pozę podaje na końcu
  podepnij(c) {
    if (c._podpiete) return;
    c._podpiete = true;
    const wczytaj = c.inputLoader.loadInput.bind(c.inputLoader);
    c.inputLoader.loadInput = (x) => { this.czasKlatki = performance.now(); return wczytaj(x); };
  },

  // Z żyroskopem wyłączamy wygładzanie MindAR (cf/beta) — dodaje opóźnienie, a wygładzaniem zajmuje się fuzja
  filtrMindAR(st, wlaczony) {
    st.forEach((s) => {
      if (!s.filter) return;
      if (!wlaczony && !s.filter.bez) s.filter = { bez: true, oryginal: s.filter, filter: (t, m) => m, reset() {} };
      else if (wlaczony && s.filter.bez) { s.filter = s.filter.oryginal; s.filter.reset(); }
    });
  },

  ustawModel() {
    this.modelObj.visible = this.widoczny;
    this.modelObj.matrix.copy(this.poza);
    this.modelObj.matrixWorldNeedsUpdate = true;
  },

  // Filtr komplementarny: obrót z żyroskopu jest dokładny na krótką metę, więc tracker poprawia go
  // powoli (połowa wagi); położenie poprawiamy szybciej, bo żyroskop nie widzi przesunięcia telefonu.
  // Duży błąd (np. pierwszy pomiar po zgubieniu) → od razu pomiar.
  polacz(przewidziana, pomiar) {
    const p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3();
    const p2 = new THREE.Vector3(), q2 = new THREE.Quaternion(), s2 = new THREE.Vector3();
    przewidziana.decompose(p1, q1, s1); pomiar.decompose(p2, q2, s2);
    const z = this.data.zaufanie;
    const bladP = p1.distanceTo(p2) / p2.length(), bladQ = q1.angleTo(q2);
    const aP = Math.min(1, z + Math.max(0, bladP - 0.01) * 10);                  // >~8% odległości → od razu
    const aQ = Math.min(1, z / 2 + Math.max(0, bladQ - 0.035) * 3);              // >~20° → od razu
    p1.lerp(p2, aP); q1.slerp(q2, aQ); s1.lerp(s2, aP);
    return new THREE.Matrix4().compose(p1, q1, s1);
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
    this.widoczny = false; this.aktywny = -1; this.mRef = null;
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
    // Na dole, nad przyciskiem Zatrzymaj — u góry zasłaniał go panel „Framerate” z A-Frame
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(var(--wys-info, 64px) + 72px);z-index:12;padding:4px 8px;background:rgba(0,0,0,.6);color:#0f0;font:12px monospace';
    document.body.appendChild(el);
    this.przyciskDiagnostyki();
    this.el.addEventListener('arReady', () => {
      const c = this.el.systems['mindar-image-system'].controller;
      const oryginal = c.onUpdate;
      let n = 0, t0 = performance.now();
      c.onUpdate = (d) => {
        if (d.type === 'processDone' && ++n && performance.now() - t0 > 1000) {
          const st = c.trackingStates.findIndex((s) => s.isTracking);
          const z = this.el.components['ar-sterowanie'].zyro;
          const zt = !z.aktywny ? 'brak' : z.zgodnosc === undefined ? `kalibracja ${z.probki}/8`
            : `${z.niezgodny ? 'WYŁ., ' : ''}zgodność ${(z.zgodnosc * 100).toFixed(0)}%, opóźn. ${z.opoznienie} ms`;
          el.textContent = `v${WERSJA} · śledzenie: ${(n * 1000 / (performance.now() - t0)).toFixed(1)} kl/s · znacznik: ${st === -1 ? '—' : st} · żyro: ${zt}`;
          n = 0; t0 = performance.now();
        }
        oryginal(d);
      };
    });
  },

  // „Zapisz dane”: 20 s surowych pomiarów trackera i żyroskopu do pliku JSON (do analizy strojenia)
  przyciskDiagnostyki() {
    const b = document.createElement('button');
    b.textContent = 'Zapisz dane (20 s)';
    b.style.cssText = 'position:fixed;left:8px;bottom:calc(var(--wys-info, 64px) + 104px);z-index:12;padding:8px 12px;font:600 13px system-ui;border:0;border-radius:16px;background:#0f0;color:#000';
    document.body.appendChild(b);
    b.onclick = () => {
      if (window.DIAG) return;
      const sys = this.el.systems['mindar-image-system'], c = sys.controller;
      const k = this.el.components['ar-sterowanie'];
      window.DIAG = { wersja: WERSJA, start: performance.now(), ua: navigator.userAgent, adres: location.search,
        ekran: [innerWidth, innerHeight, devicePixelRatio], wideo: sys.video ? [sys.video.videoWidth, sys.video.videoHeight] : null,
        ustawienia: k.data && { zyroskop: k.data.zyroskop, zaufanie: k.data.zaufanie, trzymaj: k.data.trzymaj },
        znaczniki: c && c.markerDimensions, zyro: [], pomiary: [] };
      let s = 20;
      const odlicz = setInterval(() => {
        b.textContent = `Nagrywanie… ${--s} s (ruszaj telefonem)`;
        if (s > 0) return;
        clearInterval(odlicz);
        const d = window.DIAG; window.DIAG = null;
        const z = k.zyro; d.kalibracja = { zgodnosc: z.zgodnosc, opoznienie: z.opoznienie, niezgodny: z.niezgodny, probki: z.probki };
        const plik = new File([JSON.stringify(d)], `diagnostyka-${Date.now()}.json`, { type: 'application/json' });
        // Udostępnianie wymaga świeżego stuknięcia, więc drugi przycisk
        b.textContent = 'Gotowe — stuknij, aby wysłać plik';
        const nagraj = b.onclick;
        b.onclick = () => {
          if (navigator.canShare && navigator.canShare({ files: [plik] })) navigator.share({ files: [plik] }).catch(() => {});
          else { const a = document.createElement('a'); a.href = URL.createObjectURL(plik); a.download = plik.name; a.click(); }
          b.textContent = 'Zapisz dane (20 s)'; b.onclick = nagraj;
        };
      }, 1000);
      b.textContent = `Nagrywanie… ${s} s (ruszaj telefonem)`;
    };
  },
});
