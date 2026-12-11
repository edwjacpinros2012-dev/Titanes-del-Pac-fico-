extends Node3D
class_name GlbCharacterLoader

## Cargador reutilizable de personajes GLB para Godot 4.
## El nodo conserva sus componentes; el modelo se instancia dentro del contenedor indicado.

signal model_loaded(instance: Node3D)
signal model_load_failed(path: String, reason: String)
signal animation_changed(clip_name: String)

@export_file("*.glb") var model_path: String = ""
@export var play_idle_on_load: bool = true
@export var idle_animation: StringName = &"idle"
@export var model_container_path: NodePath
@export var model_scale: Vector3 = Vector3.ONE
@export var model_offset: Vector3 = Vector3.ZERO

var animation_player: AnimationPlayer
var model_instance: Node3D
var _model_container: Node3D


func _ready() -> void:
	_resolve_container()
	if not model_path.is_empty():
		load_model()


## Permite cargar o cambiar el GLB desde código. Un path vacío reutiliza model_path.
func reload_model(path: String = "") -> bool:
	if not path.is_empty():
		model_path = path
	return load_model()


func load_model() -> bool:
	if not is_instance_valid(_model_container):
		_resolve_container()

	if model_path.strip_edges().is_empty():
		_report_load_error("Configura model_path en el Inspector o llama reload_model(path).")
		return false

	if not ResourceLoader.exists(model_path):
		_report_load_error("No existe el recurso GLB en la ruta indicada.")
		return false

	var resource: Resource = load(model_path)
	if resource == null or not (resource is PackedScene):
		_report_load_error("El recurso no se pudo cargar como PackedScene.")
		return false

	var packed_scene := resource as PackedScene
	var instance: Node = packed_scene.instantiate()
	if not (instance is Node3D):
		instance.queue_free()
		_report_load_error("La raíz del modelo GLB debe ser un Node3D.")
		return false

	var new_model := instance as Node3D
	new_model.name = "GLBModel"
	new_model.scale = model_scale
	new_model.position = model_offset

	# Añade primero el nuevo modelo: si la carga falla, el modelo anterior permanece.
	_model_container.add_child(new_model)

	var new_animation_player := _find_animation_player(new_model)
	var previous_model := model_instance

	model_instance = new_model
	animation_player = new_animation_player

	if is_instance_valid(previous_model):
		previous_model.queue_free()

	if animation_player == null:
		push_warning("GlbCharacterLoader: el modelo se cargó, pero no contiene AnimationPlayer.")

	model_loaded.emit(model_instance)

	if play_idle_on_load and is_instance_valid(animation_player):
		if not play_clip(idle_animation):
			push_warning("GlbCharacterLoader: no se encontró la animación '%s'. Animaciones disponibles: %s" % [idle_animation, ", ".join(get_available_animations())])

	return true


func play_clip(clip_name: StringName, custom_blend: float = 0.15, speed: float = 1.0) -> bool:
	if not is_instance_valid(animation_player):
		return false
	if not animation_player.has_animation(clip_name):
		return false

	if animation_player.current_animation != clip_name:
		animation_player.play(clip_name, custom_blend, speed)
		animation_changed.emit(String(clip_name))
	return true


func stop_animation() -> void:
	if is_instance_valid(animation_player):
		animation_player.stop()


func has_clip(clip_name: StringName) -> bool:
	return is_instance_valid(animation_player) and animation_player.has_animation(clip_name)


func get_available_animations() -> PackedStringArray:
	var names := PackedStringArray()
	if not is_instance_valid(animation_player):
		return names
	for animation_name in animation_player.get_animation_list():
		names.append(String(animation_name))
	return names


func _resolve_container() -> void:
	if not model_container_path.is_empty():
		var target := get_node_or_null(model_container_path)
		if target is Node3D:
			_model_container = target as Node3D
			return
		push_warning("GlbCharacterLoader: model_container_path no apunta a un Node3D; se creará LoadedModel.")

	_model_container = Node3D.new()
	_model_container.name = "LoadedModel"
	add_child(_model_container)


func _find_animation_player(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node as AnimationPlayer
	for child in node.get_children():
		var found := _find_animation_player(child)
		if found != null:
			return found
	return null


func _report_load_error(reason: String) -> void:
	push_error("GlbCharacterLoader: %s Ruta: %s" % [reason, model_path])
	model_load_failed.emit(model_path, reason)
