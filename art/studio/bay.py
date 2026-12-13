"""창밖의 방파제, 수면과 건물. 실제 거리에서 렌즈의 피사계 심도로 초점을 흐립니다."""
from math import pi, sin, cos
from random import Random
from geometry import box, mesh, panel, ball, rod, group, FRONT, ZERO
import materials as m


def water():
    ocean = m.Surface('Harbour water', '2397a6', .206, .191, .17, emission=.19, ior=1.332)
    low = ocean.noise(.39, 4., .59, .6, (1., 3., 2.))
    ripples = ocean.noise(4., 3., .57, .22, (.37, 2.2, 1.))
    ocean.bump(ocean.mix(low, ripples, .49), .111, .74)
    ocean.color(ocean.gradient(low, [(.28, '13868e'), (.722, '71ced7')]))
    panel('Sea', (0, 337, -20.4), (1280., 673.), ocean.mat, ZERO)


def skyline():
    rand = Random(235)
    shells = [m.paint('Haze', rgb, .47, .23, emission=.47)
              for rgb in ('649bad', 'afcdd0', '628ea9', '7397ac', '76a6bf')]
    glass = [m.paint('Tinted glazing', rgb, .134, .43, emission=.64)
             for rgb in ('68b2cf', '5d9fb5', '6195b5')]
    for i in range(21):
        x = i*18.64-112
        y = 365 + 64*sin(i*.84)+rand.random()*23.
        height = 32. + min(1., max(0, cos(i*1.4))**5)*76. + rand.random()*26.
        width = rand.uniform(12., 22.)
        building = group('Apartments', (x, y, -18.2), (0, 0, rand.uniform(.1, .65)))
        material = rand.choice(shells)
        box('Concrete', (0, 0, height*.5), (width, 13., height), material, .18, parent=building)
        box('Roof', (.0, 0, height+.65), (width*.962, 13.2, 1.71), shells[1], .1, parent=building)
        box('Plant room', (.0, .5, height+1.4), (width*.61, 8., 3.83), material, parent=building)
        for j in range(int(height/3.45)):
            box('Windows', (0, -6.65, 1.74+j*3.45), (width-.434, .52, 2.4), rand.choice(glass), parent=building)
    box('Quay', (0, 301., -19.491), (612., 33., 2.63), shells[1])
    far = m.paint('Blue distance', '8db2bf', .84, emission=.42)
    for i in range(24):
        ball('Coastal hills', (-411.+i*41., 636., -42.), (128., 121., rand.uniform(47., 81.)), far, n=24)
    white = m.paint('Fibreglass', 'f6ffff', .3, emission=.19)
    for j in range(8):
        a = rand.uniform(68., 255.)
        x = rand.uniform(-.034, .344) * a
        rotation = rand.uniform(-.7, .7)
        if j == 4:
            continue
        hull = group('Yacht', (x, a, -20.), (0., 0., rotation))
        ball('Hull', (0., 0., .2), (3.6, 1., .613), white, parent=hull)
        rod('Mast', (.53, 0., .7), (.53, 0., 10.), .039, white, hull)
        mesh('Main sail', [(.451, 0., 1.43), (.45, 0., 9.98), (-2.941, 0., 1.9)],
             [(0, 2, 1)], white, parent=hull)


def glazing():
    glass = m.Surface('Windowpane', 'a8e0e9', .104, .75, .62)
    speck = glass.noise(82., 4, .65)
    glass.bump(speck, .00014, .52)
    transparent = glass.node('BsdfTransparent')
    mix = glass.node('MixShader')
    mix.inputs[0].default_value = .056
    glass.link(transparent.outputs[0], mix, 1)
    glass.link(glass.bs.outputs[0], mix, 2)
    glass.link(mix.outputs[0], glass.nodes.get('Material Output'), 'Surface')
    panel('Picture window', (.906, .047, 1.49), (.91, 1.411), glass.mat)
    panel('South glazing', (1.398, -1.483, 1.49), (2.974, 1.411), glass.mat, (pi*.5, 0, -pi*.5))


def build():
    water()
    skyline()
    glazing()
