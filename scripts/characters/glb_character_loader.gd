extends Node3D
class_name GlbCharacterLoader

## Carga un personaje GLB sin borrar los demás componentes del nodo.
signal model_loaded(instance: Node3D)
signal model_load_failed(path: String, reason: String)
signal animation_changed(clip_name: String)

@export_file("*.glb") var model_path: String = "res://assets/characters/titans/titan_alpha/model/titan_alpha.glb"
@export var play_idle_on_load: bool = true
@export var idle_animation: StringName = &"idle"

## El modelo queda dentro de este contenedor. Si no se asigna, se crea uno.
@export var model_container_path: NodePath

var animation_player: AnimationPlayer
var model_instance: Node3D

var _model_container: Node3D


func _ready() -> void:
	_resolve_container()
	load_model()


func load_model() -> bool:
	if model_path.is_empty():
		_report_load_error("No se ha configurado model_path.")
		return false

	if not ResourceLoader.exists(model_path):
		_report_load_error("No existe el recurso GLB en la ruta indicada.")
		return false

	var resource: Resource = load(model_path)
	if resource == null or not (resource is PackedScene):
		_report_load_error("El recurso no se pudo cargar como PackedScene.")
		return false

	var packed_scene := resource as PackedScene
	var instance := packed_scene.instantiate()
	if not (instance is Node3D):
		instance.queue_free()
		_report_load_error("La raíz del modelo GLB debe ser un Node3D.")
		return false

	# Solo se libera la instancia creada por este cargador.
	if is_instance_valid(model_instance):
		model_instance.queue_free()

	model_instance = instance as Node3D
	_model_container.add_child(model_instance)
	animation_player = _find_animation_player(model_instance)

	if animation_player == null:
		push_warning("GlbCharacterLoader: el modelo se cargó, pero no contiene AnimationPlayer.")

	model_loaded.emit(model_instance)

	if play_idle_on_load and animation_player != null:
		if not play_clip(idle_animation):
			push_warning("GlbCharacterLoader: no se encontró la animación '%s'." % idle_animation)

	return true


func play_clip(clip_name: StringName) -> bool:
	if not is_instance_valid(animation_player):
		return false

	if not animation_player.has_animation(clip_name):
		push_warning("GlbCharacterLoader: animación no encontrada: %s" % clip_name)
		return false

	if animation_player.current_animation != clip_name:
		animation_player.play(clip_name)
		animation_changed.emit(String(clip_name))

	return true


func stop_animation() -> void:
	if is_instance_valid(animation_player):
		animation_player.stop()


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
		push_warning("GlbCharacterLoader: model_container_path no apunta a un Node3D.")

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
	push_error("GlbCharacterLoader: " + reason + " Ruta: " + model_path)
	model_load_failed.emit(model_path, reason)
