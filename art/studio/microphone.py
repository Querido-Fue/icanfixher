"""관절식 마이크 암과 더블 메시 콘덴서 마이크."""
from math import pi, tau, sin, cos
from mathutils import Vector
from geometry import box, cyl, ring, ball, cord, rod, mesh, group, lathe, label, ZERO, SIDE, FRONT
import materials as m


def link(start, end):
    a, b = Vector(start), Vector(end)
    delta = b-a
    rot = delta.to_track_quat('Y', 'Z').to_euler()
    arm = group('Parallelogram arm', a, rot)
    l = delta.length
    for side in (-1, 1):
        box('Strut', (0, l*.5, .013*side), (.016, l, .012), m.charcoal, .002, parent=arm)
        for position in (.076, l-.076):
            cyl('Cross pin', (0, position, .013*side), .0043, .021, m.nickel, .0007, SIDE, arm, n=24)
        for position in (0, l):
            box('Clevis', (.0108*side, position, 0), (.005, .024, .051), m.dark, .002, parent=arm)
            cyl('Spring bolt', (.0154*side, position, 0), .00936, .008, m.alloy, .0012, SIDE, arm)
            cyl('Bolt head', (.02*side, position, 0), .00426, .002, m.ink, .0004, SIDE, arm, n=6)
    coil = []
    for k in range(1001):
        u = k/1000
        angle = u*82*tau
        coil.append((.0041*cos(angle), .088+(l-.177)*u, .012*(1-2*u) + .0041*sin(angle)))
    cord('Tension spring', coil, .00087, m.nickel, arm, False, quality=1)
    rod('Hook', coil[0], (0, .076, .013), .00095, m.alloy, arm)
    rod('Hook', coil[-1], (0, l-.076, -.013), .00095, m.alloy, arm)
    for y in (.062, l-.048):
        for z in (-.012, .013):
            box('Band', (0, y, z), (.0218, .014, .0181), m.rubber, .002, parent=arm)


def basket(parent):
    # 두 방향의 스테인리스 망을 한 쌍씩 교차시켜 빛을 실제로 끊습니다.
    profile = [(.0173, -.118), (.0217, -.115), (.0255, -.109), (.0261, -.104), (.0261, -.042)]
    lathe('Felt', ZERO, profile, m.grille, parent=parent, n=86)
    count, levels, sides = 56, 44, 5
    vertices, faces = [], []
    for hand in (-1, 1):
        for mesh_index in range(count):
            start = len(vertices)
            for k in range(levels+1):
                u = k / levels
                angle = mesh_index*tau/count + hand*u*2.85
                r = .02693 - .0062*max(0., 1.-u*5.)**2 + .00015*sin(k*pi*.5+mesh_index*pi)*hand
                z = -.116 + .074*u
                norm = Vector((cos(angle), sin(angle), 0))
                tangent = Vector((-sin(angle), cos(angle), -hand)).normalized()
                center = Vector((r*norm.x, r*norm.y, z))
                for side in range(sides):
                    theta = tau*side/sides
                    vertices.append(center + (norm*cos(theta) + tangent*sin(theta))*.000253)
                    if k < levels:
                        a = start+k*sides+side
                        b = start+k*sides+(side+1)%sides
                        faces.append((a, b, b+sides, a+sides))
    mesh('Braided steel', vertices, faces, m.steel('Steel mesh', '727b83', .34), parent=parent, smooth=True)
    ring('Grille collar', (0, 0, -.043), .02659, .00174, m.chrome, parent=parent, n=108)
    ring('Grille lip', (0, 0, -.115), .022, .0027, m.nickel, parent=parent, n=108)
    for angle in [0, pi, pi/2, pi*1.5]:
        box('Spine', (.0274*cos(angle), .0274*sin(angle), -.079), (.0019, .0034, .069),
            m.dark, .00086, (0, 0, angle), parent)


def suspension(parent):
    for i in (-1, 1):
        ring('Shock mount', (0, 0, .004+i*.021), .051, .00233, m.dark, parent=parent, n=96)
        ring('Rubber insert', (0, 0, .005+i*.009), .031, .00276, m.rubber, parent=parent, n=96)
    for i in range(8):
        theta = i*tau/8
        x, y = .051*cos(theta), .051*sin(theta)
        cyl('Mount stay', (x, y, .004), .00197, .045, m.dark, .001, parent=parent, n=16)
        for s in (-1, 1):
            end = theta + s*.391
            for t in (-1, 1):
                rod('Elastic', (x, y, .004+t*.019), (.031*cos(end), .031*sin(end), .004-t*.008),
                    .00099, m.rubber, parent, n=10)
            cyl('Spring stud', (x, y, .004+s*.0224), .0028, .0031, m.alloy, .00034, parent=parent, n=16)


def build():
    start = (.849, -.121, .938)
    elbow = (.697, -.345, 1.418)
    end = (.474, -.689, 1.29)
    for z, radius, h, mat in ((.751, .043, .014, m.rubber), (.767, .036, .022, m.charcoal),
                              (.847, .018, .162, m.dark), (.901, .022, .017, m.nickel)):
        cyl('Arm foot', (.849, -.121, z), radius, h, mat, .0025)
    link(start, elbow)
    link(elbow, end)
    mic = group('Condenser', (.463, -.753, 1.155), (-.359, .185, -.196))
    def mount(x, y, z):
        return mic.location + mic.rotation_euler.to_matrix() @ Vector((x, y, z))
    cord('XLR cable', [(.84, -.083, .61), (.84, -.083, .83), (.841, -.14, .96),
         (.776, -.233, 1.175), (.684, -.304, 1.422), (.669, -.336, 1.466),
         (.639, -.398, 1.43), (.552, -.575, 1.361), (.475, -.673, 1.312),
         (.427, -.686, 1.343), (.434, -.703, 1.367), mount(0, 0, .157), mount(0, 0, .108)], .0037, m.charcoal)
    ctrl = mount(.047, .021, .004)
    rod('Hanger', end, ctrl, .008, m.dark, edge=.001)
    lathe('Body', ZERO, [(.0261, -.043), (.027, -.041), (.027, .064), (.0265, .069),
                        (.024, .072), (.018, .0722)], m.charcoal, parent=mic, n=92)
    cyl('Collar', (0, 0, .04), .02724, .0068, m.nickel, .00032, parent=mic, n=96)
    cyl('Connector', (0, 0, .086), .0113, .031, m.chrome, .0014, parent=mic)
    cyl('Plug', (0, 0, .103), .0081, .021, m.rubber, .0015, parent=mic)
    for j in range(6):
        ring('Strain relief', (0, 0, .099+j*.0021), .0079, .00081, m.charcoal, parent=mic)
    ring('Trim', (0, 0, -.034), .02692, .0008, m.sea, parent=mic)
    label('A Q U A', (0, -.02765, .053), .00486, m.print_white, parent=mic)
    ball('Signal', (0, -.02686, -.025), .00127, m.led, parent=mic)
    basket(mic)
    suspension(mic)
