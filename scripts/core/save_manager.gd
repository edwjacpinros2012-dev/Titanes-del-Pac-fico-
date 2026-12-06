extends Node
class_name SaveManager

const SAVE_PATH := "user://titanes_save.json"
const PROFILE_PATH := "user://titanes_profile.json"
signal save_completed
signal load_completed(success: bool)

func save_game(state: GameState) -> bool:
	if state == null:
		return false
	var payload := {
		"version": 1,
		"resources": state.resources.duplicate(true),
		"base_level": maxi(1, state.base_level),
		"titan_level": maxi(1, state.titan_level),
		"unlocked_regions": state.unlocked_regions.duplicate()
	}
	if not _write_json_atomic(SAVE_PATH, payload):
		push_error("No se pudo guardar el progreso.")
		return false
	save_completed.emit()
	return true

func load_game(state: GameState) -> bool:
	if state == null:
		load_completed.emit(false)
		return false
	var parsed := _load_json_with_backup(SAVE_PATH)
	if parsed.is_empty() or int(parsed.get("version", 0)) != 1:
		load_completed.emit(false)
		return false

	# Validate the complete snapshot before mutating live state.
	var loaded_resources: Variant = parsed.get("resources", {})
	if typeof(loaded_resources) != TYPE_DICTIONARY:
		load_completed.emit(false)
		return false
	var merged_resources: Dictionary = state.resources.duplicate(true)
	for resource_id in loaded_resources:
		var resource_key := str(resource_id).strip_edges()
		var raw_amount: Variant = loaded_resources[resource_id]
		if resource_key.is_empty() or typeof(raw_amount) not in [TYPE_INT, TYPE_FLOAT] or not is_finite(float(raw_amount)) or float(raw_amount) < 0.0 or not is_equal_approx(float(raw_amount), roundf(float(raw_amount))):
			load_completed.emit(false)
			return false
		merged_resources[resource_key] = int(raw_amount)

	var loaded_regions: Variant = parsed.get("unlocked_regions", ["aurora_coast"])
	if typeof(loaded_regions) != TYPE_ARRAY:
		load_completed.emit(false)
		return false
	var normalized_regions: Array[String] = []
	for region_value in loaded_regions:
		if typeof(region_value) != TYPE_STRING:
			load_completed.emit(false)
			return false
		var region_id: String = region_value.strip_edges()
		if not region_id.is_empty() and region_id not in normalized_regions:
			normalized_regions.append(region_id)
	if normalized_regions.is_empty():
		normalized_regions.append("aurora_coast")

	var loaded_base_level: Variant = parsed.get("base_level", 1)
	var loaded_titan_level: Variant = parsed.get("titan_level", 1)
	if typeof(loaded_base_level) not in [TYPE_INT, TYPE_FLOAT] or typeof(loaded_titan_level) not in [TYPE_INT, TYPE_FLOAT] or not is_finite(float(loaded_base_level)) or not is_finite(float(loaded_titan_level)) or not is_equal_approx(float(loaded_base_level), roundf(float(loaded_base_level))) or not is_equal_approx(float(loaded_titan_level), roundf(float(loaded_titan_level))):
		load_completed.emit(false)
		return false

	# Apply only after every field has passed validation.
	state.resources = merged_resources
	state.base_level = maxi(1, loaded_base_level)
	state.titan_level = maxi(1, loaded_titan_level)
	state.unlocked_regions = normalized_regions
	state.resources_changed.emit()
	state.progression_changed.emit()
	load_completed.emit(true)
	return true

func save_profile(snapshot: Dictionary) -> bool:
	var payload := snapshot.duplicate(true)
	payload["version"] = 2
	if not _write_json_atomic(PROFILE_PATH, payload):
		push_error("No se pudo guardar el perfil local.")
		return false
	save_completed.emit()
	return true

func load_profile() -> Dictionary:
	var snapshot := _load_json_with_backup(PROFILE_PATH)
	var version := int(snapshot.get("version", 0))
	return snapshot if version >= 1 and version <= 2 else {}

func _load_json_with_backup(path: String) -> Dictionary:
	var backup_path := path + ".bak"
	var parsed: Variant = {}
	if FileAccess.file_exists(path):
		var file := FileAccess.open(path, FileAccess.READ)
		if file != null:
			parsed = JSON.parse_string(file.get_as_text())
			file.close()
	if typeof(parsed) == TYPE_DICTIONARY and not parsed.is_empty():
		return parsed
	if not FileAccess.file_exists(backup_path):
		return {}
	var absolute_target := ProjectSettings.globalize_path(path)
	var absolute_backup := ProjectSettings.globalize_path(backup_path)
	if FileAccess.file_exists(path):
		var corrupt_path := path + ".corrupt"
		var absolute_corrupt := ProjectSettings.globalize_path(corrupt_path)
		if FileAccess.file_exists(corrupt_path):
			DirAccess.remove_absolute(absolute_corrupt)
		DirAccess.rename_absolute(absolute_target, absolute_corrupt)
	if DirAccess.rename_absolute(absolute_backup, absolute_target) != OK:
		return {}
	var backup_file := FileAccess.open(path, FileAccess.READ)
	if backup_file == null:
		return {}
	var backup_parsed: Variant = JSON.parse_string(backup_file.get_as_text())
	backup_file.close()
	return backup_parsed if typeof(backup_parsed) == TYPE_DICTIONARY else {}

func _write_json_atomic(path: String, payload: Dictionary) -> bool:
	var temp_path := path + ".tmp"
	var backup_path := path + ".bak"
	var file := FileAccess.open(temp_path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify(payload, "\t"))
	file.flush()
	file.close()
	var absolute_target := ProjectSettings.globalize_path(path)
	var absolute_temp := ProjectSettings.globalize_path(temp_path)
	var absolute_backup := ProjectSettings.globalize_path(backup_path)
	if FileAccess.file_exists(path):
		if FileAccess.file_exists(backup_path):
			DirAccess.remove_absolute(absolute_backup)
		if DirAccess.rename_absolute(absolute_target, absolute_backup) != OK:
			DirAccess.remove_absolute(absolute_temp)
			return false
	if DirAccess.rename_absolute(absolute_temp, absolute_target) != OK:
		if FileAccess.file_exists(backup_path):
			DirAccess.rename_absolute(absolute_backup, absolute_target)
		DirAccess.remove_absolute(absolute_temp)
		return false
	return true
