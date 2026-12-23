"""python shots.py <close|walk|end> <first> <last> <step> <scale> <samples> <outdir>"""
import sys; sys.path.insert(0, "/home/user/k3")
from figs import *
import figs
FPS = 24
ez = lambda x: (lambda k: k * k * k * (k * (6 * k - 15) + 10))(min(1, max(0, x)))
mix = lambda a, b, k: (np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k)
def mixarm(A, B, k, lift=0): return {q: mix(A[q], B[q], k) + (np.array([0, lift * np.sin(np.pi * k), 0]) if q == 'wrist' else 0) if np.ndim(A[q]) else float(mix(A[q], B[q], k)) for q in A}
KISS = {'him': dict(head=(15, -13, 24), torso=(9, -12, 0), anchor=(.09, .06, .05)), 'her': dict(head=(-11, 9, 24), torso=(3, 14, 0), anchor=(-.09, -.04, -.05))}
FORE = {'him': dict(head=(21, -12, 10), torso=(8, -12, 0), anchor=(-.40, .14, .03)), 'her': dict(head=(6, 10, 10), torso=(2, 14, 0), anchor=(.40, -.14, -.03))}
APART = {'him': dict(head=(12, -14, 0), torso=(2, -14, 0), anchor=(-1.55, .55, .0)), 'her': dict(head=(-9, 15, 0), torso=(0, 16, 0), anchor=(1.55, -.45, .0))}
D = dict(curl=12., thumb=4., spread=0.)
K_ARM = {'him': {'R': dict(wrist=(.50, -4.30, 1.74), pole=(-.3, -1, .9), fingers=(1, .16, -.30), palm=(0, 0, -1), curl=17., thumb=4., spread=-3.), 'L': dict(D, wrist=(-.35, -4.5, -1.35), pole=(-.2, -1, -.6), fingers=(1, .10, .1), palm=(0, 0, 1))},
         'her': {'L': dict(wrist=(-.62, -1.50, 1.12), pole=(.5, -1, .45), fingers=(-.42, 1, -.12), palm=(-.10, 0, -1), curl=7., thumb=0., spread=1.), 'R': dict(D, wrist=(-1.35, -1.9, -1.5), pole=(.3, -1, -.6), fingers=(-1, .2, .3), palm=(0, 0, 1))}}
A_ARM = {'him': {'R': dict(D, wrist=(-.78, -5.42, 1.15), pole=(-.8, -.6, .5), fingers=(1, -.15, -.05), palm=(0, 1, .25), curl=15.), 'L': dict(D, wrist=(-.8, -5.45, -1.5), pole=(-.8, -.6, -.5), fingers=(1, -.1, 0), palm=(0, 1, 0))},
         'her': {'L': dict(D, wrist=(.80, -4.86, 1.15), pole=(.8, -.6, .5), fingers=(-1, -.02, -.05), palm=(0, -1, -.25), curl=11., spread=0.), 'R': dict(D, wrist=(.8, -4.86, -1.5), pole=(.8, -.6, -.5), fingers=(-1, -.1, 0), palm=(0, -1, 0))}}
def close(t):   # t 0..14 : hold hands, foreheads, kiss
    a = ez((t - 2.8) / 3.6); b = ez((t - 7.6) / 1.9); st = dict(t=t, hair=[('apart', (1 - a)), ('kiss', a)], hairlag=.35); br = np.sin(t * 2 * np.pi / 3.6)
    for w in ('him', 'her'):
        q = {k: mix(mix(APART[w][k], FORE[w][k], a), KISS[w][k], b) for k in ('head', 'torso', 'anchor')}; ph = 0 if w == 'him' else 1.3; sg = 1 if w == 'her' else -1
        q['anchor'] = q['anchor'] + np.array([sg * .012 * (1 - b), .018 * np.sin(t * 1.75 + ph) * (1 - .6 * b), 0]) + np.array([0, .02 * np.sin(t * 1.1), 0]) * b; q['head'] = q['head'] + np.array([1.0 * np.sin(t * .9 + ph), .8 * np.sin(t * .7 + 2 * ph), .7 * np.sin(t * .8 + ph)]) * (1 - .75 * b); q['torso'] = q['torso'] + np.array([-.5 * br * (1 - .5 * b), 0, 0])
        q['arms'] = {s_: mixarm(A_ARM[w][s_], K_ARM[w][s_], ez((t - (3.0 if w == 'him' else 3.8)) / 3.4), .15) for s_ in 'LR'}
        bl = max([np.exp(-((t - c - (0 if w == 'him' else .5)) / .085)**2) for c in (1.3,)]); q['eye'] = round(float(max(bl, .22 + .78 * ez((t - (5.6 if w == 'her' else 5.9)) / 1.3))), 3); q['smile'] = round(float(.42 * (1 - b)), 3) if w == 'her' else round(float(.32 * (1 - b)), 3); st[w] = q
    return st
