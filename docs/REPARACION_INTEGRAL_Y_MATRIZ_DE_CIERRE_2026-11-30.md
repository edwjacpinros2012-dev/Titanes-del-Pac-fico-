# Reparación integral y matriz de cierre — 30 noviembre 2026

## Propósito
Auditoría de la rama remota y plan de reparación verificable para Titanes del Abismo. Este documento no declara terminado ningún sistema por tener una escena, clase, tabla o botón: cada función debe integrarse al loop de juego, persistir cuando corresponda y superar pruebas.

## 1. Hallazgos confirmados en integration/phase-3

- project.godot define scenes/main.tscn como escena principal y declara características Godot 4.3 con renderer Compatibility. Comprobar la versión real del motor antes de cambiar esa declaración.
- scenes/characters/titans/titan_alpha_visual.tscn todavía usa una cápsula para torso, esfera para cabeza y cajas para brazos y piernas. Es geometría placeholder, no un Jaeger final.
- scripts/titans/titan_controller.gd contiene movimiento, ataque cercano, ataque de área, energía, defensa y señales. Deben probarse alcance, orientación, colisiones, cooldowns, energía, múltiples objetivos y estado derrotado.
- scripts/core/game_state.gd gestiona recursos, nivel de base/titán y regiones desbloqueadas.
- scripts/core/save_manager.gd guarda una parte del estado en JSON local con copia de respaldo y versión; no demuestra persistencia de todos los sistemas.
- scenes/main.tscn instancia el script principal y el director de combate de campo.
- README.md reconoce que arte final, IA avanzada, multijugador, Android y exportación web requieren validación.
- No se encontraron en la rama remota las rutas scripts/titans/titan_visual_builder.gd ni scripts/ui/game_frontend.gd mencionadas en el último informe de Codex. Esos cambios podrían seguir únicamente en el entorno local: recuperarlos antes de reemplazar archivos.
- Las auditorías ABC_MASTER_AUDIT.md, SYSTEMS_RESEARCH_AND_ARCHITECTURE.md e INVESTIGACION_DISENO_JUEGOS_Y_ARQUITECTURA_2026-11-24.md ya documentan brechas de combate 3D, IA, guardado, arte, multijugador y exportaciones.

## 2. Estado GitHub verificado

En la consulta de esta revisión, main e integration/phase-3 estaban idénticas: 0 commits de diferencia y mismo HEAD eec6ccc5e636c24efbd1780e0a44d8ff3a2f137f. Por tanto, el trabajo local descrito en los informes recientes de Codex no estaba publicado en esa rama remota en ese momento. Recuperar el working tree local y publicarlo en commits pequeños; no reconstruirlo de memoria.

## 3. Investigación: patrones adaptables, no contenido copiable

### Transformers: Devastation
PlatinumGames describe el cambio entre modo robot y vehículo como parte del ritmo de movimiento: alternar movilidad, esquiva, entrada/salida del combate y continuidad de acciones.
Adaptación original opcional: Modo Titán para interacción y maniobras a pie; Modo Tránsito para desplazamiento por el escenario. La transición debe ser animada y tener estados, cámara, colisión, velocidad y controles propios. Compartir una única fuente de verdad para vida, energía, inventario y progreso. Prototipar con una sola unidad. Si la dirección de diseño aprobada no contempla transformación, no forzarla: adaptar solo los principios de transición, aceleración y respuesta visual.
Fuente: https://www.platinumgames.com/works/transformers-devastation

### Armored Core VI
La entrevista oficial de PlayStation destaca que el ensamblaje afecta tanto estadísticas como sensación de movimiento y estilo de juego, y que la complejidad debe introducirse gradualmente.
Adaptación original: chasis, movilidad, reactor, sensores y módulos cambian valores y comportamiento observable; mostrar comparación antes/después, requisitos y costes. Empezar con pocos módulos equilibrados y conectar personalización a reparación, guardado y misiones.
Fuente: https://blog.playstation.com/2023/08/21/interview-with-the-creators-of-armored-core-vi-fires-of-rubicon/

