"""블라인드, 출입문, 바닥재와 목제 데스크. 마감 치수는 모두 m 단위입니다."""
from math import radians, pi, cos, sin, tau
from random import Random
import materials as m
from geometry import box, cyl, ring, lathe, cord, label, group, panel, rounded, FRONT


def shell():
    rng = Random(31)
    # 바닥 판재와 벽. 책상 정면의 창과 우측 코너 창은 실제 개구부입니다.
    box('Subfloor', (-.65, -1.84, -.047), (4.24, 3.98, .05), m.rubber)
    for j in range(23):
        y = -.084 - .168 * j
        x = -2.912 - rng.uniform(0, 1.)
        while x < 1.37:
            w = rng.uniform(1.1, 1.72)
            box('Maple plank', (x+w*.5, y, -.011), (w - .0018, .167, .022), m.oak, .0016)
            x += w
    box('Lime wash', (-2.761, -1.845, 1.285), (.12, 3.94, 2.57), m.walls)
    box('Rear wall', (-.682, -3.762, 1.28), (4.19, .13, 2.56), m.walls)
    box('Ceiling', (-.65, -1.85, 2.617), (4.4, 3.99, .13), m.walls)
    box('South window sill wall', (1.402, -1.506, .333), (.128, 3.14, .666), m.walls)
    box('Above south window', (1.402, -1.506, 2.427), (.128, 3.14, .326), m.walls)
    box('South wall', (1.402, -3.421, 1.274), (.128, .72, 2.55), m.walls)
    box('Front wall', (-1.143, .084, 1.273), (3.16, .174, 2.546), m.walls)
    box('Under bay window', (.915, .066, .364), (.97, .16, .728), m.walls)
    box('Above bay window', (.915, .066, 2.438), (.97, .16, .346), m.walls)
    sea = m.plaster('Lagoon wallpaper', '8ac6c5')
    box('Wallpaper', (-.49, -.004, 1.272), (1.85, .006, 2.546), sea)
    paper = m.Surface('Air currents', '8ac8c8', .72)
    paper.color(paper.texture(m.PRINTS/'wall.png'))
    paper.bump(paper.noise(427, 4, .62), .00056, .49)
    panel('Patterned wallpaper', (-.49, -.0074, 1.272), (1.85, 2.546), paper.mat)
    for x in (-.938, -.398, .142):
        box('Paper joint', (x, -.00751, 1.272), (.00028, .00018, 2.542), sea)
    box('Return', (-2.523, -.004, 1.272), (.407, .006, 2.546), sea)
    for x, width in [(-.473, 1.834), (-2.527, .393)]:
        box('Painted skirting', (x, -.023, .048), (width, .046, .096), m.ivory, .0045)
        box('Bead', (x, -.038, .096), (width, .018, .014), m.white, .006)
    box('Scotia', (-1.112, -.025, 2.49), (3.23, .085, .122), m.ivory, .011)
    box('Scotia line', (-1.112, -.064, 2.437), (3.23, .036, .04), m.white, .013)


def window(name, origin, width, angle, outside=False):
    frame = group(name, origin, (0, 0, angle))
    for i in (-1, 1):
        x = i * (width*.5 - .028)
        box('Stile', (x, 0, 1.481), (.056, .132, 1.596), m.white, .0038, parent=frame)
        box('Seal', (x-i*.028, -.002, 1.479), (.012, .066, 1.44), m.dark, .004, parent=frame)
        box('Sash', (x-i*.044, -.002, 1.48), (.032, .079, 1.482), m.ivory, .003, parent=frame)
        z = 1.48 + i * .766
        box('Lintel', (0, -.012, z), (width+.015, .14, .068), m.white, .003, parent=frame)
        box('Stop', (0, -.05, z-i*.033), (width, .026, .031), m.ivory, .0025, parent=frame)
    box('Sill', (0, -.042, .73), (width+.018, .234, .046), m.oak, .006, parent=frame)
    box('Bead', (0, -.14, .706), (width+.01, .018, .019), m.ivory, .0036, parent=frame)
    if outside:
        for x in (-.554, .506):
            box('Stile', (x, 0, 1.481), (.037, .082, 1.475), m.white, .003, parent=frame)
        count, pitch, tilt = 24, .062, radians(3)
        centers = [-1.18, -.527, .256, 1.16]
    else:
        box('Cross rail', (0, 0, 1.57), (width-.068, .078, .036), m.white, .003, parent=frame)
        count, pitch, tilt = 19, .049, radians(16)
        centers = [-width/2+.142, width/2-.142]
    for index in range(count):
        z = 2.168 - pitch * index
        box('Slat', (0, -.108, z), (width-.103, .063, .00335),
            m.ivory, .00115, (tilt, 0, 0), frame, 2)
    z = 2.17 - pitch * (count-.35)
    box('Bottom rail', (0, -.104, z), (width-.095, .048, .015), m.ivory, .004, parent=frame)
    for x in centers:
        for dy in (-.031, .031):
            cord('Braided cord', [(x, -.108+dy, 2.219), (x+.0004, -.108+dy, z)],
                 .00113, m.paper, frame, False, quality=1)
    if not outside:
        for j in range(2):
            x = -.373 + j*.017
            h = .986 - j*.056
            cord('Blind pull', [(x, -.16, 2.18), (x+.007, -.17, 1.45), (x-.012, -.184, h)], .0014, m.ivory, frame)
            lathe('Pull weight', (x-.012, -.184, h), [(.009, -.015), (.009, -.013), (.005, .011), (.004, .014)],
                  m.ivory, parent=frame)
    return frame


