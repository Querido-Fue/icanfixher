"""방송실의 절차식 광학 재질. 색은 sRGB, 결의 길이와 요철은 m 단위입니다."""
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / 'evaluation' / 'artifacts' / 'aero-lab' / 'studio'
PRINTS = LAB / 'prints'
LIVE = ROOT / 'project' / 'asset' / 'image' / 'aero_live'


def linear(s):
    if not isinstance(s, str):
        return s
    def channel(v):
        return v / 12.92 if v <= .04045 else ((v+.055) / 1.055) ** 2.4
    return tuple(channel(int(s[i:i+2], 16)/255) for i in (0, 2, 4)) + (1.,)


class Surface:
    """스타일별로 하나의 Principled 표면을 만들고 질감과 기복을 더합니다."""
    def __init__(self, name, color, rough=.46, metal=0., coat=0., emission=0., transmission=0., ior=1.49):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        self.mat = mat
        self.tree = mat.node_tree
        self.nodes = self.tree.nodes
        self.bs = self.nodes.get('Principled BSDF')
        self.coords = self.node('TexCoord')
        params = {'Base Color': linear(color), 'Roughness': rough, 'Metallic': metal, 'Coat Weight': coat,
                  'Coat Roughness': rough*.7, 'Transmission Weight': transmission, 'IOR': ior}
        if emission:
            params.update({'Emission Color': linear(color), 'Emission Strength': emission})
        for key, val in params.items():
            self.bs.inputs[key].default_value = val

    def node(self, kind):
        return self.nodes.new('ShaderNode' + kind)

    def link(self, src, target, slot):
        self.tree.links.new(src, target.inputs[slot])

    def scale(self, vec, axis):
        op = self.node('VectorMath')
        op.operation = 'MULTIPLY'
        self.link(vec, op, 0)
        op.inputs[1].default_value = axis
        return op.outputs[0]

    def noise(self, scale, detail=3, rough=.55, distortion=0, axis=None, source=None):
        field = self.node('TexNoise')
        vec = source if source is not None else self.coords.outputs['Object']
        if axis:
            vec = self.scale(vec, axis)
        self.link(vec, field, 'Vector')
        for key, value in [('Scale', scale), ('Detail', detail), ('Roughness', rough), ('Distortion', distortion)]:
            field.inputs[key].default_value = value
        return field.outputs['Fac']

    def gradient(self, source, stops):
        node = self.node('ValToRGB')
        points = node.color_ramp.elements
        points[0].position, points[0].color = stops[0][0], linear(stops[0][1])
        points[1].position, points[1].color = stops[-1][0], linear(stops[-1][1])
        for t, color in stops[1:-1]:
            points.new(t).color = linear(color)
        self.link(source, node, 0)
        return node.outputs[0]

    def texture(self, path):
        node = self.node('TexImage')
        node.image = bpy.data.images.load(str(path), check_existing=True)
        node.interpolation = 'Cubic'
        node.extension = 'EXTEND'
        self.link(self.coords.outputs['UV'], node, 'Vector')
        return node.outputs['Color']

    def mix(self, first, second, amount, mode='MIX'):
        op = self.node('MixRGB')
        op.blend_type = mode
        op.inputs[0].default_value = amount
        self.link(first, op, 1)
        self.link(second, op, 2)
        return op.outputs['Color']

    def range(self, source, low, high):
        op = self.node('MapRange')
        op.inputs['To Min'].default_value = low
        op.inputs['To Max'].default_value = high
        self.link(source, op, 'Value')
        return op.outputs[0]

    def bump(self, source, depth, amount=.32):
        node = self.node('Bump')
        node.inputs['Strength'].default_value = amount
        node.inputs['Distance'].default_value = depth
        self.link(source, node, 'Height')
        self.link(node.outputs[0], self.bs, 'Normal')
        return self

    def wear(self, low, high, scale=33, axis=None):
        noise = self.noise(scale, detail=4, rough=.68, axis=axis)
        self.link(self.range(noise, low, high), self.bs, 'Roughness')
        return self

    def color(self, source):
        self.link(source, self.bs, 'Base Color')
        return self


def paint(*args, **kwargs):
    return Surface(*args, **kwargs).mat


def printed(name, path, brightness=0., rough=.57, paper=False):
    surface = Surface(name, 'ffffff', rough, coat=.04 if paper else .18)
    pic = surface.texture(path)
    if brightness:
        surface.bs.inputs['Base Color'].default_value = linear('121717')
        surface.link(pic, surface.bs, 'Emission Color')
        surface.bs.inputs['Emission Strength'].default_value = brightness
    else:
        surface.color(pic)
    if paper:
        surface.bump(surface.noise(750, 3), .00014, .32)
    return surface.mat


