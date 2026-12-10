// Miękkie oświetlenie modeli: mapa otoczenia (jak pochmurne niebo nad stołem) zamiast samego
// ostrego światła kierunkowego. Używane w ar.html i w podglądzie 3D (podglad.js).
// Wymaga wcześniej wczytanego A-Frame (aframe.min.js); plik trzeba zaimportować przed wstawieniem <a-scene>.
//
// Na <a-scene>: otoczenie="jasnosc: 1; gora: y"
//   jasnosc — siła światła z mapy otoczenia (0 = wyłączona)
//   gora    — która oś sceny jest „w górę” (w AR: y = góra ekranu, w podglądzie: z = prostopadle do kartki)
// Tone mapping (ACES) i ekspozycję ustawia atrybut renderer na <a-scene>.

if (!AFRAME.components.otoczenie) AFRAME.registerComponent('otoczenie', {
  schema: {
    jasnosc: { type: 'number', default: 1 },
    gora: { type: 'string', default: 'y' },
  },
  init() {
    const gotowe = () => this.zbuduj();
    if (this.el.renderer) gotowe(); else this.el.addEventListener('renderstart', gotowe, { once: true });
  },
  zbuduj() {
    const THREE = AFRAME.THREE;
    const { jasnosc, gora } = this.data;
    if (this.mapa) { this.mapa.dispose(); this.mapa = null; }
    if (jasnosc <= 0) { this.el.object3D.environment = null; return; }

    // Kula widziana od środka: jasne, lekko ciepłe niebo → szary horyzont → ciemniejsza, ciepła ziemia.
    // Cieniowanie wierzchołków po wysokości daje łagodne przejścia — żadnych ostrych odblasków.
    const geo = new THREE.SphereGeometry(10, 64, 32);
    const niebo = new THREE.Color(1.0, 0.98, 0.95), horyzont = new THREE.Color(0.62, 0.62, 0.62),
          ziemia = new THREE.Color(0.30, 0.27, 0.23), kolor = new THREE.Color();
    const kolory = [], p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 10; // −1 (dół) … 1 (góra)
      if (h >= 0) kolor.copy(horyzont).lerp(niebo, Math.pow(h, 0.6));
      else kolor.copy(horyzont).lerp(ziemia, Math.pow(-h, 0.5));
      kolor.multiplyScalar(jasnosc);
      kolory.push(kolor.r, kolor.g, kolor.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
    const kula = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    if (gora === 'z') kula.rotation.x = Math.PI / 2; // oś Y kuli → oś Z sceny

    const scenaMapy = new THREE.Scene();
    scenaMapy.add(kula);
    const pmrem = new THREE.PMREMGenerator(this.el.renderer);
    this.mapa = pmrem.fromScene(scenaMapy, 0.04).texture;
    pmrem.dispose(); geo.dispose(); kula.material.dispose();
    this.el.object3D.environment = this.mapa;
  },
  update(stare) { if (this.mapa !== undefined && stare && Object.keys(stare).length) this.zbuduj(); },
  remove() { if (this.mapa) this.mapa.dispose(); this.el.object3D.environment = null; },
});
