import sys, time; sys.path.insert(0, '/home/user/k3')
from bl import *
import rig, people as pp, cv2, os
from rig import eul, rot, nrm, IX, W as SW
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
A_ = [a for a in sys.argv[1:]]; SC = float(A_[0]) if A_ else .5; SMP = int(A_[1]) if len(A_) > 1 else 24; OUT = A_[2] if len(A_) > 2 else '/home/user/k3/s.png'; CLO = 'bare' not in A_; HAIR = 'nohair' not in A_
rng = np.random.default_rng(4); t0 = time.time()
def log(*a): print(f'{time.time() - t0:5.1f}', *a, flush=True)
PP = {}
for who, sex, mo in (('him', 'male', pp.HIM), ('her', 'female', pp.HER)):
    mo = dict(mo, **{'expression/units/caucasian/mouth-protusion': .08 if who == 'him' else .0})
    
    if who == 'him': mo.update({'expression/units/caucasian/eyebrows-%s-%s' % (d, k): w for d in ('left', 'right') for k, w in (('inner-up', .45), ('extern-up', .15))})
    PP[who] = pp.build(sex, mo, pp.MIX)
ARMS = {'him': {'R': dict(wrist=(.50, -4.30, 1.74), pole=(-.3, -1, .9), fingers=(1, .16, -.30), palm=(0, 0, -1), curl=17, thumb=4, spread=-3), 'L': dict(wrist=(.35, -3.7, -1.3), pole=(-.2, -1, -.6), fingers=(.55, .85, .2), palm=(0, 0, 1))},
        'her': {'L': dict(wrist=(-.62, -1.50, 1.12), pole=(.5, -1, .45), fingers=(-.42, 1, -.12), palm=(-.10, 0, -1), curl=7, thumb=0, spread=1), 'R': dict(wrist=(-1.35, -1.9, -1.5), pole=(.3, -1, -.6), fingers=(-1, .2, .3), palm=(0, 0, 1))}}
