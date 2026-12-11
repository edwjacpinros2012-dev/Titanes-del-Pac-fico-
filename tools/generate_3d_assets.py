"""Generador de modelos 3D para Titanes del Pacífico / Titanes del Abismo.

Uso:
    blender --background --python tools/generate_3d_assets.py

Genera GLB con materiales PBR, esqueletos articulados, acciones NLA y un
manifiesto verificable para Godot 4.x y Three.js. No descarga recursos externos.
"""
from __future__ import annotations

import json
import math
import struct
import sys
import traceback
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
GODOT_TITAN_DIR = ROOT / "assets" / "characters" / "titans"
GODOT_KAIJU_DIR = ROOT / "assets" / "characters" / "kaijus"
WEB_MODELS_DIR = ROOT / "public" / "models"
ROSTER_PATH = ROOT / "data" / "kaiju" / "kaiju_roster.json"
MANIFEST_PATH = ROOT / "data" / "generated_3d_assets_manifest.json"

FPS = 30
GLB_MIN_BYTES = 1024
EXPORT_SETTINGS = {
    "export_format": "GLB",
    "export_animations": True,
    "export_nla_strips": True,
    "export_skins": True,
    "export_morph": True,
    "export_materials": "EXPORT",
    "export_apply": True,
    "export_yup": True,
    "export_cameras": False,
    "export_lights": False,
}


def log(message: str) -> None:
    print("[TITANES-3D] " + str(message), flush=True)


