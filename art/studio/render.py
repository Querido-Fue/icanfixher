"""Blender 4.4+를 백그라운드로 실행해 방송실을 직접 캡처합니다."""
from pathlib import Path
import argparse
import json
import sys
import time
import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import materials as m
import rig

parser = argparse.ArgumentParser()
parser.add_argument('shot', choices=['overview', 'broadcast', 'desk', 'shelf', 'door', 'stills', 'clips', 'all'])
parser.add_argument('--width', type=int, default=1152)
parser.add_argument('--samples', type=int, default=12)
parser.add_argument('--frame', type=int)
parser.add_argument('--from-frame', type=int, default=0)
parser.add_argument('--to-frame', type=int, default=999)
parser.add_argument('--animate', action='store_true')
parser.add_argument('--cpu', action='store_true')
parser.add_argument('--tag', default='proof')
parser.add_argument('--exposure', type=float, default=0.)
parser.add_argument('--skip-complete', action='store_true')
parser.add_argument('--project-only', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
if not args.tag.replace('-', '').replace('_', '').isalnum():
    raise ValueError('Invalid folder name')
folder = m.LAB / args.tag
folder.mkdir(exist_ok=True, parents=True)


def configure():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    if not args.cpu:
        for device in ('OPTIX', 'HIP', 'METAL', 'ONEAPI'):
            try:
                prefs.compute_device_type = device
                prefs.refresh_devices()
            except (TypeError, RuntimeError):
                continue
            if any(d.type == device for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == device
                sc.cycles.device = 'GPU'
                print('Cycles', device, flush=True)
                break
    sc.render.resolution_x = args.width
    sc.render.resolution_y = round(args.width * 9/16)
    sc.render.resolution_percentage = 100
    sc.render.use_persistent_data = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.color_depth = '8'
    sc.render.image_settings.compression = 21
    sc.render.film_transparent = False
    sc.render.use_compositing = True
    sc.render.dither_intensity = .93
    sc.render.filter_size = 1.35
    sc.cycles.samples = args.samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .007 if args.samples >= 100 else .026
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.denoising_use_gpu = sc.cycles.device == 'GPU'
    sc.cycles.max_bounces = 11
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 5
    sc.cycles.transmission_bounces = 9
    sc.cycles.transparent_max_bounces = 14
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 8.5
    sc.cycles.blur_glossy = .38
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - High Contrast'
    sc.view_settings.exposure = args.exposure - .37
    sc.use_nodes = True
    tree = sc.node_tree
    if sc.cycles.device == 'GPU':
        sc.render.compositor_device = 'GPU'
    glow = tree.nodes.new('CompositorNodeGlare')
    glow.glare_type = 'FOG_GLOW'
    glow.quality = 'HIGH'
    glow.inputs['Threshold'].default_value = .92
    glow.inputs['Smoothness'].default_value = .35
    glow.inputs['Size'].default_value = .59
    glow.inputs['Strength'].default_value = .173
    tree.links.new(tree.nodes['Render Layers'].outputs['Image'], glow.inputs[0])
    tree.links.new(glow.outputs['Image'], tree.nodes['Composite'].inputs[0])
    return sc


def sources():
    import interior
    import equipment
    import peripherals
    import microphone
    import mixer
    import foliage
    import bay
    import glasswork
    import broadcast
    import vinyl
    import decor
    import light
    interior.build()
    vinyl.build()
    equipment.build()
    peripherals.build()
    microphone.build()
    mixer.build()
    foliage.build()
    bay.build()
    glasswork.build()
    broadcast.build()
    decor.build()
    light.build()


def capture(sc, camera, shot, i, clip):
    if clip:
        sc.frame_set(i+1)
    else:
        rig.frame_camera(camera, shot, i)
    key = f'{shot}_{i:03d}' if clip else shot
    if args.project_only:
        return rig.anchors(camera)
    image_path = folder / f'{key}.png'
    if not (args.skip_complete and image_path.exists() and image_path.stat().st_size > 8192):
        start = time.monotonic()
        sc.render.filepath = str(image_path)
        bpy.ops.render.render(write_still=True)
        print(f'DONE {key} ({time.monotonic()-start:.2f}s)', flush=True)
    return rig.anchors(camera)


def main():
    sc = configure()
    if not args.project_only:
        m.palette()
        sources()
    camera = rig.setup()
    print('OBJECTS', len(sc.objects), flush=True)
    if args.shot in ('stills', 'all'):
        shots = ['overview', 'broadcast', *rig.SHOTS]
    elif args.shot == 'clips':
        shots = list(rig.SHOTS)
    else:
        shots = [args.shot]
    for shot in shots:
        clip = (args.animate or args.shot in ('clips', 'all')) and shot in rig.SHOTS
        rig.animate(sc, camera, shot, clip)
        count = rig.SHOTS.get(shot, 0)
        frames = list(range(max(0, args.from_frame), min(count, args.to_frame) + 1)) if clip else [count]
        if args.frame is not None:
            frames = [args.frame]
        info = {}
        for i in frames:
            info[i] = capture(sc, camera, shot, i, clip)
        name = shot + ('_frames' if clip else '')
        (folder / (name+'.json')).write_text(json.dumps(
            {'fps': rig.FPS, 'last': count, 'positions': info}, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main()
