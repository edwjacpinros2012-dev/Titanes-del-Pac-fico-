# Revisión técnica y reparación incremental — 30 noviembre 2026

## Alcance y método
Revisión directa de archivos de `integration/phase-3` en GitHub. No se tuvo acceso al working tree local de Codex, ni se ejecutó Godot/Vite en una máquina de compilación durante esta revisión. Por eso se separan los hallazgos del repositorio remoto de los reportes locales del usuario.

Archivos inspeccionados:
- `project.godot`, `README.md`, `scenes/main.tscn`
- `scripts/main.gd`, `scripts/titans/titan_controller.gd`
- `scripts/combat/field_combat_director.gd`, `scripts/combat/field_kaiju.gd`
- `scripts/core/game_state.gd`, `scripts/core/save_manager.gd`
- `tests/repo_sanity.py`, `tests/test_core_logic.gd`
- `.github/workflows/godot-validation.yml`
- auditorías y documentos de arquitectura existentes.

## 1. Reparación aplicada en esta revisión

### Error de inicialización en el sanity check
En `tests/repo_sanity.py`, el bloque de validación del clima consultaba `main_script` antes de asignar el contenido de `scripts/main.gd`. Al ejecutar Python, esto produce un error de variable no definida y detiene el sanity check antes de terminar las pruebas.

**Corrección publicada:** mover la lectura de `scripts/main.gd` antes de la primera comprobación que utiliza `main_script`.

- Archivo: `tests/repo_sanity.py`
- Commit: `5be1a098d13c2d4fb458e5173983e63687f1bbe5`
- Estado: cambio confirmado en GitHub.
- Importante: todavía falta ejecutar CI para confirmar que el script completo pasa; no se declara prueba aprobada solo por corregir el orden.

## 2. Hallazgos técnicos confirmados

### P0 — El pipeline no valida pushes de la rama de integración
El workflow `.github/workflows/godot-validation.yml` ejecuta `push` solo para `main` y también en eventos `pull_request`. Un push directo a `integration/phase-3` no dispara ese workflow. Esto deja commits de integración sin validación automática si no forman parte de un PR.

**Reparación propuesta:** añadir `integration/phase-3` a las ramas del evento push, o exigir que todos los cambios lleguen mediante un PR cuyo CI sea obligatorio. No cambiar la política del repositorio sin revisar las reglas de protección.

### P0 — Dos fuentes de estado de juego
`project.godot` registra `GlobalState` y `SaveSystem` como autoloads. Sin embargo, `scripts/main.gd` mantiene también diccionarios y variables locales para recursos, nivel de base y nivel del Titán. El combate de campo entrega recompensas a `GlobalState`, mientras el juego principal tiene gestores que operan sobre sus propios datos.

**Riesgo:** HUD, mercado, misiones, combate y guardado pueden mostrar o persistir saldos distintos si no existe una sincronización explícita y probada.

**Reparación requerida:** declarar una sola fuente de verdad para recursos, progresión e inventario. Los gestores deben solicitar transacciones a un servicio común; UI solo presenta el resultado. Añadir pruebas de integración que compren, recojan, reciban recompensa, guarden, recarguen y comprueben exactamente el mismo saldo.

### P0 — El guardado de combate no representa el perfil completo
`scripts/core/save_manager.gd` guarda recursos, nivel de base, nivel del Titán y regiones desbloqueadas en `save_game`. El director de combate usa ese método al conceder recompensas. El perfil más amplio se gestiona aparte desde `scripts/main.gd`.

**Riesgo:** guardar al terminar el combate puede persistir solo una parte del progreso global. Se necesita una estrategia unificada o dos archivos coordinados con versiones y responsabilidades explícitas.

**Reparación requerida:** definir un esquema único de perfil versionado, incluir estado de misión/combate, inventario, economía, instalaciones, investigación, campaña, daño y desbloqueos; migrar perfiles antiguos y probar recuperación de copias de seguridad.

### P1 — Escena principal con responsabilidades excesivas
`scenes/main.tscn` instancia `scripts/main.gd` y `FieldCombatDirector` juntos. El script principal crea mundo, jugador, cámara, muchos gestores, HUD, entradas, economía, NPC, alianzas, guardado y cliente comunitario.

**Riesgo:** dependencias rígidas, duplicación de lógica, dificultad para aislar pruebas y regresiones cuando se modifica una pantalla.

**Reparación requerida:** separar AppFlow, World, Hangar, Combat, UI y servicios persistentes en escenas y nodos con responsabilidades claras. Migrar por bloques pequeños; no reemplazar el script monolítico en una sola operación.

### P1 — El combate de campo es un prototipo automático, no una operación completa
El director comienza una oleada de tres enemigos al iniciar la escena. El controlador del Titán calcula impactos por distancia y orientación; el Kaiju usa aproximación y un ataque de corto alcance con temporizador. La representación de Kaiju también se construye con primitivas.

