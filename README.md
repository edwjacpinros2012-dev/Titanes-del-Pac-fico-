# Titanes del Pacífico

Prototipo de juego de acción y estrategia con una migración gradual desde Godot a una aplicación web. La ruta objetivo es TypeScript, Three.js para el mundo 3D, Phaser para entrada/ciclo de juego e interfaz 2D, Vite y Capacitor para Android. **La migración no está completa:** el repositorio todavía contiene el proyecto y sistemas Godot, y la aplicación web aún no cubre toda su funcionalidad.

## Ejecutar la versión web
1. Instala Node.js 22 o superior y Python 3.
2. Clona el repositorio y ejecuta `npm ci`.
3. Ejecuta `npm run dev` y abre la URL local de Vite.
4. Usa `npm test`, `npm run validate:resources`, `npm run typecheck` y `npm run build` para validar.

La demo web ofrece menú, combate local básico, mejoras, edificios, inventario, economía y progresión de campaña guardada en `localStorage`. Las misiones posteriores a la primera aún no son escenarios jugables. La demo no sustituye todavía a todos los sistemas del proyecto Godot.

## Sistemas y contenido preparados
- Escena 3D inicial con movimiento, cámara y recolección básica.
- Recursos, inventario, fabricación, mejoras de base y evolución.
- Gestión lógica de diez instalaciones de base con desbloqueos, requisitos, costes y producción pasiva; sin arte final todavía.
- Titán Alfa y controlador con arte provisional de primitivas.
- Construcción, energía, investigación, clima y ciclo día/noche.
- Expediciones, puntos de interés y descubrimientos.
- Mercado interno con créditos ficticios, materiales, compra/venta y existencias limitadas.
- Contratos, recompensas de juego y reconocimiento con helicópteros.
- Ecosistema inicial y catálogo de doce Kaijus originales: los monstruos son amenazas enemigas, nunca mascotas ni compañeros.
- Encuentros con victoria, éxito parcial, retirada y derrota, con reparación y recuperación.
- Campaña y progresión inicial de Jaegers Mark I–V.
- Alianzas locales de demostración.
- Esquema inicial Supabase para perfiles, alianzas, chat moderado, bloqueos y denuncias.
- Base de datos adicional para guardado en nube, vinculación de identidad Google Play Games y progreso regional, con escrituras reservadas al servidor.

## Combate de campo jugable
- Al desplegarse, aparece una operación local con tres Kaijus hostiles que detectan al Titán, lo persiguen y atacan con una breve señal de preparación.
- **Espacio:** golpe frontal. **Clic derecho o F:** pulso de área con coste de energía y enfriamiento. **Mayús:** bloquear y reducir el daño recibido.
- El HUD de combate muestra integridad, energía, objetivo y controles; al neutralizar los tres enemigos se entregan materiales y se guarda el progreso con el `SaveSystem` existente.
- En pantallas táctiles se agregan botones de golpe, pulso y defensa junto con la cruceta virtual. La operación usa geometría provisional y no requiere assets externos.

## Economía y distribución
- El juego se prepara como **gratuito para descargar**.
- No habrá compras dentro de la aplicación, microtransacciones, suscripciones, anuncios ni Google Play Billing.
- El mercado ficticio dentro del mundo usa créditos obtenidos jugando; no procesa dinero real.
- Consulta `docs/ANDROID_FREE_RELEASE.md` para el proceso de Google Play.
- Consulta `data/platform/google_play_release.json` para el estado de preparación. Los valores marcados como provisionales no están listos para publicación.

## Plataformas objetivo
- Navegadores de escritorio y móviles: prototipo Vite/Three.js/Phaser.
- Android: objetivo futuro mediante Capacitor; no hay proyecto Android ni APK verificable en este momento.
- La compatibilidad, rendimiento, persistencia y controles deben comprobarse en navegadores y dispositivos reales antes de declarar una plataforma lista.

## Controles principales
- **WASD / flechas / stick izquierdo:** moverse.
- **Pantalla táctil:** cruceta virtual y botones de acción.
- **E:** recoger recurso cercano.
- **B:** mejorar el Centro de mando.
- **V:** seleccionar instalación de base.
- **N:** mejorar la instalación seleccionada.
- **T:** evolucionar el titán.
- **F:** sincronizar pilotos; en combate también activa el pulso del titán.
- **R:** estabilizar una brecha.
- **H:** enviar helicópteros.
- **C:** abrir/cerrar mercado interno; con el mercado abierto, 1–3 compra y 4–6 vende con créditos ficticios.
- **J:** iniciar/resolver encuentro Kaiju; tecla de retirada según configuración del prototipo.
- **Espacio / clic derecho / Mayús:** atacar, pulso especial y bloquear en combate de campo.

## Loop inicial integrado (prototipo)
- Misión inicial de recolección de metal con progreso y recompensa de energía/investigación.
- Al completarla se desbloquea Islas Quebradas.
- Expedición: reúne cristal y recibe una recompensa, con cancelación.
- Eventos regionales temporales que dan un recurso extra al recoger el tipo indicado.
- El estado de misión, expedición, región y evento se guarda en el perfil local.
- Pruebas automáticas añadidas para este loop; revisar GitHub Actions antes de asumir que la última revisión está aprobada.

