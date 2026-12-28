"""Build Tidewatch from scratch in Blender. Units are metres, +Y is north."""

import bpy, random, os, math
from math import sin, cos, pi, sqrt, atan2
from mathutils import Vector as V, Quaternion
from mathutils.bvhtree import BVHTree
from functools import lru_cache

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(49)
R, choice = rng.uniform, rng.choice
tau = 2 * pi
up = V((0, 0, 1))


@lru_cache(None)
def rgb(col):
    return tuple((int(col[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def tint(col, f):
    return tuple(min(1, c * f) for c in (rgb(col) if type(col) == str else col))


def circle(n):
    return [V((cos(t * tau / n), sin(t * tau / n), 0)) for t in range(n)]


mat = bpy.data.materials.new("Pigments")
mat.use_nodes = True
nt = mat.node_tree
vcol = nt.nodes.new("ShaderNodeVertexColor")
vcol.layer_name = "Pigment"
nt.links.new(vcol.outputs["Color"], nt.nodes.get("Principled BSDF").inputs[0])
sol = V((0.75, -0.36, 0.87)).normalized()


def begin():
    global verts, faces, colors
    verts = []
    faces = []
    colors = []


def face(f, col):
    faces.append(f)
    colors.append(rgb(col) if type(col) == str else col)


def poly(pts, col):
    i = len(verts)
    verts.extend(map(V, pts))
    face(tuple(range(i, len(verts))), col)


def join(a, b, n, col, j=0):
    for i in range(n):
        k = (i + 1) % n
        face((a + i, a + k, b + k, b + i), tint(col, R(1 - j, 1 + j)) if j else col)


def loft(rings, cols, j=0, caps=True):
    n = len(rings[0])
    start = len(verts)
    for i, ring in enumerate(rings):
        p = len(verts)
        verts.extend(map(V, ring))
        if i:
            join(p - n, p, n, cols[i - 1], j)
    if caps:
        face(tuple(range(start + n - 1, start - 1, -1)), cols[0])
        face(tuple(range(p, p + n)), cols[-1])


def rod(a, b, r, col, n=8, r2=None):
    a = V(a)
    b = V(b)
    rot = up.rotation_difference((b - a).normalized())
    cr = [rot @ p for p in circle(n)]
    loft([[a + p * r for p in cr], [b + p * (r if r2 == None else r2) for p in cr]], [col])


def post(x, y, z, h, r, col, n=10, r2=None):
    rod((x, y, z), (x, y, z + h), r, col, n, r2)


def box(p, s, c, ang=0):
    x, y, z = p
    a, b, h = [v * 0.5 for v in s]
    u, v = cos(ang), sin(ang)
    loft(
        [
            [
                (x + i * u - j * v, y + i * v + j * u, z + k)
                for i, j in ((-a, -b), (a, -b), (a, b), (-a, b))
            ]
            for k in [-h, h]
        ],
        [c],
    )


def torus(p, rad, thick, c, n=20, ax=up, wrap=False):
    p = V(p)
    rot = up.rotation_difference(V(ax))
    a = len(verts)
    for i, u in enumerate(circle(n)):
        verts.extend([p + rot @ (u * (rad + thick * v.x) + up * thick * v.y) for v in circle(7)])
        join(a + i * 7, a + ((i + 1) % n) * 7, 7, "fff6d9" if wrap and i % (n // 4) in (1, 2) else c)


def blob(p, s, c, j=0.08, n=7, bands=4, lean=0):
    p = V(p)
    rings = []
    cols = []
    for i in range(bands):
        t = ((i + 0.17) / (bands - 0.66) - 0.5) * pi
        q = i * 0.44
        rings.append(
            [
                p
                + V(
                    (
                        s[0] * cos(q + a * tau / n) * cos(t) * R(1 - j, 1 + j) + lean * sin(t),
                        s[1] * sin(q + a * tau / n) * cos(t) * R(1 - j, 1 + j),
                        s[2] * sin(t) * R(1 - j * 0.4, 1 + j * 0.4),
                    )
                )
                for a in range(n)
            ]
        )
        if i:
            cols.append(tint(c, 0.65 + 0.5 * i / (bands - 1)))
    loft(rings, cols, j * 0.75)


def end(name, origin=(0, 0, 0), bake=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = origin
    me.materials.append(mat)
    col = me.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="CORNER")
    me.color_attributes.active_color = col
    lights = [1] * len(verts)
    if bake:
        bvh = BVHTree.FromPolygons(verts, faces)
        dirs = [V((v.x, v.y, R(0.3, 1.3))).normalized() for v in circle(7)] + [up]
        for i, w in enumerate(me.vertices):
            base = w.co + w.normal * 0.036 + up * 0.018
            ao = 0
            for d in dirs:
                dist = bvh.ray_cast(base + d * 0.024, d, 2.7)[3]
                if dist != None:
                    ao += 1 / (1 + dist * 1.2)
            blocked = bvh.ray_cast(base + sol * 0.035, sol, 32)[0] != None
            lights[i] = max(0.32, 1 - ao * 0.076) * (0.68 if blocked else 1)
    data = []
    for f, c in zip(faces, colors):
        for k in f:
            u = lights[k]
            data.extend((c[0] * u, c[1] * u**0.85, c[2] * u**0.56, 1))
    col.data.foreach_set("color", data)
    print(name, len(verts), "vertices")
    return ob


ivory = "fff0c6"
iron = "19384a"
navy = "14334b"
red = "ed4a21"
orange = "ff882d"
wood = "a55c38"
oak = "e3a163"
sand = "f8cd84"


def boat():
    begin()
    # Clinker hull. Cross sections narrow and rise toward the stem.
    sections = [
        (-2.65, 0.77, 0.12),
        (-2.43, 0.94, 0.08),
        (-1.8, 1.09, 0.02),
        (-0.45, 1.16, 0),
        (0.8, 1.09, 0.04),
        (1.65, 0.87, 0.14),
        (2.38, 0.51, 0.32),
        (2.96, 0.04, 0.57),
    ]

    def rim(w, h):
        return [
            (sign * x * w, y * (0.86 + 0.14 * w), z + h)
            for sign, ss in [(1, sections), (-1, sections[::-1])]
            for y, x, z in ss
        ]

    loft(
        [
            rim(w, h)
            for w, h in [
                (0.52, -0.58),
                (0.87, 0.03),
                (0.93, 0.18),
                (0.979, 0.48),
                (1, 0.65),
                (1.015, 0.75),
                (1.027, 0.851),
                (1.04, 0.91),
            ]
        ],
        [navy, "10354a", "db3415", red, "fff2cc", navy, oak],
    )
    # Put planks below the solid top of the gunwale.
    faces.pop()
    colors.pop()
    loft([rim(0.916, 0.71), rim(0.92, 0.745)], [wood])
    for i in range(1, 23):
        y = -2.53 + i * 0.22
        for (a, w, h), (b, U, H) in zip(sections, sections[1:]):
            if a <= y < b:
                t = (y - a) / (b - a)
                half = 0.974 * (w * (1 - t) + U * t)
                box(
                    (0, y, 0.773 + h * (1 - t) + H * t),
                    (2 * half, 0.209, 0.045),
                    choice([oak, "cb8854", "dd9959"]),
                )
    for a, b in zip(rim(1.015, 0.93), rim(1.015, 0.93)[1:] + rim(1.015, 0.93)[:1]):
        rod(a, b, 0.064, "ffa95d")
    for sign in [-1, 1]:
        for y, w, h in sections[1:-1]:
            rod((w * sign * 0.975, y, 0.77 + h), (w * sign, y, 1.04 + h), 0.043, wood)
        for y in [-1.75, -0.38, 0.88]:
            x = sign * 1.15
            rod((x * 0.94, y, 0.99), (x, y, 0.46), 0.027, oak)
            torus((x, y, 0.505), 0.207, 0.075, "1e2f3b", 16, (sign, 0, 0))
        # Bow rails
        old = None
        for y, x, z in sections[4:]:
            p = (x * sign, y, 1.26 + z)
            rod((x * sign, y, 0.95 + z), p, 0.022, ivory)
            if old:
                rod(old, p, 0.026, ivory)
            old = p
    # Pilothouse with pane dividers, brass lamps, stack, hatch, cabin roof
    box((0, 0.43, 1.21), (1.65, 1.88, 0.91), ivory)
    box((0, 0.43, 1.94), (1.57, 1.8, 0.75), "25516a")
    for s in [-1, 1]:
        box((s * 0.82, 0.43, 1.565), (0.07, 1.94, 0.1), oak)
        for y in [-0.48, 0.17, 0.77, 1.35]:
            box((s * 0.787, y, 1.938), (0.09, 0.078, 0.81), ivory)
        for x in [0.30, 0.77]:
            box((s * x, -0.477, 1.955), (0.056, 0.064, 0.73), ivory)
        for z in [1.79, 2.11]:
            box((s * 0.79, 0.42, z), (0.025, 1.75, 0.033), "478198")
        for x in [0.51]:
            box((s * x, -0.515, 1.955), (0.35, 0.044, 0.48), "215066")
            box((s * x, 1.342, 1.955), (0.37, 0.044, 0.48), "478198")
        post(0.68 * s, 0.82, 2.54, 0.16, 0.099, red if s < 0 else "36dab2")
        post(0.68 * s, 0.82, 2.7, 0.04, 0.115, iron)
    box((0, -0.55, 1.49), (0.62, 0.087, 1.39), wood)
    box((0, -0.605, 1.876), (0.455, 0.064, 0.435), "1d4058")
    box((0.206, -0.652, 1.45), (0.071, 0.057, 0.071), "ffbf52")
    box((0, 0.375, 2.332), (1.84, 2.05, 0.169), ivory)
    box((0, 0.375, 2.44), (1.94, 2.15, 0.105), "d53719")
    box((0, 0.375, 2.5), (1.81, 2.025, 0.047), "ff5b28")
    for i in range(-3, 4):
        box((i * 0.236, 0.39, 2.532), (0.04, 1.941, 0.035), "ff7540")
    torus((-0.532, -0.624, 1.408), 0.269, 0.086, red, 24, (0, -1, 0), True)
    post(0.54, -0.25, 2.54, 0.663, 0.133, "232938")
    post(0.54, -0.25, 3.03, 0.104, 0.144, ivory)
    post(0.54, -0.25, 3.195, 0.07, 0.159, navy)
    post(0, 0.18, 2.55, 2.063, 0.05, oak, 10, 0.032)
    rod((-0.78, 0.18, 3.726), (0.78, 0.18, 3.726), 0.035, wood)
    for s in [-1, 1]:
        rod((s * 0.78, 0.18, 3.72), (0, 0.18, 4.25), 0.011, iron)
        rod((s * 0.78, 0.18, 3.72), (s * 0.97, -1.83, 1.005), 0.014, navy)
        rod((0, 0.18, 3.92), (s * 0.8, 1.46, 2.47), 0.012, iron)
        post(s * 0.751, 0.18, 3.74, 0.08, 0.045, red)
        for i in range(3):
            u = (i + 1) * 0.195
            x = s * (0.78 + 0.19 * u)
            y = 0.18 - 2.01 * u
            z = 3.72 - 2.715 * u
            blob((x, y, z), (0.091, 0.091, 0.124), [orange, ivory, "f15119"][i], 0, 7, 4)
    post(0, 0.18, 4.61, 0.166, 0.079, "ffcb53")
    rod((0, 0.18, 4.38), (0, 2.9, 1.53), 0.012, iron)
    post(-0.54, 0.54, 2.55, 1.13, 0.019, navy)
    # gear in open cockpit
    for x, y in [(-0.574, -1.98), (0.534, -1.025)]:
        post(x, y, 0.806, 0.526, 0.289, "207287", 14, 0.293)
        for h in [0.9, 1.206, 1.335]:
            post(x, y, h, 0.04, 0.303, navy)
        torus((x, y, 1.366), 0.167, 0.055, "eabb7e", 16)
    for i in range(3):
        torus((0.55, -1.91, 0.894 + i * 0.072), 0.24 - i * 0.027, 0.044, sand)
    box((0, -2.397, 1.005), (1.605, 0.259, 0.105), oak)
    box((0, -2.643, 0.465), (0.612, 0.205, 0.65), navy)
    box((0, -2.735, 0.765), (0.47, 0.313, 0.242), ivory)
    for x in [-0.513, 0.513]:
        box((x, -2.69, 0.617), (0.238, 0.044, 0.058), ivory)
    rod((0.792, -1.37, 0.78), (1.587, -2.115, 2.805), 0.025, wood, 7, 0.012)
    rod((1.587, -2.115, 2.805), (1.635, -2.119, 1.965), 0.007, ivory)
    blob((1.635, -2.119, 1.962), (0.055, 0.055, 0.091), red)
    end("Kestrel")
    begin()
    for i in range(12):

        def f(k, z):
            t = k / 12
            return (
                -t * 1.3,
                0.086 * sin(t * 9) - t * 0.31,
                -0.16 * t + sin(8 * t) * 0.04 - z * (1 - 0.76 * t),
            )

        poly([f(i, 0), f(i + 1, 0), f(i + 1, 0.49), f(i, 0.49)], ivory if i == 2 else "ff461c")
    end("Pennant", (0, 0.18, 4.49), False)


def rock(p, s, grass=False, palette=None):
    c = choice(palette or ["a58672", "ad9281", "877467", "cca883", "c59973", "987e75", "b89c87"])
    x, y, z = p
    u, v, h = s
    n = rng.randint(5, 9)
    edge = [a * R(0.74, 1.24) for a in circle(n)]
    dx = R(-0.5, 0.5)
    dy = R(-0.5, 0.5)
    slant = R(-0.23, 0.23)

    def loop(k, w):
        return [
            (
                x + u * (dx * k + a.x * w * R(0.92, 1.04)),
                y + v * (dy * k + a.y * w * R(0.92, 1.04)),
                z + h * (k + slant * a.x * w + R(-0.071, 0.071)),
            )
            for a in edge
        ]

    r = [loop(-0.3, 1), loop(0.24, 1.01), loop(0.86, 0.84), loop(1, 0.654)]
    loft(r, [tint(c, 0.62), c, tint(c, 1.25)], 0.23)
    if grass:
        g = choice(["dd8930", "eba524", "b69428", "bea34a", "98a637"])
        loft([r[-2], loop(0.965, 0.873), loop(1.06, 0.611)], [tint(g, 0.8), g], 0.18)


def shrubs(x, y, z, s, green=False):
    c = choice(
        ["487543", "1e6346", "939232", "688932"]
        if green
        else ["ffae15", "ed6b12", "e8550d", "ff9315", "fdb724", "ef6c0e"]
    )
    blob((x, y, z), (s, s * R(0.55, 1.06), s * R(0.34, 0.8)), c, 0.21, 6, 3)


def tree(x, y, z, s, cypress=False):
    p = V((x, y, z))
    q = p + V((-0.18, 0, s * 0.62))
    rod(p - up * 0.68, q, s * 0.065, "694436", 7, s * 0.029)
    if cypress:
        blob(
            p + V((-0.16, 0, s * 0.63)),
            (s * 0.152, s * 0.135, s * 0.655),
            choice(["166044", "2c7042", "244f44"]),
            0.21,
            7,
            6,
            -s * 0.072,
        )
        return
    for i in range(6):
        a = i * 2.4
        b = q + V((cos(a) * 0.318, sin(a) * 0.295, i * 0.062)) * s
        rod(q - up * 0.213 * s, b, s * 0.029, "6c4635", 6, s * 0.012)
        blob(
            b,
            (s * R(0.28, 0.46), s * 0.292, s * 0.195),
            choice(["1a5b41", "4c832f", "769538", "205c38", "366c37"]),
            0.23,
            7,
            4,
        )


def lighthouse(x, y, z):
    post(x, y, z - 0.65, 1.01, 2.56, "bba790", 20, 2.32)
    post(x, y, z + 0.37, 9.56, 2.177, ivory, 24, 1.313)
    for h in [1.11, 4.52, 7.74]:
        rr = 2.177 - (h - 0.36) * 0.09
        post(x, y, z + h, 0.105, rr + 0.045, "efc38e", 24)
        for a in [0, 1.57, 3.14, 4.71]:
            box(
                (x + sin(a) * (rr - 0.024), y - cos(a) * (rr - 0.024), z + h + 0.765),
                (0.372, 0.15, 1.01),
                navy,
                a,
            )
    post(x, y, z + 5, 1.65, 1.79, red, 24, 1.635)
    post(x, y, z + 9.07, 0.61, 1.45, ivory, 24, 1.85)
    for h, c, r in [(9.67, iron, 1.94), (9.81, "89412b", 1.938), (9.96, iron, 1.87)]:
        post(x, y, z + h, 0.15, r, c, 24)
    post(x, y, z + 10, 1.89, 1.132, "ffbd47", 16)
    for i in range(16):
        a = i * tau / 16
        post(x + cos(a) * 1.847, y + sin(a) * 1.847, z + 10, 0.881, 0.036, iron, 5)
        if i % 2 == 0:
            post(x + cos(a) * 1.143, y + sin(a) * 1.143, z + 10, 1.986, 0.067, iron, 6)
    for h in [10.43, 10.89]:
        torus((x, y, z + h), 1.85, 0.042, iron, 24)
    post(x, y, z + 11.89, 0.17, 1.48, iron, 20)
    post(x, y, z + 12.05, 1.024, 1.565, red, 20, 0.33)
    post(x, y, z + 13, 0.965, 0.104, iron, 10, 0.056)
    blob((x, y, z + 13.12), (0.22, 0.22, 0.246), "ffae35")


def house(x, y, z, s):
    box((x, y, z + 0.863 * s), (3.85 * s, 2.851 * s, 2.87 * s), ivory)
    for sign in [-1, 1]:
        poly(
            [
                (x + sign * 1.92 * s, y + j * s, z + k * s)
                for j, k in [(-1.42, 2.24), (1.42, 2.24), (0, 3.5)]
            ],
            ivory,
        )
        for i in range(13):
            a = x - 2.18 * s + i * 0.335 * s
            b = a + 0.35 * s
            poly(
                [
                    (xx, y + sign * j * s, z + k * s)
                    for xx, j, k in [(a, 0, 3.6), (b, 0, 3.6), (b, 1.763, 2.155), (a, 1.763, 2.155)]
                ],
                choice(["c4421b", "e74a11", "ef5519", "da4521"]),
            )
        for h in [-1.16, 1.16]:
            box(
                (x + h * s, y + sign * 1.434 * s, z + 1.22 * s),
                (0.665 * s, 0.101 * s, 1.04 * s),
                "215665",
            )
            box((x + h * s, y + sign * 1.49 * s, z + 1.22 * s), (0.05 * s, 0.041 * s, 1.04 * s), ivory)
        box((x + sign * 1.924 * s, y, z + 1.19 * s), (0.135 * s, 0.88 * s, 1.01 * s), navy)
    box((x, y - 1.445 * s, z + 0.88 * s), (0.771 * s, 0.08 * s, 1.76 * s), wood)
    box((x + 1.08 * s, y + 0.41 * s, z + 3.294 * s), (0.45 * s, 0.48 * s, 1.476 * s), ivory)
    box((x + 1.08 * s, y + 0.41 * s, z + 4 * s), (0.561 * s, 0.54 * s, 0.25 * s), red)


def pier(x, y, l):
    for i in range(l):
        box((x, y - 0.48 * i, 1.15), (2.63, 0.46, 0.188), choice([wood, oak, "c88244"]))
        if i % 5 == 0:
            for s in [-1, 1]:
                post(x + s * 1.23, y - 0.48 * i, -2, 3.61, 0.118, wood)
                post(x + s * 1.23, y - 0.48 * i, 1.54, 0.111, 0.125, ivory)
    for i in range(7):
        box((x + R(-1, 0.91), y - R(1, l * 0.45), 1.58), (0.598, 0.598, 0.76), choice([oak, "9f4e1c"]))


def island(name, origin, w, d, h, mill=False):
    begin()

    def surface(x, y):
        r = sqrt((x / w) ** 2 + (y / d) ** 2)
        return h * (1 - min(1.5, r) ** 2.34) + 0.35 * sin(x * 0.72) * sin(y * 0.6)

    rings = []
    for k in [-1.02, 1, 0.85, 0.7, 0.57, 0.451, 0.3, 0.124]:
        r = []
        for i in range(40):
            a = tau * i / 40
            t = abs(k) * (1 + sin(a * 5 + 0.6) * 0.061 + cos(7 * a) * 0.059 + R(-0.039, 0.039))
            x = w * t * cos(a)
            y = d * t * sin(a)
            r.append((x, y, surface(x, y) if k > 0 else -6))
        rings.append(r)
    loft(rings, ["906955", "c58c54", "d0852b", "d89b27", "ed9825", "dca72a", "dbab32"], 0.17)
    for i in range(75):
        a = i * 2.4
        r = R(0.77, 1.03)
        x = w * r * cos(a)
        y = d * r * sin(a)
        s = R(1.33, 4.25)
        height = max(0.71, surface(x, y) + R(0.21, 2.49))
        rock((x, y, -1.64), (s, s * 0.761, height + 1.79), i % 3 != 0)
    for i in range(100):
        a = i * 2.4
        r = R(1.109, 1.39)
        x = w * r * cos(a)
        y = d * r * sin(a)
        s = R(0.45, 2.2)
        rock((x, y, -0.88), (s, s * 0.73, s * R(0.48, 1.49)))
    for i in range(520):
        a = i * 2.4
        r = sqrt(R(0.019, 0.93))
        x = w * r * cos(a)
        y = d * r * sin(a)
        shrubs(x, y, surface(x, y) + 0.11, R(0.36, 1.64), mill or i % 6 == 0)
    for i in range(19):
        a = R(0.04, 3.31)
        r = R(0.47, 0.88)
        x = w * r * cos(a)
        y = d * r * sin(a)
        tree(x, y, surface(x, y) - 0.37, R(2.634, 5.51), i % 4 == 1)
    if not mill:
        lighthouse(-1, 0, h - 0.08)
        house(-6.14, -1.85, h - 0.71, 1.122)
        house(6, -3.72, h - 1.42, 1.163)
        for x, y in [(-10, -4), (-9.21, -5), (-3, 2), (3, 0.34), (10, -3), (11, -4.51), (12, -4.8)]:
            tree(x, y, surface(x, y) - 0.14, R(3.1, 5.64), True)
    else:
        for x, y in [(-8, -3), (7, -2), (1, -7), (-12, 2), (11, 5), (13, -5)]:
            house(x, y, surface(x, y) - 0.18, R(0.89, 1.37))
        post(0, 0, h - 1, 8, 2.41, ivory, 14, 1.38)
        post(0, 0, h + 7, 2.35, 2.01, red, 14, 0.06)
    pier(w * 0.43, -d * 0.84, 24)
    old = rng.getstate()
    # Lower vegetation and strokes of wild flowers catch raking light.
    for i in range(900):
        x = R(-w, w)
        y = R(-d, d)
        if (x / w) ** 2 + (y / d) ** 2 > 0.82:
            continue
        z = surface(x, y)
        if i % 9 == 0:
            shrubs(x, y, z + 0.16, R(0.39, 0.91), True)
        c = choice(
            ["ff6b0d", "ff9806", "fff1a2", "fa8f00", "ffa706", "ff5511", "ba3810"]
            if not mill
            else ["de8f23", "6db449", "f9e480"]
        )
        for j in range(6):
            u = x + R(-0.38, 0.38)
            v = y + R(-0.24, 0.24)
            poly([(u - 0.1, v, z), (u + 0.113, v, z), (u - 0.21, v - 0.05, z + R(0.42, 1.39))], c)
    rng.setstate(old)
    end(name, origin)
    if mill:
        begin()
        for i in range(4):
            a = i * pi * 0.5 + 0.4
            v = V((cos(a), 0, sin(a)))
            u = V((-v.z, 0, v.x))
            rod((0, 0, 0), v * 5.44, 0.12, wood)
            for j in range(11):
                t = 1.03 + 0.388 * j
                poly(
                    [v * p + u * q for p, q in [(t, 0), (t + 0.33, 0), (t + 0.33, 0.848), (t, 0.848)]],
                    ivory,
                )
        end("Rotor", (origin[0], origin[1] - 2.23, h + 6.6), False)


def arch():
    begin()
    for s in [-1, 1]:
        for i in range(13):
            x = s * R(10.1, 16.211)
            y = R(-4.1, 4.1)
            rock((x, y, -3), (R(2, 4.27), R(2, 4.21), R(10.65, 16.61)), True)
        for i in range(18):
            rock((s * R(9.43, 20), R(-7.41, 6.47), -1.51), (R(1, 3.49), R(1, 3.11), R(2.1, 5.51)))
    rings = []
    for i in range(25):
        a = pi * i / 24
        r = []
        for b in range(11):
            q = tau * b / 11
            t = R(3.309, 4.445)
            r.append(
                (
                    (10 + cos(q) * t) * cos(a),
                    sin(q) * t * 1.013,
                    (10 + cos(q) * t) * sin(a) + 2.9 + R(-0.513, 0.51),
                )
            )
        rings.append(r)
    loft(rings, ["bf996f"] * 24, 0.23)
    for i in range(88):
        x = R(-10, 10)
        shrubs(x, R(-1.7, 1.701), 16.44 - 0.039 * x * x, R(0.517, 1.604), i % 2 == 1)
    for j in [2, 4, -7]:
        tree(j, 0, 16 - j * j * 0.04, 3.6, True)
    old = rng.getstate()
    for j in range(88):
        x = R(-12, 12)
        y = R(-3.6, -2.3)
        z = 12.1 - 0.036 * x * x
        s = R(0.363, 2.64)
        rock((x, y, z), (s, s * 0.69, R(1.74, 4.1)), j % 4 == 0)
    for j in range(18):
        tree(choice([-1, 1]) * R(9, 16.41), R(-1, 3), 11.13, R(2.6, 5))
    rng.setstate(old)
    end("Needle", (62, 107, 0))


def sail():
    begin()
    loft(
        [
            [V((0, 0, z)) + V((p.x * w, p.y * d, 0)) for p in circle(14)]
            for z, w, d in [(-0.45, 0.59, 2.45), (0.55, 0.915, 3.351), (0.7, 0.968, 3.42)]
        ],
        [wood, ivory],
    )
    post(0, 0, 0.69, 8.93, 0.07, wood)
    for s in [-1, 1]:
        for i in range(8):

            def q(k):
                t = k / 8
                return (0.89 * sin(t * pi) - t * 1.16, t * 3.08 * s, 1.139 + t * 0.66)

            poly(
                [(0, 0, 9.51 if s < 0 else 7.285), q(i), q(i + 1)],
                choice(["fa7823", "ee5c19", "ff8423"]) if s < 0 else ivory,
            )
    end("Sloop", (14, 93, 0))


def outcrops():
    begin()
    for x, y, s in [
        (-27, 19, 2.8),
        (26, 22, 1.9),
        (-46, 34, 4.5),
        (-9, 83, 1.5),
        (77, 101, 6),
        (84, 22, 7),
        (-97, 75, 7),
        (53, 157, 3.5),
        (-55, 142, 4.7),
        (-41, -74, 7),
        (35, -61, 5),
        (-94, -6, 6),
        (-87, 169, 5),
        (97, 211, 8),
    ]:
        for i in range(13):
            u, v = R(-1, 1), R(-1, 1)
            rock(
                (x + u * s, y + v * s, -1.35),
                (R(0.23, 0.73) * s, R(0.24, 0.78) * s, s * (1.4 - abs(u * v)) * R(0.54, 1.22) + 0.7),
                i % 3 == 0,
            )
    end("Skerries", bake=True)


def fleet():
    # Matching station dimensions in src/voyage.js. Stage the four ships
    # alongside one another in the source file, separate from the islands.
    for i, (name, length, beam, deck, mast, base, trim) in enumerate(
        [
            ("Trawler", 8, 2.95, 1.03, 5.35, "096678", "ff812d"),
            ("Rescue", 10.6, 3.24, 1.19, 5.65, "ee4922", "ff6a27"),
            ("Corvette", 13.6, 3.66, 1.43, 6.2, "376279", "2f596b"),
            ("Cruiser", 17.6, 4.35, 1.66, 7.65, "476079", "304862"),
        ]
    ):
        begin()
        steel = "98b6c5"
        pale = "e6f1eb"
        glass = "124561"
        gunmetal = "263d53"
        L = length / 2
        B = beam / 2
        sections = [
            (-1, 0.76),
            (-0.94, 0.89),
            (-0.67, 0.99),
            (-0.27, 1),
            (0.3, 0.99),
            (0.55, 0.88),
            (0.76, 0.64),
            (0.91, 0.3),
            (1, 0.02),
        ]

        def contour(scale, h):
            return [
                (x * B * s * scale, y * L * (0.88 + 0.12 * scale), h + 0.42 * max(y, 0) ** 3)
                for s, part in [(1, sections), (-1, sections[::-1])]
                for y, x in part
            ]

        loft(
            [
                contour(w, h)
                for w, h in [
                    (0.45, -0.85),
                    (0.87, -0.05),
                    (0.89, 0.11),
                    (0.98, deck - 0.28),
                    (1, deck - 0.18),
                    (1.007, deck - 0.09),
                    (0.99, deck),
                    (0.945, deck + 0.015),
                ]
            ],
            ["a72e2b", navy, base, ivory if i < 2 else steel, navy, trim, oak if i == 0 else "65808e"],
            0.04,
        )
        rim = contour(0.94, deck + 0.35)
        for k, pt in enumerate(rim):
            a = V(pt)
            b = V(rim[k - 1])
            rod(a, b, 0.026, pale)
            for f in [0, 0.5]:
                x, y, z = a.lerp(b, f)
                post(x, y, z - 0.365, 0.37, 0.019, pale, 6)
        for s in [-1, 1]:
            for k in range(5):
                y = (k * 0.18 - 0.51) * L
                rod((s * B * 0.938, y, deck - 0.51), (s * B * 0.983, y, deck - 0.51), 0.085, navy, 10)
            # Contrasting diagonal hull bands
            for x0, paint in [(0.34, ivory), (0.39, orange if i >= 2 else ivory)]:
                poly(
                    [
                        (s * B * width, L * (x0 + dy), h)
                        for width, dy, h in [
                            (0.914, 0, 0.16),
                            (0.906, 0.033, 0.16),
                            (0.923, 0.103, deck - 0.26),
                            (0.937, 0.07, deck - 0.26),
                        ]
                    ],
                    paint,
                )

        def block(y, z, w, d, h, top, col):
            def band(scale, height):
                return [
                    (x * w * scale, y + dy * d * scale, height)
                    for x, dy in [
                        (-0.8, -1),
                        (0.8, -1),
                        (1, -0.75),
                        (1, 0.71),
                        (0.7, 1),
                        (-0.7, 1),
                        (-1, 0.71),
                        (-1, -0.75),
                    ]
                ]

            loft([band(1, z), band(top, z + h)], [col])

        cy = L * 0.19
        step = 0.7 if i == 3 else 0.44 if i == 2 else 0
        if step:
            block(0.12 * L, deck, 0.77 * B, 0.45 * L, step, 0.89, steel)
        foot = deck + step
        block(cy, foot, B * 0.68, L * 0.282, 1, 0.91, pale)
        block(cy, foot + 1, B * 0.68, L * 0.235, 0.57, 1.09, glass)
        block(cy, foot + 1.56, B * 0.77, L * 0.265, 0.125, 1, trim)
        block(cy, foot + 1.68, B * 0.72, L * 0.246, 0.045, 1, pale)
        top = foot + 1.73
        for s in [-1, 1]:
            for a in [-0.7, 0, 0.7]:
                rod(
                    (s * B * 0.68, cy + a * L * 0.235, foot + 1),
                    (s * B * 0.75, cy + a * L * 0.253, foot + 1.56),
                    0.035,
                    pale,
                )
                rod(
                    (a * B * 0.66, cy + s * L * 0.235, foot + 1),
                    (a * B * 0.72, cy + s * L * 0.26, foot + 1.56),
                    0.032,
                    pale,
                )
            torus((s * B * 0.68, cy - 0.54, foot + 0.57), 0.247, 0.068, red, 24, (s, 0, 0), True)
            post(s * B * 0.64, cy, top, 0.15, 0.071, "ff2f24" if s < 0 else "16ee99")
            post(s * 0.56, cy + 0.25, top, 0.99, 0.022, navy)
        post(0, cy, top, mast - top + 0.14, 0.145 if i < 2 else 0.26, steel, 8, 0.039)
        for j in range(1, 3):
            z = top + (mast - top) * j / 3
            w = B * (0.81 - j * 0.11)
            box((0, cy, z), (w * 2, 0.13, 0.096), pale)
            for s in [-1, 1]:
                rod((0, cy, z - 0.52), (s * w, cy, z), 0.032, steel)
                post(s * w, cy, z, 0.26, 0.029, navy)
        post(0, cy, mast + 0.14, 0.15, 0.076, "ffd05c")
        # Trailing fishing boom
        rod((B * 0.86, -0.68 * L, deck), (B + 0.7, -0.76 * L, deck + 1.6), 0.035, iron, 7, 0.012)
        if i == 0:
            for s in [-1, 1]:
                rod((s * 1.18, -2.82, deck), (s * 0.98, -3.12, 3.46), 0.082, orange)
                rod((s * 1.18, -1.62, deck), (s * 0.98, -3.12, 3.46), 0.055, ivory)
                for y in [-2.1, -1.3]:
                    post(s * 0.92, y, deck, 0.59, 0.32, "19838b")
                    torus((s * 0.92, y, deck + 0.59), 0.285, 0.04, sand)
            box((0, -3.12, 3.46), (2.3, 0.19, 0.18), orange)
            rod((0, -3.12, 3.46), (0, -3.12, 2.48), 0.023, iron)
            torus((0, -3.12, 2.34), 0.142, 0.039, orange, 16, (0, 1, 0))
            for j in range(7):
                torus((0, -2.7, deck + 0.26 + j * 0.09), 0.45 - j * 0.033, 0.084, "d5b373")
        elif i == 1:
            # Inflatable tender on the aft launch ramp
            box((0, -2.77, deck + 0.18), (1.2, 2.52, 0.31), navy)
            for s in [-1, 1]:
                rod((s * 0.57, -4, deck + 0.45), (s * 0.57, -1.62, deck + 0.45), 0.199, orange)
                rod((s * 0.57, -1.62, deck + 0.45), (0, -1.28, deck + 0.62), 0.199, orange)
                for y in [-3.5, -2.1]:
                    rod((s * 0.57, y, deck + 0.45), (s * 0.57, y + 0.11, deck + 0.45), 0.207, ivory)
            box((0, -3.97, deck + 0.45), (0.54, 0.45, 0.78), iron)
            for x in [-0.29, 0.29]:
                box((x, cy + 0.72, top + 0.12), (0.48, 0.25, 0.22), "329dff")
        else:
            # Exhaust stacks, radar domes and foredeck turret
            for s in [-1, 1]:
                x = s * B * 0.36
                y = -0.225 * L
                post(x, y, deck, 2.25, 0.395, steel, 8, 0.34)
                post(x, y, deck + 2.25, 0.18, 0.345, red, 8)
                post(x, y, deck + 2.43, 0.35, 0.345, gunmetal, 8)
                box((s * B * 0.745, -0.065 * L, deck + 0.33), (0.49, 1.78, 0.67), pale)
                for j in range(4):
                    box((s * B * 0.878, -0.065 * L + 0.23 * j, deck + 0.44), (0.015, 0.103, 0.32), iron)
            post(0, cy + 0.97, top, 0.32, 0.264, gunmetal)
            blob((0, cy + 0.97, top + 0.55), (0.47, 0.47, 0.47), pale, 0, 12, 7)
            post(0, L * 0.675, deck + 0.13, 0.2, 0.69, navy)
            block(L * 0.675, deck + 0.32, 0.59, 0.56, 0.52, 0.63, steel)
            for x in [-0.136, 0.136]:
                rod(
                    (x, L * 0.675, deck + 0.6), (x, L * 0.675 + 1.48, deck + 0.94), 0.077, iron, 8, 0.05
                )
            if i == 3:
                # Octagonal landing pad and a compact hangar
                block(-0.15 * L, deck, 0.7 * B, 0.235 * L, 1.46, 0.93, steel)
                box((0, -0.389 * L, deck + 0.59), (1.95, 0.09, 1.12), iron)
                for j in range(6):
                    box((0, -0.402 * L, deck + 0.22 + j * 0.153), (1.83, 0.12, 0.122), "748798")
                y = -0.686 * L
                post(0, y, deck, 0.14, 2.01, "284759", 8)
                torus((0, y, deck + 0.144), 1.53, 0.033, ivory, 40)
                for s in [-1, 1]:
                    box((s * 0.45, y, deck + 0.16), (0.178, 1.43, 0.025), ivory)
                box((0, y, deck + 0.16), (0.88, 0.174, 0.025), ivory)
                for a in circle(8):
                    post(a.x * 1.95, y + a.y * 1.95, deck + 0.15, 0.077, 0.062, orange)
            else:
                for s in [-1, 1]:
                    for j in range(3):
                        rod(
                            (s * 0.75, -5.6, deck + 0.35 + j * 0.26),
                            (s * 0.75, -3.52, deck + 0.35 + j * 0.26),
                            0.149,
                            pale,
                        )
        end(name, (24 + i * 8, -35, 0))


boat()
island("Beacon", (-30, 61, 0), 18, 14.84, 8.35)
island("Mill", (-43, 170, 0), 22, 16, 8, True)
arch()
sail()
outcrops()
fleet()
bpy.ops.object.light_add(type="SUN", location=(15, -20, 25))
lamp = bpy.context.object
lamp.data.energy = 2
lamp.rotation_euler = sol.to_track_quat("Z", "Y").to_euler()
bpy.ops.object.camera_add(location=(0, -12, 5.5))
cam = bpy.context.object
cam.data.lens = 22
cam.rotation_euler = V((0, 1, -0.17)).to_track_quat("-Z", "Y").to_euler()
bpy.context.scene.camera = cam
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root, "blender/Tidewatch.blend"), compress=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(root, "public/art/coast.glb"),
    export_format="GLB",
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_materials="NONE",
    export_normals=True,
    export_yup=True,
)
