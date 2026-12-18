# Investigación semanal — 2026-12-18

## Resumen ejecutivo

La investigación de esta semana identifica tres patrones útiles que todavía no están especificados con suficiente detalle en Titanes del Pacífico:

1. **Población viva a escala pequeña:** horarios y puestos de trabajo deterministas para los NPC nombrados, con simulación simplificada cuando están fuera de escena.
2. **Logística observable:** transportistas y depósitos con prioridades, reservas y trazabilidad; no una segunda economía.
3. **Eventos regionales encadenados:** eventos del mapa que nacen de estados existentes (clima, escasez, reconocimiento, instalaciones) y generan consecuencias verificables.

La prioridad de arquitectura continúa siendo resolver la fuente de verdad entre Godot y la propuesta web. No se debe duplicar gameplay en ambas ramas ni fusionar PRs con pruebas incompletas. Esta ejecución no modifica código de juego; crea un informe adicional y no destructivo.

## Referencias y qué aportan

### 1. Fable — Living Population (Xbox Wire, 10 de junio de 2026)
Fuente: https://news.xbox.com/en-us/2026/06/10/fable-living-population-details-explained-xbox-games-showcase-2026/

El equipo describe una población de más de mil NPC con rasgos, vivienda, empleo y horarios. El aprendizaje no es reproducir esa escala, sino dar coherencia a la vida cotidiana y que los personajes parezcan tener una rutina.

**Adaptación original:** conservar los NPC nombrados que ya existen y definir para cada uno un perfil de turno (inicio, trabajo, descanso, disponibilidad), un puesto y una prioridad. Para población ambiental, usar grupos agregados y no simular cientos de agentes individuales.

### 2. Against the Storm — Over-Haulers 1.10 (8 de julio de 2026)
Fuente: https://eremitegames.com/overhaulers-update-1-10/

La actualización rediseña el sistema de transportistas y añade modificadores del mapa mundial. Refuerza que el transporte debe ser un sistema visible, con reglas y consecuencias, no una resta invisible de inventario.

**Adaptación original:** asignar a cada movimiento un ID único, origen, destino, recurso, cantidad, prioridad y estado. Las instalaciones esenciales se atienden primero; si no hay capacidad, el pedido queda pendiente y el panel explica por qué.

### 3. Against the Storm — Rebel Hideout 1.11 (24 de septiembre de 2026)
Fuente: https://eremitegames.com/rebel-hideout-update-1-11/

La actualización añade un modificador de mapa y ajustes de tutorial, alertas y presentación de información.

**Adaptación original:** los sectores de campaña pueden tener modificadores regionales legibles (clima persistente, infraestructura incompleta, baja visibilidad o escasez). Cada modificador debe afectar una regla existente y aparecer explicado en el mapa.

### 4. Godot 4.3 — Profiler
Fuente: https://docs.godotengine.org/en/4.3/tutorials/scripting/debug/the_profiler.html

Permite identificar funciones costosas y picos de tiempo de cuadro. Medir primero evita optimizaciones especulativas.

**Adaptación original:** construir una escena de benchmark con 8, 16 y 32 entidades y registrar tiempo de proceso, memoria, cantidad de objetos y tiempo de carga. No fijar metas de FPS sin especificar hardware y configuración.

### 5. Godot 4.3 — Optimización de navegación
Fuente: https://docs.godotengine.org/en/4.3/tutorials/navigation/navigation_optimizing_performance.html

Las consultas de rutas y la sincronización de mapas de navegación pueden convertirse en costes importantes.

**Adaptación original:** limitar la frecuencia de recalcular rutas para NPC que no estén cerca del jugador; espaciar actualizaciones de entidades fuera de cámara y reutilizar rutas mientras el destino no cambie.

### 6. Godot 4.3 — Guardado de partidas
Fuente: https://docs.godotengine.org/en/4.3/tutorials/io/saving_games.html

La guía destaca la identificación de objetos persistentes, la reconstrucción por etapas y las limitaciones de JSON.

