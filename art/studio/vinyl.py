"""LP 장식장과 턴테이블."""
from math import cos, pi, sin, tau, radians
from random import Random
import materials as m
from geometry import box, group, lathe, ball, cyl, ring, cord, rod, panel, label, rounded, mesh, circle, FRONT, ZERO, SIDE
import rig


def cabinet():
    for x in (-1.325, -.736):
        for y in (-.079, -.411):
            cyl('Feet', (x, y, .052), .019, .104, m.dark, .002)
    for x in (-1.343, -.718):
        box('Side', (x, -.243, .462), (.023, .421, .754), m.veneer, .002)
    for z in (.089, .454, .682, .831):
        box('Shelf', (-1.032, -.243, z), (.661, .424, .028), m.oak, .0024)
    box('Ply', (-1.033, -.046, .473), (.613, .017, .709), m.walnut)
    rng = Random(143)
    for j in range(79):
        mat = rng.choice([m.paper, m.nickel, m.coral,
                          m.ink, m.charcoal, m.ivory, m.sea, m.ivory, m.charcoal, m.rubber, m.ink])
        x = -1.324 + j*.00715
        y = -.29 + rng.uniform(-.008, .007)
        h = .313 + rng.uniform(-.008, .006)
        box('LP sleeve', (x, y, .103+h*.5), (.0069, .305, h), mat, .001)
        box('Catalog', (x, y-.153, .378), (.0063, .0016, .016), m.paper if j % 3 else m.dark)


def lacquer():
    s = m.Surface('PVC grooves', '101017', .22, .3, .22)
    tangents = s.node('Tangent')
    tangents.direction_type = 'RADIAL'
    tangents.axis = 'Z'
    s.link(tangents.outputs[0], s.bs, 'Tangent')
    s.bs.inputs['Anisotropic'].default_value = .93
    wave = s.node('TexWave')
    wave.wave_type = 'RINGS'
    wave.rings_direction = 'Z'
    wave.inputs['Scale'].default_value = 998.
    s.link(s.coords.outputs['Object'], wave, 'Vector')
    s.bump(wave.outputs['Fac'], .000027, .34)
    radial = s.node('VectorMath')
    radial.operation = 'LENGTH'
    s.link(s.coords.outputs['Object'], radial, 0)
    band = s.noise(791., 2, source=radial.outputs['Value'])
    s.link(s.range(band, .157, .359), s.bs, 'Roughness')
    return s.mat


def disc(parent):
    lathe('Record', ZERO, [(.1504, -.0012), (.151, -.0003), (.1508, .001),
                            (.148, .0011), (.147, .00091), (.054, .00091), (.052, .0012),
                            (.0036, .00121), (.0035, 0), (.0035, -.0012)],
          lacquer(), parent=parent, n=196, close=True)
    for radius in (.147, .145, .1237, .0981, .0761, .062, .054):
        lathe('Silent band', ZERO, [(radius+.00061, .00112), (radius-.00064, .00112)],
              m.black, parent=parent, n=196, caps=False)
    # 12인치 음반 중앙의 종이와 스핀들 구멍에 같은 평면 좌표를 씁니다.
    label_mat = m.printed('Record centre', m.PRINTS/'disc.png', paper=True)
    n = 96
    pts = [(x*r, y*r, .00126) for r in (.00375, .0504) for x, y in circle(n)]
    uv = [(.5+x/.1008, .5+y/.1008) for x, y, z in pts]
    faces = [(i, n+i, n+(i+1)%n, (i+1)%n) for i in range(n)]
    mesh('LP label', pts, faces, label_mat, parent=parent, uv=uv)
    ring('Inner ridge', (0, 0, .00126), .0352, .00036, m.sea, parent=parent, n=112, sides=8)

