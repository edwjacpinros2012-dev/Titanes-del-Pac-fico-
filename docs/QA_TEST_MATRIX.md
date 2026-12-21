# Matriz de pruebas antes de instalar o publicar

## Web CI y navegador
- [ ] Instalación limpia con `npm ci`.
- [ ] `npm audit --audit-level=high`.
- [ ] `npm run typecheck`, `npm test`, `npm run validate:resources` y `npm run build`.
- [ ] Abrir menú, desplegar, navegar paneles, completar combate, cambiar Jaeger y persistir progreso.
- [ ] Comprobar consola, WebGL, resize, teclado y controles táctiles en navegadores reales.

## Android Capacitor
- [ ] Configuración de Capacitor y build APK/AAB reproducible.
- [ ] Instalar, iniciar, suspender/reanudar, cerrar y abrir en dispositivo físico.
- [ ] Probar teléfono pequeño/grande y tableta, orientación horizontal y multitáctil.
- [ ] Comprobar escala de interfaz, memoria, temperatura y estabilidad.
- [ ] Confirmar persistencia después de reiniciar la aplicación.

## Proyecto Godot heredado (mientras siga en el repositorio)
- [ ] Godot 4.3 importa el proyecto sin errores.
- [ ] La escena principal abre sin errores ni nodos faltantes.
- [ ] Ejecutar pruebas de lógica y smoke test solo mientras el código Godot se conserve.

## Juego y progresión
- [ ] Recursos no superan capacidad de almacén.
- [ ] Laboratorio produce datos de investigación.
- [ ] Núcleo y refinería producen recursos con límites.
- [ ] Taller y hangar reducen los costes de reparación.
- [ ] Radar y puerto aéreo amplían el radio de reconocimiento.
- [ ] Mejoras de base persisten después de reiniciar.
- [ ] Derrota, retirada y victoria mantienen consecuencias coherentes.

## Seguridad y publicación
- [ ] No hay secretos ni claves privadas en el repositorio.
- [ ] Chat público permanece desactivado hasta tener moderación real.
- [ ] No hay compras integradas, anuncios ni pagos.
- [ ] Política de privacidad y ficha de tienda revisadas por adulto responsable.
- [ ] Clasificación por edades y pruebas de tienda completadas.
