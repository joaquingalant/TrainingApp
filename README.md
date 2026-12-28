# Mi preparación

App personal (PWA) para preparar el HYROX del 21 de marzo de 2027: entrenamientos, comidas, descanso y competiciones. HTML, CSS y JavaScript, sin dependencias ni compilación.

## Publicar

1. Sube los archivos:

   ```
   git add .
   git commit -m "Primera versión"
   git push -u origin main
   ```

2. En GitHub: **Settings > Pages > Build and deployment**. Elige *Deploy from a branch*, rama `main`, carpeta `/ (root)` y guarda.
3. La app quedará en `https://joaquingalant.github.io/TrainingApp/`.
4. Ábrela en Chrome en el móvil y elige **Añadir a pantalla de inicio > Instalar**.

GitHub Pages gratuito necesita que el repositorio sea público.

Cada `git push` publica la versión nueva. El móvil la recoge al abrir la app con conexión.

## Probar en el ordenador

Necesita un servidor local (Python o Node.js); abrir `index.html` con doble clic no funciona.

```
python -m http.server 8000
npx http-server -p 8000 -c-1   # alternativa con Node.js
```

Después abre `http://localhost:8000`.

## Dónde está cada cosa

| Archivo | Contenido |
|---|---|
| `data/plan.json` | Plan original: fases, sesiones por día y competiciones |
| `js/app.js` | Pantallas y acciones |
| `js/store.js` | Datos, guardado y copias de seguridad |
| `js/exercises.js` | Ejercicios sugeridos y estaciones |
| `js/dates.js` | Fechas |
| `css/styles.css` | Diseño |
| `sw.js` | Funcionamiento sin conexión |

Si añades un archivo nuevo, inclúyelo también en la lista `FILES` de `sw.js`.

## Plan original y cambios propios

- Lo que editas o registras en la app se guarda solo en ese dispositivo. No se sube a GitHub.
- Un día editado en la app tiene prioridad sobre `plan.json`. "Volver al plan original" lo deshace.
- Al editar una fase o una competición en la app, la lista completa pasa a ser la del dispositivo, y los cambios posteriores de esa lista en `plan.json` no se verán en él.
- Haz una copia semanal desde **Copia de seguridad**.
- En `plan.json`, `"light": true` equivale a la marca (L).
- Los registros se asocian a cada sesión por su fecha y posición en `plan.json`: evita reordenar allí sesiones de días que ya hayas registrado.
