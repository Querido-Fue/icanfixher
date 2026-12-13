"""곡면 잎의 중앙맥과 가지. 두께를 통과하는 역광과 얼룩은 잎마다 달라집니다."""
from math import pi, tau, sin, cos
from random import Random
from mathutils import Vector
import materials as m
from geometry import mesh, cord, lathe, ring, cyl, ball, group, rod


def venation(index):
    colors = [
        ('174428', '559232', '99c143'), ('27552c', '74a336', 'bbd869'),
        ('23462b', '4c7728', '88b234'), ('104131', '4a9039', 'a2cb4f'),
        ('43551c', '8ab441', 'd5e167')
    ][index]
    s = m.Surface('Veined leaf', colors[1], .33, coat=.11)
    uv = s.node('SeparateXYZ')
    s.link(s.coords.outputs['UV'], uv, 'Vector')

    def op(operation, a, b=0):
        calc = s.node('Math')
        calc.operation = operation
        for j, arg in enumerate((a, b)):
            if isinstance(arg, (float, int)):
                calc.inputs[j].default_value = arg
            else:
                s.link(arg, calc, j)
        return calc.outputs[0]

    u, v = uv.outputs['X'], uv.outputs['Y']
    mid = op('ABSOLUTE', op('SUBTRACT', u, .5))
    spine = op('MAXIMUM', 0., op('SUBTRACT', 1., op('MULTIPLY', mid, 66.)))
    vein = op('SUBTRACT', v, op('MULTIPLY', op('POWER', mid, 1.4), .424))
    wave = op('FRACT', op('MULTIPLY', vein, 13.7))
    veins = op('POWER', wave, 14.)
    bumps = s.mix(veins, spine, .94, 'ADD')
    field = s.noise(21., 3., .59, .227)
    pores = s.noise(921., 2., .42, .0)
    value = s.mix(s.mix(field, pores, .224), bumps, .19, 'ADD')
    var = s.gradient(value, [(.21, colors[0]), (.53, colors[1]), (.92, colors[2])])
    s.color(var)
    s.bump(s.mix(bumps, pores, .29), .000165, .33)
    translucent = s.node('BsdfTranslucent')
    s.link(var, translucent, 'Color')
    mix = s.node('MixShader')
    mix.inputs[0].default_value = .211
    s.link(s.bs.outputs[0], mix, 1)
    s.link(translucent.outputs[0], mix, 2)
    s.link(mix.outputs[0], s.nodes.get('Material Output'), 'Surface')
    return s.mat


def leaf(start, angle, length, width, rise, drop, slope, mat, parent, heart=0., n=16):
    origin = Vector(start)
    axis = Vector((cos(angle), sin(angle), 0))
    up = Vector((0, 0, 1))
    side = Vector((-sin(angle), cos(angle), 0))
    verts, faces, uv, veins = [], [], [], []
    w = 10
    for i in range(n+1):
        t = i/n
        # 잎 끝은 아래로 처지고 주맥에서 가장자리로 갈수록 조금씩 뒤틀립니다.
        center = origin + axis * length*t + up * (rise*t-drop*t*t) + side * length * .059*sin(t*pi)
        veins.append(center + up*.00031)
        breadth = width * max(.0009, sin(pi*pow(t, .76 + .12*heart)))**(.74-.24*heart)
        across = side*cos(slope + .22*t) + up*sin(slope + .22*t)
        for j in range(w+1):
            q = 2*j/w-1
            bend = breadth*(.188*abs(q)-.32*q*q + .043*sin(t*19.3+q)*q*q)
            p = center + across*q*breadth + up*bend
            p -= axis*heart*abs(q)*((1-t)**4)*width*1.8
            verts.append(p)
            uv.append((j/w, t))
            if i and j:
                b = i*(w+1)+j
                faces.append((b-w-2, b-1, b, b-w-1))
    mesh('Leaf', verts, faces, mat, parent=parent, smooth=True, uv=uv)
    if width > .021:
        cord('Midrib', veins[:-3:2], min(.00059, .013*width), midrib, parent, quality=1)


