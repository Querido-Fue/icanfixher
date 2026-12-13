"""책상 위의 다국어 키보드와 반투명 광마우스."""
from math import pi, cos, sin
from pathlib import Path
import json
from geometry import rounded, box, mesh, ball, cord, cyl, ring, label, group, ZERO, SIDE
import materials as m


def cap(board, center, width, row, start, faces):
    # 키마다 수지 외벽부터 오목한 윗면까지 7개 단면으로 모델링합니다.
    rx = width * .009525 - .00071
    ry = .0088
    levels = [
        (0., -.0039, .00177), (.00012, -.0033, .00179), (.00131, .00267, .00179),
        (.00158, .00335, .00205), (.00202, .00369, .00208), (.00255, .00372, .00203),
        (.00406, .00336, .00185), (.00552, .00319, .00158)
    ]
    vertices, polys, uv = [], [], []
    n = 24
    for inset, z, r in levels:
        x1, y1 = rx-inset-r, ry-inset-r
        for k, (a, b) in enumerate(((x1, y1), (-x1, y1), (-x1, -y1), (x1, -y1))):
            for q in range(6):
                ang = pi * .5 * (k + q/5)
                x, y = a + cos(ang)*r, b + sin(ang)*r
                vertices.append((x, y, z))
                u = min(.985, max(.015, .5 + x*.5 / (rx-.00153)))
                v = min(.985, max(.015, .5 + y*.5 / (ry-.00153)))
                uv.append(((start + u * width)/16, 1. - (row+1-v)/6))
    for j in range(len(levels)-1):
        offset = j*n
        for k in range(n):
            a, b = offset+k, offset+(k+1)%n
            polys.append((a, b, b+n, a+n))
    polys.append(tuple(range(len(vertices)-n, len(vertices))))
    polys.append(tuple(reversed(range(n))))
    tilt = (-.042, -.038, -.031, .036, .065, .089)[row]
    obj = mesh('Double shot cap', vertices, polys, faces, center, (tilt, 0, 0), board, smooth=True, uv=uv)
    obj.data.polygons[-1].use_smooth = False


def keyboard():
    board = group('Aqua 84', (.004, -.68, .7468), (0, 0, .122))
    for i in (-1, 1):
        for j in (-1, 1):
            cyl('Non-slip pad', (.134*i, .045*j, .002), .008, .004, m.rubber, .0006, parent=board)
    for z, w, depth, d, radius, mat in [
        (.007, .344, .149, .009, .021, m.jade),
        (.0124, .3448, .1498, .003, .021, m.chrome),
        (.015, .344, .148, .008, .021, m.white),
        (.019, .311, .122, .0016, .007, m.charcoal)
    ]:
        rounded('Keyboard shell', (0, .001, z), (w, d, depth), radius, mat,
                (pi/2, 0, 0), board, edge=.0026, n=11)
    caps = m.printed('Key legends', m.PRINTS/'keyboard.png', rough=.316)
    rows = json.loads((Path(__file__).parent/'keycaps.json').read_text(encoding='utf-8'))
    for i, row in enumerate(rows):
        start = 0
        for key in row:
            width = key[0] if isinstance(key, list) else 1
            x = (start+width/2-8)*.01905
            y = (2.5-i)*.01905+.0007
            z = .02376 + abs(i-3)*.00074
            cap(board, (x, y, z), width, i, start, caps)
            if key in ('F|ㄹ', 'J|ㅓ'):
                box('Touch ridge', (x, y-.005, z+.0036), (.005, .001, .00058), m.white, .00027, parent=board)
            start += width
    for j in range(3):
        ball('Indicator', (.114+j*.012, .065, .0194), (.0019, .0019, .00074),
             m.led if j == 0 else m.jade, parent=board)
    label('a q u a', (-.139, .064, .01913), .0062, m.ink, ZERO, board)
    cord('USB', [(-.081, .072, .012), (-.079, .102, .011), (-.127, .15, .0024),
                 (-.221, .234, .0024), (-.206, .368, .0025), (-.211, .551, .00239),
                 (-.209, .65, .0017), (-.228, .675, -.061), (-.228, .663, -.361)], .00204, m.white, board)


def mouse_shell(mouse, material, rows, lo, hi):
    count = 40
    pts, polys = [], []
    for y, rx, rz, bottom in rows:
        for i in range(count+1):
            a = lo + (hi-lo)*i/count
            pts.append((rx*cos(a), y, bottom + rz*sin(a)))
    for i in range(len(rows)-1):
        for k in range(count):
            a = i*(count+1)+k
            b = a+count+1
            polys.append((a, b, b+1, a+1))
    obj = mesh('Optical mouse', pts, polys, material, parent=mouse, smooth=True)
    mod = obj.modifiers.new('Shell curvature', 'SUBSURF')
    mod.levels = 1
    mod.render_levels = 2
    wall = obj.modifiers.new('Polycarbonate', 'SOLIDIFY')
    wall.thickness = .0012
    edge = obj.modifiers.new('Lip', 'BEVEL')
    edge.width = .0005
    edge.segments = 3


def mouse():
    device = group('Bubble mouse', (.267, -.621, .7468), (0, 0, -.091))
    ball('Skate', (0, 0, .005), (.0311, .054, .005), m.charcoal, parent=device, n=68)
    ball('Inner shell', (0, 0, .012), (.0324, .055, .012), m.sea, parent=device, n=68)
    ball('Rim', (0, 0, .014), (.0332, .0559, .0109), m.chrome, parent=device, n=68)
    positions = [
        (-.0556, .0015, .001, .0111), (-.0547, .012, .013, .0111), (-.048, .024, .023, .011),
        (-.033, .0319, .030, .011), (-.009, .0347, .032, .011), (.015, .0315, .027, .011),
        (.032, .0308, .021, .011), (.046, .0259, .016, .011), (.053, .0161, .013, .011), (.0555, .0018, .009, .011)
    ]
    mouse_shell(device, m.pearl, positions, .253, pi/2-.014)
    mouse_shell(device, m.pearl, positions, pi/2+.014, pi-.253)
    tinted = m.paint('Lagoon resin', '38d2e1', .107, .07, .41, transmission=.64)
    mouse_shell(device, tinted, positions, -.131, .228)
    mouse_shell(device, tinted, positions, pi-.228, pi+.131)
    ball('Scroll seat', (0, .026, .034), (.0069, .015, .005), m.ink, (.27, 0, 0), device)
    cyl('Wheel', (0, .027, .031), .011, .009, m.rubber, .0027, SIDE, device)
    ring('Wheel band', (0, .027, .031), .0104, .001, m.nickel, SIDE, device)
    cord('Cable', [(0, .055, .013), (.01, .105, .01), (.084, .157, .0023),
                   (.185, .181, .0023), (.208, .216, .0023), (.134, .282, .0023),
                   (.068, .459, .0023), (.07, .58, -.16)], .00194, m.white, device)


def build():
    mat = m.fabric('Mint felt', '93d1c8', 692)
    rounded('Desk pad', (.045, -.664, .7454), (.687, .0028, .321), .028,
            mat, (pi/2, 0, .093), edge=.0011)
    keyboard()
    mouse()