def vinyl():
    x, y, z = rig.VINYL
    box('Display ledge', (x-.059, -.071, z-.158), (.608, .129, .017), m.walnut, .003)
    jacket = group('Cover', (x-.18, -.062, z+.008), (-.143, 0., .128))
    box('Jacket', ZERO, (.312, .012, .314), m.paper, .002, parent=jacket)
    art = m.printed('Ocean Drive sleeve', m.PRINTS/'jacket.png', paper=True)
    panel('Printed cover', (0, -.00618, 0), (.3118, .3135), art, parent=jacket)
    for ix in [-.208, .208]:
        x0 = x-.059+ix
        box('Angle bracket', (x0, -.064, z-.175), (.017, .113, .005), m.charcoal, .0014)
        box('Angle bracket', (x0, -.018, z-.202), (.017, .012, .063), m.charcoal, .0014)
        cyl('Fixing', (x0, -.024, z-.214), .0032, .003, m.alloy, .0006, FRONT)
    # 후면 받침과 앞쪽 홈에 LP를 세웁니다.
    for xx in (x-.08, x+.08):
        rod('Cradle', (xx, -.119, 1.074), (xx, -.096, 1.203), .003, m.alloy)
        rod('Stop', (xx, -.136, 1.074), (xx, -.137, 1.111), .003, m.alloy)
        ball('Cushion', (xx, -.137, 1.111), .0052, m.rubber)
    disc(group('Show record', (x, y, z), (pi/2-.064, 0, .051)))



def turntable():
    """회전판의 높이, 카드리지 기울기, 축·암 접점을 독립된 부품으로 잡습니다."""
    deck = group('Deck', (-1.068, -.258, .845), (0, 0, .016))
    for x in (-.181, .181):
        for y in (-.13, .13):
            cyl('Isolator', (x, y, .011), .024, .021, m.rubber, .002, parent=deck)
            ring('Foot rim', (x, y, .014), .024, .0019, m.chrome, parent=deck)
    box('Lower shell', (0, 0, .036), (.463, .361, .044), m.charcoal, .006, parent=deck)
    box('Seam', (0, 0, .055), (.466, .364, .005), m.chrome, .001, parent=deck)
    box('Control deck', (0, 0, .066), (.466, .364, .021), m.alloy, .004, parent=deck)
    box('Face', (0, -.1821, .062), (.452, .002, .021), m.nickel, .00087, parent=deck)
    label('S e a g l a s s', (-.213, -.1834, .062), .0115, m.ink, align='LEFT', parent=deck)
    label('DIRECT DRIVE    AT-07', (.206, -.1834, .062), .0065, m.ink, align='RIGHT', parent=deck)
    # 도는 플래터와 고무 매트
    x, y = -.045, .014
    lathe('Strobe platter', (x, y, .077), [(.15, 0), (.155, .004), (.157, .006),
          (.157, .02), (.155, .021), (.151, .023)], m.chrome, parent=deck, n=160)
    for z in (.086, .091, .096):
        ring('Strobe', (x, y, z), .1568, .0011, m.charcoal, parent=deck, n=176, sides=6)
    cyl('Felt', (x, y, .1005), .151, .002, m.rubber, .0006, parent=deck, n=156)
    disc(group('Now playing', (x, y, .1025), (0, 0, -.431), deck))
    cyl('Spindle', (x, y, .105), .0038, .018, m.chrome, .001, parent=deck)
    # 회전 속도 선택기와 스트로보
    for i, tag in enumerate(('33', '45')):
        box('Speed', (-.118+i*.027, -.154, .077), (.025, .013, .006), m.black, .0013, parent=deck)
        label(tag, (-.118+i*.027, -.154, .0801), .006, m.print_white, ZERO, deck)
    for px, py, r, mat in ((-.199, -.145, .020, m.alloy), (-.204, -.081, .012, m.dark),
                           (.095, -.15, .008, m.charcoal), (.163, .115, .044, m.ink)):
        cyl('Button skirt', (px, py, .078), r*1.1, .005, m.ink, .001, parent=deck)
        cyl('Button', (px, py, .0835), r, .0094, mat, .0014, parent=deck)
        ring('Trim', (px, py, .087), r*.86, .0012, m.chrome, parent=deck)
    ball('Strobe light', (-.195, -.076, .09), .003, m.red_led, parent=deck)
    rounded('Pitch control track', (.195, -.041, .077), (.009, .003, .153), .004,
            m.ink, (pi/2, 0, 0), deck, edge=.001)
    for i in range(33):
        width = .011 if i%4 == 0 else .005
        box('Pitch calibration', (.181-width*.5, -.112+i*.0045, .0771),
            (width, .00055, .00034), m.ink, parent=deck)
    box('Pitch', (.195, -.037, .083), (.031, .012, .011), m.alloy, .0014, parent=deck)
    box('Pitch marker', (.195, -.037, .0886), (.019, .0012, .00042), m.dark, parent=deck)
    # S자 암과 무게추, 회전축
    pivot = (.163, .115, .135)
    cyl('Lift', (.163, .115, .102), .031, .031, m.chrome, .002, parent=deck)
    cyl('Bearing', (.163, .115, .122), .023, .025, m.dark, .002, parent=deck)
    for xx in (.144, .182):
        box('Gimbal', (xx, .115, .135), (.008, .017, .046), m.nickel, .003, parent=deck)
        cyl('Pivot', (xx, .115, .141), .006, .01, m.ink, .002, SIDE, deck)
    rod('Counterweight', (.165, .146, .141), (.17, .172, .141), .0178, m.alloy, deck, .002, n=48)
    rod('Dial', (.165, .136, .141), (.166, .147, .141), .0182, m.rubber, deck, .001, n=48)
    cord('Tonearm', [(.17, .156, .141), (.163, .115, .141), (.144, .025, .135),
                     (.141, -.027, .133), (.113, -.069, .129), (.067, -.094, .124)],
         .005, m.chrome, deck, quality=5)
    stylus = group('Stylus', (.059, -.098, .122), (0, 0, .462), deck)
    box('Shell', ZERO, (.039, .0145, .008), m.dark, .0018, parent=stylus)
    box('Cartridge', (-.007, 0, -.007), (.014, .012, .009), m.coral, .001, parent=stylus)
    cyl('Needle', (-.009, 0, -.0149), .0004, .0064, m.chrome, parent=stylus)
    cord('Finger lift', [(.004, -.005, 0), (.004, -.013, 0), (.005, -.019, .009)], .0015, m.alloy, stylus)


