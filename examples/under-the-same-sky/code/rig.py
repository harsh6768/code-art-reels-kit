import sys; sys.path.insert(0, '/home/user/k3')
from mh import *
import people as pp
m = pp.m; B = m.bm['bones']; J = m.bm['joints']; IX = {b['name']: i for i, b in enumerate(B)}
nb = len(B); W = np.zeros((19158, nb), np.float32); off = m.b['wOff'].astype(int)
W[np.repeat(np.arange(19158), np.diff(off)), m.b['wBone']] = m.b['wVal']
W[:] = W / np.maximum(W.sum(1, keepdims=True), 1e-6)
def chain(n):
    while n: yield n; n = B[IX[n]]['parent']
ORDER = sorted(range(nb), key=lambda i: len(list(chain(B[i]['name']))))
def isdesc(n, a): return a in chain(n)
def rot(ax, deg):
    a = np.asarray(ax, float); a = a / np.linalg.norm(a); t = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
def mr(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); x = np.cross(a, b); s = np.linalg.norm(x)
    return np.eye(3) if s < 1e-7 else rot(x, np.degrees(np.arctan2(s, a @ b)))
def eul(p, y, r): return rot((0, 1, 0), y) @ rot((1, 0, 0), p) @ rot((0, 0, 1), r)
def frac(R, k):
    c = np.clip((np.trace(R) - 1) / 2, -1, 1); t = np.degrees(np.arccos(c)); ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    return np.eye(3) if t < 1e-4 else rot(ax, t * k)
def nrm(v): return v / np.linalg.norm(v)
YAW = {'him': np.array([[0, 0, 1.], [0, 1, 0], [-1, 0, 0]]), 'her': np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]])}   # MH forward(+z) -> +-x
class Pose:
    """World space here is MH-style: x right on screen, y up, z towards the camera."""
    def __init__(s, p, who, head, torso, anchor, arms, legs=None):
        s.p = p; s.who = who; Y = YAW[who]; jt = {b['name']: p[J[b['head']]].mean(0) for b in B}; s.jt = jt
        Rh = Y @ eul(*head); Rt = Y @ eul(*torso); d = Rt.T @ Rh
        G = [None] * nb; O = np.zeros((nb, 3))
        for i in ORDER:
            n = B[i]['name']; 
            if n in ('neck01', 'neck02', 'neck03'): R = Rt @ frac(d, {'neck01': .25, 'neck02': .5, 'neck03': .78}[n])
            elif isdesc(n, 'head'): R = Rh
            elif legs and n[:8] in ('upperleg', 'lowerleg') or legs and (n[:4] == 'foot' or n[:3] == 'toe'):
                th, kn, ft = legs[n[-1]]; R = Y @ rot((1, 0, 0), th if n[0] == 'u' else th + kn if n[0] == 'l' else ft)
            else: R = Rt
            G[i] = R; pa = B[i]['parent']; O[i] = jt[n] if pa is None else O[IX[pa]] + G[IX[pa]] @ (jt[n] - jt[pa])
        a = p[[5054, 466]].mean(0); h = IX['head']; sh = np.asarray(anchor) - (O[h] + G[h] @ (a - jt['head'])); O += sh
        for sd, A in arms.items():
            S, E, Wr = (jt[k + '.' + sd] for k in ('upperarm01', 'lowerarm01', 'wrist')); so = O[IX['upperarm01.' + sd]]; l1 = np.linalg.norm(E - S); l2 = np.linalg.norm(Wr - E)
            t = np.asarray(A['wrist'], float); D = np.linalg.norm(t - so); 
            if D > (l1 + l2) * .995: print(who, sd, 'reach', D, l1 + l2); t = so + (t - so) / D * (l1 + l2) * .995; D = np.linalg.norm(t - so)
            u = (t - so) / D; ca = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D); po = np.asarray(A['pole'], float); po = nrm(po - u * (po @ u)); el = so + u * l1 * ca + po * l1 * np.sqrt(max(0, 1 - ca * ca))
            Ru = mr(Rt @ (E - S), el - so) @ Rt; Rf = mr(Ru @ (Wr - E), t - el) @ Ru
            f1 = nrm(jt['finger3-1.' + sd] - Wr); la = jt['finger2-1.' + sd] - jt['finger5-1.' + sd]; pn = np.cross(f1, la) * (1 if sd == 'L' else -1); pn = nrm(pn); 
            F0 = np.stack([f1, pn, np.cross(f1, pn)], 1); f2 = nrm(np.asarray(A['fingers'], float)); q = np.asarray(A['palm'], float); q = nrm(q - f2 * (q @ f2)); Rw = np.stack([f2, q, np.cross(f2, q)], 1) @ F0.T
            for i in ORDER:
                n = B[i]['name']
                if not n.endswith('.' + sd) or not isdesc(n, 'upperarm01.' + sd): continue
                pa = B[i]['parent']; R = Ru if n[:8] == 'upperarm' else Rf if n[:10] == 'lowerarm01' else None
                if n.startswith('lowerarm02'): R = frac(Rw @ Rf.T, .4) @ Rf if np.trace(Rw @ Rf.T) > -.5 else Rf
                if n.startswith('wrist') or n.startswith('meta'): R = Rw
                if n.startswith('finger'):
                    c = A.get('curl', 12) if n[6] != '1' else A.get('thumb', 5); ax = nrm(np.cross(f1, pn)); R = G[IX[pa]] @ rot(ax, c * (1 + .15 * (int(n[6]) - 3)))
                    if n.endswith('-1.' + sd) and n[6] != '1': R = R @ rot(pn, A.get('spread', 0) * (int(n[6]) - 3) * (1 if sd == 'L' else -1))
                G[i] = R; O[i] = so if n.startswith('upperarm01') else O[IX[pa]] + G[IX[pa]] @ (jt[n] - jt[pa])
        s.G = np.array(G); s.O = O; s.j0 = np.array([jt[b['name']] for b in B]); s.T = O - np.einsum('nij,nj->ni', s.G, s.j0)
    def skin(s, v, w): return np.einsum('vb,bij,vj->vi', w, s.G, v, optimize=True) + w @ s.T
    def body(s): return s.skin(s.p, W)
    def at(s, bone, v): i = IX[bone]; return np.asarray(v) @ s.G[i].T + s.T[i]
    def j(s, n): return s.O[IX[n]]
def wsum(f): return W[:, [i for i, b in enumerate(B) if f(b['name'])]].sum(1)
HAND = wsum(lambda n: n[:5] in ('wrist', 'finge', 'metac')); ARM = {d: wsum(lambda n: n.endswith('.' + d) and isdesc(n, 'upperarm01.' + d)) for d in 'LR'}
NECK = wsum(lambda n: isdesc(n, 'neck02')); HEAD = wsum(lambda n: isdesc(n, 'head')); LEG = wsum(lambda n: n[:8] == 'lowerleg' or n[:4] == 'foot' or n[:3] == 'toe')
