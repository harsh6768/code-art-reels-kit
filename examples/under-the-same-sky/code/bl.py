import bpy, numpy as np, pickle, math, sys
from mathutils import Matrix, Vector
T = '/home/user/ara3d-data/package/assets/textures/'
def reset(w, h, samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; r = s.render; r.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = samples; c.use_denoising = True
    c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.max_bounces = 6; c.transparent_max_bounces = 24
    r.resolution_x = w; r.resolution_y = h; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
    s.view_settings.view_transform = 'Standard'; r.threads_mode = 'AUTO'
    s.world = bpy.data.worlds.new('w'); return s
def world(col, k=1):
    w = bpy.context.scene.world; w.use_nodes = True; nt = w.node_tree; b = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
    o = nt.nodes.get('World Output') or nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(b.outputs[0], o.inputs[0]); b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = k
def conv(v): v = np.asarray(v, float); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
def mesh(name, g, mat, M=None, sub=1, smooth=True):
    v = conv(g['v']); me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], g['f']); 
    if g.get('uv') is not None:
        u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', np.asarray(g['uv'], np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    if M is not None: o.matrix_world = M
    if sub: k = o.modifiers.new('s', 'SUBSURF'); k.levels = k.render_levels = sub
    return o
def mat(name, col=(.8, .8, .8), rough=.6, tex=None, alpha=False, sss=0, tint=None, sat=1, val=1, sheen=0, bump=0, bscale=200, aniso=0, spec=.5, agamma=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; i = b.inputs
    i['Base Color'].default_value = (*col, 1); i['Roughness'].default_value = rough; i['Specular IOR Level'].default_value = spec
    if tex:
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(T + tex if '/' not in tex else tex, check_existing=True); out = t.outputs[0]
        if sat != 1 or val != 1: h = n.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val; l.new(out, h.inputs['Color']); out = h.outputs[0]
        if tint: x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; l.new(out, x.inputs[6]); x.inputs[7].default_value = (*tint, 1); out = x.outputs[2]
        l.new(out, i['Base Color'])
        if alpha:
            g = n.new('ShaderNodeMath'); g.operation = 'POWER'; g.inputs[1].default_value = agamma; l.new(t.outputs[1], g.inputs[0]); l.new(g.outputs[0], i['Alpha'])
    if sss: i['Subsurface Weight'].default_value = sss; i['Subsurface Radius'].default_value = (1, .35, .2); i['Subsurface Scale'].default_value = .06
    if sheen: i['Sheen Weight'].default_value = sheen; i['Sheen Roughness'].default_value = .4
    if bump:
        z = n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = bscale; z.inputs['Detail'].default_value = 4; c = n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'], z.inputs['Vector'])
        u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .02; l.new(z.outputs[0], u.inputs['Height']); l.new(u.outputs[0], i['Normal'])
    return m
def area(loc, at, col, power, size):
    d = bpy.data.lights.new('a', 'AREA'); d.color = col; d.energy = power; d.size = size; o = bpy.data.objects.new('a', d); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
def cam(loc, at, ortho=None, lens=85, roll=0):
    d = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', d); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); d.lens = lens; d.clip_end = 1000
    if ortho: d.type = 'ORTHO'; d.ortho_scale = ortho
    bpy.context.scene.camera = o; return o
def render(p): bpy.context.scene.render.filepath = p; bpy.ops.render.render(write_still=True)
def person(P, who, M, hair=True):
    him = who == 'him'
    skin = mat(who + 'skin', tex='skin_young_caucasian_%s.jpg' % ('male' if him else 'female2'), rough=.45, sss=.25, tint=(.86, .74, .66) if him else (.98, .88, .8), bump=.08, bscale=60)
    o = [mesh(who + 'body', P['body'], skin, M, 2)]
    o.append(mesh(who + 'eyes', P['eyes'], mat(who + 'eye', tex='eyes_brown.png', rough=.1), M, 1))
    hc = (.035, .02, .013) if him else (.10, .045, .024)
    o.append(mesh(who + 'brow', P['brow'], mat(who + 'brow', tex='eyebrows_eyebrow%s.png' % ('001' if him else '006'), alpha=True, tint=(.5, .4, .35), agamma=.8), M, 1))
    o.append(mesh(who + 'lash', P['lash'], mat(who + 'lash', tex='eyelashes_eyelashes02.png', alpha=True, tint=(.1, .1, .1), agamma=.6), M, 1))
    if hair: o.append(mesh(who + 'hair', P['hair'], mat(who + 'hair', tex='hair_%s_dye.png' % ('short02' if him else 'long01'), alpha=True, tint=hc, rough=.4), M, 1))
    return o
