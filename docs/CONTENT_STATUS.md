# Estado de contenido

| Área | Estado real |
|---|---|
| Aplicación web | Menú, escena 3D y paneles locales ejecutables; no equivale a paridad con Godot |
| Three.js | Renderiza el mundo 3D web en navegador; falta medir rendimiento móvil |
| Phaser | Coordina escena, input y HUD 2D; no controla el renderizado del mundo Three.js |
| Sistemas TypeScript | Economía, mejoras, campaña y guardado local probados con unit tests focalizados |
| Capacitor / Android web | No integrado; no hay APK/AAB ni prueba física |
| Recursos reutilizables | Seis ilustraciones SVG en `public/assets`; `assets/` contiene solo inventario/README, sin modelos/texturas/audio finales |
| Datos neutrales | JSON validable; dos recursos `.tres` son específicos de Godot y requieren conversión |
| Sistemas del proyecto Godot | Se mantienen y se validan por separado hasta demostrar reemplazo y conservar recursos |
| Prototipo 3D | Código creado; pendiente de prueba local en Godot |
| Titán Alfa | Escena provisional integrada; no es modelo final |
| Controlador y enlace de pilotos | Código conectado al flujo principal; falta prueba local |
| Brechas oceánicas | Gestor y recompensas locales creados; falta prueba local |
| Mercado interno | Créditos ficticios y comercio de materiales; no usa dinero real |
| Contratos y recompensas | Sistemas locales creados; falta prueba local |
| Reconocimiento aéreo | Dos helicópteros provisionales; IA y navegación avanzadas pendientes |
| Ecosistema y Kaijus | Catálogo y encuentros iniciales; arte e IA finales pendientes |
| Campaña y Jaegers Mark | Progresión inicial creada; equilibrio y narrativa pendientes |
| Guardado local | Guardado JSON versionado; prueba de cierre/restauración pendiente |
| Alianzas locales | Demostración local; no es multijugador online |
| Cuentas | Cliente Supabase existente; proveedor aún sin configurar |
| Esquema comunidad | Migración SQL inicial; requiere revisión y despliegue manual |
| Guardado nube | Migración de tablas preparada; funciones de servidor y pruebas pendientes |
| Identidad Google Play Games | Esquema de vínculo preparado; SDK y verificación de tokens no integrados |
| Chat global | Debe permanecer desactivado hasta moderación y privacidad probadas |
| Compras con dinero real | No implementadas y excluidas del diseño |
| Exportación Android | Pendiente |
| Google Play | No se ha creado ficha ni enviado solicitud; no existe aprobación |
| Revisión de nombre y marcas | Guía creada; búsqueda legal y nombre definitivo pendientes |

Este documento evita confundir archivos de arquitectura con características integradas y verificadas.
