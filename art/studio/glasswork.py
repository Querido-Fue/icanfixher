"""책상 위 금붕어 문진. 수작업 유리 조각 세부를 광선 추적해 렌더합니다."""
from math import tau, cos, sin
from random import Random
from geometry import ball, lathe, ring, mesh, cord, group, ZERO
import materials as m


def crystal():
    resin = m.Surface('Crystal paperweight', 'effdff', .007, .0, .08, transmission=1., ior=1.373)
    resin.bump(resin.noise(27, 2), .000096, .29)
    # 구체를 한 번 통과한 뒤의 그림자 광선에는 투과율만 남깁니다.
    path = resin.node('LightPath')
    trans = resin.node('BsdfTransparent')
    trans.inputs['Color'].default_value = m.linear('cfe3e9')
    mix = resin.node('MixShader')
    resin.link(path.outputs['Is Shadow Ray'], mix, 0)
    resin.link(resin.bs.outputs[0], mix, 1)
    resin.link(trans.outputs[0], mix, 2)
    resin.link(mix.outputs[0], resin.nodes.get('Material Output'), 'Surface')
    return resin.mat


def fish(parent):
    flame = m.Surface('Vermilion glass', 'ff6318', .16, .14, .6, .12)
    spots = flame.noise(85, 4, .516, .17)
    flame.color(flame.gradient(spots, [(.32, 'ed2714'), (.53, 'ff6412'), (.61, 'ffb62a'), (.67, 'fff0c3')]))
    gold = m.paint('Tangerine glass', 'ff7014', .27, .18, .38, .19, transmission=.14, ior=1.132)
    form = group('Goldfish ornament', (-.004, -.004, .005), (.043, .096, -.243), parent)
    # 둥근 머리에서 꼬리자루까지 종단면을 달리 만든 형상입니다.
    outline = [(-.032, .001, .002, -.003), (-.026, .004, .004, -.003),
               (-.019, .007, .007, -.003), (-.011, .0116, .0128, -.001),
               (-.003, .0132, .0142, .0), (.008, .0112, .0123, .0),
               (.014, .0086, .0083, .0003), (.019, .0044, .004, .001), (.02, .001, .001, .001)]
    pts, faces = [], []
    n = 32
    for i, (x, w, h, mid) in enumerate(outline):
        for j in range(n):
            a = tau*j/n
            pts.append((x, w*cos(a), mid+h*sin(a)))
            if i:
                k, l = i*n+j, i*n+(j+1)%n
                faces.append((k-n, l-n, l, k))
    body = mesh('Body', pts, faces, flame.mat, parent=form, smooth=True)
    mod = body.modifiers.new('Glass curve', 'SUBSURF')
    mod.render_levels = 2
    for side in (-1, 1):
        ball('Eye', (.0114, .0088*side, .0028), .00341, m.ivory, parent=form)
        ball('Pupil', (.012, .0102*side, .0028), .00265, m.black, parent=form)
        ball('Catchlight', (.0137, .01236*side, .0036), .000713, m.paper, parent=form)
        ball('Fin', (-.004, .0119*side, -.0061), (.011, .0018, .0057), gold,
             (.26*side, -.44, -.24*side), form)
    ball('Dorsal', (-.009, .0017, .011), (.012, .0013, .0085), gold, (.28, -.326, 0.), form)
    for sign in (-1, 1):
        points, faces = [], []
        for j in range(13):
            t = j/12
            for i in range(7):
                s = (i-3)/3.
                x = -.023 - t*(.029-.006*s*s)
                y = .008*sin(5.4*t) + .0018*sin(6.1*s)*t
                z = -.003 + sign*(.018*t**1.2+.0028*sin(4.*t) + .006*s*(.12+t))
                points.append((x, y, z))
                if i*j:
                    a = j*7+i
                    faces.append((a-8, a-1, a, a-7))
        tail = mesh('Tail fin', points, faces, gold, parent=form, smooth=True)
        tail.modifiers.new('Glass', 'SOLIDIFY').thickness = .0012


def build():
    base = group('Souvenir', (.546, -.515, .744))
    lathe('Pedestal', ZERO, [(.042, 0), (.047, .002), (.049, .005), (.048, .008),
          (.045, .009), (.044, .012), (.046, .014), (.046, .016), (.043, .019)], m.chrome,
          parent=base, n=96)
    ring('Blue stripe', (0, 0, .012), .044, .002, m.blue, parent=base, n=96)
    sphere = group('Bubble', (0, 0, .0836), parent=base)
    ball('Globe', ZERO, .077, crystal(), parent=sphere, n=128)
    fish(sphere)
    bubbles = m.paint('Inclusion', 'fcffff', .021, .01, transmission=1., ior=.714)
    rand = Random(173)
    for j in range(35):
        z = rand.uniform(-.052, .049)
        a = j*tau/9.
        r = rand.uniform(.029, .049) if j > 7 else .027
        ball('Bubble', (r*cos(a), r*sin(a), z), rand.uniform(.00094, .004), bubbles, parent=sphere, n=18)
    for j in range(6):
        ball('Bubble', (.024+j*.0037, -.007*sin(j), .01+j*.007), .00096+.000412*j, bubbles, parent=sphere)
    for j in range(9):
        angle = j*2.41
        r = .031+rand.random()*.007
        x, y = r*cos(angle), r*sin(angle)
        h = rand.uniform(.018, .047)
        cord('Glass grass', [(x, y, -.061), (x*1.13, y*1.11, -.05), (x+.003, y-.004, -.048+h*.51),
                             (x+.007, y+.002, -.052+h)], .00276, rand.choice([m.sea, m.lime, m.green]), sphere)
    for j in range(33):
        a = 2.43*j
        r = .037*rand.random()**.5
        color = rand.choice([m.sea, m.blue, m.pearl, m.jade])
        ball('Beach glass', (r*cos(a), r*sin(a), -.057), (.009, .0067, .0064), color, parent=sphere, n=16)