def clear_scene() -> None:
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(
    name: str,
    base_color: Tuple[float, float, float],
    metallic: float = 0.75,
    roughness: float = 0.4,
    emission: Optional[Tuple[float, float, float]] = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = (*base_color, 1.0)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        raise RuntimeError("No se encontró Principled BSDF para " + name)
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = max(0.0, min(1.0, metallic))
    bsdf.inputs["Roughness"].default_value = max(0.04, min(1.0, roughness))
    if emission and emission_strength > 0:
        emission_socket = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
        if emission_socket:
            emission_socket.default_value = (*emission, 1.0)
        strength_socket = bsdf.inputs.get("Emission Strength")
        if strength_socket:
            strength_socket.default_value = emission_strength
    return mat


def finish_mesh(obj: bpy.types.Object, name: str, mat: bpy.types.Material) -> bpy.types.Object:
    obj.name = name
    obj.data.name = name + "_Mesh"
    obj.data.materials.append(mat)
    return obj


def add_box(
    name: str,
    size: Tuple[float, float, float],
    location: Tuple[float, float, float],
    mat: bpy.types.Material,
    bevel: float = 0.05,
    rotation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        modifier = obj.modifiers.new(name="Edge_Rounding", type="BEVEL")
        modifier.width = bevel
        modifier.segments = 3
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return finish_mesh(obj, name, mat)


def add_sphere(
    name: str,
    scale: Tuple[float, float, float],
    location: Tuple[float, float, float],
    mat: bpy.types.Material,
    segments: int = 20,
    rings: int = 12,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return finish_mesh(obj, name, mat)


def add_cylinder(
    name: str,
    radius: float,
    depth: float,
    location: Tuple[float, float, float],
    mat: bpy.types.Material,
    rotation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 20,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.object
    bevel = obj.modifiers.new(name="Cylinder_Edges", type="BEVEL")
    bevel.width = min(radius * 0.16, 0.06)
    bevel.segments = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return finish_mesh(obj, name, mat)


def rig_bones(kaiju: bool = False, scale: float = 1.0) -> Dict[str, Tuple[Tuple[float, float, float], Tuple[float, float, float], Optional[str]]]:
    bones = {
        "Root": ((0, 0.1, 0), (0, 0.55, 0), None),
        "Pelvis": ((0, 2.05, 0), (0, 2.55, 0), "Root"),
        "Spine": ((0, 2.55, 0), (0, 3.85, 0), "Pelvis"),
        "Head": ((0, 3.85, 0), (0, 4.55, 0), "Spine"),
        "UpperArm.L": ((-0.88, 3.72, 0), (-1.35, 3.02, 0), "Spine"),
        "Forearm.L": ((-1.35, 3.02, 0), (-1.48, 2.28, 0.08), "UpperArm.L"),
        "UpperArm.R": ((0.88, 3.72, 0), (1.35, 3.02, 0), "Spine"),
        "Forearm.R": ((1.35, 3.02, 0), (1.48, 2.28, 0.08), "UpperArm.R"),
        "Thigh.L": ((-0.55, 2.12, 0), (-0.62, 1.12, 0), "Pelvis"),
        "Shin.L": ((-0.62, 1.12, 0), (-0.64, 0.24, 0.02), "Thigh.L"),
        "Foot.L": ((-0.64, 0.24, 0.02), (-0.64, 0.12, 0.55), "Shin.L"),
        "Thigh.R": ((0.55, 2.12, 0), (0.62, 1.12, 0), "Pelvis"),
        "Shin.R": ((0.62, 1.12, 0), (0.64, 0.24, 0.02), "Thigh.R"),
        "Foot.R": ((0.64, 0.24, 0.02), (0.64, 0.12, 0.55), "Shin.R"),
    }
    if kaiju:
        bones["Tail.1"] = ((0, 2.8, -1.0), (0, 2.65, -2.0), "Pelvis")
        bones["Tail.2"] = ((0, 2.65, -2.0), (0, 2.45, -3.0), "Tail.1")
        bones["Tail.3"] = ((0, 2.45, -3.0), (0, 2.25, -3.85), "Tail.2")
    if scale != 1.0:
        bones = {name: (tuple(v * scale for v in head), tuple(v * scale for v in tail), parent) for name, (head, tail, parent) in bones.items()}
    return bones


def create_armature(name: str, kaiju: bool = False, scale: float = 1.0) -> bpy.types.Object:
    arm_data = bpy.data.armatures.new(name + "_Skeleton")
    arm_obj = bpy.data.objects.new(name + "_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    edit_bones = arm_data.edit_bones
    created = {}
    for bone_name, (head, tail, parent_name) in rig_bones(kaiju, scale).items():
        bone = edit_bones.new(bone_name)
        bone.head = Vector(head)
        bone.tail = Vector(tail)
        if parent_name:
            bone.parent = created[parent_name]
            bone.use_connect = (Vector(head) - created[parent_name].tail).length < 0.001
        created[bone_name] = bone
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.show_in_front = True
    return arm_obj


def bind_rigid_part(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object, bone_name: str) -> None:
    if bone_name not in arm_obj.data.bones:
        raise ValueError("Hueso inexistente: " + bone_name)
    group = mesh_obj.vertex_groups.new(name=bone_name)
    indices = [vertex.index for vertex in mesh_obj.data.vertices]
    if indices:
        group.add(indices, 1.0, "REPLACE")
    modifier = mesh_obj.modifiers.new(name="Titan_Armature", type="ARMATURE")
    modifier.object = arm_obj
    modifier.use_vertex_groups = True
    mesh_obj.parent = arm_obj
    mesh_obj.matrix_parent_inverse = arm_obj.matrix_world.inverted()


def add_animation(
    arm_obj: bpy.types.Object,
    action_name: str,
    frames: Dict[int, Dict[str, Dict[str, Tuple[float, ...]]]],
) -> None:
    animation_data = arm_obj.animation_data_create()
    action = bpy.data.actions.new(name=action_name)
    animation_data.action = action
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    for pose_bone in arm_obj.pose.bones:
        pose_bone.rotation_mode = "XYZ"
        pose_bone.rotation_euler = (0.0, 0.0, 0.0)
        pose_bone.location = (0.0, 0.0, 0.0)
    for frame, pose_map in frames.items():
        bpy.context.scene.frame_set(frame)
        for bone_name, transforms in pose_map.items():
            pose_bone = arm_obj.pose.bones.get(bone_name)
            if pose_bone is None:
                continue
            if "rot" in transforms:
                pose_bone.rotation_euler = tuple(math.radians(v) for v in transforms["rot"])
                pose_bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone_name)
            if "loc" in transforms:
                pose_bone.location = transforms["loc"]
                pose_bone.keyframe_insert(data_path="location", frame=frame, group=bone_name)
    bpy.ops.object.mode_set(mode="OBJECT")

    track = animation_data.nla_tracks.new()
    track.name = action_name
    strip = track.strips.new(action_name, int(action.frame_range[0]), action)
    strip.name = action_name
    strip.blend_type = "REPLACE"
    strip.extrapolation = "NOTHING"
    animation_data.action = None


def make_jaeger(jaeger_id: str, hull_rgb: Tuple[float, float, float], glow_rgb: Tuple[float, float, float], style: str) -> bpy.types.Object:
    clear_scene()
    hull = make_pbr_material(jaeger_id + "_Armor", hull_rgb, 0.88, 0.34)
    steel = make_pbr_material(jaeger_id + "_Gunmetal", (0.075, 0.105, 0.13), 0.92, 0.42)
    glow = make_pbr_material(jaeger_id + "_Reactor", glow_rgb, 0.25, 0.12, glow_rgb, 5.0)
    accent_rgb = (0.78, 0.25, 0.12) if style == "gipsy" else ((0.95, 0.68, 0.16) if style == "striker" else (0.24, 0.55, 0.38))
    accent = make_pbr_material(jaeger_id + "_Warning_Stripes", accent_rgb, 0.55, 0.3)
    arm = create_armature(jaeger_id)
    parts: List[Tuple[bpy.types.Object, str]] = []

    chest_width = 2.35 if style == "cherno" else (2.05 if style == "gipsy" else 1.82)
    parts.append((add_box("Pelvis_Armor", (1.55, 0.68, 1.02), (0, 2.28, 0), steel, 0.12), "Pelvis"))
    parts.append((add_box("Main_Torso", (chest_width, 1.48, 1.18), (0, 3.32, 0), hull, 0.16), "Spine"))
    parts.append((add_box("Back_Power_Pack", (1.35, 1.05, 0.52), (0, 3.35, -0.72), steel, 0.09), "Spine"))
    parts.append((add_cylinder("Chest_Reactor_Ring", 0.39, 0.16, (0, 3.35, 0.62), glow, (math.radians(90), 0, 0)), "Spine"))
    parts.append((add_sphere("Reactor_Lens", (0.23, 0.23, 0.10), (0, 3.35, 0.73), glow), "Spine"))
    for side in (-1, 1):
        parts.append((add_cylinder("Back_Vent_" + str(side), 0.13, 0.35, (side * 0.48, 3.55, -1.02), glow, (math.radians(90), 0, 0)), "Spine"))

    if style == "cherno":
        parts.append((add_box("Heavy_Head", (1.18, 0.78, 0.98), (0, 4.35, 0.05), hull, 0.12), "Head"))
        parts.append((add_box("Wide_Visor", (0.78, 0.13, 0.16), (0, 4.34, 0.57), glow, 0.035), "Head"))
        parts.append((add_box("Shoulder_Shield.L", (1.12, 0.92, 1.12), (-1.34, 3.76, -0.02), steel, 0.15), "UpperArm.L"))
        parts.append((add_box("Shoulder_Shield.R", (1.12, 0.92, 1.12), (1.34, 3.76, -0.02), steel, 0.15), "UpperArm.R"))
    else:
        parts.append((add_box("Conn_Pod", (0.84, 0.68, 0.82), (0, 4.34, 0.08), hull, 0.12), "Head"))
        parts.append((add_box("Optical_Visor", (0.62, 0.12, 0.14), (0, 4.34, 0.53), glow, 0.025), "Head"))

    for side, suffix in ((-1, "L"), (1, "R")):
        parts.append((add_sphere("Shoulder_Joint." + suffix, (0.43, 0.42, 0.43), (side * 1.0, 3.68, 0), steel), "Spine"))
        parts.append((add_box("Upper_Arm_Armor." + suffix, (0.72, 0.78, 0.82), (side * 1.22, 3.32, 0), hull, 0.12), "UpperArm." + suffix))
        parts.append((add_cylinder("Elbow_Hydraulic." + suffix, 0.16, 0.55, (side * 1.38, 2.93, -0.10), steel), "Forearm." + suffix))
        parts.append((add_box("Forearm_Gauntlet." + suffix, (0.72, 0.88, 0.82), (side * 1.43, 2.52, 0.08), hull, 0.12), "Forearm." + suffix))
        if style == "striker":
            parts.append((add_box("Wrist_Blade." + suffix, (0.14, 0.88, 0.28), (side * 1.68, 2.28, 0.40), accent, 0.035), "Forearm." + suffix))
        else:
            parts.append((add_box("Armor_Stripe." + suffix, (0.12, 0.54, 0.12), (side * 1.43, 2.53, 0.50), accent, 0.02), "Forearm." + suffix))

        parts.append((add_sphere("Hip_Joint." + suffix, (0.31, 0.34, 0.34), (side * 0.57, 2.02, 0), steel), "Pelvis"))
        parts.append((add_box("Thigh_Armor." + suffix, (0.78, 0.84, 0.82), (side * 0.62, 1.60, 0), steel, 0.12), "Thigh." + suffix))
        parts.append((add_cylinder("Knee_Piston." + suffix, 0.14, 0.44, (side * 0.62, 1.14, -0.36), glow), "Shin." + suffix))
        parts.append((add_box("Shin_Armor." + suffix, (0.82, 0.82, 0.88), (side * 0.62, 0.69, 0), hull, 0.12), "Shin." + suffix))
        parts.append((add_box("Magnetic_Foot." + suffix, (0.92, 0.30, 1.20), (side * 0.64, 0.17, 0.22), steel, 0.08), "Foot." + suffix))

    for obj, bone in parts:
        bind_rigid_part(obj, arm, bone)

    add_animation(arm, "idle", {
        1: {"Spine": {"rot": (0, 0, 0)}, "UpperArm.L": {"rot": (4, 0, 5)}, "UpperArm.R": {"rot": (4, 0, -5)}},
        30: {"Spine": {"rot": (1.5, 0, 0)}, "UpperArm.L": {"rot": (6, 0, 7)}, "UpperArm.R": {"rot": (6, 0, -7)}},
        60: {"Spine": {"rot": (0, 0, 0)}, "UpperArm.L": {"rot": (4, 0, 5)}, "UpperArm.R": {"rot": (4, 0, -5)}},
    })
    add_animation(arm, "walk", {
        1: {"Thigh.L": {"rot": (-22, 0, 0)}, "Thigh.R": {"rot": (22, 0, 0)}, "Shin.L": {"rot": (8, 0, 0)}, "Shin.R": {"rot": (0, 0, 0)}, "UpperArm.L": {"rot": (15, 0, 5)}, "UpperArm.R": {"rot": (-15, 0, -5)}, "Spine": {"rot": (3, -4, 0)}},
        24: {"Thigh.L": {"rot": (22, 0, 0)}, "Thigh.R": {"rot": (-22, 0, 0)}, "Shin.L": {"rot": (0, 0, 0)}, "Shin.R": {"rot": (8, 0, 0)}, "UpperArm.L": {"rot": (-15, 0, 5)}, "UpperArm.R": {"rot": (15, 0, -5)}, "Spine": {"rot": (3, 4, 0)}},
        48: {"Thigh.L": {"rot": (-22, 0, 0)}, "Thigh.R": {"rot": (22, 0, 0)}, "Shin.L": {"rot": (8, 0, 0)}, "Shin.R": {"rot": (0, 0, 0)}, "UpperArm.L": {"rot": (15, 0, 5)}, "UpperArm.R": {"rot": (-15, 0, -5)}, "Spine": {"rot": (3, -4, 0)}},
    })
    add_animation(arm, "attack", {
        1: {"Spine": {"rot": (0, 12, 0)}, "UpperArm.R": {"rot": (35, 0, -24)}, "Forearm.R": {"rot": (-15, 0, 0)}},
        12: {"Spine": {"rot": (12, -24, 0)}, "UpperArm.R": {"rot": (-78, 0, -8)}, "Forearm.R": {"rot": (-18, 0, 0)}},
        28: {"Spine": {"rot": (0, 0, 0)}, "UpperArm.R": {"rot": (4, 0, -5)}, "Forearm.R": {"rot": (0, 0, 0)}},
    })
    add_animation(arm, "hit", {
        1: {"Spine": {"rot": (-12, 7, 0)}, "Head": {"rot": (-8, 0, 0)}},
        18: {"Spine": {"rot": (0, 0, 0)}, "Head": {"rot": (0, 0, 0)}},
    })
    add_animation(arm, "special", {
        1: {"Spine": {"rot": (-10, 0, 0)}, "UpperArm.L": {"rot": (-22, 0, 42)}, "UpperArm.R": {"rot": (-22, 0, -42)}},
        16: {"Spine": {"rot": (8, 0, 0)}, "UpperArm.L": {"rot": (12, 0, 62)}, "UpperArm.R": {"rot": (12, 0, -62)}},
        36: {"Spine": {"rot": (0, 0, 0)}, "UpperArm.L": {"rot": (4, 0, 5)}, "UpperArm.R": {"rot": (4, 0, -5)}},
    })
    return arm


def make_kaiju(kaiju_id: str, role: str, tier: str) -> bpy.types.Object:
    clear_scene()
    scale_by_tier = {"I": 1.0, "II": 1.12, "III": 1.28, "IV": 1.45, "V": 1.62}
    scale = scale_by_tier.get(str(tier).upper(), 1.0)
    skin_color = (0.12, 0.19, 0.21) if role in ("armored", "siege") else (0.16, 0.24, 0.25)
    skin = make_pbr_material(kaiju_id + "_Dermis", skin_color, 0.12, 0.31)
    plate = make_pbr_material(kaiju_id + "_Carapace", (0.055, 0.105, 0.13), 0.32, 0.26)
    bio = make_pbr_material(kaiju_id + "_Bioluminescence", (0.04, 0.48, 0.62), 0.05, 0.16, (0.04, 0.72, 0.92), 3.2)
    accent = make_pbr_material(kaiju_id + "_Threat_Markings", (0.48, 0.20, 0.08), 0.08, 0.4)
    arm = create_armature(kaiju_id, kaiju=True, scale=scale)
    parts: List[Tuple[bpy.types.Object, str]] = []

    torso_width = 2.65 if role in ("armored", "siege") else (1.95 if role in ("swift", "stalker") else 2.3)
    torso_depth = 2.45 if role == "armored" else 1.95
    parts.append((add_sphere("Thorax", (torso_width * 0.5 * scale, 1.05 * scale, torso_depth * 0.5 * scale), (0, 2.85 * scale, 0), skin), "Spine"))
    parts.append((add_sphere("Abdominal_Plate", (0.82 * scale, 0.72 * scale, 0.76 * scale), (0, 2.12 * scale, 0.12 * scale), plate), "Pelvis"))
    head_scale = (0.78, 0.58, 0.78) if role != "siege" else (0.92, 0.68, 0.88)
    parts.append((add_sphere("Cranial_Crest", tuple(v * scale for v in head_scale), (0, 4.05 * scale, 0.42 * scale), plate), "Head"))
    for side in (-1, 1):
        eye_z = 1.04 * scale
        parts.append((add_sphere("Eye_Glow_" + str(side), (0.13 * scale, 0.10 * scale, 0.09 * scale), (side * 0.34 * scale, 4.12 * scale, eye_z), bio, 16, 10), "Head"))

    # Dorsal bioluminescent plates and role-specific silhouette.
    plate_count = 5 if role in ("armored", "siege") else 4
    for index in range(plate_count):
        y = (3.25 + index * 0.23) * scale
        z = (-0.45 - index * 0.27) * scale
        parts.append((add_box("Dorsal_Spine_" + str(index), (0.48 * scale, 0.72 * scale, 0.20 * scale), (0, y, z), bio if index % 2 == 0 else plate, 0.07 * scale, (math.radians(-24), 0, 0)), "Spine"))

    for side, suffix in ((-1, "L"), (1, "R")):
        arm_width = 0.90 if role in ("siege", "armored") else 0.66
        arm_length = 1.9 if role != "swift" else 1.55
        parts.append((add_sphere("Shoulder_Mass." + suffix, (0.48 * scale, 0.48 * scale, 0.48 * scale), (side * 1.0 * scale, 3.55 * scale, 0), plate), "Spine"))
        parts.append((add_box("Forelimb." + suffix, (arm_width * scale, arm_length * scale, 0.82 * scale), (side * 1.32 * scale, 2.85 * scale, 0.28 * scale), skin, 0.15 * scale), "UpperArm." + suffix))
        parts.append((add_sphere("Claw." + suffix, (0.25 * scale, 0.36 * scale, 0.42 * scale), (side * 1.38 * scale, 2.03 * scale, 0.48 * scale), plate), "Forearm." + suffix))
        parts.append((add_box("Thigh." + suffix, (0.88 * scale, 1.05 * scale, 0.92 * scale), (side * 0.76 * scale, 1.55 * scale, 0), skin, 0.16 * scale), "Thigh." + suffix))
        parts.append((add_box("Lower_Leg." + suffix, (0.78 * scale, 0.92 * scale, 0.88 * scale), (side * 0.80 * scale, 0.62 * scale, 0.02 * scale), plate, 0.14 * scale), "Shin." + suffix))

    # Differentiated appendages by Kaiju role; all remain fictional creature anatomy.
    if role in ("swift", "stalker", "ambusher"):
        for side in (-1, 1):
            parts.append((add_box("Lateral_Fin_" + str(side), (0.16 * scale, 0.85 * scale, 1.25 * scale), (side * 1.72 * scale, 3.18 * scale, -0.22 * scale), plate, 0.07 * scale, (math.radians(-18), 0, side * math.radians(18))), "Spine"))
    elif role in ("armored", "siege"):
        parts.append((add_box("Carapace_Shield", (2.9 * scale, 0.55 * scale, 1.65 * scale), (0, 3.45 * scale, -0.25 * scale), plate, 0.20 * scale), "Spine"))
        for side in (-1, 1):
            parts.append((add_sphere("Armor_Node_" + str(side), (0.40 * scale, 0.45 * scale, 0.38 * scale), (side * 1.18 * scale, 3.65 * scale, 0.35 * scale), accent), "Spine"))
    elif role in ("burrower",):
        parts.append((add_box("Boring_Crest", (0.34 * scale, 0.42 * scale, 1.15 * scale), (0, 3.85 * scale, 1.05 * scale), plate, 0.06 * scale, (math.radians(20), 0, 0)), "Head"))
    elif role in ("spitter", "disruptor"):
        parts.append((add_sphere("Throat_Sac", (0.56 * scale, 0.68 * scale, 0.42 * scale), (0, 3.0 * scale, 0.95 * scale), bio), "Spine"))
    elif role in ("territorial", "alpha"):
        parts.append((add_box("Crown_Horns", (1.65 * scale, 0.24 * scale, 0.28 * scale), (0, 4.42 * scale, 0.38 * scale), accent, 0.06 * scale), "Head"))

    for index, bone_name in enumerate(("Tail.1", "Tail.2", "Tail.3")):
        radius = (0.38 - index * 0.08) * scale
        z = (-1.15 - index * 0.88) * scale
        y = (2.62 - index * 0.18) * scale
        parts.append((add_sphere("Tail_Segment_" + str(index + 1), (radius, radius, 0.72 * scale), (0, y, z), skin), bone_name))
        parts.append((add_box("Tail_Ridge_" + str(index + 1), (0.12 * scale, 0.34 * scale, 0.42 * scale), (0, y + 0.28 * scale, z), bio, 0.035 * scale), bone_name))

    for obj, bone_name in parts:
        bind_rigid_part(obj, arm, bone_name)

    add_animation(arm, "idle", {
        1: {"Spine": {"rot": (3, 0, 0)}, "Tail.1": {"rot": (0, -4, 0)}, "Tail.2": {"rot": (0, 3, 0)}},
        30: {"Spine": {"rot": (7, 0, 0)}, "Tail.1": {"rot": (0, 5, 0)}, "Tail.2": {"rot": (0, -4, 0)}},
        60: {"Spine": {"rot": (3, 0, 0)}, "Tail.1": {"rot": (0, -4, 0)}, "Tail.2": {"rot": (0, 3, 0)}},
    })
    add_animation(arm, "walk", {
        1: {"Thigh.L": {"rot": (-20, 0, 0)}, "Thigh.R": {"rot": (20, 0, 0)}, "Tail.1": {"rot": (0, -8, 0)}},
        20: {"Thigh.L": {"rot": (20, 0, 0)}, "Thigh.R": {"rot": (-20, 0, 0)}, "Tail.1": {"rot": (0, 8, 0)}},
        40: {"Thigh.L": {"rot": (-20, 0, 0)}, "Thigh.R": {"rot": (20, 0, 0)}, "Tail.1": {"rot": (0, -8, 0)}},
    })
    add_animation(arm, "attack", {
        1: {"Spine": {"rot": (-14, 0, 0)}, "UpperArm.L": {"rot": (-35, 0, 15)}, "UpperArm.R": {"rot": (-35, 0, -15)}},
        14: {"Spine": {"rot": (20, 0, 0)}, "UpperArm.L": {"rot": (-72, 0, -10)}, "UpperArm.R": {"rot": (-72, 0, 10)}, "Tail.1": {"rot": (0, 18, 0)}},
        30: {"Spine": {"rot": (3, 0, 0)}, "UpperArm.L": {"rot": (0, 0, 0)}, "UpperArm.R": {"rot": (0, 0, 0)}, "Tail.1": {"rot": (0, 0, 0)}},
    })
    return arm


def validate_glb(path: Path) -> Dict[str, object]:
    if not path.is_file():
        raise RuntimeError("No se generó el archivo: " + str(path))
    size = path.stat().st_size
    if size < GLB_MIN_BYTES:
        raise RuntimeError("GLB demasiado pequeño (" + str(size) + " bytes): " + str(path))
    with path.open("rb") as handle:
        header = handle.read(12)
    if len(header) != 12:
        raise RuntimeError("Cabecera GLB incompleta: " + str(path))
    magic, version, declared_length = struct.unpack("<4sII", header)
    if magic != b"glTF" or version != 2 or declared_length != size:
        raise RuntimeError("Cabecera GLB inválida: " + str(path))
    return {"path": str(path.relative_to(ROOT)), "bytes": size, "glb_version": version}


def export_model(model_id: str, output_dirs: Iterable[Path]) -> List[Dict[str, object]]:
    exported = []
    for output_dir in output_dirs:
        output_dir.mkdir(parents=True, exist_ok=True)
        output_path = output_dir / (model_id + ".glb")
        bpy.ops.object.select_all(action="SELECT")
        bpy.context.view_layer.objects.active = next((obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"), None)
        if bpy.context.view_layer.objects.active is None:
            raise RuntimeError("La escena no contiene armature para " + model_id)
        bpy.ops.export_scene.gltf(filepath=str(output_path), **EXPORT_SETTINGS)
        exported.append(validate_glb(output_path))
    return exported


def load_roster() -> List[dict]:
    if not ROSTER_PATH.exists():
        log("No existe el roster; se omite la generación de Kaijus.")
        return []
    data = json.loads(ROSTER_PATH.read_text(encoding="utf-8"))
    entries = data.get("kaiju", [])
    if not isinstance(entries, list):
        raise ValueError("El campo 'kaiju' del roster debe ser una lista.")
    valid = []
    for entry in entries:
        if not isinstance(entry, dict) or not entry.get("id"):
            log("Entrada de Kaiju ignorada por falta de id.")
            continue
        valid.append(entry)
    return valid


def main() -> int:
    if bpy.app.version < (4, 0, 0):
        raise RuntimeError("Se requiere Blender 4.0 o superior.")
    bpy.context.scene.render.fps = FPS
    manifest = {
        "generator": "tools/generate_3d_assets.py",
        "blender_version": bpy.app.version_string,
        "format": "glTF Binary (GLB 2.0)",
        "targets": ["Godot 4.x", "Three.js"],
        "models": [],
        "errors": [],
    }

    jaegers = [
        ("titan_alpha", (0.12, 0.34, 0.48), (0.08, 0.8, 1.0), "gipsy"),
        ("striker_mark3", (0.58, 0.50, 0.24), (1.0, 0.85, 0.35), "striker"),
        ("cherno_mark4", (0.22, 0.30, 0.26), (0.35, 1.0, 0.65), "cherno"),
    ]
    for model_id, hull, glow, style in jaegers:
        try:
            log("Generando Jaeger: " + model_id)
            make_jaeger(model_id, hull, glow, style)
            files = export_model(model_id, (GODOT_TITAN_DIR / model_id / "model", WEB_MODELS_DIR))
            manifest["models"].append({"id": model_id, "type": "jaeger", "files": files, "animations": ["idle", "walk", "attack", "hit", "special"]})
        except Exception as exc:
            manifest["errors"].append({"id": model_id, "error": str(exc)})
            log("ERROR Jaeger " + model_id + ": " + str(exc))
            traceback.print_exc()

    for entry in load_roster():
        model_id = str(entry["id"])
        try:
            log("Generando Kaiju: " + model_id)
            make_kaiju(model_id, str(entry.get("role", "stalker")), str(entry.get("tier", "I")))
            files = export_model(model_id, (GODOT_KAIJU_DIR / model_id, WEB_MODELS_DIR))
            manifest["models"].append({"id": model_id, "type": "kaiju", "role": entry.get("role", "stalker"), "tier": entry.get("tier", "I"), "files": files, "animations": ["idle", "walk", "attack"]})
        except Exception as exc:
            manifest["errors"].append({"id": model_id, "error": str(exc)})
            log("ERROR Kaiju " + model_id + ": " + str(exc))
            traceback.print_exc()

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    log("Manifiesto guardado: " + str(MANIFEST_PATH))
    log("Modelos correctos: " + str(len(manifest["models"])) + " | errores: " + str(len(manifest["errors"])))
    return 1 if manifest["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
