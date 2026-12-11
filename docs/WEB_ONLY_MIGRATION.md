# Migración web-only — Titanes del Pacífico

## Decisión de arquitectura

La versión jugable principal será la aplicación web basada en Vite + TypeScript + Three.js + Phaser. Godot deja de ser un motor objetivo. No se mantendrán dos implementaciones de gameplay.

Esta migración se realiza en la rama `migration/web-only`; `main` y las ramas históricas se conservan intactas hasta revisar y aprobar un Pull Request.

## Fuente de verdad

- Gameplay, render 3D y UI: `src/`.
- Entrada web y empaquetado: Vite.
- Datos y progresión: sistemas TypeScript existentes, preservando contratos y guardados.
- Backend opcional futuro: conservar `backend/supabase/` y sus migraciones como referencia; no exigir credenciales ni conexión para jugar offline.
- Publicación web: Google AI Studio Build / hosting web elegido desde su flujo de publicación. GitHub es el repositorio y respaldo, no el hosting.
- Android: PWA instalable primero; APK después mediante Capacitor, reutilizando el mismo build web.

## Alcance de limpieza

Cuando se haya sincronizado en esta rama la última versión jugable generada en Google AI Studio y se haya verificado que compila, retirar únicamente los componentes exclusivos de Godot: `project.godot`, `scenes/`, `scripts/`, `assets/` y pruebas/configuración CI que solo ejecuten Godot. Antes de borrar, comparar cada ruta y rescatar cualquier dato, arte, documento o lógica que todavía no tenga equivalente web.

No borrar:
- `src/`, `public/`, `index.html`, `vite.config.ts`, `package.json` ni configuración TypeScript.
- `data/` hasta migrar y comprobar todos sus datos consumidos por la versión web.
- `docs/` en bloque; conservar documentación de diseño y trasladar instrucciones que sigan siendo útiles.
- `backend/supabase/`, sus migraciones ni configuración de ejemplo. Mantenerlos desacoplados y sin secretos.
- Historial Git, ramas ni PR históricos.

## Entrega web/PWA

1. Verificar que el juego arranca y compila con `npm run typecheck` y `npm run build`.
2. Comprobar canvas Three.js y overlay Phaser transparente, resize, orientación horizontal y controles táctiles.
3. Añadir manifest, iconos y service worker con estrategia segura: cachear shell y recursos versionados; no cachear escrituras de guardado ni respuestas privadas.
4. Probar instalación y actualización PWA en Android/Chrome y escritorio compatible.
5. Publicar una URL de prueba desde Google AI Studio Build y comprobar HTTPS, carga de assets y guardado local.

## APK Android

Tras estabilizar la PWA, integrar Capacitor como contenedor Android del mismo `dist/`. Añadir configuración y plataforma Android solo cuando estén disponibles Node/npm, JDK y Android SDK para generar y probar el paquete. No afirmar que existe un APK hasta compilarlo e instalarlo en un dispositivo real.

## Criterios de aceptación

- Una sola implementación web de gameplay; ninguna dependencia de Godot para build, test o ejecución.
- PC y Android con controles adecuados; diseño adaptable y orientación horizontal cuando el juego lo requiera.
- PWA instalable y actualización sin perder partidas.
- Guardado local robusto; Supabase permanece opcional y no bloquea el modo offline.
- Pull Request revisable, con lista de archivos eliminados y pruebas adjuntas. No fusionar sin revisión.