## Estructura
- `src/`: aplicación TypeScript, renderizado 3D, interfaz y sistemas de la demo web.
- `public/assets/`: ilustraciones SVG usadas por la interfaz web.
- `assets/`: espacios de recursos y documentación; aún no contiene modelos, texturas ni audio de producción.
- `scenes/` y `scripts/`: escenas y sistemas Godot conservados durante la migración.
- `data/`: contenido configurable compartido; algunos archivos `.tres` siguen siendo específicos de Godot.
- `backend/supabase/migrations/`: esquemas SQL iniciales; deben revisarse y aplicarse manualmente en un proyecto propio.
- `docs/`: diseño, investigación, publicación y estado.
- `web/`: página informativa; no es todavía una exportación jugable del juego.

## Cuentas, comunidad y seguridad
La autenticación y las alianzas online todavía no están conectadas a un servicio real. Supabase Auth y el esquema SQL son una base de arquitectura, no un backend desplegado. El chat global permanece deshabilitado hasta que se implementen moderación, controles parentales y revisión operativa.

Las credenciales privadas y claves de servicio nunca deben guardarse en el cliente Godot ni en GitHub. Las escrituras del progreso en nube y la vinculación de Google Play Games deben validarse desde un servidor confiable.

## Proceso de desarrollo

Consulta docs/DEVELOPMENT_PROCESS.md para el pipeline, gates de QA, pruebas mínimas, cadencia de revisión y criterios de lanzamiento.

## Validación automática
El workflow web instala desde el lockfile, comprueba dependencias, ejecuta TypeScript, pruebas de sistemas, validación de JSON/SVG y build Vite. El workflow Godot se conserva mientras existan sus sistemas y pruebas. Comprueba los resultados reales de GitHub Actions; una compilación web correcta no demuestra paridad funcional ni preparación Android.

## Estado real
El combate web es un prototipo local con geometría básica. Three.js dibuja el mundo y Phaser proporciona la escena, entrada y HUD; no hay dos motores simulando el mismo mundo. No se verificó paridad con los sistemas Godot, integración Android, consumo de memoria en móvil ni exportación instalable. Modelos y animaciones finales, más escenarios, IA avanzada, multijugador, Capacitor y pruebas en dispositivos requieren trabajo adicional.

## Publicación
Google Play requiere una cuenta de desarrollador y revisión de la aplicación. El creador menor de 18 años necesita que un padre, madre o tutor adulto gestione la cuenta y los acuerdos. La publicación y el cumplimiento de políticas deben verificarse antes de distribuir el juego.

Documentación:
- `docs/ANDROID_FREE_RELEASE.md`
- `docs/ORIGINALITY_AND_IP.md`
- `docs/ABC_MASTER_AUDIT.md` — auditoría completa A–Z, estado real y prioridades de cierre.
- `docs/ROADMAP.md`
- `docs/CONTENT_STATUS.md`
- `docs/SYSTEMS_RESEARCH_AND_ARCHITECTURE.md`
- `docs/DIAGNOSTICO_COMUNICACION_QA_REFERENCIAS.md` — matriz de comunicación entre sistemas, riesgos, pruebas P0, criterios de integración y referencias adicionales.
- `docs/DIAGNOSTICO_REAL_2026-11-18.md` — diagnóstico técnico con correcciones, resultados CI y bloqueos verificados.
- `docs/SECOND_PHASE_GAP_AUDIT_2026-11-18.md` — auditoría de segunda fase con brechas de integración, módulos no conectados, prioridades P0/P1/P2 y plan de vertical slice.
- `docs/DIAGNOSTICO_CAMPANA_JAEGERS_RECOMPENSAS_2026-11-19.md` — auditoría verificada de la demo web, campaña, Jaegers, recompensas, desbloqueos y prioridades.
- `docs/NIVELACION_UNIFORME_DE_SISTEMAS.md` — estándar común G0–G7 para nivelar todos los sistemas con pruebas y criterios de finalización.
- `docs/INVESTIGACION_DISENO_JUEGOS_Y_ARQUITECTURA_2026-11-24.md` — investigación de referencias de diseño, diagnóstico de la versión web, arquitectura objetivo y prioridades P0–P2.
- `docs/RESEARCH_WEEKLY_2026-11-27.md` — informe semanal con nuevas referencias, comparación de sistemas, prioridades, dependencias, criterios de aceptación y cambios de clima/guardado.

## Android

No hay todavía integración de Capacitor ni un artefacto Android. Consulta `docs/ANDROID_BUILD.md` y `docs/PLATFORM_TARGETS.md` para el estado y los criterios pendientes. Los scripts PowerShell actuales son del pipeline Godot heredado y no generan una app Capacitor.

La migración se rastrea en `docs/ROADMAP.md`, `docs/CONTENT_STATUS.md`, `docs/QA_TEST_MATRIX.md`, `docs/PLATFORM_TARGETS.md` y `docs/ARCHITECTURE.md`. No se retirarán archivos Godot hasta demostrar y probar los reemplazos web y preservar los recursos compartidos.
