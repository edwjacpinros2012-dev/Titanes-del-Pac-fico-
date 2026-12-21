# Destinos de compilación y dispositivos

| Destino | Dispositivos | Salida prevista | Estado |
|---|---|---|---|
| Navegador | Escritorio y móviles con WebGL | `dist/` de Vite | Build local pasa; ejecución CI y pruebas en dispositivos pendiente |
| Android | Teléfonos y tabletas Android | APK/AAB mediante Capacitor | No configurado; no hay compilación verificable |
| Windows/Linux/macOS/iOS | Plataformas nativas | No definido | Fuera del alcance actual; no se consideran soportadas |

Un build Vite no demuestra que la aplicación móvil se instale o funcione en Android. Capacitor, SDK, firma, orientación, persistencia, memoria y pruebas físicas siguen pendientes.

## Requisitos para habilitar Android
- Integración y configuración de Capacitor versionadas.
- Build web limpio y sincronización de assets.
- Android SDK/JDK compatibles y compilación APK/AAB reproducible en CI.
- Comprobaciones de lanzamiento/cierre, suspensión/reanudación, guardado, orientación horizontal, escala, multitáctil, rendimiento y memoria.
- Pruebas en dispositivos reales antes de declarar compatibilidad.

Los scripts `scripts/build_android.ps1`, `scripts/build_all.ps1` y `scripts/install_android.ps1` pertenecen al pipeline Godot heredado; no generan una app Capacitor.
