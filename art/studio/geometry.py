"""방송실용 실치수 형상 도구. m 단위, +Z 위쪽, 카메라는 +Y 방향을 봅니다."""
from math import sin, cos, pi, tau
from functools import lru_cache
import bpy
from mathutils import Vector

ZERO = (0, 0, 0)
FRONT = (pi / 2, 0, 0)
SIDE = (0, pi / 2, 0)
linked = {}


def place(name, data=None, pos=ZERO, rot=ZERO, parent=None):
    item = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(item)
    item.parent = parent
    item.location = pos
    item.rotation_euler = rot
    return item


def group(name, pos=ZERO, rot=ZERO, parent=None):
    return place(name, None, pos, rot, parent)


def mesh(name, vertices, faces, mat, pos=ZERO, rot=ZERO, parent=None, smooth=False, uv=None, key=None):
    data = linked.get(key) if key else None
    if data is None:
        data = bpy.data.meshes.new(name)
        data.from_pydata(vertices, [], faces)
        data.update()
        if mat:
            data.materials.append(mat)
        if smooth:
            data.polygons.foreach_set('use_smooth', [True] * len(faces))
        if uv:
            layer = data.uv_layers.new(name='UVMap')
            for face in data.polygons:
                for j in face.loop_indices:
                    layer.data[j].uv = uv[data.loops[j].vertex_index]
        if key:
            linked[key] = data
    return place(name, data, pos, rot, parent)


def finish(item, radius=0, segments=3):
    """작은 모서리도 실제 두께로 깎아 창과 조명의 반사를 받게 합니다."""
    if radius > 0:
        edge = item.modifiers.new('Radius', 'BEVEL')
        edge.width = radius
        edge.segments = segments
        edge.limit_method = 'ANGLE'
        edge.angle_limit = .35
        edge.harden_normals = True
        normals = item.modifiers.new('Faces', 'WEIGHTED_NORMAL')
        normals.keep_sharp = True
    return item


def box(name, pos, size, mat, edge=0, rot=ZERO, parent=None, segments=3):
    x, y, z = (d * .5 for d in size)
    corners = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
               (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
             (2, 3, 7, 6), (3, 0, 4, 7)]
    item = mesh(name, corners, faces, mat, pos, rot, parent, key=('box', tuple(size), mat))
    return finish(item, min(edge, x * .99, y * .99, z * .99), segments)


def panel(name, pos, size, mat, rot=FRONT, parent=None):
    """UV가 인쇄물과 화면 좌표에 정확하게 맞는 판입니다."""
    a, b = size[0] / 2, size[1] / 2
    return mesh(name, [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0)],
                [(0, 1, 2, 3)], mat, pos, rot, parent, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


@lru_cache(None)
def circle(n):
    return [(cos(tau * i / n), sin(tau * i / n)) for i in range(n)]


def lathe(name, pos, profile, mat, rot=ZERO, parent=None, n=56, close=False, caps=True, smooth=True):
    # 모선의 (반경, 높이) 순서로 회전합니다. 단면이 닫힌 테두리와 오목한 스피커 콘에도 사용합니다.
    key = ('lathe', tuple(profile), n, close, caps, smooth, mat)
    if key in linked:
        return place(name, linked[key], pos, rot, parent)
    vertices = [(x * r, y * r, z) for r, z in profile for x, y in circle(n)]
    faces = []
    last = len(profile) - 1
    for j in range(last + int(close)):
        a = j * n
        b = ((j + 1) % len(profile)) * n
        for i in range(n):
            h = (i + 1) % n
            faces.append((a + i, a + h, b + h, b + i))
    if caps and not close:
        faces.extend([tuple(reversed(range(n))), tuple(range(last * n, (last + 1) * n))])
    item = mesh(name, vertices, faces, mat, pos, rot, parent, smooth=smooth, key=key)
    if smooth and caps and not close:
        for p in item.data.polygons[-2:]:
            p.use_smooth = False
    return item


def cyl(name, pos, radius, height, mat, edge=0, rot=ZERO, parent=None, n=48):
    h = height * .5
    profile = ((radius, -h), (radius, h))
    return finish(lathe(name, pos, profile, mat, rot, parent, n=n), min(edge, h * .95, radius * .8))


def ball(name, pos, radii, mat, rot=ZERO, parent=None, n=32):
    if isinstance(radii, (float, int)):
        radii = (radii,) * 3
    div = max(n // 2, 6)
    profile = [(max(.00001, sin(i * pi / div)), -cos(i * pi / div)) for i in range(div + 1)]
    obj = lathe(name, pos, profile, mat, rot, parent, n=n)
    obj.scale = radii
    return obj


def ring(name, pos, radius, tube, mat, rot=ZERO, parent=None, n=64, sides=12):
    profile = [(radius + c * tube, s * tube) for c, s in circle(sides)]
    return lathe(name, pos, profile, mat, rot, parent, n=n, close=True)


def rod(name, a, b, radius, mat, parent=None, edge=0, n=20):
    a, b = Vector(a), Vector(b)
    d = b - a
    rot = d.to_track_quat('Z', 'Y').to_euler()
    return cyl(name, (a + b) * .5, radius, d.length, mat, edge, rot, parent, n=n)


def cord(name, points, radius, mat, parent=None, curved=True, loop=False, quality=3):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 9
    curve.bevel_depth = radius
    curve.bevel_resolution = quality
    curve.use_fill_caps = not loop
    spline = curve.splines.new('BEZIER' if curved else 'POLY')
    spline.use_cyclic_u = loop
    if curved:
        spline.bezier_points.add(len(points) - 1)
        for p, co in zip(spline.bezier_points, points):
            p.co = co
            p.handle_left_type = 'AUTO'
            p.handle_right_type = 'AUTO'
    else:
        spline.points.add(len(points) - 1)
        for p, co in zip(spline.points, points):
            p.co = (*co, 1)
    curve.materials.append(mat)
    return place(name, curve, parent=parent)


def label(message, pos, height, mat, rot=FRONT, parent=None, spacing=1.08, align='CENTER', depth=0):
    key = (message, height, mat, spacing, align, depth)
    if key not in linked:
        face = bpy.data.curves.new('Lettering', 'FONT')
        face.body = message
        face.align_x = align
        face.align_y = 'CENTER'
        face.size = height
        face.space_character = spacing
        face.resolution_u = 5
        face.extrude = depth
        face.materials.append(mat)
        linked[key] = face
    return place('Ink', linked[key], pos, rot, parent)


def rounded(name, pos, size, radius, mat, rot=ZERO, parent=None, edge=.001, n=10):
    """기기 외장의 큰 평면 모서리 반경과 얇은 전후 모따기를 분리합니다. 기본 앞면은 -Y."""
    w, d, h = (s / 2 for s in size)
    r = min(w, h, radius)
    outline = []
    for j, (x, z) in enumerate(((w-r, h-r), (r-w, h-r), (r-w, r-h), (w-r, r-h))):
        for i in range(n + 1):
            a = (j + i / n) * pi / 2
            outline.append((x + r*cos(a), z + r*sin(a)))
    count = len(outline)
    verts = [(x, y, z) for y in (-d, d) for x, z in outline]
    faces = [tuple(range(count)), tuple(reversed(range(count, count * 2)))]
    for i in range(count):
        k = (i + 1) % count
        faces.append((k, i, i + count, k + count))
    item = mesh(name, verts, faces, mat, pos, rot, parent, smooth=True, key=('rounded', tuple(size), r, mat, n))
    return finish(item, min(edge, d * .95))