**Falta por verificar o implementar:** selección y briefing de misión, colisiones de ataque consistentes, señal visual legible de preparación, estados de recuperación, pausa/retirada, derrota y reinicio controlado, transición a informe de misión, integración con el inventario común y restauración de estado.

No presentar el prototipo como combate terminado ni como multijugador.

### P1 — Arte del Jaeger aún es placeholder en el repositorio remoto
`scenes/characters/titans/titan_alpha_visual.tscn` todavía define torso cápsula, cabeza esférica y extremidades como cajas. Las rutas `scripts/ui/game_frontend.gd` y `scripts/titans/titan_visual_builder.gd` no existen en esta rama remota en la consulta actual, aunque Codex las mencionó en reportes locales.

**Acción:** antes de publicar más cambios visuales, recuperar desde el entorno local los archivos no publicados y compararlos con el HEAD remoto. No reconstruir ni sobrescribir trabajo local por conjetura.

### P1 — Versiones y exportación
`project.godot` declara Godot 4.3 y renderer Compatibility. Los reportes locales mencionan Godot 4.7.2 y fallos de memoria en Vite. No se encontró `web/package.json` ni `web/vite.config.ts` en las rutas consultadas de esta rama.

**Acción:** comprobar la estructura real de export web, presets, plantillas y artefactos; fijar una versión reproducible de Godot; ejecutar import, pruebas, export web y smoke test en un entorno limpio. No declarar que Vite está arreglado hasta ver un build exitoso.

## 3. Investigación de referencias y adaptación original

### Transformers: Devastation
La descripción oficial de PlatinumGames destaca el ritmo de alternar modos de movilidad con combate y continuidad de combos. Adaptación útil: que las maniobras del Jaeger tengan transiciones claras, aceleración, recuperación y lectura visual. Solo añadir un modo alternativo si encaja con la dirección artística y el diseño aprobados; no copiar personajes, diseños, nombres, animaciones ni recursos.
Fuente: https://www.platinumgames.com/works/transformers-devastation

### Armored Core VI
La entrevista oficial de PlayStation explica que el ensamblaje modifica tanto parámetros como la sensación y comportamiento del mecha, y que la complejidad debe introducirse gradualmente. Adaptación útil: cada módulo del Jaeger debe cambiar una estadística y un comportamiento perceptible; presentar comparaciones antes/después, peso, movilidad, energía y requisitos de mantenimiento.
Fuente: https://blog.playstation.com/2023/08/21/interview-with-the-creators-of-armored-core-vi-fires-of-rubicon/
Fuente en español: https://blog.es.playstation.com/2023/08/22/entrevista-con-los-creadores-de-armored-core-vi-fires-of-rubicon/

### Principios comunes que sí se pueden adaptar
- Lectura clara de acciones y ventanas de recuperación.
- Personalización que cambie el estilo de juego, no solo números.
- Tutorial gradual y objetivos comprensibles.
- Enemigos con patrones legibles y respuestas consistentes.
- Informe posterior que explique daños, recursos y progreso.
- Identidad visual, nombres, siluetas, modelos, historia y contenido originales.

## 4. Orden de ejecución recomendado

1. **P0 Integridad:** recuperar cambios locales; activar CI para integración; resolver fuente única de estado y guardado.
2. **P1 Jaeger:** sustituir primitivas por una escena modular original, con proporciones adultas/industriales, articulaciones, placas y materiales coherentes con los PDF de referencia del proyecto. Capturas QA nuevas desde varios ángulos.
3. **P1 Hangar:** escena independiente, cámara orbital, selección de módulos y comparación real de estadísticas.
4. **P1 Combate:** una operación seleccionable, un enemigo completo, estados de IA, señales de acción, colisiones, daño, pausa, retirada y resultado.
5. **P2 Progresión:** conectar misiones, investigación, inventario, reparación y economía a los mismos servicios.
6. **P2 Persistencia:** guardar/cargar el perfil completo y probar migración, archivo corrupto y backup.
7. **P3 Plataforma:** export Web/PC/Android desde builds limpios, probar controles y publicar solo Preview verificable.

## 5. Criterios para declarar terminado un bloque
- Código publicado en la rama acordada y commit identificable.
- CI aprobada en ese commit.
- Escena/flujo accesible desde el juego, no solo clase aislada.
- Prueba positiva, negativa y de persistencia cuando aplique.
- Captura o vídeo QA de la versión exacta publicada.
- Limitaciones restantes documentadas.
- Preview Vercel listo si el cambio afecta el portal/export web.

## Estado al cierre de esta revisión
- Una corrección de orden de inicialización publicada en `tests/repo_sanity.py`.
- Auditoría remota ampliada con riesgos de integración y prioridades.
- No se ejecutó Godot ni Vite desde esta sesión.
- No se publicaron cambios de modelo 3D ni del controlador local de Codex.
- No se modificaron `main`, producción Vercel ni datos de Supabase.
