# Titanes del Abismo — Guía de Distribución Multiplataforma

Este documento detalla la arquitectura real y los pasos exactos para distribuir **Titanes del Abismo** (Three.js + Phaser 3 + TypeScript + Vite + Supabase) en navegador, Android, escritorio (Windows/macOS/Linux) e iPhone/iPad sin duplicar ni reescribir el código base.

---

## 1. Aplicación Web Instalable (PWA) y Despliegue en Vercel

- **Manifiesto**: `public/manifest.webmanifest` (y generado por `vite-plugin-pwa` en `dist/manifest.webmanifest`) con nombre **`Titanes del Abismo`**, nombre corto **`Titanes`**, `display: "standalone"`, `orientation: "landscape"`, iconos PNG `192x192`, `512x512`, `512x512` `maskable` y `apple-touch-icon.png` (`180x180`).
- **Service Worker (Workbox)**: configurado en `vite.config.ts` (`registerType: 'autoUpdate'`), precacheando el cliente JS/CSS/HTML e iconos estáticos. Las peticiones hacia `supabase.co`, `/auth/`, `/rest/` y `/realtime/` utilizan estrategia **`NetworkOnly`** para nunca almacenar sesiones ni datos privados en caché.
- **Botón de instalación en la app**: visible en el Menú Principal y en el panel `Tienda / Audio y Calidad` cuando el dispositivo lo permite (`beforeinstallprompt` en Chromium/Android/Desktop y guía guiada para Safari en iOS/iPadOS), ocultándose automáticamente si ya se ejecuta en modo `standalone` o app nativa.
- **Producción en Vercel**: `vercel.json` mantiene `npm run build` -> `dist`, añade *rewrites* SPA excluyendo recursos estáticos y fija `Cache-Control: no-cache` para `/sw.js` y `application/manifest+json` para `/manifest.webmanifest`.

---

## 2. Android (APK de prueba y AAB para Google Play vía Capacitor)

El proyecto web está empaquetado con **Capacitor 7** en la carpeta `android/`:

- **Identificador de paquete**: `com.titanesdelabismo.game`
- **Orientación**: `android:screenOrientation="sensorLandscape"` y `android:hardwareAccelerated="true"` en `android/app/src/main/AndroidManifest.xml`.
- **Botón Atrás y Splash**: integrados en `src/platform/pwaAndPlatform.ts` y `src/main.ts` mediante `@capacitor/app` (cierra modales/paneles y vuelve al menú antes de confirmar salida) y `@capacitor/splash-screen`.

### Requisitos locales para compilar APK / AAB
*(Este entorno web/Linux no incluye JDK ni Android SDK, por lo que el APK/AAB debe compilarse en un equipo con herramientas Android o en GitHub Actions):*

1. **Node.js 22+** y dependencias instaladas (`npm install`).
2. **Java JDK 17 o 21**.
3. **Android Studio** con Android SDK Platform, Build-Tools y Platform-Tools instalados (`ANDROID_HOME` configurado).

### Comandos exactos

```bash
# 1. Compilar web de producción y sincronizar recursos hacia android/
npm run cap:sync

# 2. Generar APK de depuración / pruebas locales
cd android
./gradlew assembleDebug
# Salida: android/app/build/outputs/apk/debug/app-debug.apk

# 3. Generar AAB firmado para Google Play (requiere configurar signingConfigs con keystore fuera de Git)
./gradlew bundleRelease
# Salida: android/app/build/outputs/bundle/release/app-release.aab
```

> **Seguridad**: Nunca subas archivos `.keystore`, `.jks` ni contraseñas al repositorio Git.

---

## 3. Windows, macOS y Linux (Escritorio sin duplicar el código)

### Opción 1 — Instalación directa como PWA (cero dependencias adicionales)
En **Google Chrome** o **Microsoft Edge** (Windows, macOS y Linux), el jugador puede pulsar **`⬇ INSTALAR APP`** en el menú del juego o el icono de instalación en la barra de direcciones. El juego queda en el menú Inicio / Dock / lanzador en ventana independiente con caché offline.

### Opción 2 — Instalador nativo ligero opcional (`.exe` / `.msi`, `.dmg` / `.app`, `.AppImage` / `.deb`)
Para distribuir binarios descargables en Steam, itch.io o web sin duplicar el código fuente, envuelve la carpeta `dist/` ya compilada con **Tauri v2** (recomendado, binarios ~8–15 MB usando el WebView del sistema) o **Electron**:

1. **Requisitos por sistema operativo (para compilar con Tauri v2 desde `dist/`):**
   - **Windows**: WebView2 Runtime + Rust (`rustup`) + Microsoft C++ Build Tools (Desktop development with C++). Salida: `.msi` / `.exe` (NSIS).
   - **macOS**: Xcode + Command Line Tools (`xcode-select --install`) + Rust (`rustup`). Para distribución fuera o dentro de Mac App Store se requiere firma Apple Developer (`Developer ID`). Salida: `.app` / `.dmg`.
   - **Linux**: `libwebkit2gtk-4.1-dev`, `build-essential`, `curl`, `wget`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev` + Rust. Salida: `.AppImage` / `.deb`.
2. **Flujo recomendado sin ensuciar el repositorio web**: ejecutar `npm run build` y apuntar `frontendDist` al directorio `../dist` desde un paquete de empaquetado dedicado cuando se generen *releases*.

---

## 4. iPhone y iPad (iOS / iPadOS)

- **Instalación directa como PWA en Safari**:
  - `index.html` incluye `apple-mobile-web-app-capable="yes"`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-mobile-web-app-title="Titanes"`, `viewport-fit=cover` y `<link rel="apple-touch-icon" href="/apple-touch-icon.png">` (PNG 180x180).
  - Safari en iOS/iPadOS no soporta el evento automático `beforeinstallprompt`; por ello el botón **`⬇ INSTALAR EN IOS`** abre una guía clara con los pasos (*Compartir > Añadir a pantalla de inicio*).
  - Al abrirse desde la pantalla de inicio funciona en modo independiente con controles táctiles (`D-Pad` y barra táctica), diseño responsive y caché offline.

- **Requisitos adicionales para publicar en Apple App Store**:
  1. Un equipo **Mac con macOS y Xcode** instalados.
  2. Cuenta activa en el **Apple Developer Program** (suscripción anual).
  3. Añadir plataforma iOS con Capacitor (`npm install @capacitor/ios@7 && npx cap add ios && npx cap sync ios`).
  4. Configurar certificados, *Provisioning Profile*, iconos App Store, capturas y política de privacidad (`privacidad.html`), y pasar la revisión de App Store Connect / TestFlight.
