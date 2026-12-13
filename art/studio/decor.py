"""방송실의 식물과 개인 소품."""
import materials as m
from geometry import box, ball, cyl, rounded, mesh, panel, cord, FRONT


def paper(name, center, rot, w, h, curve, parent=None):
    """핀을 꽂은 위쪽과 떠 있는 아래쪽의 간격이 달라서 입체 그림자가 생깁니다."""
    art = m.printed(name, m.PRINTS/(name + '.png'), rough=.36, paper=True)
    points, faces, uv = [], [], []
    n = 10
    for j in range(n+1):
        v = j / n
        for i in range(n+1):
            u = i/n
            bow = curve*(1-v)**2*(.58+1.92*(u-.43)**2)
            points.append((w*(u-.5), -bow, h*(v-.5)))
            uv.append((u, v))
            if i and j:
                b = j*(n+1)+i
                faces.append((b-n-2, b-n-1, b, b-1))
    print_ = mesh(name, points, faces, art, center, rot, parent, True, uv)
    solid = print_.modifiers.new('Paper stock', 'SOLIDIFY')
    solid.thickness = .00053
    return print_


def postcards():
    for name, x, y, z, angle, pin in [('beach', -.642, -.015, 1.454, -.144, m.coral),
                                     ('sunset', -.494, -.017, 1.416, .123, m.lime)]:
        image = paper(name, (x, y, z), (0., angle, 0.), .146, .174, .013)
        cyl('Thumbtack', (0, .0003, .078), .004, .013, m.chrome, .001, FRONT, image)
        cyl('Head', (0, -.002, .078), .0072, .004, pin, .0016, FRONT, image)
        ball('Tack', (0, -.0074, .078), (.0054, .0061, .0054), pin, parent=image)


def build():
    postcards()
    rounded('Air sign', (-.047, -.053, 1.498), (.348, .068, .102), .018, m.alloy, edge=.009)
    face = m.printed('Red lens', m.PRINTS/'sign.png', 1.72, .17)
    rounded('Diffuser', (-.047, -.091, 1.498), (.333, .018, .086), .009, m.charcoal, edge=.004)
    panel('Tally light', (-.047, -.1002, 1.498), (.319, .077), face)
    cord('Tally cable', [(-.218, -.04, 1.497), (-.256, -.042, 1.48), (-.267, -.019, 1.296),
                         (-.286, -.017, 1.05), (-.286, -.068, .69)], .00238, m.charcoal)
    for z in (1.419, 1.36):
        box('Clip', (-.264, -.014, z), (.016, .012, .006), m.ivory, .0014)
