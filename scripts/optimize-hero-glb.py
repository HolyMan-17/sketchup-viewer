#!/usr/bin/env python3
"""
Optimizes viewer-frontend/src/assets/woodworking_tools.glb into a lightweight,
mobile-friendly static GLB at viewer-frontend/public/models/woodworking_tools.glb.

Optimizations performed:
1. Bakes rigid single-bone skinning + full scene graph transforms into static mesh coordinates,
   eliminating skins, JOINTS_0, WEIGHTS_0, and unused bone nodes.
2. Centers the grounded assembly at (x=0, minY=0, z=0) in metric scale (~1.68 m wide).
3. Repairs Sketchfab PBR material factors for forged steel, cast iron, brass, and timber.
4. Resizes embedded textures with PIL Lanczos filtering to web-optimal dimensions (512/256/128 px).
5. Quantizes POSITION (Int16), NORMAL (Int8), TEXCOORD_0 (Uint16) via KHR_mesh_quantization
   and packs triangle indices as UNSIGNED_SHORT (5123).
"""

from __future__ import annotations

import io
import json
import os
import struct
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_GLB = ROOT / "viewer-frontend" / "src" / "assets" / "woodworking_tools.glb"
DST_GLB = ROOT / "viewer-frontend" / "public" / "models" / "woodworking_tools.glb"

GLTF_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942

ACC_DTYPES = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}

ACC_COUNTS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT4": 16,
}

# Material tuning tuned by name to fix Sketchfab metallic=0, roughness=0 artifacts.
BRUSHED_STEEL_MATS = {
    "Chisel_Blade",
    "Clamp_Handle",
    "Hammer_Mid",
    "Hammer_Head",
    "Planer_Sole",
    "Planer_Blade",
    "Saw_Blade",
}
CAST_IRON_MATS = {
    "Clamp_Body",
    "Planer_Body",
    "Planer_Body_L_Cap",
    "Planer_Body_Lever",
    "Planer_Blade_Screw",
    "Saw_Handle_Metal",
}
BRASS_MATS = {
    "Planer_Body_Nut_1",
    "Planer_Body_Nut_2",
}

BENCH_IMAGE_INDICES = {0, 1}
HERO_TOOL_IMAGE_INDICES = {2, 3, 4, 5, 7, 8, 9, 10, 16, 18, 21}


def pad4(data: bytes, fill: bytes = b"\x00") -> bytes:
    rem = len(data) % 4
    if rem == 0:
        return data
    return data + fill * (4 - rem)


def quat_to_mat4(q: list[float]) -> np.ndarray:
    x, y, z, w = q
    n = np.sqrt(x * x + y * y + z * z + w * w)
    if n > 0:
        x, y, z, w = x / n, y / n, z / n, w / n
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    return np.array(
        [
            [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 0.0],
            [2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 0.0],
            [2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy), 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )


def node_local_matrix(node: dict[str, Any]) -> np.ndarray:
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float64).reshape((4, 4)).T

    m = np.eye(4, dtype=np.float64)
    if "translation" in node:
        t = np.eye(4, dtype=np.float64)
        t[:3, 3] = node["translation"]
        m = m @ t
    if "rotation" in node:
        m = m @ quat_to_mat4(node["rotation"])
    if "scale" in node:
        s = np.eye(4, dtype=np.float64)
        s[0, 0], s[1, 1], s[2, 2] = node["scale"]
        m = m @ s
    return m


def compute_world_matrices(nodes: list[dict[str, Any]]) -> list[np.ndarray]:
    parents: dict[int, int] = {}
    for idx, node in enumerate(nodes):
        for child in node.get("children", []):
            parents[child] = idx

    cache: dict[int, np.ndarray] = {}

    def solve(idx: int) -> np.ndarray:
        if idx in cache:
            return cache[idx]
        local = node_local_matrix(nodes[idx])
        if idx in parents:
            world = solve(parents[idx]) @ local
        else:
            world = local
        cache[idx] = world
        return world

    return [solve(i) for i in range(len(nodes))]


def read_accessor(
    gltf: dict[str, Any],
    bin_data: bytes,
    acc_idx: int,
) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    dtype = ACC_DTYPES[acc["componentType"]]
    comp_count = ACC_COUNTS[acc["type"]]
    byte_stride = bv.get("byteStride")
    item_bytes = np.dtype(dtype).itemsize * comp_count
    count = acc["count"]

    if byte_stride and byte_stride != item_bytes:
        out = np.empty((count, comp_count), dtype=dtype)
        for i in range(count):
            start = offset + i * byte_stride
            out[i] = np.frombuffer(bin_data, dtype=dtype, count=comp_count, offset=start)
        return out

    arr = np.frombuffer(bin_data, dtype=dtype, count=count * comp_count, offset=offset)
    if comp_count == 1:
        return arr.copy()
    return arr.reshape((count, comp_count)).copy()


