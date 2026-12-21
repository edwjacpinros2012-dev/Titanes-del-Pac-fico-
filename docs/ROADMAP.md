# Ruta de desarrollo

## Objetivo
Juego 3D original de guerra de robots gigantes contra monstruos colosales. Arquitectura objetivo: TypeScript, Three.js, Phaser para los sistemas 2D que aporten valor, Vite y Capacitor para Android. Godot permanece temporalmente como sistema heredado; solo se retirará al demostrar reemplazo de sistemas, contenido y pruebas.

## Hitos
- [x] Repositorio y prototipo inicial.
- [x] Arquitectura modular y datos configurables.
- [x] Controlador y escena visual provisional del Titán Alfa.
- [x] Lógica inicial de inventario, guardado, recetas y fabricación.
- [x] Lógica inicial de energía, construcción, clima, expediciones y descubrimientos.
- [x] Mercado interno con créditos ficticios, contratos y recompensas de juego.
- [x] Reconocimiento aéreo con helicópteros y regreso a base.
- [x] Ecosistema inicial y catálogo de doce Kaijus enemigos originales.
- [x] Encuentros con victoria, retirada, derrota y recuperación.
- [x] Diseño de campaña progresiva Mark I–V.
- [x] Diseño de alianzas, roles e interacción cooperativa.
- [x] Esquema SQL inicial para perfiles, alianzas, chat, bloqueos y denuncias.
- [x] Migración base para guardado en nube, progreso regional y vínculo de identidad Google Play Games (sin escritura directa desde el cliente).
- [x] Política de producto: descarga gratuita, sin compras dentro de la aplicación, suscripciones, anuncios ni Billing.
- [x] Guía de publicación gratuita y lista de verificación de Google Play.
- [x] Guía de originalidad y revisión de propiedad intelectual.
- [ ] Corregir e integrar todos los sistemas en la escena principal y HUD.
- [ ] Probar el árbol tecnológico y el guardado/restauración de cada mejora en Godot y dispositivos.
- [x] Añadir gestión lógica de diez instalaciones de base, requisitos, costes y producción pasiva local (pendiente de prueba en Godot).
- [x] Añadir árbol de nueve tecnologías con tres ramas, requisitos, costes de investigación y efectos sobre exploración, logística, producción, mantenimiento, movilidad y encuentros.
- [x] Añadir presión enemiga persistente en la primera línea costera: retiradas/derrotas pueden hacer perder el sector y las victorias permiten reconquistarlo.
- [x] Añadir diagnóstico documentado de derrota, equilibrio y brechas del proyecto.
- [x] Primera integración de capacidad de almacén, producción de investigación, descuento de reparaciones y radio de reconocimiento (validación funcional en dispositivo pendiente).
- [x] Añadir autosalvado periódico y al suspender/cerrar; [ ] ampliar cobertura de guardado y probar restauración completa en dispositivo.
- [ ] Producir modelos 3D finales, rig y animaciones.
- [ ] Crear biomas jugables completos e IA avanzada.
- [ ] Configurar backend real, Auth, funciones de servidor y políticas RLS.
- [ ] Implementar guardado en nube validado por servidor.
- [ ] Implementar enlace Google Play Games Services y probarlo en Android.
- [ ] Implementar alianzas online con validación de permisos en servidor.
- [ ] Mantener chat desactivado hasta contar con moderación y controles de privacidad probados.
- [x] Añadir capa inicial de entrada para teclado, mando y controles táctiles.
- [x] Preparar ajustes generales de escalado, orientación horizontal y renderer compatible.
- [x] Añadir flujo de GitHub Actions para importar y ejecutar el proyecto en modo headless con Godot 4.3.
- [ ] Ajustar cada panel del HUD a móvil/tableta y validar resoluciones.
- [x] Añadir presets y scripts iniciales para Android, Web, Windows y Linux (exportación real pendiente de SDK/plantillas).
- [ ] Instalar y probar Android en dispositivos reales; probar Web, Windows, Linux, macOS e iOS con sus exportaciones específicas.
- [ ] Preparar política de privacidad, ficha, clasificación y formularios de Play Console.
- [ ] Completar pruebas cerradas y solicitar acceso a producción.
- [ ] Enviar a revisión de Google y esperar su decisión.

## Migración web-first
- [x] Auditar estructura, estado limpio de `main`, dependencias, escenas, scripts, recursos, pruebas y workflows.
- [x] Confirmar build web Vite/TypeScript y uso de Three.js/Phaser en navegador.
- [x] Reparar un `NameError` que hacía fallar el sanity check Godot existente.
- [x] Añadir pruebas focalizadas del guardado y transacciones web y validación de JSON/SVG.
- [x] Fortalecer workflow web con `npm ci`, auditoría npm, pruebas, validación de datos y build.
- [ ] Migrar y verificar los sistemas Godot pendientes y consolidar contenido sin duplicar reglas.
- [ ] Integrar y probar Capacitor/Android.
- [ ] Retirar escenas, scripts, pruebas y workflows Godot solo tras aprobar cobertura funcional, paridad de contenido y validación Android/web.

## Economía
La moneda y el mercado son exclusivamente sistemas ficticios de juego. No se implementarán compras con dinero real, microtransacciones, suscripciones, anuncios ni Google Play Billing.

## Reglas de producción
Un sistema solo se marca como terminado cuando está integrado, probado manualmente en Godot y documentado. Un esquema SQL no equivale a un backend desplegado; un archivo de configuración no equivale a una integración Android; una solicitud de publicación no equivale a aprobación.