### Godot
Usar escenas autocontenidas, responsabilidades claras, dependencias débiles y señales para comunicar eventos. El hangar no debe depender del mundo de combate ni heredar accidentalmente sus objetos.
Fuentes: https://docs.godotengine.org/en/stable/tutorials/best_practices/scene_organization.html y https://docs.godotengine.org/en/latest/getting_started/step_by_step/nodes_and_scenes.html

## 4. Arquitectura objetivo

- AppFlow: menús, carga de escenas, pausa y transiciones.
- Jaeger: estado, movimiento, modos, animación y personalización.
- Combat: objetivos, colisiones, impactos, salud, defensa, cooldowns y fin de encuentro.
- KaijuAI: máquina de estados determinista, señales de acción legibles y recuperación.
- MissionService: objetivos, progreso, requisitos, resultados y recompensas.
- Progression: XP, niveles, desbloqueos y campañas.
- InventoryEconomy: catálogo, cantidades, costes, ledger y límites.
- HangarBase: presentación visual separada de datos de jugador.
- SaveProfile: serialización versionada, migraciones, backup y restauración.
- Backend adapters: autenticación y sincronización remota; nunca incluir secretos en cliente.
- UI: presenta estados y solicita acciones a servicios; no concede recursos directamente.

## 5. Plan de reparación por prioridad

### P0 — recuperar y estabilizar
1. Recuperar el working tree local de Codex y compararlo con HEAD remoto.
2. Inventariar escenas, scripts, recursos, pruebas, export presets, workflows y dependencias.
3. Ejecutar importación headless y pruebas existentes sin eliminar tests.
4. Corregir errores de parseo, referencias rotas, nodos inexistentes y regresiones.
5. Mantener matriz de estado: ausente, placeholder, parcial, integrado o probado.
Aceptación: proyecto importa, escena principal abre y pruebas reproducibles.

### P1 — Jaeger y hangar
1. Sustituir primitivas por escena modular original: casco, torso, blindaje, hombros, brazos, manos, cadera, muslos, rodillas, pantorrillas y pies.
2. Añadir pivotes y articulaciones coherentes; evitar piezas flotantes y proporciones de juguete.
3. Preparar rig y animaciones de reposo, caminar, girar, presentar e impacto; transición de modo solo si se aprueba.
4. Crear materiales y paleta industrial coherentes con los PDF del proyecto.
5. Aislar el SubViewport del hangar del mundo de combate.
6. Añadir órbita de cámara, zoom, selección de módulos y comparación de estadísticas.
Aceptación: capturas del modelo completo desde varios ángulos, escena sin errores y cámara/selección funcionales. No llamar arte final a geometría placeholder.

### P2 — combate vertical slice
1. Un encuentro completo y repetible con un Jaeger y un Kaiju original.
2. Controles, movimiento, colisiones, indicadores de alcance y feedback visual.
3. Estados de IA: patrullar, detectar, aproximarse, señalizar acción, actuar, recuperarse y reevaluar.
4. Estados del Jaeger: normal, acción, defensa, recuperación, transición y derrotado.
5. Salud, energía, cooldowns, pausa, retirada y resultado.
6. Cámara estable, HUD legible y accesibilidad para teclado, mando y táctil.
7. Resultado estructurado para MissionService, no lógica duplicada en UI.
Aceptación: operación puede iniciarse, completarse, fallar y reiniciarse; no entrega recompensas duplicadas.

### P3 — misiones y progresión
Crear operaciones realmente jugables: tutorial, reconocimiento, defensa/rescate y encuentro de jefe. Cada una requiere objetivos, condición de éxito/fracaso, recompensas, reinicio y pruebas. La campaña desbloquea operaciones por requisitos reales. El informe explica resultado, daños, costes y progreso. Recompensas con identificador idempotente.

### P4 — inventario, módulos, fabricación y economía
Fuente única para catálogo y cantidades; equipar/desequipar con validación; efectos visibles; recetas y consumo; reparación por subsistema; ledger de transacciones; protección contra saldo negativo; pruebas de persistencia y restauración.

