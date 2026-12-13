"""5채널 방송용 오디오 콘솔과 헤드폰. 레벨등과 도장 범례를 포함합니다."""
from math import pi, cos, sin
from geometry import box, cyl, cord, label, ring, lathe, group, ZERO, FRONT, SIDE
import materials as m


def knob(origin, parent, color, level, radius=.0073):
    root = group('Gain', origin, (0, 0, level), parent)
    r = radius
    cyl('Seat', (0, 0, .002), r+.00054, .003, m.rubber, .00057, parent=root, n=28)
    cyl('Collar', (0, 0, .004), r+.00034, .0027, color, .00038, parent=root, n=28)
    lathe('Knurled knob', (0, 0, .004), [(r, 0), (r*.924, .007), (r*.85, .008),
          (r*.762, .0085)], m.dark, parent=root, n=34)
    cyl('Cap', (0, 0, .01275), r*.772, .001, color, .00032, parent=root, n=26)
    box('Index line', (0, .477*r, .01328), (.001, r*.684, .00023), m.print_white, parent=root)


def mixer():
    console = group('Aqua Mix', (-.474, -.537, .744), (0, 0, .144))
    face = group('Deck', (0, 0, .048), (.106, 0, 0), console)
    box('Tabletop console', (0, 0, -.019), (.257, .202, .037), m.ink, .0061, parent=face)
    for k in (-1, 1):
        cyl('Back foot', (k*.106, .081, .0097), .012, .0194, m.rubber, .0016, parent=console)
    box('Console face', (0, 0, 0), (.256, .201, .003), m.charcoal, .0014, parent=face)
    for side in (-1, 1):
        box('Edge', (.132*side, 0, -.017), (.009, .204, .043), m.walnut, .002, parent=face)
        for y in (-.083, .083):
            cyl('Screw', (.132*side, y, .005), .0026, .00084, m.nickel, .0003, parent=face, n=12)
    for j in range(5):
        x = -.107+.036*j
        box('Channel', (x+.0172, -.003, .0017), (.00053, .178, .00012), m.alloy, parent=face)
        label('0'+str(j+1), (x, .084, .00178), .007, m.print_white, ZERO, face)
        for k, mat in enumerate([m.sea, m.alloy, m.coral]):
            y = .061-k*.026
            knob((x, y, .00156), face, mat, sin(j*2.4+k*1.3))
            for i in range(7):
                a = -.48+i*.675
                box('Gain mark', (x+.0101*cos(a), y+.0101*sin(a), .00167),
                    (.00184, .00057, .00016), m.print_white, 0, (0, 0, a), face)
        box('Slot', (x, -.036, .00164), (.0034, .058, .00065), m.rubber, .00028, parent=face)
        for tick in range(13):
            yy = -.063+tick*.0045
            box('DB mark', (x-.008, yy, .00177), (.007 if tick%3 == 0 else .0032, .00066, .00031),
                m.alloy, parent=face)
        y = (-.047, -.019, -.031, -.041, -.027)[j]
        box('Fader', (x, y, .0057), (.019, .012, .0077), m.ivory if j != 4 else m.coral, .0018, parent=face)
        box('Indicator', (x, y, .00963), (.0172, .0014, .00029), m.ink, parent=face)
        for i in range(2):
            x0, y0 = x-.0066+i*.0132, -.079
            box('Switch', (x0, y0, .0037), (.01067, .0113, .005), m.dark, .0017, parent=face)
            color = [m.led, m.red_led][i] if j == 2*i else m.ink
            box('Button', (x0, y0, .0061), (.0087, .0097, .002), color, .00066, parent=face)
    x = .085
    label('A Q U A   /   M I X', (x, .081, .00176), .00684, m.print_white, ZERO, face)
    box('Peak meter', (x, .037, .002), (.049, .064, .002), m.black, .0008, parent=face)
    for channel in range(2):
        for j in range(16):
            part = m.led if j < 9 else m.red_led
            if j >= 13-channel*3:
                part = m.ink
            box('VU', (x-.006+channel*.012, .011+j*.0034, .00325), (.0092, .0018, .00036), part, parent=face)
    knob((x, -.022, .0017), face, m.alloy, .57, .0166)
    for j in range(6):
        x0, y0 = .065+j%3*.0196, -.063-.019*(j//3)
        box('Pad', (x0, y0, .004), (.0167, .0167, .0052), [m.sea, m.lime, m.ivory, m.ivory, m.coral, m.ivory][j],
            .0021, parent=face)
    cyl('Phones jack', (.086, -.101, -.017), .0077, .005, m.chrome, .001, FRONT, face)
    cyl('Phones plug', (.086, -.113, -.017), .0045, .019, m.charcoal, .001, FRONT, face)
    for i in range(2):
        x0 = -.115+.023*i
        cyl('Jack', (x0, .107, -.014), .006, .024, m.alloy, .0024, FRONT, face)
        cyl('Plug', (x0, .121, -.014), .0054, .016, m.dark, .0014, FRONT, face)
        cord('Patch lead', [(x0, .129, -.014), (x0-.003, .153, -.028), (x0+i*.035-.023, .217, -.06),
              (-.08+i*.026, .294, -.067), (.08+i*.025, .349, -.079), (.13+i*.045, .439, -.235)],
             .00237, m.charcoal, face)


def headphones():
    set_ = group('Monitor headphones', (-.48, -.766, .744), (0, 0, -.31))
    for over in (-1, 1):
        arc = []
        for i in range(75):
            theta = -.12 + (pi+.24)*i/74
            arc.append((.099*cos(theta), .108*sin(theta)-.026, .028+.019*over+.02*sin(theta)))
        cord('Steel slider', arc, .00217, m.chrome, set_, False, quality=2)
    for i in range(9):
        arc = []
        for j in range(49):
            theta = .64 + (pi-1.28)*j/48
            arc.append((.101*cos(theta), .107*sin(theta)-.026, .026+.0045*(i-4)+.02*sin(theta)))
        cord('Cushion roll', arc, .0063, m.rubber if i != 8 else m.dark, set_, False, quality=2)
    for side in (-1, 1):
        cup = group('Can', (side*.069, -.034, .0506), (0, 0, -side*.124), set_)
        cyl('Ear pad', (-side*.014, 0, 0), .0437, .019, m.grille, .008, SIDE, cup)
        ring('Leather', (-side*.023, 0, 0), .0347, .012, m.rubber, SIDE, cup, n=72)
        cyl('Ear cup', (side*.006, 0, 0), .0467, .026, m.charcoal, .0092, SIDE, cup)
        cyl('Trim', (side*.017, 0, 0), .0417, .011, m.nickel, .002, SIDE, cup)
        cyl('Gloss shell', (side*.023, 0, 0), .0397, .011, m.dark, .0041, SIDE, cup)
        ring('Accent', (side*.028, 0, 0), .0346, .00174, m.sea, SIDE, cup)
        cyl('Enclosure', (side*.029, 0, 0), .031, .007, m.black, .003, SIDE, cup)
        label('A' + ('R' if side > 0 else 'L'), (side*.033, 0, 0), .016, m.alloy,
              (pi/2, 0, side*pi/2), cup)
        box('Support', (side*.025, .039, 0), (.009, .06, .013), m.dark, .0032, parent=cup)
        box('Sliding fork', (side*.029, .005, -.005), (.006, .018, .051), m.dark, .0022, parent=cup)
    # 3.5 mm 잭에서 헤드폰까지 꼬이지 않게 늘어진 선.
    cord('Phones cable', [(-.588, -.797, .791), (-.632, -.812, .772), (-.634, -.828, .749),
         (-.621, -.848, .7463), (-.55, -.872, .7463), (-.436, -.882, .7463),
         (-.324, -.862, .7463), (-.3, -.81, .7463), (-.318, -.751, .7463),
         (-.346, -.702, .7463), (-.365, -.683, .751), (-.372, -.668, .761),
         (-.372, -.643, .762)], .00166, m.charcoal)


def build():
    mixer()
    headphones()
