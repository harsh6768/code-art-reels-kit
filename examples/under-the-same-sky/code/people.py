import sys; sys.path.insert(0, '/home/user/k3')
from mh import *
import pickle
m = MH()
base = m.b['positions'].reshape(-1, 3).astype(np.float64)
def build(sex, mods, eth, eye=1.0):
    p = base.copy()
    for e, w in eth.items(): p += w * m.target(f'macrodetails/{e}-{sex}-young')
    p += m.target(f'macrodetails/universal-{sex}-young-averagemuscle-averageweight')
    p += .8 * m.target(f'macrodetails/proportions/{sex}-young-averagemuscle-averageweight-idealproportions')
    for k, w in mods.items():
        ks = [k] if k in m.t else [k.replace('/', '/r-'), k.replace('/', '/l-')]
        for q in ks: p += w * m.target(q)
    for s in ('left', 'right'):
        for e, w in eth.items(): p += eye * w * m.target(f'expression/units/{e}/eye-{s}-closure')
    return p
def fit(p, f):
    me, a = pack('proxies/' + f + '.pack')
    r = a['refs'].reshape(-1, 3).astype(int); w = a['weights'].reshape(-1, 3); o = a['offsets'].reshape(-1, 3)
    s = np.array([abs(p[i, k] - p[j, k]) / d for k, (i, j, d) in enumerate(me['scale'])])
    n = a['faceSizes']; q = a['faceVerts']; uq = a['faceUVs']; F = []; U = []; c = 0
    uv = a['uvs'].reshape(-1, 2)
    for k in n.tolist(): F.append(q[c:c + k].tolist()); U += uv[uq[c:c + k]].tolist(); c += k
    return dict(v=(p[r] * w[..., None]).sum(1) + o * s, f=F, uv=np.array(U))
def body(p):
    f = m.b['faceVerts'].reshape(-1, 4); u = m.b['faceUVs'].reshape(-1, 4); k = (f < 13380).all(1)
    return dict(v=p, f=f[k].tolist(), uv=m.b['uvs'].reshape(-1, 2)[u[k]].reshape(-1, 2))
MIX = {'caucasian': .6, 'asian': .15, 'african': .25}
HIM = {'nose/nose-hump-decr': .3, 'nose/nose-point-up': .2, 'nose/nose-scale-depth-decr': .2, 'chin/chin-prominent-incr': .35, 'chin/chin-bones-incr': .3,
       'cheek/cheek-bones-incr': .4, 'head/head-fat-decr': .3, 'forehead/forehead-nubian-decr': .2}
HER = {'nose/nose-hump-decr': .4, 'nose/nose-point-up': .35, 'nose/nose-scale-depth-decr': .3, 'nose/nose-scale-horiz-decr': .3, 'chin/chin-prominent-incr': .2,
       'mouth/mouth-upperlip-volume-incr': .4, 'mouth/mouth-lowerlip-volume-incr': .4, 'cheek/cheek-bones-incr': .35, 'head/head-oval': .3, 'chin/chin-width-decr': .3}
if __name__ == '__main__':
    out = {}
    for n, sex, mo, hair in (('him', 'male', HIM, 'hair_short02'), ('her', 'female', HER, 'hair_long01')):
        p = build(sex, mo, MIX)
        out[n] = dict(p=p, body=body(p), hair=fit(p, hair), brow=fit(p, 'eyebrows_eyebrow001' if n == 'him' else 'eyebrows_eyebrow006'), lash=fit(p, 'eyelashes_eyelashes02'), eyes=fit(p, 'eyes_high-poly'))
        print(n, p[:13380].min(0), p[:13380].max(0))
    pickle.dump(out, open('/home/user/k3/people.pkl', 'wb'))
def fit_all(p, names): return {n: fit(p, n) for n in names}