PZ = {'him': rig.Pose(PP['him'], 'him', (15, -13, 24), (9, -12, 0), (.09, .06, .05), ARMS['him']), 'her': rig.Pose(PP['her'], 'her', (-11, 9, 24), (3, 14, 0), (-.09, -.04, -.05), ARMS['her'])}
for w in PZ: print(w, {k: np.round(PZ[w].j(k), 2).tolist() for k in ('head', 'neck01', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperarm01.L', 'lowerarm01.L', 'wrist.L', 'root')})
s = reset(int(1080 * SC), int(1920 * SC), SMP)

# ---------- helpers
def raw(v, f): return dict(v=np.asarray(v), f=f)
def vnorm(v, f):
    me = bpy.data.meshes.new('t'); me.from_pydata(np.asarray(v).tolist(), [], f); n = np.zeros(len(v) * 3); me.vertices.foreach_get('normal', n) if hasattr(me.vertices[0], 'normal') else None; bpy.data.meshes.remove(me); return n.reshape(-1, 3)
def subdiv(v, f, lev, at):
    """Subdivide a mesh and carry vertex attributes along."""
    me = bpy.data.meshes.new('t'); me.from_pydata(np.asarray(v).tolist(), [], f); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    for k, a in at.items(): x = me.attributes.new(k, 'FLOAT_VECTOR', 'POINT'); x.data.foreach_set('vector', np.asarray(a, np.float32).ravel())
    q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = lev; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    n = len(e.vertices); V = np.zeros(n * 3); e.vertices.foreach_get('co', V); R = {}
    for k in at: b = np.zeros(n * 3); e.attributes[k].data.foreach_get('vector', b); R[k] = b.reshape(-1, 3)
    F = np.zeros(len(e.loops), int); e.loops.foreach_get('vertex_index', F); F = F.reshape(-1, 4); bpy.data.objects.remove(o); return V.reshape(-1, 3), F.tolist(), R
def compact(v, f, *a):
    f = np.asarray(f); u, i = np.unique(f, return_inverse=True); return v[u], i.reshape(f.shape).tolist(), u
def lap(v, f, n, k=.5):
    f = np.asarray(f); e = np.concatenate([f[:, [a, b]] for a, b in ((0, 1), (1, 2), (2, 3), (3, 0))]); e = np.concatenate([e, e[:, ::-1]]); d = np.bincount(e[:, 0], minlength=len(v))[:, None]
    for _ in range(n): q = np.zeros_like(v); np.add.at(q, e[:, 0], v[e[:, 1]]); v = v * (1 - k) + k * q / d
    return v
def noise3(p, f, seed):
    r = np.random.default_rng(seed); s_ = 0
    for i in range(10): d = r.normal(size=3); s_ = s_ + np.sin(p @ d * f * r.uniform(.6, 1.5) + r.uniform(0, 6.28))
    return s_ / 3.2
def tube(path, frames, prof, uvs, closed=False):
    """path n,3; frames n,2,3 (side, up); prof n,m,2 -> mesh with uv."""
    n, k = prof.shape[:2]; v = path[:, None] + prof[..., :1] * frames[:, None, 0] + prof[..., 1:] * frames[:, None, 1]; F = []; U = []
    for i in range(n - 1 + closed):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; c, d = ((i + 1) % n) * k + (j + 1) % k, ((i + 1) % n) * k + j; F.append([a, b, c, d]); u0, u1 = i * uvs[0], (i + 1) * uvs[0]; U += [[u0, j / k * uvs[1]], [u0, (j + 1) / k * uvs[1]], [u1, (j + 1) / k * uvs[1]], [u1, j / k * uvs[1]]]
    return dict(v=v.reshape(-1, 3), f=F, uv=np.array(U))
# ---------- knit height map (V stitches)
def knitmap(fn):
    n = 256; y, x = np.mgrid[0:n, 0:n] / n; h = np.zeros((n, n))
    for cx, sg in ((.27, 1), (.73, -1)):
        for oy in (-1, 0, 1):
            X = x - cx; Y = y - .5 - oy - sg * X * 1.1; h = np.maximum(h, np.sqrt(np.clip(1 - (X / .27)**2 - (Y / .56)**2, 0, 1)) * (.93 + .07 * np.sin((X * sg + Y) * 60)))
    cv2.imwrite(fn, (h * 255).astype(np.uint8))
knitmap('/home/user/k3/knit.png')
def knit(name, col, su, sv, strength=.7, dark=.35):
    m = mat(name, col, .9, sheen=.5, spec=.2); n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']
    c = n.new('ShaderNodeTexCoord'); q = n.new('ShaderNodeMapping'); q.inputs['Scale'].default_value = (su, sv, 1); l.new(c.outputs['UV'], q.inputs[0]); t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load('/home/user/k3/knit.png', check_existing=True); t.image.colorspace_settings.name = 'Non-Color'; l.new(q.outputs[0], t.inputs[0])
    u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = strength; u.inputs['Distance'].default_value = .06; l.new(t.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; l.new(t.outputs[0], x.inputs[0]); x.inputs[6].default_value = (*[c_ * dark for c_ in col], 1); x.inputs[7].default_value = (*col, 1); l.new(x.outputs[2], b.inputs['Base Color']); b.inputs['Sheen Tint'].default_value = (*[min(1, c_ * 2 + .1) for c_ in col], 1); return m
def curves(name, pts, rad, melanin, red=.35, rough=.28):
    n, k = pts.shape[:2]; h = bpy.data.hair_curves.new(name); h.add_curves([k] * n); v = conv(pts.reshape(-1, 3)).astype(np.float32); h.attributes['position'].data.foreach_set('vector', v.ravel()) if 'position' in h.attributes else h.points.foreach_set('position', v.ravel())
    a = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); a.data.foreach_set('value', (np.full((n, 1), rad) * np.linspace(1, .25, k)[None]).astype(np.float32).ravel())
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); p = t.nodes.new('ShaderNodeBsdfHairPrincipled'); p.parametrization = 'MELANIN'
    for kk, vv in (('Melanin', melanin), ('Melanin Redness', red), ('Roughness', rough), ('Radial Roughness', .35), ('Random Color', .35), ('Random Roughness', .2)):
        if kk in p.inputs: p.inputs[kk].default_value = vv
    t.links.new(p.outputs[0], o.inputs[0]); h.materials.append(m); ob = bpy.data.objects.new(name, h); bpy.context.scene.collection.objects.link(ob); return ob

BF = rig.m.b['faceVerts'].reshape(-1, 4).astype(int); BUV = rig.m.b['uvs'].reshape(-1, 2)[rig.m.b['faceUVs'].reshape(-1, 4)]
def surf(who): return PZ[who].body()
GEO = {}; COL = {'him': [], 'her': []}
def clothes(who, infl, col):
    p = PP[who]; z = PZ[who]; him = who == 'him'
    lim = p[rig.J['spine05____head']].mean(0)[1] - 3.2; keep = (rig.HAND < .45) & (rig.NECK < .55) & (rig.HEAD < .3) & (p[:, 1] > lim); f = BF[keep[BF].all(1)]; v, f, u = compact(p, f)
    v = lap(v, f, 14 if him else 9); w = SW[u]; jt = z.jt; ad = np.zeros((len(v), 3))
    for k, d in enumerate('LR'):   # arm coordinate
        S = jt['upperarm01.' + d]; E = jt['lowerarm01.' + d]; Q = jt['wrist.' + d]; q = np.where((np.linalg.norm(v - S, axis=1) < np.linalg.norm(E - S))[:, None], 0, 1)[:, 0]
        ta = (v - S) @ nrm(E - S); tb = np.linalg.norm(E - S) + (v - E) @ nrm(Q - E); ts = np.where(ta < np.linalg.norm(E - S), ta, tb); a = np.clip(rig.ARM[d][u] * 1.0, 0, 1); ad[:, 0] += a * ts; ad[:, 1] += a
    x = z.skin(v, w); x = lap(x, f, 3, .4); n = vnorm(x, f); x = x + n * infl
    V, F, R = subdiv(x, f, 3, dict(rest=v, arm=ad)); n = vnorm(V, F); r = R['rest']; a = np.clip(R['arm'][:, 1], 0, 1); ts = R['arm'][:, 0]
    if him:
        ut = r[:, 1] / .56; ua = ts / .52; wr = noise3(r * [1, .4, 1], 5.5, 1) * .5 + noise3(r, 11, 2) * .3
        q = lambda c: np.abs(np.sin(np.pi * c))**.42
        s1 = q(ut + .03 * noise3(r, 2, 5)); s2 = q(ua + .03 * noise3(r, 2, 6)); aa = np.clip((a - .35) / .35, 0, 1); h = s1 * (1 - aa) + s2 * aa; V = V + n * (.078 * h + .040 * wr * (1.35 - h))[:, None]
    else:
        fold = noise3(r * [1, .5, 1], 2.6, 3); fold2 = noise3(r * [1.4, .6, 1.4], 5.5, 9); el = np.exp(-((ts - 2.35) / .55)**2) * a; ring = np.sin(ts * 9 + 1.5 * noise3(r, 2, 8)) * el
        V = V + n * (.035 * fold + .022 * fold2 + .05 * ring)[:, None]
    V = conv(V); g = dict(v=np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1), f=F)
    m_ = mat(who + 'coat', col, .50 if him else .85, sheen=.2 if him else .1, spec=.5 if him else .25, bump=.12 if him else .5, bscale=16 if him else 34)
    if not him:   # belt and pocket flap follow the coat surface
        yb = jt['spine03'][1] - .35; fr = np.asarray(F); rc = r[fr].mean(1); ac = a[fr].max(1); vv = g['v']; nv = vnorm(vv, F)
        k_ = (np.abs(r[:, 1] - yb) < .07) & (a < .3); an = np.arctan2(r[k_][:, 0], r[k_][:, 2] - .1); q = vv[k_]; nn = 180; th = np.linspace(-np.pi, np.pi, nn + 1)[:-1]; ww = np.exp(-((an[None] - th[:, None] + np.pi) % (2 * np.pi) - np.pi)**2 / .005) + 1e-12; Pb = ww @ q / ww.sum(1, keepdims=True); Pb = np.stack([cv2.GaussianBlur(np.tile(Pb[:, i], 3)[:, None], (1, 0), 0, sigmaY=3)[nn:2 * nn, 0] if 0 else np.convolve(np.tile(Pb[:, i], 3), np.ones(9) / 9, 'same')[nn:2 * nn] for i in range(3)], 1)
        Tb = np.roll(Pb, -1, 0) - np.roll(Pb, 1, 0); upb = z.G[IX['spine03']] @ (0, 1, 0); Ob = Pb - Pb.mean(0); Tb /= np.linalg.norm(Tb, axis=1)[:, None]; Ob -= (Ob @ upb)[:, None] * upb; Ob -= (Ob * Tb).sum(1, keepdims=True) * Tb; Ob /= np.linalg.norm(Ob, axis=1)[:, None]; c_ = np.linspace(0, 2 * np.pi, 33)[:-1]
        pr = np.stack([.05 + .07 * np.sign(np.cos(c_)) * np.abs(np.cos(c_))**.4, .23 * np.sign(np.sin(c_)) * np.abs(np.sin(c_))**.35], 1); mesh('belt', tube(Pb, np.stack([Ob, np.repeat(upb[None], nn, 0)], 1), np.repeat(pr[None], nn, 0), (.03, 1), True), mat('belt', (.16, .008, .014), .85, sheen=.1, bump=.5, bscale=34), sub=1)
        px, py = jt['pelvis.L'][0] + .75, yb - 1.35; bs = (np.abs(rc[:, 0] - px) < .52) & (np.abs(rc[:, 1] - py) < .17) & (rc[:, 2] > .15) & (ac < .3); print('flap', bs.sum())
        if bs.any(): q, qf, u2 = compact(vv, fr[bs]); mesh('flap', raw(q + nv[u2] * .07, qf), m_, sub=1)
        m_.node_tree.nodes['Principled BSDF'].inputs['Sheen Tint'].default_value = (1, .55, .5, 1)
    mesh(who + 'coat', g, m_, sub=0); COL[who].append(g)
    for d in 'LR':   # cuffs
        a0, b0 = z.j('lowerarm01.' + d), z.j('wrist.' + d); ax = nrm(b0 - a0); c0 = b0 - ax * .10; e1 = nrm(np.cross(ax, (0, 1, .3))); e2 = np.cross(ax, e1); th = np.linspace(0, 2 * np.pi, 97)[:-1]
        rr = (.40 if him else .36); n_ = 14; path = np.array([c0 + ax * (t * .42 - .25) for t in np.linspace(0, 1, n_)]); pr = np.stack([np.stack([np.cos(th), np.sin(th)], 1) * ((rr + .05 * np.sin(np.pi * t)**.4 + .012 * np.cos(th * 32))[:, None]) for t in np.linspace(0, 1, n_)])
        mesh(who + 'cuff', tube(path, np.repeat(np.stack([e1, e2])[None], n_, 0), pr, (.06, 6)), knit(who + 'cuffm', (.02, .03, .05) if him else (.30, .015, .025), 6, 8, .4), sub=1)
def face(who):
    z = PZ[who]; b = surf(who); him = who == 'him'; keep = (rig.HEAD + rig.NECK > .02) | (rig.HAND > .02) | ((rig.ARM['L'] + rig.ARM['R'] < .01) & (PP[who][:, 1] > z.jt['neck01'][1] - 1.0)); k = keep[BF].all(1) & (BF < 13380).all(1)
    hd = (rig.HAND[BF] > .02).any(1); fn = 'skin_young_caucasian_%s.jpg' % ('male' if him else 'female2')
    sk = mat(who + 'skin', tex=fn, rough=.42, sss=.22, tint=(.82, .70, .62) if him else (.98, .87, .79), bump=.06, bscale=60)
    mesh(who + 'head', dict(v=b, f=BF[k & ~hd].tolist(), uv=BUV[k & ~hd].reshape(-1, 2)), sk, sub=2)
    hm = mat('glove', (.018, .016, .018), .45, bump=.25, bscale=24) if him else sk
    v = b.copy()
    if him: hv, hf, u = compact(b, BF[k & hd]); v[u] = hv + vnorm(hv, hf) * .02
    mesh(who + 'hand', dict(v=v, f=BF[k & hd].tolist(), uv=BUV[k & hd].reshape(-1, 2)), hm, sub=2)
    # parts that ride on the head
    for nm, pr, mt in (('eyes', 'eyes_high-poly', dict(tex='eyes_brown.png', rough=.1)), ('brow', 'eyebrows_eyebrow008' if him else 'eyebrows_eyebrow001', dict(tex='eyebrows_eyebrow%s.png' % ('008' if him else '001'), alpha=True, tint=(.30, .22, .18), agamma=.75)), ('lash', 'eyelashes_eyelashes02', dict(tex='eyelashes_eyelashes02.png', alpha=True, tint=(.05, .05, .05), agamma=.55))):
        g = pp.fit(PP[who], pr); g['v'] = z.at('head', g['v']); mesh(who + nm, g, mat(who + nm, **mt), sub=1)
    GEO[who] = b; COL[who].append(dict(v=b, f=BF[k].tolist()))
def scarf(who, col, loops, r0, tail):
    z = PZ[who]; c0 = z.j('neck01'); c1 = z.j('neck03'); up = nrm(c1 - c0); fw = nrm(z.G[IX['neck01']] @ (0, 0, 1)); fw = nrm(fw - up * (fw @ up)); sd = np.cross(up, fw)
    mt = knit(who + 'scarf', col, 9, 9)
    for (h, rad, tilt, hh, th_, ph) in loops:
        n = 220; a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; tl = rot(sd, tilt); wob = .05 * np.sin(3 * a + ph) + .03 * np.sin(5 * a + 2 * ph)
        P = np.array([c0 + up * h + tl @ (fw * np.cos(t) * (rad * 1.02) + sd * np.sin(t) * rad * 1.12) + up * w for t, w in zip(a, wob)]); T_ = np.roll(P, -1, 0) - np.roll(P, 1, 0); T_ /= np.linalg.norm(T_, axis=1)[:, None]
        O_ = P - (c0 + up * h); O_ -= (O_ * T_).sum(1, keepdims=True) * T_; O_ /= np.linalg.norm(O_, axis=1)[:, None]; U_ = np.cross(T_, O_); k = 48; q = np.linspace(0, 2 * np.pi, k + 1)[:-1]; pr = np.zeros((n, k, 2))
        for i, t in enumerate(a):
            f_ = 1 + .13 * np.cos(4 * q + 1.7 * np.sin(t + ph) + ph) + .06 * np.cos(9 * q + 3 * np.sin(2 * t + ph)); pr[i, :, 0] = np.cos(q) * th_ * f_; pr[i, :, 1] = np.sin(q) * hh * f_
        g = tube(P, np.stack([O_, U_], 1), pr, (2 * np.pi * rad / n * 1.0, 2.2), True); mesh(who + 'scarf', g, mt, sub=1); COL[who].append(g)
    if tail is not None:
        P = tail['p']; n = 120; t = np.linspace(0, 1, n); P = np.stack([np.interp(t, np.linspace(0, 1, 200), cr(P, 200)[:, i]) for i in range(3)], 1); T_ = np.gradient(P, axis=0); T_ /= np.linalg.norm(T_, axis=1)[:, None]
        N0 = np.asarray(tail['n'], float); Nn = N0 - (T_ @ N0)[:, None] * T_; Nn /= np.linalg.norm(Nn, axis=1)[:, None]; S_ = np.cross(T_, Nn); k = 40; q = np.linspace(0, 2 * np.pi, k + 1)[:-1]; wd = tail['w'] * (.55 + .45 * np.clip(t * 3, 0, 1)); pr = np.zeros((n, k, 2))
        for i in range(n): sx = np.sign(np.cos(q)) * np.abs(np.cos(q))**.6; pr[i, :, 0] = sx * wd[i]; pr[i, :, 1] = np.sin(q) * .085 + .10 * np.sin(sx * 4.2 + 3 * t[i]) * (1 - .4 * t[i])
        L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); g = tube(P, np.stack([S_, Nn], 1), pr, (L / n, 2.2)); mesh(who + 'tail', g, mt, sub=1); COL[who].append(g)
        e = P[-1]; pts = []
        for i in range(26):
            b = e + S_[-1] * wd[-1] * (i / 12.5 - 1) * .96
            for j in range(60): o = rng.normal(size=3) * .018; tt = np.linspace(0, 1, 7)[:, None]; pts.append(b + o + T_[-1] * tt * (.42 + .05 * np.sin(i * 2.1)) + np.array([0, -.12, 0]) * tt**2 + np.array([.02, .02, .05]) * np.sin(i * 1.7) * tt)
        ob = curves(who + 'fringe', np.array(pts), .006, .5); ob.data.materials.clear(); ob.data.materials.append(mat(who + 'fr', col, .9))