def pot(parent, radius, height, mat):
    lathe('Glazed ceramic', (0, 0, 0), [
        (radius*.737, .0005), (radius*.747, .002), (radius*.833, .004),
        (radius*.927, height*.24), (radius, height*.87), (radius, height-.004),
        (radius*.995, height-.001), (radius*.963, height), (radius*.895, height-.001),
        (radius*.882, height-.004), (radius*.879, height*.6), (radius*.691, .009)
    ], mat, parent=parent, n=81)
    ring('Foot', (0, 0, height*.024), radius*.766, height*.021, mat, parent=parent)
    soil = m.plaster('Soil', '402412')
    cyl('Compost', (0, 0, height*.899), radius*.876, height*.049, soil, parent=parent)
    rand = Random(17)
    for i in range(37):
        angle, r = rand.random()*tau, rand.uniform(.09, .8)*radius
        ball('Leca', (r*cos(angle), r*sin(angle), height*.921), rand.uniform(.0021, .0049),
             m.walnut if i % 7 else m.ivory, parent=parent, n=9)


def ficus(origin, height, size, seed, count=5, material=None):
    rand = Random(seed)
    root = group('Ficus', origin)
    pot_h = size * 1.68
    pot(root, size, pot_h, material or m.ivory)
    ratio = height/.938
    for j in range(count):
        theta = j*2.4 + .32
        total = height*rand.uniform(.56, .961) - pot_h
        direction = Vector((cos(theta), sin(theta), 0))
        spread = rand.uniform(.104, .285)
        def stem(t):
            return (direction * (size*.21 + t**1.61 * total*spread)
                    + Vector((.011*ratio*sin(t*7.+j), .01*ratio*sin(t*4.3+j), pot_h*.91+t*total)))
        cord('Branch', [stem(.98*i/8) for i in range(9)], .0033*ratio, m.walnut, root, quality=2)
        for k in range(11):
            t = .18 + .08*k
            angle = theta + 2.36*k
            blade = rand.uniform(.104, .169)*ratio*(1.-.38*t*t)
            petiole = Vector((cos(angle)*blade*.24, sin(angle)*blade*.24, blade*.176))
            start = stem(t)+petiole
            rod('Petiole', stem(t), start, .00139*ratio, midrib, root, n=8)
            leaf(start, angle, blade, blade*rand.uniform(.241, .34),
                 blade*(rand.uniform(.37, 1.032)+t*.41), blade*rand.uniform(.45, 1.134),
                 rand.uniform(-.89, .86), rand.choice(greens), root)
    return root


def pothos(origin, height, size, seed, material=None, trail=0):
    root = group('Pothos', origin)
    rand = Random(seed)
    pot(root, size, size*1.52, material or m.white)
    for i in range(32):
        a = 2.4*i
        distance = size*(.43+1.26*(i%8)/7.)
        x, y = cos(a)*distance, sin(a)*distance
        z = size*1.46 + height*rand.uniform(.4, .89)*(.86-i%8/15.)
        start = Vector((x, y, z))
        cord('Pothos shoot', [(x*.24, y*.24, size*1.417), (x*.55, y*.56, z-.016), start],
             .00091, midrib, root, quality=1)
        leaf(start, a, size*.93, size*.583, size*.43, size*rand.uniform(.31, 1.06),
             rand.uniform(-1.2, .92), rand.choice(greens), root, .77)
    for j in range(trail):
        a = -1.55+(j-1)*.913
        x, y = size*cos(a), size*sin(a)
        pts = [(x*.46, y*.46, size*1.417), (x*.8, y*.8, size*1.92), (x*1.52, y*1.52, size*1.61)]
        for k in range(10-j):
            pt = Vector((x*1.74+.018*sin(k*1.61+j), y*1.85-.006*k, 1.16*size-k*.034))
            pts.append(pt)
            leaf(pt, a + (-1)**k*1.286, size*.754, size*.458, .006, size*rand.uniform(.43, .963),
                 rand.uniform(-1.49, 1.33), rand.choice(greens), root, .96)
        cord('Vine', pts, .00122, midrib, root, quality=1)
    return root


def setup():
    global greens, midrib
    greens = [venation(i) for i in range(5)]
    midrib = m.polymer('Midrib', '9fbf42', .42)


def build():
    setup()
    ficus((-2.517, -.214, 0), 1.687, .156, 344, 6)
    ficus((-.602, -.237, .744), .477, .069, 712, 4)
    pothos((.684, -.268, .744), .32, .076, 268, m.ivory)
