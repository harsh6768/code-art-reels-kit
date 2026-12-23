import sys, time; sys.path.insert(0, '/home/user/k3')
from bl import *
import rig, people as pp, cv2, os, json
from rig import eul, rot, nrm, IX, W as SW
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
CFG = dict(pom=9000, sub=3, full=False, hisn=12, hern=16); PP = {}; PZ = {}; rng = np.random.default_rng(4)
exec(open('/home/user/k3/figs_body.py').read())
CACHE = {}; TT = 0.0; LEGX = {}
EX = 'expression/units/caucasian/'
def morph(who, eye, smile):
    k = (who, round(eye, 3), round(smile, 3))
    if k not in CACHE:
        mo = dict(pp.HIM if who == 'him' else pp.HER); mo[EX + 'mouth-protusion'] = .08 if who == 'him' else 0
        mo[EX + 'mouth-corner-puller'] = smile
        if who == 'him': mo.update({EX + 'eyebrows-%s-%s' % (d, q): w for d in ('left', 'right') for q, w in (('inner-up', .45), ('extern-up', .15))})
        for z in [z for z in CACHE if z[0] == who and len(z) == 3]: del CACHE[z]
        CACHE[k] = pp.build('male' if who == 'him' else 'female', mo, pp.MIX, eye)
    return CACHE[k]
def ico(c, r, mt, name='b'):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(c[0], -c[2], c[1])); o = bpy.context.object; o.data.materials.append(mt); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o
def ringtube(name, c, up, fw, prof, mt, wob):   # prof: list of (drop, r_side, r_front, shift_front)
    sd = np.cross(up, fw); th = np.linspace(0, 2 * np.pi, 145)[:-1]; n = len(prof); V = []
    for i, (d, rs, rf, sh) in enumerate(prof): k = 1 + wob * (i / (n - 1)) * (np.sin(7 * th + 1.3) + .6 * np.sin(12 * th + i * .06)); V.append(c - up * d + fw * sh + np.outer(np.sin(th) * rs * k, sd) + np.outer(np.cos(th) * rf * k, fw))
    V = np.array(V).reshape(-1, 3); m_ = 144; F = [[i * m_ + j, i * m_ + (j + 1) % m_, (i + 1) * m_ + (j + 1) % m_, (i + 1) * m_ + j] for i in range(n - 1) for j in range(m_)]; mesh(name, raw(V, F), mt, sub=0); return V
def legs(who, st):
    if not CFG['full']: return hems(who, st)
    p = PP[who]; z = PZ[who]; him = who == 'him'; foot = rig.wsum(lambda n: n[:4] == 'foot' or n[:3] == 'toe'); top = z.jt['spine05'][1] + .2; b = z.body()
    k = (p[:, 1] < top) & (rig.HAND + rig.ARM['L'] + rig.ARM['R'] < .01); f = BF[(k & (foot < .9))[BF].all(1) & (BF < 13380).all(1)]; v, f, u = compact(p, f); v = lap(v, f, 6); x = z.skin(v, SW[u]); x += vnorm(x, f) * (.03 if him else .07)
    LEGX[who] = x; mesh(who + 'legs', raw(x, f), mat(who + 'jeans', (.022, .026, .036) if him else (.012, .010, .012), .85, bump=.3, bscale=30), sub=1)
    low = z.jt['foot.L'][1] + (.9 if him else 1.6); k = (p[:, 1] < low) & (foot + rig.LEG > .5); f = BF[k[BF].all(1) & (BF < 13380).all(1)]; v, f, u = compact(p, f); v = lap(v, f, 45); x = z.skin(v, SW[u]); x += vnorm(x, f) * .27
    mesh(who + 'boots', raw(x, f), mat(who + 'boot', (.05, .028, .016) if him else (.09, .045, .022), .6, bump=.2, bscale=20), sub=2)
    hems(who, st)
