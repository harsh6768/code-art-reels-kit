"""python final.py <outdir> [first last | list of frames] : assemble the Reel"""
import sys, os, math, json, numpy as np, cv2
sys.path.insert(0, '/home/user/aurora'); os.chdir('/home/user/aurora')
import couple as C, aurora2 as A
from PIL import ImageFont
os.chdir('/home/user/k3'); cv2.setNumThreads(1); W, H = 1080, 1920; FPS = 24; ez = lambda x: (lambda k: k * k * k * (k * (6 * k - 15) + 10))(min(1, max(0, x)))
N1, N2, N3, X1, X2 = 289, 337, 217, 12, 16; S2 = N1 - X1; S3 = S2 + N2 - X2; TOTAL = S3 + N3
F54 = 540 / math.tan(math.radians(27))
def cw(t): k = ez(t / 11.6 * .92); return (0, 9.5 + .5 * k, 140 + (43 - 140) * k), 25 - 1.5 * k, F54
def ce(t): k = ez((t + .6) / 9.6); d = math.exp(math.log(46) + (math.log(330) - math.log(46)) * k); return (0, -5.5 + 62 * k**1.4, d), 25 - 9.5 * k, F54
def zc(t): return .80 + .44 * ez(t / 15.5)
def proj(p, c): loc, pi, F = c; q = np.asarray(p, float) - loc; return 540 + F * q[0] / -q[2], 960 + F * math.tan(math.radians(pi)) - F * q[1] / -q[2], F / -q[2]
def prog(t): T1, T2 = 9.8, 11.6; v = 1 / (T1 + (T2 - T1) / 2); return v * t if t < T1 else 1 if t > T2 else v * T1 + v * ((t - T1) - (t - T1)**2 / (2 * (T2 - T1)))
def dist(t): return 5.4 + 47.6 * (1 - prog(t))
def load(p):
    i = cv2.imread(p, -1).astype(np.float32) / 65535; a = np.clip(i[..., 3:], 0, 1); i = np.dstack([i[..., :3] * a, a])
    return cv2.resize(i, (W, H), interpolation=cv2.INTER_CUBIC) if i.shape[1] != W else i