**Adaptación original:** snapshots versionados por dominios y una fase de validación completa antes de aplicar cambios. Las definiciones estáticas (catálogo de especies, edificios y roles) deben separarse del progreso dinámico del jugador.

## Comparación con sistemas ya documentados

| Área | Ya documentado o existente | Nueva precisión; evitar duplicado |
|---|---|---|
| NPC/especialistas | Ocho NPC, roles, rutas, solicitudes y propuesta de especialistas asignables | Añadir calendario de turnos y simulación agregada fuera de escena; no crear otro manager de población |
| Economía/logística | Inventario, mercado, contratos, producción y propuesta de ledger | ID idempotente, reserva de capacidad, prioridad y estado visible del traslado |
| Exploración/mapa | Regiones, POI, reconocimiento y mapa de campaña propuesto | Modificadores regionales que lean el estado real, no pins decorativos |
| Eventos/misiones | Directores de eventos, loop de misión y propuestas emergentes | Cadena causal: condición → alerta → elección → efecto regional persistente |
| Ecosistema/clima | Catálogo y estados iniciales de fauna; clima afecta reconocimiento | Actualización por distancia/sector y tick agregado fuera de escena |
| Mark I–V | Progresión por niveles y capacidades propuestas | Cada mejora debe desbloquear una interacción o función comprobable, no solo números |
| Persistencia | SaveManager y validación transaccional propuesta en PR #26 | Versionado por dominio y migración explícita; no añadir otro almacén |
| Accesibilidad/UI | Controles y recomendaciones de foco coherente | Mostrar prioridad, causa de bloqueo y resultado previsto en paneles de logística/eventos |
| Rendimiento | CI y smoke tests | Benchmark repetible antes de cambiar frecuencia de simulación |

## Propuestas priorizadas

### P0 — Fuente de verdad y continuidad
- **Propuesta:** resolver la matriz de paridad Godot/web antes de migrar o eliminar módulos.
- **Dependencias:** PR #32, main, src/game-systems.ts, project.godot, documentación de arquitectura.
- **Aceptación:** cada sistema tiene una implementación objetivo, una fuente de datos y un dueño; existe inventario de datos que deben migrarse.
- **Riesgos:** pérdida de progreso, divergencia de ramas y trabajo duplicado.

### P0 — Guardado integral
- **Propuesta:** snapshots versionados por dominios, validados completamente antes de mutar el estado.
- **Dependencias:** SaveManager, GameState, fauna, clima, misiones, inventario y PR #26.
- **Aceptación:** snapshot inválido no altera ningún campo; restauración válida es idempotente; migraciones antiguas tienen casos de prueba.
- **Riesgos:** incompatibilidad con partidas previas y respaldo reemplazado por datos corruptos.

### P1 — Horarios de NPC
- **Propuesta:** turnos simples para NPC existentes, con estado visible y puesto asignado; fuera de escena usar simulación por intervalos.
- **Dependencias:** población NPC, instalaciones, reloj del mundo, UI y guardado.
- **Aceptación:** un NPC cambia de estado según horario; su puesto afecta una instalación; el horario se conserva al recargar.
- **Riesgos:** horarios rígidos, coste de navegación y bonificaciones acumulativas.

### P1 — Transporte con reservas
- **Propuesta:** cola de solicitudes y reservas de inventario/capacidad; prioridad de servicios esenciales y registro de cada traslado.
- **Dependencias:** inventario, depósitos, producción, contratos y ledger existente/propuesto.
- **Aceptación:** dos solicitudes no reservan el mismo recurso; un traslado cancelado libera la reserva; saldo y ledger coinciden.
- **Riesgos:** bloqueos de recursos, registros excesivos y doble contabilización.

### P1 — Eventos regionales causales
- **Propuesta:** combinar condiciones ya existentes para crear encargos emergentes breves, con caducidad y consecuencias.
- **Dependencias:** clima, regiones, reconocimiento, instalaciones, contratos y director de eventos.
- **Aceptación:** evento reproducible desde semilla; condición de origen registrada; completar o ignorar cambia un estado regional observable.
- **Riesgos:** spam de alertas, misiones imposibles y recompensas repetibles.

