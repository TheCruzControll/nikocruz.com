"""Pack Niko's selected garments from the local Model directory.

Run with the path to Model as the sole argument. Retain the surfaces,
material channels and limb weights used by the portfolio's smaller rig.
"""
from base64 import b64decode, b64encode
from pathlib import Path
import json
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
import zlib

root = Path(sys.argv[1])
boots = root / "ShoesHighcutWorkboots7.Nin_NX_NVN"
jacket = root / "TopsTexTopYshirtsLDenim2.Nin_NX_NVN"
training = root / "BottomsTexPantsHotThai1.Nin_NX_NVN"
dress = root / "TopsTexOnepieceBoxHJumperskirt0.Nin_NX_NVN"
green_dress = root / "TopsTexOnepieceBoxHJumperskirt4.Nin_NX_NVN"
overalls = root / "TopsTexOnepieceOverallLFarm0.Nin_NX_NVN"
sweater = root / "TopsTexTopOuterLAran6.Nin_NX_NVN"
cosmos = root / "ToolStickCosmos.Nin_NX_NVN"
gumdrop = root / "TopsTexOnepieceAlineHPolkadotSpring0.Nin_NX_NVN"
tops = (jacket, overalls, dress, green_dress, sweater, gumdrop)
navy = root / "BottomsTexPantsWideDenim0.Nin_NX_NVN"


def read(mesh):
    triangles = mesh.find("{*}triangles")
    stride = len(triangles.findall("{*}input"))
    rows = iter(map(int, triangles.find("{*}p").text.split()))
    indices = []
    for row in zip(*[rows] * stride, strict=True):
        if len(set(row)) != 1:
            raise ValueError("Expected a common attribute index")
        indices.append(row[0])
    return (vectors(mesh, "position", 3), vectors(mesh, "normal", 3),
            vectors(mesh, "texcoord", 2), indices)


def vectors(mesh, kind, size):
    data = next(a for a in mesh.findall(".//{*}float_array")
                if a.get("id").endswith(f"-{kind}-array"))
    numbers = iter(map(float, data.text.split()))
    return list(zip(*[numbers] * size))


def pack(data):
    return b64encode(zlib.compress(data, 9)).decode("ascii")


def size(source):
    width = 256 if source == boots else 128 if source == cosmos else 320
    return width, width if source in tops or source == cosmos else width // 2


def channels(source, name, components):
    width, height = size(source)
    prefix = {boots: "mShoes", cosmos: "mTool"}.get(source, "mTops" if source in tops else "mBottoms")
    pixels = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(source / f"{prefix}_{name}.png"),
        # Store in GPU row order. Raw glTF texture writes bypass flipY.
        "-vf", f"scale={width}:-1,vflip",
        "-pix_fmt", "rgba", "-f", "rawvideo", "-"
    ])
    assert len(pixels) == width * height * 4
    return [pixels[i::4] for i in components]


def surface(vertices, faces):
    return {"vertices": pack(struct.pack(f"<{len(vertices)}f", *vertices)),
            "faces": pack(struct.pack(f"<{len(faces)}H", *faces))}


def delta(values, base):
    return bytes((a - b) & 255 for a, b in zip(values, base, strict=True))


def maps(folder, base=None):
    # Match each item's albedo resolution when packing its occlusion channel.
    metal, occlusion = channels(folder, "Mix", (0, 1))
    red, green, blue = channels(folder, "Alb", (0, 1, 2))
    rg = channels(folder, "Nrm", (0, 1))
    # Compress similar bytes together. Storing R and B relative to G is
    # reversible even across the byte boundary. Keep full normal precision.
    planes = {
        "diffuse": delta(red, green) + green + delta(blue, green) + occlusion,
        "relief": b"".join(rg),
    }
    if folder == jacket:
        planes["metal"] = metal
    if folder in tops or folder == cosmos:
        planes["opacity"] = channels(folder, "OP", (0,))[0]
    width, height = size(folder)
    if base is not None:
        assert size(folder) == (base["width"], base["height"])
        changes = {}
        for key, pixels in planes.items():
            original = zlib.decompress(b64decode(base[key]))
            if pixels != original:
                changes[key] = pack(delta(pixels, original))
        return changes
    return {"width": width, "height": height,
            **{key: pack(pixels) for key, pixels in planes.items()}}


