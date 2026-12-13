"""수평 블라인드 너머의 햇살과 북쪽 창의 간접광을 분리합니다."""
from math import radians
import bpy
from mathutils import Vector
from geometry import place
import materials as m


def light(name, pos, target, power, tint, size, sun=False):
    lamp = bpy.data.lights.new(name, 'SUN' if sun else 'AREA')
    lamp.color = m.linear(tint)[:3]
    lamp.energy = power
    if sun:
        lamp.angle = radians(size)
    else:
        lamp.shape = 'RECTANGLE'
        lamp.size, lamp.size_y = size
    ray = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y')
    return place(name, lamp, pos, ray.to_euler())


def build():
    scene = bpy.context.scene
    sky = scene.world = bpy.data.worlds.new('Late afternoon')
    sky.use_nodes = True
    world = sky.node_tree
    env = world.nodes.get('Background')
    coordinates = world.nodes.new('ShaderNodeTexCoord')
    split = world.nodes.new('ShaderNodeSeparateXYZ')
    gradient = world.nodes.new('ShaderNodeValToRGB')
    gradient.color_ramp.elements[0].color = m.linear('d3efff')
    gradient.color_ramp.elements[1].color = m.linear('5680da')
    gradient.color_ramp.elements.new(.31).color = m.linear('74c5fa')
    world.links.new(coordinates.outputs['Generated'], split.inputs[0])
    world.links.new(split.outputs[2], gradient.inputs[0])
    world.links.new(gradient.outputs[0], env.inputs['Color'])
    env.inputs['Strength'].default_value = 1.21
    # 옆 창의 천광과 태양광 모두 블라인드 날을 지나 실내에 들어옵니다.
    light('Sun', (3.4, -2.15, 2.94), (-.34, -.18, .984), 17.6, 'ffe7b5', .76, True)
    light('Sky through south window', (1.753, -1.38, 1.925), (-1., -.6, .7),
          27., 'a3d4ff', (2.415, 1.465))
    light('Water reflection', (1.0, .68, 1.57), (-.3, -1.31, 1.04), 14., 'eaf6ff', (1.45, 1.82))
    light('Left bounce', (-2.33, -2.45, 1.98), (.01, -.44, 1.), 4., 'ebf2ff', (1.84, 1.71))
    strip = light('Vinyl strip reflection', (-1.64, -1.64, 1.927), (-.934, -.178, 1.23),
                  11., 'd9f2ff', (.12, .71))
    strip.data.diffuse_factor = .074
    strip.data.specular_factor = 1.24
