"""방송실의 실제 카메라 위치와 화면·버튼의 투영 좌표를 함께 계산합니다."""
import bpy
from mathutils import Euler, Vector
from bpy_extras.object_utils import world_to_camera_view

MONITOR = Vector((0, -.337, 1.103))
YAW, TILT = .155, -.041
MONITOR_ANGLES = (TILT, 0, YAW)
SCREEN_W = .661
SCREEN_H = SCREEN_W * 9 / 16
VINYL = (-.935, -.118, 1.225)
DOOR = (-1.858, -.066, 1.184)
FPS = 60
SHOTS = {'desk': 72, 'shelf': 84, 'door': 90}


def to_world(x, y, z):
    return MONITOR + Euler(MONITOR_ANGLES, 'XYZ').to_matrix() @ Vector((x, y, z))


def setup():
    scene = bpy.context.scene
    lens = bpy.data.cameras.new('Studio lens')
    lens.sensor_fit = 'HORIZONTAL'
    lens.sensor_width = 36
    lens.clip_start = .014
    lens.clip_end = 1800.
    lens.dof.use_dof = True
    lens.dof.aperture_blades = 9
    scene.render.fps = FPS
    scene.camera = bpy.data.objects.new('Camera', lens)
    scene.collection.objects.link(scene.camera)
    return scene.camera


def cubic(a, v1, v2, b, t):
    s = 1. - t
    return s**3 * a + 3*s*s*t*v1 + 3*s*t*t*v2 + t**3 * b


def pose(shot='overview', frame=0):
    start = Vector((.42, -1.575, 1.301))
    aim = Vector((-.226, -.32, 1.02))
    eye, target, focal, focus, fstop = start, aim, 24., 1.348, 8.
    if shot == 'overview':
        return eye, target, focal, focus, fstop
    if shot == 'broadcast':
        return Vector((0, -.41, 1.272)), Vector((.24, -2.55, 1.255)), 26., .94, 2.57
    progress = frame / SHOTS[shot]
    t = progress * progress * (3 - 2 * progress)
    if shot == 'desk':
        # 물리적인 화면 경계까지 이동한 프레임에서 실제 WebGL 배경에 연결합니다.
        end = to_world(0., -.625, 0.)
        center = to_world(0., 0., 0.)
        eye = cubic(start, Vector((.21, -1.44, 1.325)), Vector((.112, -1.22, 1.153)), end, t)
        target = cubic(aim, Vector((-.095, -.34, 1.046)), center, center, t)
        zoom, distance, aperture = 34.3, .625, 3.5
    elif shot == 'shelf':
        end = Vector((-.795, -.891, 1.245))
        center = Vector((-.811, -.106, 1.2))
        eye = cubic(start, Vector((-.021, -1.623, 1.384)), Vector((-.803, -1.48, 1.325)), end, t)
        target = aim.lerp(center, 1-(1-t)**1.41)
        zoom, distance, aperture = 32., .792, 3.55
    elif shot == 'door':
        end = Vector((-1.59, -1.219, 1.369))
        center = Vector((-1.668, -.082, 1.265))
        eye = cubic(start, Vector((-.51, -1.772, 1.462)), Vector((-1.53, -1.655, 1.43)), end, t)
        target = aim.lerp(center, 1-(1-t)**1.51)
        zoom, distance, aperture = 27.4, 1.166, 4.
    else:
        raise ValueError(shot)
    return (eye, target, focal + (zoom-focal)*t, focus+(distance-focus)*t, fstop+(aperture-fstop)*t)


def frame_camera(camera, shot, i):
    eye, target, focal, distance, aperture = pose(shot, i)
    camera.location = eye
    camera.rotation_euler = (target - eye).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = focal
    camera.data.dof.focus_distance = distance
    camera.data.dof.aperture_fstop = aperture
    bpy.context.view_layer.update()


def project(camera, point):
    p = world_to_camera_view(bpy.context.scene, camera, Vector(point))
    return [round(p.x, 6), round(1 - p.y, 6)]


def animate(sc, camera, shot, enabled):
    """카메라 속도에 맞춰 실제 셔터 시간 안에서 광선을 분산합니다."""
    camera.animation_data_clear()
    camera.data.animation_data_clear()
    sc.render.use_motion_blur = enabled
    if not enabled:
        return
    sc.render.motion_blur_shutter = .34
    sc.render.motion_blur_position = 'CENTER'
    for i in range(SHOTS[shot]+1):
        frame_camera(camera, shot, i)
        for key in ('location', 'rotation_euler'):
            camera.keyframe_insert(data_path=key, frame=i+1)
        for key in ('lens', 'dof.focus_distance', 'dof.aperture_fstop'):
            camera.data.keyframe_insert(data_path=key, frame=i+1)


def anchors(camera):
    def corners(center, w, h, convert):
        return [project(camera, convert(center[0] + w*x, center[1], center[2] + h*z))
                for x, z in [(-.5, .5), (.5, .5), (.5, -.5), (-.5, -.5)]]
    return {
        'desk': corners((0, 0, 0), SCREEN_W, SCREEN_H, to_world),
        'shelf': corners(VINYL, .318, .318, lambda *p: p),
        'door': corners(DOOR, .77, 1.78, lambda *p: p),
        'handle': project(camera, (-1.574, -.133, .999)),
        'light': project(camera, to_world(.282, -.003, -.208)),
    }