def door():
    frame = group('Studio door', (-1.858, -.012, 0))
    enamel = m.polymer('Marine enamel', '549fa6', .36, .14, .00022)
    trim = m.polymer('Enamel edge', '488b91', .34)
    box('Recess', (0, -.006, 1.027), (.88, .017, 2.054), m.ink, .001, parent=frame)
    box('Painted door', (0, -.031, 1.021), (.815, .04, 2.026), enamel, .003, parent=frame)
    for x in (-.442, .442):
        box('Casing', (x, -.038, 1.055), (.063, .058, 2.11), m.ivory, .003, parent=frame)
        box('Casing bead', (x, -.065, 1.057), (.043, .013, 2.109), m.ivory, .004, parent=frame)
    box('Head', (0, -.04, 2.073), (.91, .062, .067), m.ivory, .003, parent=frame)
    for z in (.243, 1.043, 1.806):
        cyl('Ball bearing hinge', (-.41, -.064, z), .009, .104, m.nickel, .0015, parent=frame)
        for dz in (-.025, .025):
            ring('Hinge joint', (-.41, -.064, z+dz), .009, .00084, m.charcoal, parent=frame)
    for z in (.306, .732, 1.057, 1.842):
        box('Lacquer groove', (0, -.0516, z), (.811, .0014, .0037), trim, .0006, parent=frame)
    # 머리카락 굵기의 동심 연마결과 고정 나사를 가진 원형 창.
    center = 1.427
    porthole = m.Surface('Etched pane', '96c8ca', .36, .07, .44, emission=.48)
    frost = porthole.noise(242, 3)
    fog = porthole.noise(3.82, 2)
    cloud = porthole.gradient(fog, [(.26, '62929a'), (.51, '99bcc0'), (.72, 'fff2cc')])
    porthole.link(cloud, porthole.bs, 'Emission Color')
    porthole.bump(frost, .000312, .6)
    cyl('Glass', (0, -.0558, center), .159, .005, porthole.mat, 0, FRONT, frame, n=144)
    lathe('Porthole frame', (0, -.051, center), [
        (.193, 0), (.195, .002), (.195, .009), (.193, .013), (.173, .016),
        (.163, .015), (.159, .014), (.157, .011), (.157, .004), (.158, 0)
    ], m.alloy, FRONT, frame, n=216, close=True)
    ring('Seal', (0, -.059, center), .156, .0032, m.rubber, FRONT, frame, n=144)
    ring('Lip', (0, -.0645, center), .161, .0025, m.chrome, FRONT, frame, n=144)
    # 무광 유리의 얇은 레터링과 샌드블라스트 띠
    label('STUDIO', (0, -.05894, center+.028), .025, m.ink, parent=frame, spacing=1.43)
    label('07', (0, -.059, center-.015), .078, m.ink, parent=frame, spacing=1.06)
    label('A Q U A    F M', (0, -.0592, center-.069), .011, m.ink, parent=frame, spacing=1.06)
    for dz in (.056, -.049):
        box('Etched line', (0, -.05897, center+dz), (.186, .00031, .001), m.ink, parent=frame)
    for i in range(10):
        a = i*tau/10
        x, z = .18*cos(a), center+.18*sin(a)
        cyl('Chrome fixing', (x, -.0665, z), .0053, .0028, m.chrome, .0007, FRONT, frame, n=18)
        for angle in (a, a+pi/2):
            box('Phillips', (x, -.06802, z), (.0058, .00021, .001),
                m.dark, .00009, (0, angle, 0), frame)
    x, z = .322, .986
    rounded('Handle backplate', (x, -.057, z-.039), (.067, .012, .17), .02, m.nickel, parent=frame, edge=.002)
    for dz in (.0, -.081):
        cyl('Plate', (x, -.067, z+dz), .023, .014, m.chrome, .003, FRONT, frame)
    cyl('Privacy', (x, -.08, z-.081), .016, .015, m.alloy, .002, FRONT, frame)
    box('Lock', (x, -.089, z-.081), (.003, .002, .017), m.ink, .0006, parent=frame)
    cyl('Spindle', (x, -.097, z), .012, .065, m.nickel, .004, FRONT, frame)
    box('Lever', (x-.06, -.122, z), (.144, .023, .023), m.chrome, .0094, parent=frame, segments=6)
    box('Insert', (x-.063, -.133, z), (.11, .0024, .012), m.alloy, .00085, parent=frame)
    box('Strike plate', (.41, -.041, z), (.012, .038, .105), m.alloy, .002, parent=frame)


def desk():
    box('Desk slab', (.131, -.488, .718), (1.658, .823, .052), m.oak, .006, segments=5)
    box('Edge stripe', (.131, -.898, .702), (1.646, .0035, .0032), m.walnut, .0012)
    for x in (-.628, .874):
        for y in (-.19, -.797):
            box('Desk leg', (x, y, .347), (.067, .067, .694), m.ivory, .004)
            cyl('Pad', (x, y, .017), .033, .034, m.rubber, .002)
        box('Apron', (x, -.49, .667), (.046, .642, .065), m.veneer, .004)
    box('Apron', (.127, -.165, .642), (1.54, .039, .135), m.oak, .003)


def build():
    shell()
    window('Bay window', (.902, .046, 0), .941, 0)
    window('Side window', (1.398, -1.483, 0), 3.038, -pi/2, True)
    door()
    desk()
