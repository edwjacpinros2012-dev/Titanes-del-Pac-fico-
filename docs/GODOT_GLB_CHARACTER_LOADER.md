# Integración del cargador GLB en Godot

El script `scripts/characters/glb_character_loader.gd` permite cargar un personaje GLB sin reemplazar el `CharacterBody3D`, sus colisiones ni el controlador de juego.

## Estado del recurso

La ruta de ejemplo usada anteriormente:

`res://assets/characters/titans/titan_alpha/model/titan_alpha.glb`

no existe actualmente en la rama `integration/phase-3`. Por eso el cargador ya no intenta abrir automáticamente una ruta inexistente: `model_path` queda vacío hasta que se asigne un GLB real.

## Instalación recomendada

1. Abre `scenes/characters/titans/titan_alpha.tscn`.
2. Conserva el nodo raíz `CharacterBody3D`, el script `scripts/titans/titan_controller.gd` y `CollisionShape3D`.
3. Añade un nodo hijo `Node3D` llamado `TitanGLBLoader` y adjúntale `scripts/characters/glb_character_loader.gd`.
4. Asigna en el Inspector la ruta real del archivo GLB.
5. Ajusta `model_scale` y `model_offset` para alinear el modelo con la cápsula de colisión.
6. Cuando el GLB esté validado, oculta o retira el arte provisional de `titan_alpha_visual.tscn`; no retires el controlador ni la colisión.

## Control de animaciones desde el controlador

Puedes obtener el cargador con:

```gdscript
@onready var glb_loader: GlbCharacterLoader = get_node_or_null("TitanGLBLoader")

func play_titan_animation(clip: StringName) -> void:
	if glb_loader and glb_loader.has_clip(clip):
		glb_loader.play_clip(clip)
```

Ejemplos de llamadas:

```gdscript
play_titan_animation(&"idle")
play_titan_animation(&"walk")
play_titan_animation(&"attack")
play_titan_animation(&"special")
```

Los nombres son ilustrativos: usa exactamente los clips que exponga el archivo GLB. Puedes inspeccionarlos con `get_available_animations()`.

## API disponible

- `reload_model(path)`: carga o sustituye el modelo en tiempo de ejecución.
- `play_clip(name, custom_blend, speed)`: reproduce un clip si existe.
- `has_clip(name)`: comprueba si está disponible.
- `get_available_animations()`: devuelve los nombres importados.
- `stop_animation()`: detiene la reproducción.

## Validación pendiente

No se ha añadido un GLB ficticio ni se ha cambiado la escena del Titán Alfa porque el asset real todavía no está en el repositorio. La importación y la prueba visual deben hacerse en Godot 4.3 cuando se incorpore el archivo.
