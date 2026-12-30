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
- `roads.json`: red de rutas de América (Natural Earth) y ciudades.
- `assets/`: texturas, cielos, vegetación e interfaz.
- `assets/refs/`: imágenes de referencia de los vehículos y el parador (no las usa el juego).
- `assets/models/`: opcional. Si ponés `auto.glb`, `moto.glb` o `camper.glb`, el juego los usa en lugar de los vehículos de respaldo. El modelo debe mirar hacia -Z, estar en metros y apoyar en y = 0.

## Assets

Cada material son tres archivos de 1024×1024: `<nombre>_albedo.jpg`, `<nombre>_normal.png`, `<nombre>_roughness.jpg`.

| Nombre | Dónde se usa |
|---|---|
| asphalt | Autopistas y rutas |
| gravel | Caminos de tierra |
| facade | Edificios |

Otros: `sky_day.jpg`, `sky_sunset.jpg`, `sky_night.jpg` (2048×1024, panorámicos), `ui_cover.jpg`, `ui_logo.png`.

El terreno, el pasto, las flores, los árboles y el agua no usan imágenes: se generan por código con colores pintados, para lograr el estilo ilustrado. Por eso esta versión ya no incluye las texturas de suelo ni las fotos de árboles.

Si falta cualquier archivo, el juego sigue funcionando con un color de respaldo. Para cambiar un asset, reemplazá el archivo manteniendo el mismo nombre.

## Mundo

- Relieve real: las alturas se bajan de internet mientras jugás (AWS Terrain Tiles, formato terrarium), así que las montañas, los valles y la costa están donde están en la realidad. Si no hay conexión a ese servicio, el juego usa un relieve inventado.
- El mar aparece donde la elevación real es menor a cero. Lagos y ríos todavía no se dibujan.
- Pasto y flores alrededor del jugador, con viento.
- Escala del viaje: 1:1, 1:5 o 1:20. A escala reducida el continente es más chico (distancias y alturas), manejás a velocidad normal y el reloj, la nafta y el cuentakilómetros avanzan como si recorrieras la distancia real.

## Gráficos

- Materiales PBR (`MeshStandardMaterial`, `MeshPhysicalMaterial` en los vehículos).
- Luz de entorno desde el cielo con `PMREMGenerator`. Los cielos son JPG comunes, no HDR.
- Sombras suaves, tone mapping ACES y salida sRGB.
- Posprocesado con `EffectComposer`: SSAO, bloom y antialiasing SMAA.
- Calidad automática: si el cuadro tarda demasiado, apaga efectos y baja la resolución. Se puede fijar en el menú de parada (automático, alta, baja).

## Controles

Flechas o WASD para manejar, espacio frena, P piloto, M mapa, E parar. En el celular, los botones en pantalla.