### P2 — Simulación ecológica por sectores
- **Propuesta:** actualizar fauna cercana con mayor frecuencia y fauna lejana con ticks agregados.
- **Dependencias:** ecosistema, clima, sectores y guardado.
- **Aceptación:** mismo estado de entrada/semilla produce el mismo resultado; al volver a una región no se duplican criaturas.
- **Riesgos:** saltos visibles de estado y pérdida de continuidad temporal.

### P2 — Modificadores de campaña
- **Propuesta:** condiciones regionales que cambian reglas existentes y explican sus efectos en el mapa.
- **Dependencias:** RegionManager, POI, clima, logística y misiones.
- **Aceptación:** cada modificador altera al menos una variable medible y se refleja en la interfaz.
- **Riesgos:** penalizaciones acumuladas que bloqueen el progreso.

### P2 — Capacidades Mark I–V
- **Propuesta:** cada generación añade una capacidad diferenciada y un reto de aprendizaje asociado.
- **Dependencias:** progresión, investigación, habilidades, tutorial y guardado.
- **Aceptación:** el desbloqueo cambia una acción disponible y sobrevive a la recarga.
- **Riesgos:** desequilibrio y progresión demasiado rápida.

### P3 — UI/UX y accesibilidad
- **Propuesta:** paneles de logística y eventos con foco coherente, etiquetas de prioridad, causa, coste y resultado esperado.
- **Dependencias:** capa de entrada, UI, configuración y tutorial.
- **Aceptación:** navegación por teclado/mando; foco visible; ayudas actualizadas tras remapear controles.
- **Riesgos:** saturación visual y diferencias entre pantallas.

### P4 — Benchmark
- **Propuesta:** medición repetible de 8/16/32 NPC/fauna y de rutas de navegación.
- **Dependencias:** runtime elegido, escena de prueba y profiler.
- **Aceptación:** registrar hardware, resolución, renderer, tiempo de cuadro, memoria y duración de carga.
- **Riesgos:** resultados no comparables si cambia la configuración.

## Estado de GitHub y validación

La revisión de PRs abiertas en la consulta de esta ejecución encontró:
- PR #33: informe de la semana anterior, abierta.
- PR #32: borrador de migración web/PWA, abierta.
- PR #26: validación transaccional del guardado Godot, abierta.
- PR #27: corrección del sanity check, abierta.
- PR #29–31: propuestas de generación/modelos y cargador GLB, abiertas.

La PR #33 confirma que la discrepancia entre Godot y web sigue siendo una decisión pendiente. La validación del commit e7457b404c41a4cb44fffd58df6669bddcf215a0 registró web validation y build/typecheck exitosos, pero Godot validation falló en repository sanity; las pruebas de lógica y smoke run quedaron omitidas.

En esta ejecución:
- Se creó la rama automation/weekly-research-2026-12-18 desde main.
- No se modificó código de juego.
- No se fusionó ninguna PR ni se retiró contenido.
- El informe debe pasar CI antes de considerarse validado.
- No se comprobó ejecución manual de Godot, Blender, Android ni exportación APK.

## Enlaces de seguimiento

- PR #26: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/26
- PR #27: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/27
- PR #29: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/29
- PR #30: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/30
- PR #31: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/31
- PR #32: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/32
- PR #33: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/pull/33
- GitHub Actions: https://github.com/edwjacpinros2012-dev/Titanes-del-Pac-fico-/actions

## Conclusión

La mejora de mayor valor no es simular mil NPC ni crear otra economía. Es dar horarios y tareas coherentes a la población existente, hacer visibles los traslados de recursos y permitir que las condiciones regionales produzcan misiones con consecuencias. Estas mejoras deben implementarse después de resolver la fuente de verdad y proteger la continuidad de las partidas.
