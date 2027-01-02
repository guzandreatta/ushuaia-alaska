# Ushuaia ↔ Alaska

Juego 3D para navegador hecho con Three.js (WebGL2). Manejás entre Ushuaia y Deadhorse por rutas reales, en tiempo real.

## Cómo ejecutarlo en local

Hace falta un servidor web local, porque el navegador no carga módulos ni texturas abriendo el archivo con doble clic.

1. Descomprimí la carpeta.
2. Abrí una terminal dentro de la carpeta `ushuaia-alaska`.
3. Ejecutá uno de estos comandos:
   - `python3 -m http.server 8000`
   - `npx serve -l 8000`
4. Abrí `http://localhost:8000` en el navegador.

Three.js se descarga de internet (jsDelivr) al abrir la página, así que la primera carga necesita conexión.

## Archivos

- `index.html`: página, interfaz y estilos.
- `game.js`: todo el juego (mundo, manejo, necesidades, mapa, gráficos).
- `real.js`: materiales, bosque, nubes, lluvia y nieve.
- `vida.js`: estilo de las ciudades por región (`REGIONES`), autos estacionados, semáforos, comercios, carteles de ruta, palmeras y camión con acoplado.
- `sonido.js`: motor, clima, golpes y radio, todo generado por código.
- `hitos.js`: los 10 lugares reconocibles.
- `roads.json`: red de rutas de América (Natural Earth) y ciudades.
- `assets/`: texturas, cielos, vegetación e interfaz.
- `assets/refs/`: imágenes de referencia de los vehículos y el parador (no las usa el juego).
- `assets/models/`: modelos 3D en `.glb`. Los del jugador son `defender` y `motorhome` (con `motorhome_mascara.png`, que indica qué se pinta), y `trafico` tiene los 10 autos del tráfico y `reparto`, el camión. `station` es la estación de servicio de los paradores. Miran hacia -Z, están en metros y apoyan en y = 0. `auto.glb`, `camper.glb`, `moto.glb` y `truck.glb` quedaron de antes y el juego ya no los usa. Si falta alguno, el juego usa el modelo de respaldo hecho por código.
- `tools/blender/`: scripts que generan esos modelos. `sh tools/blender/build_all.sh` regenera todos (o `... build_all.sh moto` uno solo), con sus `.blend` y vistas previas. En `tools/blender/anteriores/` quedan la moto trail, el hatchback y el furgón de la primera versión.

## Assets

Cada material son tres archivos de 1024×1024: `<nombre>_albedo.jpg`, `<nombre>_normal.png`, `<nombre>_roughness.jpg`.

| Nombre | Dónde se usa |
|---|---|
| asphalt | Autopistas y rutas |
| gravel | Caminos de tierra |
| facade | Edificios |

Otros: `sky_day.jpg`, `sky_sunset.jpg`, `sky_night.jpg` (2048×1024, panorámicos), `ui_cover.jpg`, `ui_logo.png`.

El pasto y las flores se generan por código. El suelo, los árboles, el agua y las casas usan las imágenes de `assets/real/`.

Si falta cualquier archivo, el juego sigue funcionando con un color de respaldo. Para cambiar un asset, reemplazá el archivo manteniendo el mismo nombre.

## Mundo

- Relieve real: las alturas se bajan de internet mientras jugás (AWS Terrain Tiles, formato terrarium), así que las montañas, los valles y la costa están donde están en la realidad. Si no hay conexión a ese servicio, el juego usa un relieve inventado.
- El mar aparece donde la elevación real es menor a cero. Lagos y ríos todavía no se dibujan (salvo en la zona piloto, como suelo azul).
- **Zona piloto: Ushuaia** (unos 58 × 38 km). `tools/geo/ushuaia.py` genera `assets/zonas/ushuaia.png` (altura de Copernicus DEM y clase de suelo de ESA WorldCover) y `ushuaia.json` (calles y edificios de OpenStreetMap), y corrige la RN3 en `roads.json`. Reemplaza a las teselas, que ahí traen picos falsos. La ciudad real se ve solo en tamaño real (1:1). Los lugares modelados son el ex presidio, el barco varado y un cartel. Si faltan los archivos, el juego usa las teselas.
- Pasto y flores alrededor del jugador, con viento.
- Escala del viaje: 1:1, 1:5 o 1:20. A escala reducida el continente es más chico (distancias y alturas), manejás a velocidad normal y el reloj, la nafta y el cuentakilómetros avanzan como si recorrieras la distancia real.

## Gráficos

- Materiales PBR (`MeshStandardMaterial`, `MeshPhysicalMaterial` en los vehículos).
- Luz de entorno desde el cielo con `PMREMGenerator`. Los cielos son JPG comunes, no HDR.
- Sombras suaves, tone mapping ACES y salida sRGB.
- Posprocesado con `EffectComposer`: SSAO, bloom y antialiasing SMAA.
- Calidad automática: si el cuadro tarda demasiado, apaga efectos y baja la resolución. Se puede fijar en el menú de parada (automático, alta, baja).

## Controles

Flechas o WASD para manejar, espacio frena, P piloto, M mapa, E parar, R radio, H bocina. En el celular, los botones en pantalla.

## Look realista

`real.js` tiene los materiales (suelo por capas, agua, paredes, techos) y el bosque. Los archivos de `assets/real/` salen de Poly Haven (CC0): primero `tools/geo/texturas.py`, después `tools/blender/arboles.py` (una vez por especie) y `tools/geo/atlas_arboles.py`. Después de esos pasos, `tools/geo/ramas_lenga.py` dibuja las ramitas de la lenga y rearma su copa. Las paredes de los edificios (tablas, chapa, revoque y ladrillo) salen de `tools/geo/fachadas.py`; las ventanas, puertas y luces las dibuja `fachada()` en `real.js`. El desgaste de rutas y vehículos usa `desgaste.jpg`, que genera `tools/geo/desgaste.py`. Donde antes había árboles, pasto o suelo pintados por código, ahora hay texturas y árboles escaneados.

