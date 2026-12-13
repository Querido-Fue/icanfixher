"""모니터 위 웹캠으로 본 같은 방의 반대편. 가운데는 출연자가 앉는 자리입니다."""
from math import pi, cos, sin
from random import Random
import bpy
from geometry import box, ball, cord, cyl, ring, group, panel, rounded, lathe, rod, place, FRONT, ZERO
import materials as m
import foliage
from light import light


def bookshelf():
    # 책상 쪽에서 보면 오른쪽에 놓이는 선반입니다.
    stand = group('Hi-fi rack', (-1.086, -3.384, .0), (0, 0, pi))
    for j, z in enumerate((.18, .57, .955, 1.356)):
        box('Shelf', (0, 0, z), (1.274, .415, .038), m.oak, .0047, parent=stand)
    for x in (-.613, .613):
        for y in (-.18, .18):
            cyl('Standard', (x, y, .709), .017, 1.41, m.ivory, .003, parent=stand)
            for z in (.18, .57, .955, 1.356):
                ring('Collar', (x, y, z-.025), .0173, .0028, m.chrome, parent=stand)
    for j in (0, 1):
        box('Storage box', (-.284+j*.536, -.021, .338), (.482, .317, .277),
            m.fabric('Woven bin', 'bfd4c6'), .012, parent=stand)
        rounded('Tag', (-.284+j*.536, -.181, .362), (.105, .008, .053), .009, m.dark, parent=stand)
    rand = Random(776)
    for z, count, left in [(.589, 29, -.537), (.974, 18, -.122)]:
        x = left
        for j in range(count):
            mat = rand.choice([m.ivory, m.nickel, m.coral, m.blue, m.ink, m.charcoal, m.paper, m.sea])
            w = rand.uniform(.012, .034)
            h = rand.uniform(.211, .337)
            y = -.042 + rand.uniform(-.012, .031)
            box('Book', (x+w*.5, y, z+h*.5), (w, .264, h), mat, .0025, parent=stand)
            box('Jacket label', (x+w*.5, y-.133, z+h*.77), (w*.8, .00175, h*.12),
                m.paper if j%2 else m.ink, parent=stand)
            x += w + .001
    cab = group('Radio', (-.358, -.034, 1.077), parent=stand)
    rounded('Body', ZERO, (.329, .15, .204), .035, m.jade, parent=cab, edge=.013)
    for side in (-1, 1):
        cyl('Speaker', (.084*side, -.078, .01), .067, .012, m.grille, .0038, FRONT, cab, n=68)
        ring('Bead', (.084*side, -.084, .01), .062, .0031, m.chrome, FRONT, cab)
    cord('Antenna', [(-.09, .05, .079), (.045, .05, .241)], .0021, m.nickel, cab, False)
    for x in (-.096, -.056):
        cyl('Control', (x, 0, .106), .014, .013, m.dark, .0014, parent=cab)


def wave_light():
    root = group('Audio light', (-.933, -3.618, 1.944), (0, 0, pi))
    # 네온관의 실제 두께와 벽면 반사
    neon = m.paint('Cyan phosphor', '72eeff', .3, emission=5.5)
    sleeve = m.paint('Tube clips', '7d8b94', .41, .63)
    for i, h in enumerate((.057, .099, .183, .296, .171, .093, .218, .366, .232, .107, .141, .068, .039)):
        x = (i-6)*.052
        cyl('Neon', (x, 0, 0), .0107, h, neon, .0096, parent=root, n=20)
        rod('Rear support', (x, .014, 0), (x, .078, 0), .0061, sleeve, root)
    light('Blue bounce', (-.942, -3.54, 1.946), (-.94, -3.678, 1.956),
          6.56, '42dbff', (.62, .29))
    cord('Wire', [(.323, .039, 0), (.429, .053, -.032), (.458, .059, -.543), (.45, .042, -.882)],
         .003, m.dark, root)


def table_lamp(pos):
    x, y, z = pos
    root = group('Stacking light', pos)
    amber = m.paint('Opal', 'ffca8b', .25, coat=.21, emission=2.85)
    cyl('Stand', (0, 0, .012), .078, .024, m.ivory, .007, parent=root)
    cyl('Spindle', (0, 0, .104), .012, .171, m.gold, .002, parent=root)
    for j in range(6):
        r = .068 + .063*sin(pi*(j+1)/7.)
        ball('Blown glass', (0, 0, .137+j*.024), (r, r, .031), amber, parent=root, n=48)
    ball('Cap', (0, 0, .272), .014, m.gold, parent=root)
    lamp = bpy.data.lights.new('Amber glow', 'POINT')
    lamp.energy = 11.6
    lamp.color = m.linear('ffbc6f')[:3]
    lamp.shadow_soft_size = .146
    place('Glow', lamp, (x, y, z+.194))


def listening_nook():
    chair = group('Window bench', (.65, -3.146, .0), (0, 0, -2.917))
    sofa = m.fabric('Cyan seat', '499ba0', 407)
    box('Base', (0, .031, .233), (1.176, .692, .402), sofa, .089, parent=chair, segments=6)
    box('Seat', (0, -.021, .471), (1.125, .613, .136), m.ivory, .053, parent=chair, segments=6)
    box('Back', (0, .303, .638), (1.168, .156, .751), sofa, .068, (.094, 0, 0), chair, 8)
    for i, x in enumerate((-.296, .235)):
        tint = 'ccdf51' if i else 'e9e0bd'
        cushion = m.fabric('Linen', tint, 511)
        box('Cushion', (x, .064, .734), (.39, .182, .407), cushion, .082,
            (-.285, -.17+i*.32, .22), chair, 9)


def build():
    front = group('Rear', (-.674, -3.692, 0.), (0, 0, pi))
    linen = m.plaster('Aquamarine', '73b9c4')
    box('Wall', (0, 0, 1.283), (4.088, .017, 2.566), linen, parent=front)
    for j in range(33):
        x = .719+j*.039
        box('Sound diffuser', (x, -.029, 1.29), (.024, .046, 2.562), m.veneer, .0036, parent=front)
    for j in range(15):
        x = -2.016+j*.043
        box('Slats', (x, -.028, 1.284), (.021, .037, 2.567), m.veneer, .0026, parent=front)
    art = m.printed('Coast', m.PRINTS/'beach.png', paper=True)
    frame = group('Shadowbox', (.552, -3.631, 1.733), (0, 0, pi))
    box('Frame', ZERO, (.74, .055, .877), m.oak, .004, parent=frame)
    panel('Poster', (0, -.029, 0), (.692, .816), art, parent=frame)
    bookshelf()
    wave_light()
    listening_nook()
    table_lamp((-.74, -3.321, 1.375))
    foliage.pothos((-1.432, -3.256, 1.375), .341, .128, 175, m.ivory, 3)
    foliage.ficus((1.011, -2.493, 0.), 1.862, .166, 807, 5, m.ivory)
    # 일상 조명과 전면 소프트박스가 후면 벽의 밝기 차이를 완화합니다.
    light('Room fill', (-.212, -1.271, 2.344), (.01, -3.431, 1.08), 35., 'b5e1ff', (1.3, 1.4))