def shoes():
    mesh = ET.parse(boots / "ShoesHighcutWorkboots7.dae").find(".//{*}mesh")
    position, normal, uv, indices = read(mesh)
    ground = min(y for _, y, _ in position)
    result = []
    for side in (-1, 1):
        vertices, faces, lookup = [], [], {}
        for i, (x, y, z) in enumerate(position):
            if x * side > 0:
                lookup[i] = len(lookup)
                vertices.extend((x - side * .91, y - ground, z + .017, *normal[i], *uv[i]))
        for i in range(0, len(indices), 3):
            triangle = indices[i:i+3]
            if triangle[0] in lookup:
                faces.extend(lookup[k] for k in triangle)
        result.append(surface(vertices, faces))
    return {"feet": result, **maps(boots)}


def flower():
    doc = ET.parse(cosmos / "ToolStickCosmos.dae")
    vertices, faces = [], []
    stem = 0
    for part in doc.findall(".//{*}geometry"):
        position, normal, uv, indices = read(part.find("{*}mesh"))
        if part.get("name", "").startswith("Stam"):
            assert not vertices
            stem = len(position)
        offset = len(vertices) // 8
        faces.extend(offset + i for i in indices)
        for p, n, coords in zip(position, normal, uv, strict=True):
            vertices.extend((*p, *n, *coords))
    assert stem and len(vertices) > stem * 8
    return {**surface(vertices, faces), "stem": stem, **maps(cosmos)}


def handheld(model):
    mesh = ET.parse(root / f"{model}.Nin_NX_NVN" / f"{model}.dae").find(".//{*}mesh")
    points, normals, uvs, indices = read(mesh)
    vertices = [value for row in zip(points, normals, uvs, strict=True)
                for vector in row for value in vector]
    return surface(vertices, indices)


def binding(skin):
    joints = skin.find(".//{*}Name_array").text.split()
    table = next(a for a in skin.findall(".//{*}float_array") if "weight" in a.get("id"))
    values = list(map(float, table.text.split()))
    weights = skin.find("{*}vertex_weights")
    pairs = iter(map(int, weights.find("{*}v").text.split()))
    for count in map(int, weights.find("{*}vcount").text.split()):
        # Blend the helper bones into their parent limb. Remaining
        # influence stays on the torso or waist.
        row = [0.] * 4
        for _ in range(count):
            joint, strength = joints[next(pairs)], values[next(pairs)]
            if joint.startswith(("Leg_", "Ankle_")):
                shin = not joint.startswith("Leg_1")
                row[2 * shin + ("_L" in joint)] += strength
            elif joint.startswith("Arm_"):
                row[2 * joint.startswith("Arm_2") + ("_L" in joint)] += strength
        yield row


def garment(model, folder, section=None):
    doc = ET.parse(root / f"{model}.Nin_NX_NVN" / f"{model}.dae")
    vertices, faces = [], []
    # Include the small flexible panel between the two legs.
    for mesh, skin in zip(doc.findall(".//{*}mesh"), doc.findall(".//{*}skin"), strict=True):
        position, normal, uv, indices = read(mesh)
        # Keep the cat garment intact. Separate trouser legs are available
        # as an explicit Studio bottoms choice, independent of the bib.
        lookup = {}
        for i, (p, n, coords, weights) in enumerate(zip(position, normal, uv, binding(skin), strict=True)):
            if section == "legs" and p[1] > 5.9:
                continue
            lookup[i] = len(vertices) // 12
            vertices.extend((*p, *n, *coords, *weights))
        for i in range(0, len(indices), 3):
            triangle = indices[i:i+3]
            if all(v in lookup for v in triangle):
                faces.extend(lookup[v] for v in triangle)
    result = surface(vertices, faces)
    if section != "legs":
        result.update(maps(folder))
    return result


# Both washes share the short-sleeved cat pattern. Keep the original
# indigo option for existing visitors and pack only the channels that vary.
overall_dress = garment("NpcNmlTopsCatOnepieceH", dress)
overall_dress["greenDelta"] = maps(green_dress, overall_dress)
target = Path(__file__).resolve().parents[1] / "src/guys/garments.json"
target.write_text(json.dumps({
    "boots": shoes(),
    "pants": garment("PlayerBottomsPantsWide", navy),
    "jacket": garment("PlayerTopsTopYshirtsL", jacket),
    "thai": garment("PlayerBottomsPantsHot", training),
    "aran": garment("NpcNmlTopsCatTshirtsL", sweater),
    "dress": overall_dress,
    "gumdrop": maps(gumdrop),
    "overalls": garment("NpcNmlTopsCatOnepieceL", overalls),
    "bibLegs": garment("PlayerTopsOnepieceOverallL", overalls, "legs"),
    "flower": flower(),
    "net": handheld("ToolNetFirst"),
    "lens": handheld("ToolMagnifyingGlass"),
}, indent=2) + "\n")
print(target.name, target.stat().st_size, "bytes")
