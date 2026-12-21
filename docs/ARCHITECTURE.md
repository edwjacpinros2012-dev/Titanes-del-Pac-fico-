# Arquitectura y migración

## Objetivo web
- `src/game-systems.ts`: reglas del prototipo web, economía, campaña y guardado local; no es aún una implementación única compartida con Godot.
- `src/main.ts`: escena/ciclo de juego e input Phaser, mundo y renderizado Three.js.
- `src/game-panels.ts`: paneles HTML de base, mejoras, campaña, hangar, tienda y alianza.
- `src/*.css`: presentación web.
- `data/`: contenido fuente configurable. Su consumo desde los sistemas TypeScript se migrará de forma explícita; no copiar lógica a un segundo motor.
- `public/assets/`: recursos de interfaz web.

Three.js controla la escena gráfica tridimensional. Phaser coordina el ciclo de escena, input y elementos 2D/HUD; no debe simular o renderizar el mundo 3D en paralelo.

## Estado heredado
`project.godot`, `scenes/` y `scripts/` contienen el juego Godot actual, con módulos de estado, guardado, combate, construcción, recursos, misiones, clima, IA y plataformas. Se conservan temporalmente mientras se inventarían y prueban reemplazos web. Los datos `.tres` requieren conversión a formatos neutrales antes de retirar Godot.

## Capacitor
Capacitor todavía no está instalado/configurado. Antes de declarar Android funcional se requiere integrar su proyecto nativo, verificar orientación/resoluciones y persistencia, producir un APK/AAB reproducible y probarlo en hardware.
