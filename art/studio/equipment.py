"""방송 데스크 장비와 케이블. 전원 표시등, 조작부, 하우징은 실제 입체 형상입니다."""
from math import sin, cos, pi
from geometry import box, rounded, cyl, ring, ball, lathe, panel, label, cord, group, ZERO, FRONT
import materials as m
import rig


def monitor():
    body = group('Mirage display', rig.MONITOR, rig.MONITOR_ANGLES)
    w, h = rig.SCREEN_W, rig.SCREEN_H
    # 두 줄의 가는 도장선과 플라스틱 펄, 인쇄 베젤, 유리를 서로 다른 깊이에 배치합니다.
    rounded('Back shell', (0, .036, -.008), (w+.047, .051, h+.061), .021, m.ivory,
            parent=body, edge=.009, n=15)
    rounded('Back fairing', (0, .062, 0), (w-.063, .052, h-.026), .044, m.ivory,
            parent=body, edge=.024)
    rounded('Silver seam', (0, .0127, -.008), (w+.0474, .004, h+.0603), .022,
            m.chrome, parent=body, edge=.0014)
    rounded('Anodized frame', (0, .008, -.008), (w+.047, .012, h+.06), .021, m.alloy,
            parent=body, edge=.0037, n=18)
    rounded('LCD gasket', (0, .00257, 0), (w+.009, .0039, h+.009), .0044, m.rubber,
            parent=body, edge=.0018)
    display = m.printed('Summer Bay', m.LIVE/'wallpaper'/'summer_bay.png', 1.29, .165)
    panel('Panel', ZERO, (w, h), display, parent=body)
    label('a q u a', (0, .0011, -h/2-.0195), .0148, m.ink, parent=body, spacing=1.21, depth=.0002)
    label('SEAGLASS  30', (-.332, .0013, h/2+.0126), .0058, m.ink, parent=body, spacing=1.31, align='LEFT')
    for i, text in enumerate(('ECO', 'MENU', '−', '+', 'INPUT')):
        x = .157 + .024*i
        label(text, (x, .0013, -.2034), .0044, m.ink, parent=body)
        rounded('Function switch', (x, .0009, -.211), (.0166, .0034, .0037),
                .0018, m.nickel, parent=body, edge=.00085, n=4)
    cyl('Power', (.306, .0006, -.205), .0108, .004, m.chrome, .001, FRONT, body)
    cyl('Switch', (.306, -.0014, -.205), .00845, .002, m.black, .0008, FRONT, body)
    ring('Active light', (.306, -.0026, -.205), .0042, .00062, m.led, FRONT, body)
    ball('Standby', (.282, .0001, -.208), .00214, m.led, parent=body)
    for j in range(42):
        x = (j-20.5)*.012
        box('Air vent', (x, .037, h*.5+.0222), (.0046, .024, .00081), m.ink, .00035, parent=body)
    # 배선이 지나가는 스탠드와 이중 받침판
    mount = group('Foot', (0, -.308, .744), (0, 0, rig.YAW))
    for z, r, thickness, material in ((.0028, .141, .0056, m.rubber), (.007, .15, .008, m.chrome),
                                      (.0145, .148, .012, m.alloy), (.021, .139, .009, m.white)):
        disk = cyl('Weighted base', (0, .001, z), r, thickness, material, .0022, parent=mount, n=144)
        disk.scale.y = .63
    for z, height, width, depth, material in ((.031, .021, .097, .051, m.chrome), (.168, .264, .084, .041, m.alloy),
                                          (.306, .036, .087, .048, m.ivory)):
        box('Column', (0, .046, z), (width, depth, height), material, .008, parent=mount)
    cord('Power cable', [(-.07, .081, .26), (-.05, .095, .064), (-.087, .105, .01),
                            (-.213, .14, .006), (-.268, .254, .002), (-.281, .271, -.26)], .004, m.ivory, mount)
    cord('HDMI', [(.095, .064, .253), (.113, .069, .078), (.127, .109, .01),
                  (.217, .18, .007), (.173, .288, -.062), (.144, .284, -.44)], .0031, m.charcoal, mount)
    webcam(body, h/2+.022)