DIS = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def warp(i, fl): y, x = np.mgrid[0:H, 0:W].astype(np.float32); return cv2.remap(i, x + fl[..., 0], y + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def mid(a, b):
    g = lambda i: (np.clip(i[..., :3].mean(2) * .85 + .15 * (1 - i[..., 3]) + .0, 0, 1) * 255).astype(np.uint8); q = [cv2.resize(g(i), (W // 2, H // 2), interpolation=cv2.INTER_AREA) for i in (a, b)]
    f1 = cv2.resize(DIS.calc(q[0], q[1], None), (W, H)) * 2; f2 = cv2.resize(DIS.calc(q[1], q[0], None), (W, H)) * 2; return np.clip(.5 * warp(a, f2 * .5) + .5 * warp(b, f1 * .5), 0, 1.2)
def fig(m, f):
    p = lambda k: f'F/{m}/{k:04d}.png'
    if m == 'walk' or f % 2 == 0: return load(p(f))
    a, b = load(p(f - 1)), load(p(min(f + 1, N2 - 1 if m == 'close' else N3 - 1)))
    if m == 'close': return mid(a, b)
    c0, c1, c = ce((f - 1) / FPS), ce((f + 1) / FPS), ce(f / FPS); o = 0   # camera pull-back: exact zoom
    for i, q in ((a, c0), (b, c1)): x0, y0, s0 = proj((0, -8, 0), q); x1, y1, s1 = proj((0, -8, 0), c); k = s1 / s0; o = o + .5 * cv2.warpAffine(i, np.float32([[k, 0, x1 - k * x0], [0, k, y1 - k * y0]]), (W, H), flags=cv2.INTER_CUBIC)
    return np.clip(o, 0, 1.2)
def plate(m, f):
    r = lambda k: cv2.imread(f'bg/{m}_{k:04d}.jpg').astype(np.float32) / 255
    return r(f) if m != 'close' or f % 2 == 0 else .5 * (r(f - 1) + r(min(f + 1, N2 - 1)))
def blob(img, x, y, rx, ry, col, mode='add'):
    x0, x1, y0, y1 = int(max(0, x - 3 * rx)), int(min(W, x + 3 * rx + 1)), int(max(0, y - 3 * ry)), int(min(H, y + 3 * ry + 1))
    if x0 >= x1 or y0 >= y1: return
    g = np.exp(-((np.arange(x0, x1) - x) / rx)**2 / 2)[None] * np.exp(-((np.arange(y0, y1) - y) / ry)**2 / 2)[:, None]; g = g[..., None].astype(np.float32); s = img[y0:y1, x0:x1]
    if mode == 'add': s += g * np.array(col, np.float32)
    elif mode == 'lit': s *= 1 + g * np.array(col, np.float32); s += .10 * g * np.array(col, np.float32)
    else: s *= 1 - g * col
def prints(img, c, gy, d, k=1.0):
    """footprints left behind on the snow, from the start of the walk to distance d"""
    for sg in (-1, 1):
        n = 0; x = 57.
        while x > d + 1.0:
            z = (.95 if n % 2 else -.95) + (.0 if sg < 0 else .05); X, Y, s = proj((sg * x, gy, z), c); fo = max(.12, min(.6, (c[0][1] - gy) / (c[0][2] - z) * 1.5)); rx, ry = 1.05 * s, 1.05 * s * fo
            if 0 < X < W and rx > .25:
                a = min(1, (x - d - 1.0) / 2.5) * k; blob(img, X, Y, rx * .62, max(.5, ry * .52), .46 * a, 'dark'); blob(img, X, Y + ry * .95, rx * .6, max(.4, ry * .22), (.05 * a, .055 * a, .045 * a))
            x -= 2.5; n += 1
def ground(img, m, f, L):
    t = f / FPS; c = cw(t) if m == 'walk' else ce(t); gy = 0 if m == 'walk' else -15.5; prints(img, c, gy, dist(t) if m == 'walk' else 4.6)
    fo = max(.12, min(.7, (c[0][1] - gy) / c[0][2] * 1.3)); fl = 1 + .05 * math.sin(t * 9) + .04 * math.sin(t * 13.7)
    lg = L['langround']; near = .36 + .26 * min(1, abs(lg[0][0] - lg[1][0]) / lg[0][2] / 22) if len(lg) > 1 else .62
    for x, y, s in lg: pk = fl * L.get('pool', near); blob(img, x, y, 9.5 * s, 9.5 * s * fo, (.32 * pk, 1.25 * pk, 3.3 * pk), 'lit'); blob(img, x, y, 4 * s, 4 * s * fo, (.03 * pk, .13 * pk, .32 * pk))
    for x, y, s, h in L['feet']: blob(img, x, y, 2.2 * s, max(.6, 1.3 * s * fo), .60 * max(0, 1 - h / 4), 'dark')
    q = np.array([[p[0], p[1]] for p in L['feet']]); 
    for k in (0, 2): x, y = q[k:k + 2].mean(0); s = L['feet'][k][2]; blob(img, x + 1.2 * s, y + .3 * s, 3.4 * s, max(.8, 2.6 * s * fo), .28, 'dark')
def halo(img, L, t):
    fl = 1 + .05 * math.sin(t * 9) + .04 * math.sin(t * 13.7)
    for x, y, s in L['lan']: blob(img, x, y, 3.6 * s, 3.6 * s, (.06 * fl, .19 * fl, .36 * fl)); blob(img, x, y, 1.3 * s, 1.3 * s, (.12 * fl, .28 * fl, .42 * fl))
NOI = [cv2.GaussianBlur(np.random.default_rng(k).random((480, 270)).astype(np.float32), (0, 0), 9) for k in range(6)]; NOI = [(n - n.min()) / (n.max() - n.min()) for n in NOI]
def breath(t):
    """soft mist from both mouths before the kiss"""
    m = np.zeros((480, 270), np.float32); z = zc(t); a = ez((t - 2.8) / 3.6); y, x = np.mgrid[0:480, 0:270].astype(np.float32)
    for w, (ph, sg) in enumerate(((.25, 1), (1.95, -1))):
        for n in range(-1, 4):
            t0 = ph + 3.4 * n; u = (t - t0) / 2.5
            if not 0 < u < 1 or t0 > 7.2: continue
            mx = (-1.42 if sg > 0 else 1.42) * (1 - a) + (-.36 if sg > 0 else .36) * a; my = (.50 if sg > 0 else -.48) * (1 - a) + (.12 if sg > 0 else -.14) * a
            X = (540 + (mx - .065 + sg * (.12 + .95 * u**.6)) * 153.6 * z) / 4; Y = (960 - (my + .39 + .55 * u**1.4 - .05) * 153.6 * z) / 4; r = (.13 + .50 * u**.7) * 153.6 * z / 4
            m += np.exp(-(((x - X) / (r * 1.2))**2 + ((y - Y) / r)**2) / 1.3) * np.roll(NOI[(n + 3 * w) % 6], (int(-9 * u), int(12 * sg * u)), (0, 1))**1.5 * min(1, u * 7) * (1 - u)**1.3
    return cv2.resize(np.clip(m * 1.7, 0, .55), (W, H), interpolation=cv2.INTER_CUBIC)[..., None]
FR = ImageFont.truetype(A.FD + 'liberation/LiberationSerif-Regular.ttf', 72); FI = ImageFont.truetype(A.FD + 'liberation/LiberationSerif-Italic.ttf', 72)
def txt(lines): a = A.text_layer(lambda d: [A.centred(d, y, s, f, c) for y, s, f, c in lines]).astype(np.float32); a = a / 255 if a.max() > 2 else a; return a[..., :3][..., ::-1], a[..., 3:], (cv2.GaussianBlur(a[..., 3], (0, 0), 16) * .6)[..., None]
T1 = txt([(560, 'Some people', FR, (246, 250, 248, 255)), (650, 'feel like home.', FI, (255, 206, 150, 255))]); T2 = txt([(430, 'Send this to', FR, (246, 250, 248, 255)), (520, 'your person.', FI, (160, 250, 205, 255))])
mk = A.mark_layer().astype(np.float32); mk = mk / 255 if mk.max() > 2 else mk
def put(o, T, k): c, a, s = T; o = o * (1 - s * k); return o * (1 - a * k) + c * a * k
def shot(m, f, gt):
    bg = plate(m, f); i = fig(m, f); a = np.clip(i[..., 3:], 0, 1); fc = np.clip(i[..., :3], 0, 1.3); t = f / FPS; L = None
    if m != 'close':
        k = f if m == 'walk' or f % 2 == 0 else f - 1; L = json.load(open(f'F/{m}/{k:04d}.json'))
        if m == 'end':
            c = ce(t); g = -15.5; L['pool'] = .36; L['lan'] = [proj((-5.2, g + .55, 1.6), c), proj((5.4, g + .55, 2.2), c)]; L['langround'] = [proj((-5.2, g, 1.6), c), proj((5.4, g, 2.2), c)]
        ground(bg, m, f, L); o = bg * (1 - a) + fc * .96
    else:
        fc = fc * .94; fc = fc + .10 * fc * (1 - fc) * (fc - .45) * 4; so = cv2.resize(cv2.GaussianBlur(cv2.resize(bg, (270, 480), interpolation=cv2.INTER_AREA), (0, 0), 7), (W, H)); q = cv2.resize(a, (540, 960)); ab = cv2.resize(cv2.GaussianBlur(q, (0, 0), 3.5), (W, H))[..., None]; sh = cv2.resize(cv2.GaussianBlur(cv2.resize(a, (270, 480)), (0, 0), 10), (W, H))[..., None]
        o = bg * (1 - .22 * sh) * (1 - a) + fc + np.clip(1 - ab, 0, 1) * a * so * .55
    o = 1 - (1 - np.clip(o, 0, 1)) * (1 - np.clip(C.snow(20 + gt, 0)[..., ::-1] * (1 - a), 0, 1) * .9)
    if L: halo(o, L, t)
    if m == 'close': b = breath(t); o = o + (np.array([.93, .97, .92], np.float32) - o) * b
    br = cv2.resize(cv2.GaussianBlur(cv2.resize(np.clip(o - .62, 0, 1), (270, 480), interpolation=cv2.INTER_AREA), (0, 0), 3.5), (W, H)); o = 1 - (1 - np.clip(o, 0, 1)) * (1 - .5 * np.clip(br, 0, 1))
    if m == 'close': o = 1 - (1 - o) * (1 - np.clip(C.snow(20 + gt, 1)[..., ::-1], 0, 1) * .9)
    return o
def frame(n):
    gt = n / FPS; P = [('walk', n, N1), ('close', n - S2, N2), ('end', n - S3, N3)]; o = None
    for m, f, N in P:
        if 0 <= f < N:
            s = shot(m, f, gt); o = s if o is None else o * (1 - (lambda k: k * k * (3 - 2 * k))((f + 1) / ((X1 if m == 'close' else X2) + 1))) + s * (lambda k: k * k * (3 - 2 * k))((f + 1) / ((X1 if m == 'close' else X2) + 1))
    k = ez((gt - .7) / 1.1) * (1 - ez((gt - 4.6) / .9)); o = put(o, T1, k) if k > 0 else o
    te = (n - S3) / FPS; k = ez((te - 3.8) / 1.3); o = put(o, T2, k) if k > 0 else o
    o = o * (1 - mk[..., 3:] * .8) + mk[..., :3][..., ::-1] * mk[..., 3:] * .8; o = o * min(1, (n + 1) / 10) * min(1, (TOTAL - n) / 14); g = np.random.default_rng(n).normal(0, .0045, (H, W, 1)).astype(np.float32)
    return (np.clip(o + g, 0, 1) * 255 + .5).astype(np.uint8)
if __name__ == '__main__':
    od = sys.argv[1]; os.makedirs(od, exist_ok=True); a = list(map(int, sys.argv[2].split(','))) if ',' in sys.argv[2] else range(*map(int, sys.argv[2:5]))
    for n in a:
        fn = f'{od}/{n:04d}.jpg'
        if not os.path.exists(fn): cv2.imwrite(fn, frame(n), [1, 96])
