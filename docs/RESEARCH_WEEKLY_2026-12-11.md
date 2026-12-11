# Investigación semanal — 2026-12-11

## Resumen ejecutivo

La revisión detecta una decisión arquitectónica pendiente: `main` conserva Godot 4.3 como runtime, pero la PR #32 propone una migración web-only con Vite, TypeScript, Three.js, Phaser y PWA. La documentación de esa rama indica que no se debe retirar Godot ni sus datos hasta sincronizar y verificar la versión web. Por tanto, no conviene implementar dos veces NPC, economía, misiones o campaña.

Se inspeccionaron `README.md`, `scripts/core/save_manager.gd`, `src/game-systems.ts`, `package.json` y `docs/WEB_ONLY_MIGRATION.md` en la rama de migración.

## Referencias y patrones

1. **Godot 4.3 — Guardado de partidas**: https://docs.godotengine.org/en/4.3/tutorials/io/saving_games.html  
   Identificación de objetos persistentes y serialización. JSON exige conversión de tipos y validación. Adaptación: snapshot versionado por dominios (campaña, base, inventario, fauna, clima y misiones), validación completa antes de aplicar y respaldo recuperable.

2. **Godot 4.3 — Resources**: https://docs.godotengine.org/en/4.3/tutorials/scripting/resources.html  
   Datos tipados, reutilizables y serializables. Adaptación: Resources para definiciones estáticas de especies, especialistas, edificios y misiones; estado dinámico del jugador separado.

3. **Godot 4.3 — Profiler**: https://docs.godotengine.org/en/4.3/tutorials/scripting/debug/the_profiler.html y https://docs.godotengine.org/en/4.3/classes/class_performance.html  
   Medición de tiempos, memoria, objetos y draw calls. Adaptación: benchmark reproducible con 8/16/32 entidades antes de optimizar.

4. **Xbox Accessibility Guidelines 112/114**: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/112 y https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/114  
   Foco predecible, navegación coherente y contexto suficiente. Adaptación: mismo orden de foco y explicación de coste/resultado en hangar, campaña, mercado y ajustes.

5. **Microsoft Game Publishing — accesibilidad de controles**: https://learn.microsoft.com/en-us/gaming/game-publishing/concepts/metadata-accessibility  
   Remapeo y navegación digital/analógica. Adaptación: remapear acciones abstractas y reflejar los cambios en tutoriales y ayudas.

## Estado real del repositorio

- `main` conserva `project.godot`, scripts Godot y workflow Godot. El README describe Godot como motor objetivo.
- `src/game-systems.ts` contiene otra implementación de progresión, recursos, edificios, misiones y guardado local.
- `docs/WEB_ONLY_MIGRATION.md` existe en `migration/web-only`, no en `main`. Propone web-only y PWA primero; Capacitor/APK después, condicionado a build e instalación real.
- PR #32 está abierta en borrador; indica que falta sincronizar la última versión jugable web y probar typecheck/build/instalación.
- PR #26 (validación transaccional de guardado Godot) continúa abierta; no está integrada.
- PR #31 añade cargador GLB pero aún no se ha conectado a escena ni probado en motor.
- PR #29 propone generación Blender, pero no afirma haber ejecutado Blender ni generado/importado GLB.
- PR #30 conecta modelos en la rama web; la comprobación visual de GLB sigue pendiente.
- PR #27 corrige sanity check en otra rama.
- En el commit consultado `eec6ccc5e636c24efbd1780e0a44d8ff3a2f137f`, los workflows web y typecheck/build finalizaron con éxito. Godot falló en Repository sanity checks; core tests y smoke run se omitieron.

## Propuestas priorizadas

### P0 — Fuente de verdad y continuidad de partidas
- **Propuesta:** matriz de paridad Godot/web antes de fusionar migración; un propietario por sistema y una sola implementación jugable objetivo.
- **Dependencias:** PR #32, README, `src/game-systems.ts`, sistemas Godot y documentación de diseño.
- **Aceptación:** cada sistema tiene propietario; los datos sobreviven actualización; no hay dos loops divergentes; se listan datos pendientes de migrar.
- **Riesgos:** pérdida de progreso, divergencia entre ramas y eliminación prematura de contenido.