### P5 — base, NPC, alianzas y eventos
Conectar niveles, costes, producción y representación visual. Los NPC ofrecen servicios reales y no otorgan recursos por conversación. Alianzas empiezan con funciones asíncronas de servidor. No fingir presencia online. Chat deshabilitado hasta disponer de moderación, bloqueo, denuncias y controles adecuados.

### P6 — guardado y Supabase
Inventariar todos los campos persistentes, versionar migraciones, probar backup/restauración, distinguir invitado local de cuenta autenticada, validar RLS y validar recompensas/compras en servidor. No exponer service_role ni secretos.

Hallazgos Supabase observados: tablas players, player_saves, player_inventory, alliances, alliance_members, global_messages, mission_results, resource_transactions y world_events; todas con RLS habilitado y 0 filas en la consulta. Se listaron cuatro migraciones hasta server_owned_cloud_saves y no se encontraron Edge Functions desplegadas.

Riesgo pendiente: el asesor reporta public.save_player_game_state(p_save_data jsonb) como SECURITY DEFINER y ejecutable por authenticated. Revisar definición, search_path, validación del usuario, ownership y grants antes de cambiar permisos. No ejecutar cambios destructivos.

### P7 — Web/Vercel y exportaciones
Godot Web es el juego; la web es portal/contenedor. Exportar HTML5 y comprobar arranque real, recursos, audio, input, resize y errores. HTTP 200 no demuestra sesión jugable. Publicar Preview desde integration/phase-3, no tocar producción. Android/PC requieren builds y pruebas en dispositivos reales.

## 6. Originalidad y dirección artística

Los PDF del proyecto son la autoridad visual. Convertirlos en una hoja de estilo verificable: proporciones, silueta, capas de blindaje, escala ambiental, materiales, contraste, iluminación, composición y HUD. Crear modelos, texturas, animaciones, nombres y sonidos originales. No reutilizar recursos ni diseños protegidos de Transformers, Pacific Rim, Armored Core u otras franquicias.

## 7. Criterio universal de terminado

Un sistema solo se marca terminado si tiene: estado/datos validados; flujo completo; errores y cancelación; integración real al loop; persistencia/restauración si aplica; pruebas automatizadas; build/export correcto; prueba manual en plataforma; evidencia visual y documentación; commit remoto verificado.

Etiquetas obligatorias: Local, Commit publicado, Build aprobado, Preview desplegado, Probado en navegador/dispositivo y Producción. No confundirlas.

## 8. Cadencia de publicación

- Trabajar en integration/phase-3.
- Antes de editar: git status, rama, HEAD, diff y backup.
- Entregar bloques pequeños y funcionales.
- Ejecutar pruebas y smoke test.
- Crear commit descriptivo, push y verificar SHA remoto.
- Para cambios web, esperar Vercel Preview y revisar URL/logs.
- Mantener main y producción intactos hasta revisión explícita.
- Si no hay acceso al entorno local, pedir diff/commit exportado; nunca inventar archivos.
- Actualizar docs/PROGRESS.md con pruebas, SHA y limitaciones reales.

## 9. Orden inmediato

1. Recuperar cambios locales recientes de Codex, incluidos titan_visual_builder.gd, game_frontend.gd y escena actualizada si existen localmente.
2. Publicar el trabajo recuperado en integration/phase-3.
3. Ejecutar importación y pruebas Godot.
4. Reparar Jaeger y aislamiento del hangar.
5. Entregar Preview de Vercel verificable.
6. Completar el loop misión → resultado → recompensa → reparación/mejora → guardado.
7. Ampliar sistemas secundarios solo después de estabilizar el vertical slice.

## Estado de este documento

Diagnóstico y plan basados en archivos remotos y consultas de servicios. No afirma que el código local de Codex haya sido recuperado, que el Jaeger esté reconstruido ni que el juego haya sido probado o desplegado.