def polymer(name, color, roughness=.28, coat=.18, micro=.00005):
    s = Surface(name, color, roughness, coat=coat)
    s.bump(s.noise(1550, 2), micro, .26)
    return s.wear(roughness * .72, roughness * 1.24, 62).mat


def steel(name, color, roughness=.26, axis=(.23, 10., 9.)):
    s = Surface(name, color, roughness, 1., .09)
    grain = s.noise(180, 2, axis=axis)
    satin = s.mix(grain, s.noise(34, 4), .29)
    s.link(s.range(satin, roughness*.42, roughness*1.51), s.bs, 'Roughness')
    s.bump(grain, .000028, .37)
    s.bs.inputs['Anisotropic'].default_value = .21
    return s.mat


def wood(name, palette, axis=(1, 19, 14)):
    s = Surface(name, palette[1], .29, coat=.19)
    # 큰 무늬 위에 부드럽게 휜 나뭇결과 미세한 도관을 같은 좌표로 포갭니다.
    vein = s.noise(3.3, 4, .48, 1.44, axis)
    thread = s.noise(19, 4, .48, .4, axis)
    pores = s.noise(82., 2., .51, .22, (1., 6., 9.) if axis[0] == 1 else (7., 8., 1.))
    broad = s.noise(2.4, 3, .51, .21, (1, 2.2, 3.2))
    bands = s.mix(s.mix(vein, thread, .39), broad, .22)
    s.color(s.gradient(s.mix(bands, pores, .18), [
        (.23, palette[0]), (.43, palette[1]), (.58, palette[2]), (.72, palette[3])]))
    s.bump(s.mix(thread, pores, .54), .00032, .28)
    s.link(s.range(s.mix(thread, broad, .42), .16, .54), s.bs, 'Roughness')
    return s.mat


def plaster(name, color, rough=.72):
    s = Surface(name, color, rough)
    grain = s.noise(490, 4, .65)
    s.bump(s.mix(grain, s.noise(92., 3), .34), .00056, .45)
    return s.mat


def fabric(name, color, scale=970):
    s = Surface(name, color, .78)
    s.bs.inputs['Sheen Weight'].default_value = .24
    warp = s.noise(scale, 2, axis=(.33, 2.7, 1.))
    weft = s.noise(scale, 1, axis=(3.4, .51, .41))
    s.bump(s.mix(warp, weft, .49), .00023, .48)
    return s.mat


def palette():
    global ivory, white, charcoal, rubber, dark, pearl, alloy, chrome, black, sea, jade, lime, blue, ink, glass
    global oak, walnut, veneer, walls, nickel, print_white, paper, grille, led, red_led, gold, coral, green
    ivory = polymer('Warm porcelain', 'efece2', .32)
    white = polymer('Soft white plastic', 'e9edec', .235, .26)
    charcoal = polymer('Graphite ABS', '262c34', .41, .04)
    rubber = polymer('Rubber', '181a1e', .6, .025, .00012)
    dark = polymer('Anodised black', '242d32', .24, .15)
    pearl = polymer('Milk polycarbonate', 'f9fcff', .18, .44)
    alloy = steel('Brushed aluminium', 'd4d8db', .29)
    chrome = steel('Chrome', 'e4e7e9', .108, (1, 1, 1))
    nickel = steel('Satin nickel', 'bfc0bc', .25, (7., 8., .1))
    black = paint('Lacquer', '0d1013', .134, .27, .38)
    gold = steel('Champagne', 'e0bf83', .23)
    sea = polymer('Pool blue enamel', '39bcc5', .21, .3)
    jade = polymer('Spearmint plastic', 'b8eddb', .19, .31)
    lime = polymer('Kiwi green', 'c7e654', .25, .39)
    blue = polymer('Ocean blue', '138ebe', .2, .42)
    coral = polymer('Sunset', 'ff784c', .27)
    green = polymer('Fern', '77a642', .34)
    ink = paint('Graphite ink', '293339', .62)
    print_white = paint('Silkscreen', 'eeeeed', .55)
    glass = paint('Clear glass', 'faffff', .013, transmission=1., ior=1.472)
    oak = wood('Flame maple', ['92603d', 'c58e5c', 'e0b67a', 'f8dcac'])
    walnut = wood('Walnut oiled', ['391d13', '6d3b23', '966243', 'bf8961'])
    veneer = wood('Side grain maple', ['916342', 'c59265', 'e4be8b', 'f3dfb5'], (14, 17, 1))
    walls = plaster('Whitewash', 'f8f5e9')
    paper = plaster('Cotton paper', 'f7f5ef')
    grille = fabric('Acoustic fabric', '22252d', 1090)
    led = paint('Aquamarine LED', '33e9ff', .2, emission=3.2)
    red_led = paint('Amber power indicator', 'ff4d14', .24, emission=4.7)