def dist(t): return 5.4 + 47.6 * (1 - (lambda x: x + (0 if x < .8 else 0))(min(t / 11.2, 1)) * 1.0) if False else 5.4 + 47.6 * (1 - prog(t))
def prog(t):   # constant walk, soft stop
    T1, T2 = 9.8, 11.6; v = 1 / (T1 + (T2 - T1) / 2); return v * t if t < T1 else 1 if t > T2 else v * T1 + v * ((t - T1) - (t - T1)**2 / (2 * (T2 - T1)))
def walk(t):
    d = dist(t); amp = float(np.clip((prog(t + .05) - prog(t - .05)) / .1 * 10.7, 0, 1)); st = dict(t=t, hair=[('walk', 1.)])
    for w in ('him', 'her'):
        sg = -1 if w == 'him' else 1; ph = np.pi * (53 - d) / 5.0 + (0 if w == 'him' else .9); L = {}
        for s_, o in (('L', 0), ('R', np.pi)): f = np.sin(ph + o); c = np.cos(ph + o); th = -17 * f * amp; kn = 3 + (36 * max(0, c)**1.4) * amp; L[s_] = (th, kn, (13 * max(0, -f) * max(0, c + .5) + -6 * max(0, f) * (c > 0)) * amp)
        def arm(z, w=w, sg=sg, ph=ph, amp=amp):
            s1 = 'R' if w == 'him' else 'L'; s2 = 'L' if w == 'him' else 'R'; S = z.j('upperarm01.' + s1); S2 = z.j('upperarm01.' + s2); sw = np.sin(ph) * amp
            k = .92 if w == 'her' else 1
            return {s1: dict(D, wrist=S + np.array([-sg * 2.1, -3.0 * k, .55]), pole=(sg * .7, -1, .5), fingers=(-sg * 1, -.25, 0), palm=(0, -1, 0), curl=42., thumb=20.), s2: dict(D, wrist=S2 + np.array([-sg * (.6 + 1.3 * sw), -4.35 * k, -.2]), pole=(sg, -.3, -.3), fingers=(-sg * (.3 + .3 * sw), -1, 0), palm=(0, 0, 1), curl=22.)}
        q = dict(head=(-4 if w == 'him' else -6, -10 * -sg * -1 if False else (-12 if w == 'him' else 12), 1.2 * np.sin(ph) * amp), torso=(4 * amp + 1, -8 if w == 'him' else 8, 0), anchor=(sg * d, 0, 0), legs=L, ground=0.0, eye=.12, smile=.35, sway=float(np.sin(ph) * amp)); q['armfn'] = arm; q['arms'] = {}; st[w] = q
    st['lanterns'] = lambda PZ: [PZ['him'].j('finger3-2.R') + np.array([.0, -1.05, 0]) + np.array([.10 * np.sin(t * 3.1), 0, .06 * np.sin(t * 2.3)]), PZ['her'].j('finger3-2.L') + np.array([0, -1.05, 0]) + np.array([.10 * np.sin(t * 3 + 1), 0, .06 * np.sin(t * 2.2)])]; return st
def end(t):
    st = close(14.0 + t); st['hair'] = [('kiss', 1.)]; g = -15.5
    for w in ('him', 'her'): st[w]['legs'] = {'L': (-5, 2, 0), 'R': (3, 1, 0)} if w == 'him' else {'L': (3, 3, 26), 'R': (-3, 6, 26)}; st[w]['sway'] = .3 * np.sin(1.3 * t)
    st['lanterns'] = lambda PZ: [np.array([-5.2, g + .55, 1.6]), np.array([5.4, g + .55, 2.2])]; return st
# cameras (dm). returns loc, pitch(deg), focal px at 1080 wide
F54 = 540 / math.tan(math.radians(27))
def cam_walk(t): k = ez(t / 11.6 * .92 + .0); d = 140 + (43 - 140) * k; return (0, 9.5 + .5 * k, d), 25 - 1.5 * k, F54
def cam_end(t): k = ez((t + .6) / 9.6); d = math.exp(math.log(46) + (math.log(330) - math.log(46)) * k); return (0, -15.5 + 10 + 62 * k**1.4, d), 25 - 9.5 * k, F54
def cam_close(t):
    if os.environ.get('ZOOM'): return (.065 + float(os.environ['ZOOM']), .6, 40), 0, 40 * 153.6 * 2.2
    z = .80 + .44 * ez(t / 15.5); return (.065, -.39 + .30 * ez(t / 14), 40), 0, 40 * 153.6 * z