def resize_embedded_image(raw_bytes: bytes, mime_type: str, img_idx: int) -> tuple[bytes, str]:
    with Image.open(io.BytesIO(raw_bytes)) as im:
        if img_idx in BENCH_IMAGE_INDICES:
            target = (512, 512)
            quality = 82
        elif img_idx in HERO_TOOL_IMAGE_INDICES:
            target = (256, 256)
            quality = 80
        else:
            target = (128, 128)
            quality = 78

        if im.size[0] > target[0] or im.size[1] > target[1]:
            im = im.resize(target, Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        if mime_type == "image/png":
            im.save(buf, format="PNG", optimize=True)
            return buf.getvalue(), "image/png"

        if im.mode != "RGB":
            im = im.convert("RGB")
        im.save(buf, format="JPEG", quality=quality, optimize=True)
        return buf.getvalue(), "image/jpeg"


def tune_material(mat: dict[str, Any]) -> dict[str, Any]:
    out = json.loads(json.dumps(mat))
    name = out.get("name", "")
    pbr = out.setdefault("pbrMetallicRoughness", {})
    out["doubleSided"] = True

    if name in BRUSHED_STEEL_MATS:
        pbr["metallicFactor"] = 0.72
        pbr["roughnessFactor"] = 0.34
    elif name in CAST_IRON_MATS:
        pbr["metallicFactor"] = 0.48
        pbr["roughnessFactor"] = 0.52
    elif name in BRASS_MATS:
        pbr["metallicFactor"] = 0.82
        pbr["roughnessFactor"] = 0.30
    else:
        pbr["metallicFactor"] = 0.0
        if pbr.get("metallicRoughnessTexture") is None:
            pbr["roughnessFactor"] = 0.82

    return out


def main() -> None:
    raw = SRC_GLB.read_bytes()
    magic, version, _total_len = struct.unpack_from("<III", raw, 0)
    if magic != GLTF_MAGIC or version != 2:
        raise RuntimeError(f"Unsupported GLB header: magic={magic:#x}, version={version}")

    json_len, json_type = struct.unpack_from("<II", raw, 12)
    if json_type != CHUNK_JSON:
        raise RuntimeError("Expected JSON chunk first")
    gltf = json.loads(raw[20 : 20 + json_len].decode("utf-8"))

    bin_hdr_offset = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", raw, bin_hdr_offset)
    if bin_type != CHUNK_BIN:
        raise RuntimeError("Expected BIN chunk second")
    bin_data = raw[bin_hdr_offset + 8 : bin_hdr_offset + 8 + bin_len]

    world_matrices = compute_world_matrices(gltf["nodes"])

    # Pre-decode inverseBindMatrices per skin as row-major 4x4 matrices.
    skin_ibms: dict[int, np.ndarray] = {}
    for s_idx, skin in enumerate(gltf.get("skins", [])):
        raw_ibms = read_accessor(gltf, bin_data, skin["inverseBindMatrices"]).astype(np.float64)
        skin_ibms[s_idx] = raw_ibms.reshape((-1, 4, 4)).transpose(0, 2, 1)

    baked_meshes: list[dict[str, Any]] = []
    global_min = np.array([np.inf, np.inf, np.inf], dtype=np.float64)
    global_max = np.array([-np.inf, -np.inf, -np.inf], dtype=np.float64)

    for node in gltf["nodes"]:
        if "mesh" not in node:
            continue
        mesh_idx = node["mesh"]
        mesh = gltf["meshes"][mesh_idx]
        prim = mesh["primitives"][0]
        attrs = prim["attributes"]

        pos = read_accessor(gltf, bin_data, attrs["POSITION"]).astype(np.float64)
        norm = read_accessor(gltf, bin_data, attrs["NORMAL"]).astype(np.float64)
        uv = read_accessor(gltf, bin_data, attrs["TEXCOORD_0"]).astype(np.float64)
        indices = read_accessor(gltf, bin_data, prim["indices"]).astype(np.uint32)

        if "skin" in node:
            s_idx = node["skin"]
            skin = gltf["skins"][s_idx]
            joints_attr = read_accessor(gltf, bin_data, attrs["JOINTS_0"])
            j_local = int(joints_attr[0, 0])
            j_node = skin["joints"][j_local]
            m = world_matrices[j_node] @ skin_ibms[s_idx][j_local]
        else:
            idx = gltf["nodes"].index(node)
            m = world_matrices[idx]

        # Transform positions & normals into baked Y-up metric world space.
        pos_h = np.concatenate([pos, np.ones((pos.shape[0], 1), dtype=np.float64)], axis=1)
        pos_w = (pos_h @ m.T)[:, :3]

        normal_mat = np.linalg.inv(m[:3, :3]).T
        norm_w = norm @ normal_mat.T
        norm_len = np.linalg.norm(norm_w, axis=1, keepdims=True)
        norm_len = np.where(norm_len > 1e-8, norm_len, 1.0)
        norm_w = norm_w / norm_len

        global_min = np.minimum(global_min, pos_w.min(axis=0))
        global_max = np.maximum(global_max, pos_w.max(axis=0))

        baked_meshes.append(
            {
                "name": mesh.get("name", f"mesh_{mesh_idx}"),
                "material": prim["material"],
                "pos": pos_w,
                "norm": norm_w,
                "uv": uv,
                "indices": indices,
            }
        )

    # Center horizontally (x=0, z=0) and place bottom of workbench on y=0.
    center_xz = np.array(
        [
            0.5 * (global_min[0] + global_max[0]),
            global_min[1],
            0.5 * (global_min[2] + global_max[2]),
        ],
        dtype=np.float64,
    )

    span = global_max - global_min
    print(f"Raw baked world span (m): {span.round(4).tolist()}")

    # Build new binary buffer and glTF descriptors.
    out_bin = bytearray()
    out_buffer_views: list[dict[str, Any]] = []
    out_accessors: list[dict[str, Any]] = []
    out_meshes: list[dict[str, Any]] = []
    out_nodes: list[dict[str, Any]] = [{"name": "Woodworking_Bench_Hero", "children": []}]
    out_images: list[dict[str, Any]] = []

    def append_chunk(raw_bytes: bytes) -> tuple[int, int]:
        while len(out_bin) % 4 != 0:
            out_bin.append(0)
        offset = len(out_bin)
        out_bin.extend(raw_bytes)
        length = len(raw_bytes)
        while len(out_bin) % 4 != 0:
            out_bin.append(0)
        return offset, length

    for idx, bm in enumerate(baked_meshes):
        pos = bm["pos"] - center_xz
        p_min = pos.min(axis=0)
        p_max = pos.max(axis=0)
        p_center = 0.5 * (p_min + p_max)
        p_half = np.maximum(0.5 * (p_max - p_min), 1e-6)

        print(
            f"  mesh {idx:02d} ({bm['name'][:28]:<28}): "
            f"min={p_min.round(3).tolist()} max={p_max.round(3).tolist()}"
        )

        # Quantize normalized positions into Int16 padded to 4xInt16 (8-byte stride).
        pos_normed = np.clip((pos - p_center) / p_half, -1.0, 1.0)
        pos_q = np.rint(pos_normed * 32767.0).astype(np.int16)
        pos_padded = np.zeros((pos_q.shape[0], 4), dtype=np.int16)
        pos_padded[:, :3] = pos_q
        pos_bv_off, pos_bv_len = append_chunk(pos_padded.tobytes())
        pos_bv_idx = len(out_buffer_views)
        out_buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": pos_bv_off,
                "byteLength": pos_bv_len,
                "byteStride": 8,
                "target": 34962,
            }
        )
        pos_acc_idx = len(out_accessors)
        out_accessors.append(
            {
                "bufferView": pos_bv_idx,
                "componentType": 5122,
                "normalized": True,
                "count": int(pos_q.shape[0]),
                "type": "VEC3",
                "min": pos_q.min(axis=0).astype(int).tolist(),
                "max": pos_q.max(axis=0).astype(int).tolist(),
            }
        )

        # Quantize normals into Int8 padded to 4xInt8 (4-byte stride).
        norm_q = np.rint(np.clip(bm["norm"], -1.0, 1.0) * 127.0).astype(np.int8)
        norm_padded = np.zeros((norm_q.shape[0], 4), dtype=np.int8)
        norm_padded[:, :3] = norm_q
        norm_bv_off, norm_bv_len = append_chunk(norm_padded.tobytes())
        norm_bv_idx = len(out_buffer_views)
        out_buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": norm_bv_off,
                "byteLength": norm_bv_len,
                "byteStride": 4,
                "target": 34962,
            }
        )
        norm_acc_idx = len(out_accessors)
        out_accessors.append(
            {
                "bufferView": norm_bv_idx,
                "componentType": 5120,
                "normalized": True,
                "count": int(norm_q.shape[0]),
                "type": "VEC3",
            }
        )

        # Quantize UVs into Uint16 (4 bytes per vertex).
        uv_q = np.rint(np.clip(bm["uv"], 0.0, 1.0) * 65535.0).astype(np.uint16)
        uv_bv_off, uv_bv_len = append_chunk(uv_q.tobytes())
        uv_bv_idx = len(out_buffer_views)
        out_buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": uv_bv_off,
                "byteLength": uv_bv_len,
                "byteStride": 4,
                "target": 34962,
            }
        )
        uv_acc_idx = len(out_accessors)
        out_accessors.append(
            {
                "bufferView": uv_bv_idx,
                "componentType": 5123,
                "normalized": True,
                "count": int(uv_q.shape[0]),
                "type": "VEC2",
            }
        )

        # Indices packed as UNSIGNED_SHORT (5123) since every mesh has < 9k vertices.
        if pos_q.shape[0] > 65535:
            raise RuntimeError(f"Mesh {bm['name']} exceeds uint16 index limit")
        idx_u16 = bm["indices"].astype(np.uint16)
        idx_bv_off, idx_bv_len = append_chunk(idx_u16.tobytes())
        idx_bv_idx = len(out_buffer_views)
        out_buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": idx_bv_off,
                "byteLength": idx_bv_len,
                "target": 34963,
            }
        )
        idx_acc_idx = len(out_accessors)
        out_accessors.append(
            {
                "bufferView": idx_bv_idx,
                "componentType": 5123,
                "count": int(idx_u16.shape[0]),
                "type": "SCALAR",
            }
        )

        mesh_id = len(out_meshes)
        out_meshes.append(
            {
                "name": bm["name"],
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": pos_acc_idx,
                            "NORMAL": norm_acc_idx,
                            "TEXCOORD_0": uv_acc_idx,
                        },
                        "indices": idx_acc_idx,
                        "material": bm["material"],
                        "mode": 4,
                    }
                ],
            }
        )

        node_id = len(out_nodes)
        out_nodes.append(
            {
                "name": bm["name"],
                "mesh": mesh_id,
                "translation": [float(v) for v in p_center],
                "scale": [float(v) for v in p_half],
            }
        )
        out_nodes[0]["children"].append(node_id)

    orig_img_bytes = 0
    new_img_bytes = 0
    for img_idx, img in enumerate(gltf.get("images", [])):
        bv = gltf["bufferViews"][img["bufferView"]]
        start = bv.get("byteOffset", 0)
        raw_img = bin_data[start : start + bv["byteLength"]]
        orig_img_bytes += len(raw_img)
        resized_bytes, out_mime = resize_embedded_image(raw_img, img["mimeType"], img_idx)
        new_img_bytes += len(resized_bytes)

        bv_off, bv_len = append_chunk(resized_bytes)
        bv_idx = len(out_buffer_views)
        out_buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": bv_off,
                "byteLength": bv_len,
            }
        )
        out_images.append(
            {
                "bufferView": bv_idx,
                "mimeType": out_mime,
            }
        )

    out_gltf = {
        "asset": {
            "version": "2.0",
            "generator": "sketchup-viewer optimize-hero-glb.py",
            "extras": gltf.get("asset", {}).get("extras", {}),
        },
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"name": "WorkshopHero", "nodes": [0]}],
        "nodes": out_nodes,
        "meshes": out_meshes,
        "materials": [tune_material(m) for m in gltf.get("materials", [])],
        "textures": gltf.get("textures", []),
        "samplers": gltf.get("samplers", []),
        "images": out_images,
        "accessors": out_accessors,
        "bufferViews": out_buffer_views,
        "buffers": [{"byteLength": len(out_bin)}],
    }

    json_bytes = pad4(
        json.dumps(out_gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8"),
        fill=b" ",
    )
    bin_bytes = pad4(bytes(out_bin), fill=b"\x00")
    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)

    DST_GLB.parent.mkdir(parents=True, exist_ok=True)
    with open(DST_GLB, "wb") as f:
        f.write(struct.pack("<III", GLTF_MAGIC, 2, total_length))
        f.write(struct.pack("<II", len(json_bytes), CHUNK_JSON))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_bytes), CHUNK_BIN))
        f.write(bin_bytes)

    src_mb = os.path.getsize(SRC_GLB) / (1024 * 1024)
    dst_mb = os.path.getsize(DST_GLB) / (1024 * 1024)
    print(
        f"\nOptimized GLB written to {DST_GLB.relative_to(ROOT)}: "
        f"{src_mb:.2f} MiB -> {dst_mb:.2f} MiB "
        f"(images {orig_img_bytes / 1024:.0f} KiB -> {new_img_bytes / 1024:.0f} KiB)"
    )


if __name__ == "__main__":
    main()