def webcam(body, z):
    head = group('USB camera', (0, .018, z+.022), parent=body)
    rounded('Webcam bracket', (0, 0, -.025), (.062, .041, .013), .005, m.charcoal, parent=head)
    box('Clip', (0, -.0194, -.029), (.062, .004, .015), m.rubber, .0013, parent=head)
    rounded('Webcam', (0, 0, 0), (.103, .037, .035), .0172, m.ivory, parent=head, edge=.006)
    rounded('Shroud', (0, -.0162, 0), (.098, .008, .031), .0152, m.black, parent=head, edge=.0029)
    for j, (radius, mat) in enumerate([(.014, m.charcoal), (.012, m.alloy), (.0108, m.black),
                                         (.0074, m.dark), (.0062, m.chrome), (.0057, m.ink)]):
        cyl('Optics', (0, -.02-j*.001, 0), radius, .002, mat, .0003, FRONT, head)
    lens = m.paint('Lens coating', '101b27', .08, .56, .58)
    ball('Lens', (0, -.026, .0), (.0055, .0018, .0055), lens, parent=head)
    ball('Camera light', (-.024, -.0206, 0), .00112, m.led, parent=head)
    for i in range(9):
        ball('Grille', (.023+i*.00155, -.02022, 0), .00037, m.rubber, parent=head, n=10)
    cord('USB cord', [(.021, .013, 0), (.037, .055, -.029), (.047, .052, -.08),
                      (.062, .111, -.244)], .00195, m.charcoal, head)


def speaker(side):
    unit = group('Powered monitor', (side*.452, -.283+side*.033, .744), (0, 0, -side*.157+.085))
    box('Rubber foot', (0, 0, .004), (.125, .143, .008), m.rubber, .003, parent=unit)
    rounded('Acoustic enclosure', (0, 0, .136), (.157, .174, .26), .027, m.white, parent=unit, edge=.015)
    rounded('Baffle', (0, -.083, .136), (.148, .013, .25), .024, m.ivory, parent=unit, edge=.005)
    for z, r in ((.111, .062), (.211, .0307)):
        cyl('Driver seat', (0, -.091, z), r, .007, m.charcoal, .002, FRONT, unit, n=80)
        ring('Silver bezel', (0, -.0946, z), r-.0026, .0021, m.chrome, FRONT, unit, n=104)
        ring('Surround', (0, -.095, z), r*.786, r*.108, m.rubber, FRONT, unit, n=88)
        material = m.alloy if z < .18 else m.grille
        lathe('Cone', (0, -.095, z), [(r*.751, .0023), (r*.681, .0034), (r*.316, .0001), (r*.196, .0005)],
              material, FRONT, unit, n=92, caps=False)
        ball('Dust cap', (0, -.095, z), (r*.332, r*.131, r*.332), m.black, parent=unit, n=52)
        for j in range(4):
            angle = pi*.25 + j*pi*.5
            cyl('Machine screw', (cos(angle)*r*.81, -.091, z+sin(angle)*r*.81),
                .00135, .004, m.dark, .0005, FRONT, unit, n=12)
    if side == 1:
        cyl('Volume', (.021, -.096, .029), .013, .018, m.nickel, .0012, FRONT, unit)
        box('Index', (.021, -.105, .037), (.0012, .0006, .007), m.ink, parent=unit)
        ball('Amplifier', (-.009, -.09, .03), .00186, m.led, parent=unit)
    else:
        label('S O U N D   /   0 2', (0, -.0904, .029), .0052, m.ink, parent=unit)
    cord('Speaker wire', [(0, .08, .074), (.018, .144, .002), (-.079, .193, .003),
                         (-.12, .236, -.14), (-.32, .191, -.304)], .0025, m.charcoal, unit)


def build():
    monitor()
    speaker(-1)
    speaker(1)
