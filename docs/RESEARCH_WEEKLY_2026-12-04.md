# Informe semanal de investigación — 4 de diciembre de 2026

## Resumen ejecutivo

La revisión de `main` confirma que el proyecto ya dispone de managers para clima, ecosistema, población NPC, comercio, loop de misiones y guardado. No conviene añadir sistemas paralelos. La brecha más urgente encontrada esta semana está dentro del propio guardado: `SaveManager.load_game()` aplicaba recursos y niveles antes de comprobar que la colección de regiones fuera válida. Un perfil mal formado podía provocar una carga fallida después de haber cambiado parcialmente el estado vivo.

Se preparó una corrección en una rama y una PR, con pruebas para rechazar snapshots mal formados sin modificar la partida. La integración queda pendiente de revisión y CI. No se declara el cambio terminado hasta que se integre y la ejecución de Godot pase.

**Base inspeccionada:** `main`, HEAD `eec6ccc5e636c24efbd1780e0a44d8ff3a2f137f`.  
**Alcance:** Godot 4.3; no se modificó la versión web ni se cambiaron assets.  
**Originalidad:** se toman patrones abstractos de diseño; no se reutilizan personajes, nombres, mapas, historias, código ni recursos visuales protegidos.

## 1. Estado encontrado y comparación con informes previos

| Área | Implementación existente | Brecha que sigue abierta |
|---|---|---|
| NPC | `NpcPopulationManager`: 8 personas, roles, rutas por turnos, solicitudes, ánimo y confianza | Asignación persistente a instalaciones y beneficios laborales visibles |
| Economía | `TradeManager`, inventario, créditos ficticios, compra/venta y producción de base | Ledger común y estadísticas por instalación |
| Exploración | Regiones, POI, expediciones y reconocimiento | Mapa de sectores como grafo con conocimiento parcial |
| Misiones/eventos | `GameLoopManager`: misión inicial, expedición y evento regional de bonus | Eventos contextuales con decisiones y consecuencias |
| Ecosistema | `CreatureEcosystemManager`: ocho especies con movimiento y observación | Estados ecológicos persistentes y actualización por distancia |
| Clima | `WeatherManager`: cuatro estados, guardado y modificador de reconocimiento | Influencia ecológica y previsión legible |
| Mark I–V | Umbrales de campaña | Capacidades funcionales distintas por generación |
| Guardado | JSON local, escritura temporal, backup, perfil y guardado básico de GameState | Validación completa antes de mutar estado y snapshot integral del mundo |
| UI/accesibilidad | HUD, teclado y controles táctiles iniciales | Navegación predecible con teclado/mando, texto escalable y opciones desde el inicio |
| Rendimiento | CI de importación, lógica y ejecución breve | Benchmark repetible en PC modesto y Android real |

Las ideas de especialistas, ledger, mapa, misiones emergentes, clima/ecología y tutorial ya constan en los informes del 20 y 27 de noviembre y en la auditoría de arquitectura del 24 de noviembre. Esta entrega no las presenta como descubrimientos nuevos; las conserva como prioridades y añade detalles de aceptación.

## 2. Referencias y patrones útiles

### A. Satisfactory — prioridades de flujo logístico