def drape(V, up, X, pad):
    """Push cloth layers (layer, around, 3) outside the convex outline of the leg points X at each height."""
    V = np.array(V); n, m = V.shape[:2]; ax = np.array([1., 0, 0]); ax -= up * (ax @ up); ax /= np.linalg.norm(ax); ay = np.cross(up, ax); an = np.linspace(0, 2 * np.pi, 97)[:-1]; U = np.stack([np.cos(an), np.sin(an)]); hx = X @ up; D = np.zeros((n, m)); N = np.zeros_like(V)
    for i in range(n):
        c = V[i].mean(0); h = c @ up; d = V[i] - c; p = np.stack([d @ ax, d @ ay], 1); ro = np.linalg.norm(p, axis=1); u = p / ro[:, None]; N[i] = u[:, :1] * ax + u[:, 1:] * ay
        q = X[np.abs(hx - h) < .22] - c
        if len(q) < 8: continue
        H = (np.stack([q @ ax, q @ ay], 1) @ U).max(0) + pad; g = u @ U; R = np.where(g > .05, H[None] / np.maximum(g, .05), 1e9).min(1); D[i] = np.maximum(0, R - ro)
    def blur(A): return cv2.GaussianBlur(np.concatenate([A] * 3, 1), (0, 0), sigmaX=5, sigmaY=max(1.5, n / 22), borderType=cv2.BORDER_REPLICATE)[:, m:2 * m]
    E = blur(cv2.dilate(np.concatenate([D] * 3, 1), np.ones((max(3, n // 9) | 1, 13)))[:, m:2 * m]); t = np.clip(np.arange(n) / (n * .10), 0, 1)[:, None]; return V + N * (E * t * t * (3 - 2 * t))[..., None]
def hems(who, st):
    z = PZ[who]; him = who == 'him'
    up = nrm(z.G[IX['root']] @ (0, 1, 0)); fw = nrm(z.G[IX['root']] @ (0, 0, 1)); c = z.j('spine05'); sw = st.get('sway', 0)
    m_ = bpy.data.materials[who + 'coat']; up_ = HEM[2] if him else BELT[2]
    if him:
        Pb, Ob, ub, y0 = HEM; L_ = 2.1 if CFG['full'] else 3.6; n = int(L_ * 24); m = len(Pb); q = lambda y: abs(np.sin(np.pi * y / .56))**.42; V = []
        for i in range(n + 1): d = L_ * i / n - .02; V.append(Pb - ub * d + Ob * (.092 * q(y0 - d) - .078 * q(y0) + (.36 if CFG['full'] else .24) * min(1, max(0, d) / (1.0 if CFG['full'] else 1.6))**.8 - (.10 if i == n else 0)))
        F = [[i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j] for i in range(n) for j in range(m)]; mesh('hem', raw((drape(V, up_, LEGX[who], .10) if CFG['full'] else np.array(V)).reshape(-1, 3), F), m_, sub=1)
    else:
        Pb, Ob, ub = BELT; n = 34; m = len(Pb); th = np.arange(m) / m * 2 * np.pi; V = []
        for i in range(n + 1): k = i / n; gr = .02 + .62 * min(1, k * 3.6)**.8 + .55 * k; V.append(Pb - ub * (6.7 * k) + Ob * (gr + .10 * k**.7 * (np.sin(8 * th + 1.3) + .6 * np.sin(13 * th + 2 * k)))[:, None] + fw * (.25 * sw * k * k))
        F = [[i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j] for i in range(n) for j in range(m)]; mesh('skirt', raw((drape(V, up_, LEGX[who], .10) if CFG['full'] else np.array(V)).reshape(-1, 3), F), m_, sub=1)
def lantern(c, on=1.0, name='L'):
    c = np.asarray(c, float); met = mat('met', (.03, .025, .02), .4); up = np.array([0, 1., 0]); fw = np.array([0, 0, 1.])
    e = mat('glow', (1, .55, .2)); b = e.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .50, .16, 1); b.inputs['Emission Strength'].default_value = 7 * on
    ringtube('gl', c, up, fw, [(-.42, .02, .02, 0), (-.40, .26, .26, 0), (.40, .30, .30, 0), (.42, .02, .02, 0)], e, 0)
    for d, r in ((-.62, .05), (-.50, .36), (.42, .38)): ringtube('m', c, up, fw, [(d, .01, .01, 0), (d + .001, r, r, 0), (d + .10, r, r, 0), (d + .101, .01, .01, 0)], met, 0)
    for a in range(4): q = c + np.array([np.cos(a * np.pi / 2 + .5), 0, np.sin(a * np.pi / 2 + .5)]) * .34; ringtube('b', q, up, fw, [(-.45, .03, .03, 0), (.45, .03, .03, 0)], met, 0)
    d = bpy.data.lights.new('p', 'POINT'); d.color = (1, .55, .24); d.energy = 90 * on; d.shadow_soft_size = .3; o = bpy.data.objects.new('p', d); bpy.context.scene.collection.objects.link(o); o.location = (c[0], -(c[2] + .55), c[1])
def build(st, w, h, smp):
    """st: per person head, torso, anchor, arms, eye, smile, optional legs/ground; plus t, hairkey(s)."""
    global rng, TT; rng = np.random.default_rng(4); TT = st['t']; s = reset(w, h, smp); s.cycles.max_bounces = 4; s.cycles.seed = 1
    for c in COL: COL[c] = []
    for who in ('him', 'her'):
        q = st[who]; PP[who] = morph(who, q['eye'], q['smile']); PZ[who] = rig.Pose(PP[who], who, q['head'], q['torso'], q['anchor'], q['arms'], q.get('legs'))
    out = {}
    for who in ('him', 'her'):
        q = st[who]
        if 'ground' in q:
            b = PZ[who].body()[:13380]; dy = q['ground'] - (b[:, 1].min() - .2); PZ[who].T[:, 1] += dy; PZ[who].O[:, 1] += dy; out[who + 'dy'] = dy
            if 'armfn' in q: d = PZ[who].O[IX['neck01']]; q = dict(q); st[who] = q; q['arms'] = q['armfn'](PZ[who]); an = np.asarray(q['anchor'], float) + [0, dy, 0]; PZ[who] = rig.Pose(PP[who], who, q['head'], q['torso'], an, q['arms'], q.get('legs'))
    face('him'); face('her'); clothes('him', .10, (.014, .032, .095)); clothes('her', .085, (.27, .012, .022))
    for who in PZ:   # stop back light leaking through the hollow head
        z = PZ[who]; e_ = z.jt['eye.L']; mk = mat('core', (.12, .03, .02), 1); ico(z.at('head', np.array([[0, e_[1] + .12, .38]]))[0], .56, mk)
        for sg in (-1, 1): ico(z.at('head', np.array([[sg * .30, e_[1], e_[2] - .34]]))[0], .22, mk)
    legs('him', st['him']); legs('her', st['her'])
    n1 = PZ['her'].j('neck01'); n2 = PZ['him'].j('neck01'); w_ = lambda k, a=.07: np.array([.3 * a * np.sin(2.1 * TT + k), a * np.sin(2.7 * TT - 1.3 * k), a * np.cos(2.2 * TT - 1.1 * k)]) * k / 3
    tl = [[.35, .0, .70], [.72, -.06, 1.0], [1.05, -.12, 1.05], [1.35, .02, 1.0], [1.62, .06, .9]]
    scarf('him', (.055, .13, .15), [(-.02, .86, 10, .30, .20, .3), (.30, .80, -4, .27, .19, 2.1)], .8, dict(p=[n2 + [.55, .02, .75], n2 + [.75, -.55, 1.12], n2 + [.62, -1.3, 1.42], n2 + [.52, -2.2, 1.50], n2 + [.48, -3.0, 1.45]], n=(0.1, 0, 1), w=.42))
    scarf('her', (.42, .018, .03), [(-.05, .78, 8, .30, .19, 1.0), (.26, .72, -6, .27, .18, 4.0)], .7, dict(p=[n1 + np.array(k) + w_(i) for i, k in enumerate(tl)], n=(0, .35, 1), w=.44)); hp = hat('her', (.42, .018, .03))
    if 'hish' not in CACHE: CACHE['hish'] = hishair()
    C = CACHE['hish']; curves('hishair', PZ['him'].at('head', C.reshape(-1, 3)).reshape(C.shape), .0042 * CFG.get('thick', 1), .93, .3)
    G = herg(st, hp[0]); curves('herhair', children(G, CFG['hern'], .034, 6, .5), .0046 * CFG.get('thick', 1), .62, .8)
    if st.get('lanterns'):
        for c in st['lanterns'](PZ): lantern(c); out.setdefault('lan', []).append([float(k) for k in c])
    return out
def herg(st, pt):
    """Simulated guides at key poses, blended for this frame, plus wind."""
    ks = st['hair']; a = None; R = 0; r_now = None
    for key, wt in ks:
        if ('g', key) not in CACHE: CACHE[('g', key)] = herguides(pt) if st.get('capture') == key else None
        g, a, P0 = CACHE[('g', key)]; R = R + wt * g
    r = np.random.default_rng(8); N = len(a); r.random(N); r.random(N)
    q = PZ['her'].at('head', CACHE['root_loc']) if 'root_loc' in CACHE else R[:, 0]; t = np.linspace(0, 1, R.shape[1])[None, :, None]; d = (q - R[:, 0])[:, None]; R = R + d * (1 - st.get('hairlag', 0) * t)
    ph = np.round(a * 9)[:, None] * .7; s_ = t[..., 0]; sw = s_**1.7
    return R + np.stack([.05 * np.sin(2.4 * TT + ph - 3 * s_), .16 * np.sin(2.0 * TT + ph * .6 - 3.2 * s_), .10 * np.cos(1.7 * TT + ph - 2.6 * s_)], -1) * sw[..., None]
def lights(k=1.0, burst=0.0, warm=1.0):
    world((.035, .085 + .02 * burst, .09), 1.0 * k)
    area((5, -15, 5), (-1, 0, 0), (.84, .92, 1), 1500 * k, 4); area((-9, -13, 3), (1, 0, -.5), (.86, .92, 1), 1150 * k, 4); area((1.5, -9, -6), (0, 0, -.5), (1, .60, .36), 300 * k * warm, 3)
    b = k * (1 + burst); area((-4.5, 12, 10), (-1, 0, 0), (.22, 1, .60), 2700 * b, 6); area((5.5, 12, 9), (1.5, 0, 0), (.35, .75, 1), 2000 * b, 6); area((4, 11, -3), (1, 0, -3), (.80, .30, .90), 190 * b, 4); area((0, 5, 14), (0, 0, 0), (.3, 1, .7), 900 * b, 7)