def cr(P, n):
    P = np.asarray(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for t in np.linspace(0, len(P) - 3 - 1e-6, n):
        i = int(t); f = t - i; a, b, c, d = P[i:i + 4]; o.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f**3))
    return np.array(o)
# ---------- hat
def hat(who, col):
    p = PP[who][:13380]; z = PZ[who]; h = p[(rig.HEAD[:13380] > .9) & (p[:, 1] > p[:, 1].max() - .75)]; top = p[:, 1].max(); cy = top - .85; ear = p[(rig.HEAD[:13380] > .9) & (p[:, 1] > cy - .1)]; zc = (ear[:, 2].max() + ear[:, 2].min()) / 2; rz = (ear[:, 2].max() - ear[:, 2].min()) / 2 + .10; rx = np.percentile(np.abs(ear[abs(ear[:, 1] - cy) < .4][:, 0]), 90) + .13; ry = .85 + .20
    na, nt = 480, 60; A2 = np.linspace(0, 2 * np.pi, na + 1)[:-1]; v = []; hatpt = lambda a, y: None; ylow = lambda a: cy - .02 + .16 * np.cos(a)
    def pt(a, k, e=0):   # k 0 brim .. 1 crown
        y = ylow(a) * (1 - np.sin(k * np.pi / 2)) + (cy + ry) * np.sin(k * np.pi / 2); q = np.clip((y - cy) / ry, -1, 1); r = np.sqrt(np.clip(1 - np.abs(q)**2.3, 0, 1)); r = np.where(k > .999, 0, r); bk = .16 * np.sin(np.pi * k)**1.2
        return np.stack([np.sin(a) * (rx + e) * r, y + bk * .55, zc + np.cos(a) * (rz + e) * r - bk], -1)
    K = np.linspace(0, .985, nt); G_ = np.array([pt(A2, np.full(na, k), .035 * np.cos(A2 * 30) * (1 - k**3) + .03 * noise3(np.stack([np.sin(A2) * 2, np.full(na, k * 3), np.cos(A2) * 2], 1), 1.6, 3)) for k in K]); F = []; U = []
    def grid(M, su, sv, wrap=True):
        n, k = M.shape[:2]; F = []; U = []
        for i in range(n - 1):
            for j in range(k): j2 = (j + 1) % k; F.append([i * k + j, i * k + j2, (i + 1) * k + j2, (i + 1) * k + j]); U += [[j / k * su, i / n * sv], [(j + 1) / k * su, i / n * sv], [(j + 1) / k * su, (i + 1) / n * sv], [j / k * su, (i + 1) / n * sv]]
        return dict(v=z.at('head', M.reshape(-1, 3)), f=F, uv=np.array(U))
    mt = knit(who + 'hat', col, 1, 1); g = grid(G_, 60, 22); mesh(who + 'hat', g, mt, sub=0); COL[who].append(g)
    B_ = [];   # folded cuff
    for t in np.linspace(0, 1, 26):
        a_ = -np.pi * .5 + t * 2 * np.pi; k = .17 + .17 * np.sin(a_) * 1.0; B_.append(pt(A2, np.full(na, max(k, 0)), .075 + .062 * np.cos(a_) + .022 * np.cos(A2 * 45)) + [0, -.05, 0])
    g = grid(np.array(B_), 60, 14); mesh(who + 'cuffhat', g, mt, sub=0); COL[who].append(g)
    c = z.at('head', np.array([[0, cy + ry + .28, zc - .22]]))[0]; d = rng.normal(size=(9000, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; tt = np.linspace(.15, 1, 5)[None, :, None]; cu = rng.normal(size=(9000, 1, 3)) * .05 * tt**2
    ob = curves(who + 'pom', c + d[:, None] * .40 * tt * rng.uniform(.88, 1.04, (9000, 1, 1)) + cu, .011, .3); ob.data.materials.clear(); ob.data.materials.append(mat('pom', tuple(min(1, k * 1.25 + .01) for k in col), .9, sheen=.6))
    return pt, z, cy, zc
def bvh(who):
    v = []; f = []; o = 0
    for g in COL[who]: v += np.asarray(g['v']).tolist(); f += [[i + o for i in q] for q in g['f']]; o += len(g['v'])
    return BVHTree.FromPolygons(v, f)
def children(G_, n, sp, seed, tip=.35):
    r = np.random.default_rng(seed); N, k = G_.shape[:2]; t = np.linspace(0, 1, k)[None, None, :, None]; o = r.normal(size=(N, n, 1, 3)) * sp * (1 - (1 - tip) * t) + r.normal(size=(N, n, 1, 3)) * sp * .9 * (r.random((N, n, 1, 1)) < .12) * t**1.5
    f = r.uniform(.8, 1, (N, n, 1, 1)); T_ = np.broadcast_to(t * f * (k - 1), (N, n, k, 1))[..., 0]; i = np.minimum(T_.astype(int), k - 2); fr = (T_ - i)[..., None]; ii = np.arange(N)[:, None, None]; return (G_[ii, i] * (1 - fr) + G_[ii, i + 1] * fr + o).reshape(-1, k, 3)
def hishair():
    z = PZ['him']; p = PP['him']; hg = pp.fit(p, 'hair_short04'); T_ = cKDTree(hg['v']); hv = p[:13380]; f = BF[(BF < 13380).all(1)]; c = hv[f].mean(1); ok = (rig.HEAD[f].mean(1) > .95) & ((T_.query(c)[0] < .13) | (c[:, 1] > p[:13380, 1].max() - 1.0) | ((c[:, 2] < .82) & (c[:, 1] > p[:13380, 1].max() - 1.36))) & (np.abs(c[:, 0]) < .90) & ~((np.abs(c[:, 0]) > .76) & (c[:, 1] < p[:13380, 1].max() - 1.12) & (c[:, 2] > -.15)); f = f[ok]; b = BVHTree.FromPolygons(hv.tolist(), BF[(BF < 13380).all(1)].tolist())
    ar = np.linalg.norm(np.cross(hv[f[:, 2]] - hv[f[:, 0]], hv[f[:, 3]] - hv[f[:, 1]]), axis=1); r = np.random.default_rng(2); N = 5600; q = f[r.choice(len(f), N, p=ar / ar.sum())]; u, w = r.random((2, N, 1)); P = hv[q[:, 0]] * (1 - u) * (1 - w) + hv[q[:, 1]] * u * (1 - w) + hv[q[:, 2]] * u * w + hv[q[:, 3]] * (1 - u) * w
    top = p[:13380, 1].max(); g_ = P[:, 1] > top - 1.34 + .72 * np.clip(P[:, 2], 0, 2) + .03 * noise3(P, 9, 4); g_ = g_ | (P[:, 2] < -.05) | ((P[:, 2] < .74 + .03 * noise3(P, 12, 7)) & (P[:, 1] > top - 1.30)); sb = (P[:, 2] > .30) & (P[:, 1] < top - .98); g_ &= ~((P[:, 1] < top - .98) & (P[:, 2] > -.12) & (P[:, 2] < .50)); P = P[g_]; sb = sb[g_]; kp = ~sb | (np.random.default_rng(3).random(len(P)) < .6); P = P[kp]; sb = sb[kp]; N = len(P); front = np.clip((P[:, 2] - .2) / .9, 0, 1); hi = np.clip((P[:, 1] - (top - 1.15)) / .8, 0, 1); L = (.17 + .80 * hi**1.3 + .25 * front * hi) * r.uniform(.75, 1.15, N); L[sb] *= .5; k = 14; out = np.zeros((N, k, 3)); clump = np.sin(P[:, 0] * 11) * .24 + np.sin(P[:, 0] * 23 + P[:, 2] * 3) * .16
    for i in range(N):
        x = P[i].copy(); h, nr, _, _ = b.find_nearest(x); nr = np.array(nr); d = nrm(nr * (.35 + 1.0 * front[i] * hi[i]) + np.array([clump[i] * .5, .15 * front[i], -.75 - .2 * hi[i]]) + np.array([0, -.75 * (1 - hi[i]), 0])); out[i, 0] = x - nr * .01; st = L[i] / (k - 1)
        if sb[i]: d = nrm(np.array([0, -1, -.12]) + nr * .15)
        for j in range(1, k):
            x = x + d * st; h, nr, _, _ = b.find_nearest(x); h = np.array(h); nr = np.array(nr); hh = (x - h) @ nr; mn = (.03 + (.07 + .10 * front[i]) * hi[i] * np.sin(np.pi * min(1, j / k * .85 + .12))); 
            if hh < mn: x = h + nr * mn
            fl = np.array([clump[i], -.10 - .8 * (1 - hi[i]), -1.0]) if not sb[i] else np.array([0, -1, -.15]); fl -= nr * (fl @ nr); d = nrm(d * .72 + nrm(fl) * .34 - nr * .10); out[i, j] = x
    C = children(out, 12, .030, 5); curves('hishair', z.at('head', C.reshape(-1, 3)).reshape(C.shape), .0042, .93, .3)
def herhair(pt):
    z = PZ['her']; COL['her'] = COL['her'][:-2]; b = bvh('her'); r = np.random.default_rng(8); N = 2600; sg_ = np.sign(r.random(N) - .40); a = np.where(sg_ > 0, .34 + .66 * r.random(N)**.9, -(.62 + .38 * r.random(N))) * np.pi; hd = COL['her'][0]; k = 46; L = np.where(np.abs(a) > .5 * np.pi, r.uniform(3.1, 4.3, N), r.uniform(2.6, 3.7, N)); P0 = pt(a, np.full(N, .10), -.10 - .08 * r.random(N)) ; P0 = z.at('head', P0); out = np.zeros((N, k, 3)); ph = np.round(a * 9) ; cr_ = np.random.default_rng(1).normal(size=(64, 6)); ear = z.at('head', np.array([[0, 0, 0]]))[0]
    dn = nrm(z.G[IX['head']] @ np.array([0, -1, 0])); bk = nrm(z.G[IX['head']] @ np.array([0, 0, -1]))
    for i in range(N):
        x = P0[i].copy(); c = cr_[int(ph[i]) % 64]; fr = max(0, 1 - abs(a[i]) / (.62 * np.pi)); d = nrm(dn + bk * (.25 + .75 * fr)); st = L[i] / (k - 1); out[i, 0] = x
        for j in range(1, k):
            s_ = j / k; x = x + d * st; h, nr, _, _ = b.find_nearest(x.tolist()); h = np.array(h); nr = np.array(nr); df = x - h; dist = np.linalg.norm(df); sg = df @ nr; mn = .05 + .10 * r.random() * 0 + .07 * (i % 5) / 5
            if sg < 0 or dist < mn: x = h + nr * mn; d = nrm(d - nr * min(0, d @ nr))
            wv = np.array([np.sin(6.5 * s_ + c[0] * 3), .3 * np.sin(8 * s_ + c[1] * 3), np.cos(6.0 * s_ + c[2] * 3)]) * (.10 + .10 * s_); g = np.array([0, -1.0, 0]) + np.array([1.0, .22, .05]) * (1.15 * s_**1.3 * (1 + .25 * c[3])) + bk * .45 * fr * (1 - s_); d = nrm(d * .80 + nrm(g) * .24 + wv * .55); out[i, j] = x
    C = children(out, 16, .034, 6, .5); curves('herhair', C, .0046, .62, .8)

face('him'); face('her'); log('faces')
if CLO:
    clothes('him', .10, (.014, .032, .095)); clothes('her', .085, (.27, .012, .022)); log('coats')
    n1 = PZ['her'].j('neck01'); n2 = PZ['him'].j('neck01')
    scarf('him', (.055, .13, .15), [(-.02, .86, 10, .30, .20, .3), (.30, .80, -4, .27, .19, 2.1)], .8, dict(p=[n2 + [.55, .02, .75], n2 + [.75, -.55, 1.12], n2 + [.62, -1.3, 1.42], n2 + [.52, -2.2, 1.50], n2 + [.48, -3.0, 1.45]], n=(0.1, 0, 1), w=.42))
    scarf('her', (.42, .018, .03), [(-.05, .78, 8, .30, .19, 1.0), (.26, .72, -6, .27, .18, 4.0)], .7, dict(p=[n1 + [.35, .0, .70], n1 + [.72, -.06, 1.0], n1 + [1.05, -.12, 1.05], n1 + [1.35, .02, 1.0], n1 + [1.62, .06, .9]], n=(0, .35, 1), w=.44)); log('scarves')
    hp = hat('her', (.42, .018, .03)); log('hat')
if HAIR:
    hishair(); log('his hair')
    if CLO: herhair(hp[0]); log('her hair')
# ---------- light: aurora behind and above, soft moonlit key from the camera side
world((.035, .085, .09), 1.0)
area((5, -15, 5), (-1, 0, 0), (.84, .92, 1), 1500, 4); area((-9, -13, 3), (1, 0, -.5), (.86, .92, 1), 1150, 4); area((1.5, -9, -6), (0, 0, -.5), (1, .60, .36), 300, 3)
area((-8, 9, 9), (-1, 0, 0), (.22, 1, .60), 2100, 6); area((9, 9, 8), (1.5, 0, 0), (.35, .75, 1), 1500, 6); area((6, 7, -2), (2, 0, -3), (.80, .30, .90), 330, 4); area((0, 5, 14), (0, 0, 0), (.3, 1, .7), 900, 7)
c = cam((.065, -40, -.39), (.065, 0, -.39)); c.data.sensor_fit = 'VERTICAL'; c.data.sensor_height = 24; c.data.lens = 24 * 40 / 12.5
if 'zoom' in A_: c.data.lens *= 2.6; c.location.z = c.location.z + .3; c.data.shift_y = .02
render(OUT); log('rendered')