### P0 — Carga transaccional
- **Propuesta:** completar validación previa de snapshots Godot y versionar/validar localStorage web. El respaldo solo se reemplaza por un snapshot válido.
- **Dependencias:** SaveManager, TitanesSystems, PR #26 y tests.
- **Aceptación:** snapshot inválido no cambia ningún campo; migración válida normaliza datos; fallo de escritura no destruye backup.
- **Riesgos:** rechazar partidas antiguas válidas o aceptar datos mal formados.

### P1 — Especialistas asignables
- **Propuesta:** reutilizar NPC existentes; asignar turno/rol a instalación con bonificación medible.
- **Dependencias:** población NPC, edificios, economía, UI y guardado.
- **Aceptación:** efecto medible, sin duplicar NPC, persiste al recargar.
- **Riesgos:** inflación económica y acumulación de bonificaciones.

### P1 — Ledger y prioridad logística
- **Propuesta:** registrar origen, destino, cantidad, motivo e ID único; priorizar instalaciones esenciales.
- **Dependencias:** inventario, producción, mercado, contratos y edificios.
- **Aceptación:** transacciones idempotentes; saldo coincide con entradas/salidas; fallo no consume recursos.
- **Riesgos:** duplicar economía y generar demasiados registros.

### P2 — Mapa como vista del estado regional
- **Propuesta:** reutilizar RegionManager/POI; mapa muestra reconocimiento, clima y misiones reales.
- **Dependencias:** regiones, POI, reconocimiento y director de eventos.
- **Aceptación:** cada pin usa ID real y refleja cambios al completar misiones.
- **Riesgos:** mapa decorativo desconectado de la simulación.

### P2 — Ecología eficiente
- **Propuesta:** estados discretos de fauna y actualización menos frecuente para entidades lejanas; clima modifica observación y comportamiento.
- **Dependencias:** ecosistema, clima, reconocimiento y guardado.
- **Aceptación:** estado reproducible, carga reducida fuera de cámara y restauración sin duplicados.
- **Riesgos:** simulación costosa e incompatibilidad de partidas.

### P3 — Onboarding y accesibilidad
- **Propuesta:** tutorial por acciones, ayudas actualizadas, foco visible, teclado/mando y contexto para costes/acciones.
- **Dependencias:** UI, capa de entrada, tutorial y configuración.
- **Aceptación:** primer loop con teclado; foco predecible; controles remapeados reflejados en ayudas.
- **Riesgos:** tutorial intrusivo e inconsistencias entre pantallas.

### P4 — Benchmark
- **Propuesta:** escena de medición con 8/16/32 NPC/fauna y captura de tiempo, memoria y objetos.
- **Dependencias:** motor elegido y profiler.
- **Aceptación:** resultados repetibles en mismo equipo/configuración.
- **Riesgos:** optimizar métricas irrelevantes.

## Verificación y límites

- Inspección estática de archivos en GitHub; no se cambió gameplay ni se fusionó ninguna PR.
- Web validation y typecheck/build del commit consultado: éxito.
- Godot validation: fallo en sanity; core tests y smoke run omitidos.
- No se ejecutó manualmente Godot, Blender, navegador móvil ni Android.
- No se generó ni instaló APK; tampoco se declara probada la PWA.
- No se modifica código en paralelo a las PR abiertas ni se elimina contenido mientras la decisión de migración esté pendiente.

## Enlaces

- PR #26: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/26
- PR #27: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/27
- PR #29: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/29
- PR #30: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/30
- PR #31: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/31
- PR #32: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/32
- Actions: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/actions

## Conclusión

La prioridad es resolver fuente de verdad y migración segura de partidas. Hasta entonces, nuevas mecánicas deben ser pequeñas y no destructivas; no duplicar managers en Godot y web.