## Plan del día y misión

- Cada jornada empieza con el plan: destino (de la lista o tocando el mapa) y hora de llegada. El piloto sigue esa ruta.
- Llegar a horario da un premio, mayor cuanto más justa es la hora. Tarde, la mitad.
- Hay una misión por día, en rotación: foto, entrega, auxilio, plato típico, manejo sin errores y presentarse descansado y limpio.
- La jornada cierra al despertar o a las 5:00. Con la misión cumplida se cobra el día completo; si no, la mitad.
- Los valores están en `game.js`: `INCOME`, `PREMIO_MISION`, `premioPlan()` y `KMH`.

## Manejo

- La física está en `mover()`: inercia, agarre según el suelo (asfalto, ripio, campo), pendiente y frenado. Los valores de cada vehículo están en `VEH` (`acc`, `lat`, `ejes`, `campo`).
- `chocar()` resuelve golpes contra árboles, rocas y edificios, y no deja entrar al agua honda.
- La ayuda de manejo sigue las curvas y frena antes de las cerradas. Se apaga en el menú de parada.
- A escala reducida, `suavizarRutas()` redondea el trazado para que las curvas se puedan tomar.

## Vehículos y colores

Se juega con jeep (Defender 110) o motorhome. Los colores de carrocería y detalles se eligen al empezar o en el menú de parada. `PALETA` tiene los colores y `PARTES` indica qué material del `.glb` pinta cada uno. El motorhome y el tráfico se tiñen por máscara en `real.js`, para conservar el desgaste.

Los modelos descargados se adaptan con los scripts de `tools/blender/externos/` (el uso está al principio de cada uno). Los originales no están en el repositorio: se bajan de los links de abajo.

## Clima

- `climaEn()` lo calcula con el bioma, la altura, la temperatura y la hora, en bloques de 3 h. El mismo lugar a la misma hora da siempre lo mismo, por eso el pronóstico del plan se cumple. Es inventado: no usa datos meteorológicos reales.
- Las probabilidades por bioma están en `CLIMA` (nublado, lluvia, niebla, viento). Con menos de 3 °C la lluvia es nieve.
- Lluvia y nieve bajan el agarre y el frenado, la niebla baja la visibilidad y el viento empuja de costado, más a la van.

## Lugares y álbum

- `HITOS`, en `hitos.js`, tiene los 10 lugares. Cada uno se apoya en la ruta más cercana, así que la posición y el entorno son aproximados. Machu Picchu y Perito Moreno, por ejemplo, están a 34 y 19 km de la ruta del juego.
- Cerca de uno, Parar ofrece sacar la foto. Queda en el álbum, guardado en ese navegador (`localStorage`, `ua_album`), y sirve para todas las partidas.
- Si la ruta del día pasa por un lugar sin foto, la misión es esa foto.

## Tráfico

`manejarNpc()` frena por el que va adelante y en las curvas, pasa al que está detenido y esquiva al que viene de frente. Después de un choque el vehículo queda en la ruta y se corre a la banquina.

## Mapa

Tocando una ruta o ciudad se puede saltar hasta ahí, previa confirmación. No suma kilómetros ni gasta nafta o tiempo, y al llegar hay que armar un plan nuevo. A la meta no se puede saltar: el límite es unos kilómetros antes.

## Datos y licencias

- © OpenStreetMap contributors, ODbL. `roads.json` y `assets/zonas/ushuaia.json` incluyen datos derivados: si los distribuís, tienen que quedar bajo ODbL.
- ESA WorldCover 2021, CC BY 4.0. © ESA WorldCover project / contiene datos modificados de Copernicus Sentinel (2021) procesados por el consorcio ESA WorldCover.
- Copernicus DEM GLO-30: © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA; todos los derechos reservados.
- AWS Terrain Tiles: [atribuciones de Tilezen/Joerd](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

Los créditos se muestran en la pantalla de inicio.
- Vehículos, CC BY 4.0, modificados (simplificados, escalados y con otra pintura):
  - [Land Rover Defender 110](https://sketchfab.com/3d-models/land-rover-defender-110-5773ec04488b46148816b5f7a9f3f44f), de meeww.
  - [GMC Motorhome reimagined](https://sketchfab.com/3d-models/free-gmc-motorhome-reimagined-low-poly-6hiH0iyDqXqtdD9wbqSbyLLhKmz), de Lionsharp Studios.
  - [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5), de Comrade1280.
  - [LCT 3000 '95](https://sketchfab.com/3d-models/lct-3000-95-low-poly-model-663a0953c038434a918cb85725c88ffa), de Daniel Zhabotinsky.
  - [Petron Gas Station](https://sketchfab.com/3d-models/petron-gas-station-f4971d0f40c14d4c926216413a4f6d29), de imin96. La marca se cambió por una inventada, «LENGA», con `estacion_textura.py`.
- Gente, CC BY 4.0, modificada (animación convertida a matrices con `tools/personas/hornear.py`): [Low Detail Animated Crowd](https://sketchfab.com/3d-models/low-detail-animated-crowd-4fe76fdec12d456f9b0db06b45cc53d6), de Shahriar Shahrabi.
- Texturas, cielos y árboles: [Poly Haven](https://polyhaven.com), CC0.