**Fuente:** [Priority Merger — Satisfactory Wiki](https://satisfactory.wiki.gg/wiki/Priority_Merger)

El sistema permite dar prioridad a entradas de suministro y recurrir a fuentes secundarias cuando la principal no alcanza.

**Qué aporta:** una red de suministro puede expresar prioridades de forma explícita, en vez de repartir recursos sin contexto.

**Adaptación original:** en la base, permitir marcar un depósito o instalación como prioridad alta, normal o baja. Si el recurso escasea, el sistema atiende primero los servicios esenciales y explica qué quedó esperando.

**Evitar duplicados:** ampliar `BaseDevelopmentManager` y `TradeManager`; no crear otra economía ni otra moneda.

### B. Against the Storm — producción explicable y estados iniciales variables

**Fuentes:** [Quality of Life Update 1.7](https://eremitegames.com/quality-of-life-update-1-7/) y [Abandoned Settlement event](https://store.steampowered.com/news/app/1336490/view/4441205298304123167).

Las estadísticas de población, producción y consumo hacen legibles los resultados de edificios y modificadores. El evento de asentamiento abandonado ilustra cómo un estado inicial parcial puede cambiar la estructura de una misión.

**Qué aporta:** la interfaz debe explicar el origen de los recursos; un evento puede reutilizar una base parcialmente desarrollada para crear una operación distinta.

**Adaptación original:** panel de producción por instalación y una operación de recuperación de puesto costero con servicios parcialmente dañados, inventario limitado y una petición civil activa.

**Evitar duplicados:** usar los managers actuales de base, contratos y loop de misiones.

### C. Rain World — ecología emergente

**Fuente técnica:** [Unity — Exploring procedural design in Rain World: The Watcher](https://legacy-activation.unity3d.com/fr/blog/exploring-procedural-design-rain-world).

El artículo describe cómo reglas de comportamiento y relaciones entre criaturas pueden producir situaciones no guionizadas.

**Qué aporta:** una ecología interesante puede comenzar con pocos estados coherentes y reglas claras.

**Adaptación original:** probar dos especies con estados abstractos de reposo, desplazamiento, alerta y retirada. El clima y el sector pueden modificar probabilidades; los individuos lejanos actualizan con menor frecuencia.

**Evitar duplicados:** ampliar `CreatureEcosystemManager`; no crear otro catálogo de fauna.

### D. Godot 4.3 — validación y orden de restauración

**Fuentes oficiales:** [Saving games](https://docs.godotengine.org/en/4.3/tutorials/io/saving_games.html), [JSON](https://docs.godotengine.org/en/4.3/classes/class_json.html) y [Resources](https://docs.godotengine.org/en/4.3/tutorials/scripting/resources.html).

La guía de guardado recomienda identificar explícitamente los datos persistentes y reconoce que la carga de objetos y relaciones requiere una estrategia propia. JSON es legible, pero exige validar y convertir tipos; los Resources pueden serializar datos estructurados de Godot.

**Qué aporta:** validar el snapshot entero antes de aplicarlo; versionar datos y separar configuración de usuario del progreso.

**Adaptación original:** mantener JSON en el estado actual, validar primero cada campo y después aplicar todo el snapshot en un solo paso lógico. Evaluar Resources para definiciones estáticas de sectores, especialistas y misiones, no para reemplazar el guardado sin pruebas.

**Evitar duplicados:** corregir el `SaveManager` existente, no crear un segundo guardador.

### E. Godot 4.3 — medición de rendimiento

**Fuentes:** [Profiler](https://docs.godotengine.org/en/4.3/tutorials/scripting/debug/the_profiler.html), [Performance monitors](https://docs.godotengine.org/en/4.3/classes/class_performance.html) y [CPU optimization](https://docs.godotengine.org/en/4.3/tutorials/performance/cpu_optimization.html).

Godot expone tiempos de cuadro, física, navegación, memoria, objetos y draw calls. La documentación recomienda medir el cuello de botella antes de optimizar.

**Qué aporta:** un benchmark reproducible para evitar optimizaciones intuitivas que no resuelven el problema real.

**Adaptación original:** escena de prueba con 8, 16 y 32 criaturas, guardando tiempo de cuadro, nodos activos y memoria cuando el monitor esté disponible. Comparar siempre la misma escena y configuración.

**Evitar duplicados:** extender el pipeline QA actual; no crear un sistema de telemetría en tiempo real innecesario.

### F. Godot 4.3 — navegación accesible de interfaz

**Fuente:** [Keyboard/Controller Navigation and Focus](https://docs.godotengine.org/en/4.3/tutorials/ui/gui_navigation.html).

La documentación explica que cada pantalla necesita foco inicial y relaciones de navegación explícitas para evitar saltos impredecibles.

**Qué aporta:** teclado y mando necesitan un orden de navegación consistente, no solo botones que respondan al ratón.

**Adaptación original:** definir foco inicial y vecinos en los paneles de hangar, base, mercado y campaña; conservar acciones equivalentes en touch.

**Evitar duplicados:** usar los controles actuales y centralizar el esquema de acciones.

## 3. Propuestas priorizadas

### P0 — Carga transaccional y persistencia integral

**Propuesta:** validar todos los campos del snapshot antes de modificar GameState. Después ampliar el snapshot por fases para incluir región actual, misión, expedición, observaciones de fauna, clima, objetos recogidos y posición del jugador.

- **Dependencias:** `SaveManager`, `GameState`, `GameLoopManager`, `WeatherManager`, `CreatureEcosystemManager`, `main.gd`.
- **Criterios de aceptación:**
  1. Un snapshot válido conserva recursos, niveles y regiones.
  2. Un campo mal formado provoca rechazo sin alterar ningún campo del estado vivo.
  3. Cantidades de recursos son números finitos, no negativos y enteros.
  4. Un perfil anterior compatible sigue cargando.
  5. La recuperación desde backup se prueba sin duplicar recompensas.
- **Riesgos:** migraciones incompletas, restauración de estado en orden incorrecto y archivos parcialmente escritos.
- **Trabajo de esta semana:** corrección propuesta en PR; pendiente de CI y revisión.

### P1 — Especialistas asignables

**Propuesta:** asignar un NPC existente a una instalación compatible. El especialista aporta un efecto pequeño, visible y único.

- **Dependencias:** `NpcPopulationManager`, `BaseDevelopmentManager`, guardado y HUD.
- **Aceptación:** una persona no puede ocupar dos puestos; un puesto no acepta roles incompatibles; la asignación sobrevive a guardar/cargar; el beneficio aparece en las estadísticas.
- **Riesgos:** bonificaciones acumuladas por error y microgestión excesiva.

### P1 — Ledger y prioridades logísticas

**Propuesta:** registrar cada transferencia con origen, destino, cantidad y motivo; priorizar suministros esenciales en escasez.

- **Dependencias:** `TradeManager`, inventario, producción, contratos y UI.
- **Aceptación:** saldo = entradas − salidas; una operación inválida no cambia saldos; prioridad alta se atiende primero; los retrasos se muestran al jugador.
- **Riesgos:** doble contabilización y recursos que desaparecen entre managers.

### P1 — Recuperación de puesto y misiones contextuales

**Propuesta:** una operación secundaria se activa cuando se cumplen condiciones observables del mundo. Debe poder resolverse por reparación, suministro o reconocimiento.

- **Dependencias:** `GameLoopManager`, contratos, NPC, región y guardado.
- **Aceptación:** motivo visible, un solo evento urgente activo, límite de frecuencia, resultado persistente y recompensa única.
- **Riesgos:** interrumpir la misión principal o saturar al jugador.

### P2 — Mapa de campaña por sectores

**Propuesta:** grafo compacto de sectores conectados; reconocimiento revela POI y rutas gradualmente.

- **Dependencias:** regiones, POI, expediciones y reconocimiento.
- **Aceptación:** rutas bloqueadas explican requisito; desbloqueos idempotentes; conocimiento sobrevive al guardado.
- **Riesgos:** crear demasiadas zonas antes de que exista contenido jugable para ellas.

### P2 — Ecosistema influido por clima

**Propuesta:** aplicar estados ecológicos sencillos a dos especies y actualizar fauna distante a intervalos más largos.

- **Dependencias:** `CreatureEcosystemManager`, `WeatherManager`, regiones y guardado.
- **Aceptación:** condiciones iguales generan transiciones reproducibles en pruebas; observar no duplica recompensas; fauna distante reduce actualizaciones.
- **Riesgos:** aleatoriedad opaca y carga de CPU.

### P2 — Mark I–V con capacidades diferenciadas

**Propuesta:** cada generación desbloquea una función comprobable de exploración, estabilidad, información o gestión de energía; no solo más estadísticas.

- **Dependencias:** `CampaignManager`, investigación, controles y guardado.
- **Aceptación:** beneficio mostrado antes de desbloquear, acción verificable y pruebas para cada transición.
- **Riesgos:** confundir nivel de campaña con generación del Jaeger.

### P3 — Onboarding y accesibilidad

**Propuesta:** tutorial breve, repetible y saltable; ajustes de texto, contraste, subtítulos, reducción de movimiento y navegación por foco.

- **Dependencias:** HUD, PlatformInput, UI y preferencias.
- **Aceptación:** foco inicial definido; controles equivalentes; preferencias persisten; tutorial no bloquea.
- **Riesgos:** añadir más elementos a una interfaz ya cargada.

### P4 — Benchmark de rendimiento

**Propuesta:** escena fija con niveles de carga de fauna y registro de métricas.

- **Dependencias:** profiler, escena principal y dispositivos de prueba.
- **Aceptación:** ejecución repetible, datos de tiempo de cuadro y memoria, comparación antes/después en PC modesto y Android real.
- **Riesgos:** declarar compatibilidad sin pruebas físicas.

## 4. Cambios propuestos en GitHub

Se detectó un defecto concreto en `SaveManager.load_game()`: algunos campos se aplicaban antes de validar `unlocked_regions`. Si esa colección era inválida, el método devolvía fallo pero dejaba recursos y niveles parcialmente cambiados.

En la rama `automation/weekly-2026-12-04-save-validation` se preparó:

1. Validación completa del diccionario de recursos, regiones y niveles antes de modificar GameState.
2. Rechazo de cantidades negativas, fraccionarias o no numéricas.
3. Aceptación de valores JSON numéricos integrales, aunque el parser los represente como float.
4. Aplicación del snapshot solo después de superar todas las validaciones.
5. Cuatro aserciones nuevas: colección de regiones inválida, estado vivo intacto, cantidad fraccionaria rechazada e inventario sin modificación parcial.

**Archivos modificados:**
- `scripts/core/save_manager.gd`
- `tests/test_core_logic.gd`

**Estado:** PR abierta; no está integrada en main.

## 5. Validación y límites

- El archivo de pruebas contiene **86 llamadas a aserciones** tras los cambios. Es un recuento estático, no un resultado de ejecución.
- La rama usa el workflow existente `.github/workflows/godot-validation.yml`, que importa el proyecto, ejecuta sanity checks, corre el script de lógica y hace un smoke run de la escena.
- La validación real debe consultarse en la ejecución de GitHub Actions asociada a la PR.
- No se ejecutó Godot en este entorno.
- No se probó visualmente en Windows ni Android.
- No se exportó ni instaló un APK.
- No se migró el proyecto a una versión posterior de Godot; cualquier migración debe hacerse en rama separada y con copia del proyecto.

## 6. Orden recomendado

1. Revisar y ejecutar CI de la PR de guardado.
2. Integrar la corrección solo si Godot 4.3 valida scripts y pruebas.
3. Ampliar snapshot para fauna y estado del jugador con pruebas round-trip.
4. Crear una asignación piloto de especialista a una instalación.
5. Añadir ledger visible y prioridades de suministro.
6. Prototipar el puesto costero como misión emergente.
7. Medir rendimiento antes de aumentar fauna o sectores.

Regla de terminado: código integrado, prueba automática aprobada, prueba manual correspondiente y limitaciones documentadas.