def setcam(loc, pitch, F):   # level camera with lens shift, so people near the edges stay upright
    c = cam((loc[0], -loc[2], loc[1]), (loc[0], -loc[2] + 1, loc[1])); c.data.sensor_fit = 'HORIZONTAL'; c.data.sensor_width = 36; c.data.lens = 36 * F / 1080; c.data.shift_y = F * math.tan(math.radians(pitch)) / 1080 * (1080 / 1920 if 0 else 1); return c
def proj(p, loc, pitch, F): q = np.asarray(p, float) - loc; return [540 + F * q[0] / -q[2], 960 + F * math.tan(math.radians(pitch)) + F * -q[1] / -q[2], F / -q[2]]
def prime(mode):
    """Run the hair simulation once per key pose and remember it."""
    ks = {'close': [('apart', close(0.)), ('kiss', close(13.))], 'end': [('kiss', end(0.))], 'walk': [('walk', walk(5.))]}[mode]
    for k, st in ks:
        st['hair'] = [(k, 1.)]; st['capture'] = k; build(st, 64, 64, 1)
        if 'root_loc' not in CACHE: i = IX['head']; z = PZ['her']; CACHE['root_loc'] = (CACHE[('g', k)][2] - z.T[i]) @ z.G[i]
if __name__ == '__main__':
    A = sys.argv[1:]; mode, f0, f1, stp, sc, smp, od = A[0], int(A[1]), int(A[2]), int(A[3]), float(A[4]), int(A[5]), A[6]; os.makedirs(od, exist_ok=True)
    if mode != 'close': CFG.update(full=True, sub=2, pom=2500, hisn=5, hern=6, thick=1.7)
    prime(mode); print('primed', flush=True)
    for f in range(f0, f1, stp):
        fn = f'{od}/{f:04d}.png'
        if os.path.exists(fn): continue
        t = f / FPS; t0 = time.time(); st = {'close': close, 'walk': walk, 'end': end}[mode](t); C = {'close': cam_close, 'walk': cam_walk, 'end': cam_end}[mode](t)
        o = build(st, int(1080 * sc), int(1920 * sc), smp); t1 = time.time()
        if mode == 'close': lights(1, .28 * ez((t - 8.6) / 1.5) * (1 - .5 * ez((t - 11) / 3)))
        elif mode == 'walk': 
            lights(.0001)
            g = .35 + .65 * ez(t / 11); world((.03, .08, .085), .8 * g)
            for x in (-1, 1):
                X = x * dist(t); area((X + 6, -26, 34), (X, 0, 9), (.75, .9, 1), 5200 * g, 12); area((X - 16, 26, 36), (X, 0, 9), (.22, 1, .6), 9000 * g, 14); area((X + 16, 24, 32), (X, 0, 9), (.35, .75, 1), 6000 * g, 14)
        else: lights(.0001); world((.035, .09, .09), .9); area((8, -34, 14), (0, 0, -7), (.8, .92, 1), 15000, 14); area((-20, 24, 18), (0, 0, -7), (.22, 1, .6), 16000, 16); area((20, 24, 16), (0, 0, -7), (.35, .75, 1), 9000, 16)
        setcam(*C); L = {}
        if mode != 'close':
            gy = 0 if mode == 'walk' else -15.5; L = dict(lan=[proj(p, *C) for p in o.get('lan', [])], langround=[proj([p[0], gy, p[2]], *C) for p in o.get('lan', [])], feet=[proj([PZ[w].j('foot.' + s_)[0], gy, PZ[w].j('foot.' + s_)[2]], *C) + [float(PZ[w].j('foot.' + s_)[1] - gy)] for w in ('him', 'her') for s_ in 'LR'])
            if mode == 'end': print({w: round(float(PZ[w].body()[:13380, 1].min()), 2) for w in PZ})
        tmp = f'{od}/_{f:04d}.png'; render(tmp); os.rename(tmp, fn); json.dump(L, open(fn[:-3] + 'json', 'w')); print(f, round(t1 - t0, 1), round(time.time() - t1, 1), flush=True)