def receiver():
    unit = group('Radio amp', (-1.017, -.277, .696))
    box('Feet', (0, 0, .006), (.417, .206, .012), m.rubber, .0015, parent=unit)
    box('Case', (0, 0, .061), (.472, .304, .1), m.charcoal, .0045, parent=unit)
    box('Faceplate', (0, -.152, .06), (.472, .008, .099), m.alloy, .0016, parent=unit)
    rounded('Dial', (-.037, -.157, .072), (.26, .003, .036), .0045, m.black, parent=unit)
    for j in range(63):
        h = .006 if j%4 else .013
        box('Tuning scale', (-.151+j*.0037, -.15895, .084-h*.5),
            (.0006, .00026, h), m.jade, parent=unit)
    box('Needle', (-.069, -.159, .072), (.0017, .0004, .03), m.red_led, parent=unit)
    label('88     90     92     94      96      98      100     102    104    106    108',
          (-.036, -.1591, .064), .007, m.led, parent=unit)
    for x, z, r in ((-.198, .062, .019), (.146, .072, .028), (.202, .072, .017)):
        cyl('Base', (x, -.16, z), r+.0019, .01, m.dark, .001, FRONT, unit)
        cyl('Knob', (x, -.172, z), r, .023, m.nickel, .002, FRONT, unit, n=76)
        ring('Knob', (x, -.183, z), r*.83, .00085, m.chrome, FRONT, unit)
    for i in range(7):
        box('Toggle', (-.132+i*.028, -.161, .033), (.021, .012, .008), m.dark, .0016, parent=unit)
    for j in range(3):
        y = -.302-j*.008
        z = .482+j*.034
        box('Book', (-1.12, y, z), (.284, .247, .03), (m.ivory, m.sea, m.walnut)[j], .0013,
            (0, 0, -.043+j*.037))
        label(('STUDIO 07', 'ACOUSTICS', 'SONGS')[j], (-1.113, y-.127, z), .015, m.ink if not j else m.paper)

def build():
    cabinet()
    vinyl()
    turntable()
    receiver()
