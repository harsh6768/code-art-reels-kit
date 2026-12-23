"""Close silhouette of the couple, lit by the aurora behind them. python3 couple.py out.jpg"""
import sys, os, math, numpy as np, cv2
import aurora2 as A
W, H = 1080, 1920
SS = 2


def spline(P, closed=True, n=14):
    P = np.asarray(P, float); N = len(P); out = []
    for i in range(N if closed else N - 1):
        if closed: p0, p1, p2, p3 = P[i - 1], P[i], P[(i + 1) % N], P[(i + 2) % N]
        else: p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, N - 1)]
        u = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u**2 + (3 * p1 - p0 - 3 * p2 + p3) * u**3))
    if not closed: out.append(P[-1:])
    return np.vstack(out)


class Mask:
    def __init__(s): s.m = np.zeros((H * SS, W * SS), np.uint8)
    def poly(s, P, closed=True, smooth=True):
        q = spline(P) if smooth else np.asarray(P, float)
        cv2.fillPoly(s.m, [np.round(q * SS * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return s
    def tube(s, P, R):
        q = spline(np.column_stack([np.asarray(P, float), R]), closed=False, n=40)
        for x, y, r in q:
            cv2.circle(s.m, (int(x * SS * 16), int(y * SS * 16)), int(max(r, .3) * SS * 16), 255, -1, cv2.LINE_AA, 4)
        return s
    def get(s): return cv2.resize(s.m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


# profile facing +x; crown y=0, chin y=1
MAN = [(0.0, 0.0), (.2, .035), (.315, .13), (.365, .25), (.383, .355), (.360, .432), (.402, .520), (.458, .598), (.462, .622), (.440, .648), (.396, .664),
       (.408, .690), (.428, .722), (.404, .752), (.426, .788), (.412, .812), (.378, .842), (.392, .878), (.388, .922), (.335, .962), (.20, .930), (.04, .858), (-.075, .775), (-.13, .66), (-.33, .66), (-.42, .48), (-.37, .2), (-.2, .04)]
WOM = [(0.0, 0.0), (.18, .03), (.295, .12), (.345, .23), (.352, .33), (.326, .418), (.350, .495), (.412, .568), (.424, .590), (.408, .616), (.364, .634),
       (.378, .664), (.406, .700), (.380, .733), (.404, .768), (.388, .794), (.346, .826), (.356, .862), (.346, .902), (.295, .932), (.16, .888), (.02, .806), (-.07, .720), (-.12, .62), (-.33, .62), (-.42, .48), (-.37, .2), (-.2, .04)]


class Head:
    def __init__(s, lip, scale, ang, flip, prof):
        s.k, s.f, s.l = scale, flip, np.array(lip, float); a = math.radians(ang)
        s.R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        s.o = np.array([.413, .752] if prof is MAN else [.391, .733]); s.p = prof
    def __call__(s, P):
        q = (np.asarray(P, float) - s.o) * s.k; q[:, 0] *= s.f
        return q @ s.R.T + s.l


UNION = None


def shade(img, env, mask, base, rim=.42, depth=46, tex=None, amb=1.0, fade=None):
    """Inflate the mask to get normals, then light it with the blurred sky behind."""
    global UNION
    if UNION is not None: np.maximum(UNION, mask, out=UNION)
    ys, xs = np.where(mask > .01)
    if len(ys) == 0: return
    y0, y1, x0, x1 = max(ys.min() - 4, 0), min(ys.max() + 5, H), max(xs.min() - 4, 0), min(xs.max() + 5, W)
    m = mask[y0:y1, x0:x1]
    d = cv2.distanceTransform(np.pad((m > .5).astype(np.uint8), 1, mode='edge'), cv2.DIST_L2, 5)[1:-1, 1:-1]
    e = np.clip(d / depth, 0, 1); hgt = np.sqrt(1 - (1 - e)**2) * depth
    hgt = cv2.GaussianBlur(hgt, (0, 0), 3.0)
    if tex is not None: hgt = hgt + tex[y0:y1, x0:x1]
    gx = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, scale=1 / 8); gy = cv2.Sobel(hgt, cv2.CV_32F, 0, 1, scale=1 / 8)
    inv = 1 / np.sqrt(gx * gx + gy * gy + 1); nx, ny, nz = -gx * inv, -gy * inv, inv
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    L = cv2.remap(env, (xx + nx * 170) / 8, (yy + ny * 170 - 60) / 8, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    fres = np.clip(1 - nz, 0, 1)**2.3
    if fade is not None:
        fx, fy, fr = fade; f = np.clip((np.hypot(xx - fx, yy - fy) - fr) / 110, 0, 1); f = f * f * (3 - 2 * f); fres = fres * f
        if tex is not None: pass
    up = np.clip(.62 - .55 * ny, .12, 1.2)
    alb = np.array(base, np.float32) if np.ndim(base) == 1 else base[y0:y1, x0:x1]
    col = alb * light(nx, ny, nz, yy) * amb + L * (fres * up * 1.75 * rim)[..., None]
    a = m[..., None]
    img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - a) + col * a


KEY = np.array([-.42, -.50, .76]); KEY /= np.linalg.norm(KEY)


def light(nx, ny, nz, yy):
    k = np.clip((nx * KEY[0] + ny * KEY[1] + nz * KEY[2]) * 1.12 - .12, 0, 1)**1.25
    w = np.clip(nx * .25 + ny * .62 + nz * .55, 0, 1) * np.clip((yy - 900) / 1000, 0, 1)**1.4
    return (np.array([.030, .062, .072], np.float32) * (1 - .35 * ny)[..., None] + k[..., None] * np.array([.235, .228, .232], np.float32)
            + w[..., None] * np.array([.20, .10, .04], np.float32))


def bump(u, v, x, y, sx, sy, a=0.0):
    c, s_ = math.cos(a), math.sin(a); p, q = (u - x) * c + (v - y) * s_, -(u - x) * s_ + (v - y) * c
    return np.exp(-(p / sx)**2 - (q / sy)**2)


def face(img, env, h, prof, tone, man):
    """sculpted profile: features are modelled as height in head units, then lit like everything else"""
    global UNION, SS
    keep, SS = SS, 4
    m = Mask().poly(h(prof)).get()
    if UNION is not None: np.maximum(UNION, m, out=UNION)
    ys, xs = np.where(m > .01); y0, y1, x0, x1 = ys.min() - 4, ys.max() + 5, xs.min() - 4, xs.max() + 5
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    q = np.stack([xx - h.l[0], yy - h.l[1]], -1) @ h.R; u = q[..., 0] * h.f / h.k + h.o[0]; v = q[..., 1] / h.k + h.o[1]
    a = m[y0:y1, x0:x1]; B = lambda *p: bump(u, v, *p)
    mx, my = h.o; nxx, nyy = (.396, .664) if man else (.364, .634)      # mouth contact, base of the nose
    ex, ey = (.268, .440) if man else (.246, .438); er = .052 if man else .060   # closed eye centre, half width
    d = cv2.distanceTransform(np.pad((a > .5).astype(np.uint8), 1), cv2.DIST_L2, 5)[1:-1, 1:-1]
    e = np.clip(d / 78, 0, 1); z = cv2.GaussianBlur(np.sqrt(1 - (1 - e)**2) * 54, (0, 0), 4.5) / h.k
    w = 1.0 if man else .55
    z = z + .020 * B(.15, .575, .13, .070, -.25) - .014 * w * B(.12, .72, .10, .080) - .017 * w * B(ex + .035, ey - .028, .055, .034) + .012 * w * B(ex + .03, .345, .080, .024, .1)
    z += .017 * B(ex, ey - .006, er * .80, .030)
    z += .015 * B(nxx - .002, nyy - .024, .021, .019) - .009 * B(nxx - .027, nyy - .020, .010, .020, .3)
    z += .012 * B(mx - .034, my - .024, .038, .013, -.22) + .017 * B(mx - .032, my + .026, .036, .016, .12) - .008 * B(mx - .05, my + .002, .045, .008)
    z += -.009 * B(mx - .035, my + .072, .036, .014) + .012 * B(mx - .065, my + .135, .050, .038)
    if man: z += .007 * B(.05, .80, .15, .024, .42)
    z = (z * h.k).astype(np.float32); gx = cv2.Sobel(z, cv2.CV_32F, 1, 0, scale=1 / 8); gy = cv2.Sobel(z, cv2.CV_32F, 0, 1, scale=1 / 8)
    inv = 1 / np.sqrt(gx * gx + gy * gy + 1); nx, ny, nz = -gx * inv, -gy * inv, inv
    alb = np.array(tone, np.float32)[None, None] * np.ones(u.shape + (1,), np.float32)
    mix = lambda c, w: alb * (1 - w[..., None]) + np.array(c, np.float32) * w[..., None]
    alb = mix((.66, .235, .20), (.16 if man else .40) * B(.165, .600, .115, .070, -.25)); alb = mix((.66, .25, .21), .26 * B(nxx + .055, nyy - .055, .045, .035))
    if man:
        w = np.clip(1.1 * (B(.24, .885, .23, .10, .3) + .8 * B(.0, .72, .10, .15) + .5 * B(nxx - .01, nyy + .028, .045, .016)), 0, 1)
        g = cv2.GaussianBlur(np.random.default_rng(6).normal(0, 1, u.shape).astype(np.float32), (0, 0), .6); alb = mix((.15, .10, .085), w * np.clip(.34 + g * .20, 0, .6))
    else: alb = mix((.46, .20, .19), .50 * B(ex, ey - .020, er * .95, .020))
    loc = lambda P: np.int32((np.asarray(P) - [x0, y0]) * 16)
    def area(P, blur, c, w):
        k = np.zeros(u.shape, np.uint8); cv2.fillPoly(k, [loc(spline(h(P)))], 255, cv2.LINE_AA, 4); return mix(c, cv2.GaussianBlur(k, (0, 0), blur).astype(np.float32) / 255 * w)
    lc = (.50, .225, .185) if man else (.62, .135, .150); lw = .75 if man else .92; cx, cy = mx - .092, my - (.002 if man else .008)   # corner, hers lifted into a hint of a smile
    alb = area([(mx + .03, my - .034), (mx + .005, my - .040), (mx - .030, my - .030), (cx, cy), (mx - .045, my + .001), (mx + .02, my + .001)], 1.0, lc, lw)
    alb = area([(mx + .02, my), (mx - .045, my), (cx, cy + .001), (mx - .055, my + .034), (mx - .015, my + .047), (mx + .02, my + .036)], 1.0, lc, lw)
    ao = 1 - .30 * B(mx - .05, my, .05, .007) - .22 * B(nxx - .027, nyy - .012, .010, .018, .3) - .65 * B(nxx + .030, nyy - .006, .013, .0055, -.25) - .12 * B(ex + .04, ey - .028, .05, .02) - .16 * B(mx - .035, my + .060, .035, .010)
    ao -= .22 * np.clip((v - .84) / .12, 0, 1) * np.clip((.25 - u) / .3, 0, 1)
    L = cv2.remap(env, (xx + nx * 170) / 8, (yy + ny * 170 - 60) / 8, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    f = np.clip(1 - nz, 0, 1)**2.3; hv = np.array([KEY[0], KEY[1], KEY[2] + 1]); hv /= np.linalg.norm(hv); sp = np.clip(nx * hv[0] + ny * hv[1] + nz * hv[2], 0, 1)
    gl = .020 * sp**18 + .035 * B(.17, .555, .055, .022, -.25) + .045 * B(nxx + .050, nyy - .062, .012, .012) + .022 * B(ex, ey - .022, .030, .008) + (.03 if man else .11) * B(mx - .030, my + .022, .022, .007, .1) + (.012 if man else .035) * B(mx - .020, my - .026, .018, .004, -.25)
    lit = cv2.GaussianBlur(light(nx, ny, nz, yy).astype(np.float32), (0, 0), 1.6); lit = lit + np.array([.040, .014, .010], np.float32)   # light bleeding through skin
    col = alb * lit * np.array([1.12, 1, .96], np.float32) * np.clip(ao, .1, 1)[..., None] * 1.12 + L * (f * np.clip(.62 - .55 * ny, .12, 1.2) * 1.1)[..., None] + gl[..., None] * np.array([1, .92, .86], np.float32) * .8
    img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - a[..., None]) + col * a[..., None]

    def ink(M, c, w, blur=0):
        k = M.get(); k = cv2.GaussianBlur(k, (0, 0), blur) if blur else k; k = k[..., None] * m[..., None] * w; img[:] = img * (1 - k) + np.array(c, np.float32) * k
    lash = lambda w: (ex - er + 2 * er * w, ey + (.030 if man else .034) * math.sin(math.pi * (.08 + .84 * w)) - .006)     # w: 0 outer corner, 1 inner corner
    ink(Mask().tube(h([(ex - er * .9, ey - .020), (ex - .005, ey - .045), (ex + er * .85, ey - .022)]), [.4, 1.0, .5]), (.05, .022, .018), .5, .7)
    ink(Mask().tube(h([lash(w) for w in np.linspace(0, 1, 7)]), [.7, 1.2, 1.5, 1.5, 1.3, 1.0, .5]) if not man else Mask().tube(h([lash(w) for w in np.linspace(0, 1, 7)]), [.5, .9, 1.1, 1.1, 1.0, .8, .4]), (.006, .004, .005), .95)
    ln = Mask(); r = np.random.default_rng(14)
    for w in np.linspace(.02, .88, 19 if not man else 13):
        x, y = lash(w); g = (.036 if not man else .019) * (.75 + .35 * math.sin(math.pi * min(1, w * 1.1))) * r.uniform(.88, 1.08); sx = -.75 + 1.15 * w
        ln.tube(h([(x, y), (x + g * sx * .35, y + g * .55), (x + g * sx, y + g * .82)]), [.62, .48, .12])
    ink(ln, (.006, .004, .005), .9)
    bx, by, bh, bt = (.185, .352, .034, 3.0) if man else (.170, .340, .036, 1.9)
    arc = lambda w: (bx + .165 * w, by + .014 - bh * math.sin(math.pi * (.10 + .62 * (1 - (1 - w) ** 1.15))) * (1 - .35 * w))
    ink(Mask().tube(h([arc(w) for w in np.linspace(0, 1, 7)]), [.3, bt * .5, bt * .8, bt, bt * 1.1, bt * 1.1, bt * .7]), (.022, .014, .012), .55, 1.1)
    br = Mask()
    for i in range(80):
        w = r.uniform(.03, 1); x, y = arc(w); o = r.uniform(-1, 1) * bt * (.25 + .75 * min(1, w * 1.6)) / h.k
        br.tube(h([(x + .010, y + o + .005 + .004 * w), (x, y + o), (x - .013, y + o * .6 - .002)]), [.55, .5, .12])
    ink(br, (.014, .009, .008), .75)
    ink(Mask().tube(h([(mx, my), (mx - .040, my + .002), (mx - .075, my + .001), (cx - .006, cy - .002)]), [.8, 1.0, .9, .25]), (.060, .014, .016), .75, .5)
    SS = keep


def strands(root_fn, n, seed, r0=1.7):
    rng = np.random.default_rng(seed); M = Mask()
    for i in range(n):
        P = root_fn(i / max(n - 1, 1), rng)
        q = spline(P, closed=False, n=16); k = len(q)
        for j in range(k - 1):
            w = max(1, int(round(r0 * SS * (1 - j / k)**.6)))
            cv2.line(M.m, tuple(np.int32(q[j] * SS * 16)), tuple(np.int32(q[j + 1] * SS * 16)), 255, w, cv2.LINE_AA, 4)
    return M


def ribs(P, R, step=11, amp=2.6):
    """knit ridges running across a scarf"""
    t = np.zeros((H, W), np.float32); q = spline(np.column_stack([np.asarray(P, float), R]), closed=False, n=60)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))])
    for u in np.arange(0, s[-1], step):
        x, y, r = [np.interp(u, s, q[:, i]) for i in range(3)]; i = min(np.searchsorted(s, u), len(q) - 2)
        d = q[i + 1, :2] - q[max(i - 1, 0), :2]; d /= np.hypot(*d) + 1e-6; nn = np.array([-d[1], d[0]])
        a = np.array([x, y]) - nn * r + d * 5; b = np.array([x, y]) + nn * r + d * 5; c = np.array([x, y]) - d * 4
        cv2.polylines(t, [np.int32(spline([a, c, b], False, 8))], False, amp, 4, cv2.LINE_AA)
    return cv2.GaussianBlur(t, (0, 0), 1.6)


def folds(lines, amp=5):
    t = np.zeros((H, W), np.float32)
    for P in lines: cv2.polylines(t, [np.int32(spline(P, False, 12))], False, amp, 7, cv2.LINE_AA)
    return cv2.GaussianBlur(t, (0, 0), 5)


WR = None


def wrinkles():
    """soft cloth creases: stretched noise, computed once"""
    global WR
    if WR is None:
        r = np.random.default_rng(4); WR = np.zeros((H, W), np.float32)
        for sx, sy, a in ((46, 13, 9), (22, 7, 4)):
            n = cv2.GaussianBlur(r.normal(0, 1, (H, W)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy); WR += n / n.std() * a * .55
        M = cv2.getRotationMatrix2D((W / 2, H / 2), 24, 1.5); WR = cv2.warpAffine(WR, M, (W, H), borderMode=cv2.BORDER_REFLECT)
        r = np.random.default_rng(5).normal(0, 1, (H, W)).astype(np.float32); WR += cv2.GaussianBlur(r, (0, 0), 1.1) * .9
    return WR


def quilt(P, R, step):
    """puffer seams across a limb or torso"""
    t = np.zeros((H, W), np.float32); q = spline(np.column_stack([np.asarray(P, float), R]), closed=False, n=60)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))])
    for u in np.arange(step * .6, s[-1], step):
        x, y, r = [np.interp(u, s, q[:, i]) for i in range(3)]; i = min(np.searchsorted(s, u), len(q) - 2)
        d = q[i + 1, :2] - q[max(i - 1, 0), :2]; d /= np.hypot(*d) + 1e-6; nn = np.array([-d[1], d[0]]); c = np.array([x, y])
        cv2.polylines(t, [np.int32(spline([c - nn * r * 1.1, c + d * 9, c + nn * r * 1.1], False, 10))], False, -9, 5, cv2.LINE_AA)
    return cv2.GaussianBlur(t, (0, 0), 2.2) * .8 + cv2.GaussianBlur(t, (0, 0), 13) * 3.4


def neckt(L):
    t = np.zeros((H, W), np.float32)
    for P in L: cv2.polylines(t, [np.int32(spline(P, False, 12))], False, 12, 16, cv2.LINE_AA)
    return cv2.GaussianBlur(t, (0, 0), 9)


def line(P, a, w, b, closed=False):
    t = np.zeros((H, W), np.float32); cv2.polylines(t, [np.int32(spline(P, closed, 14))], closed, a, w, cv2.LINE_AA); return cv2.GaussianBlur(t, (0, 0), b)


def stitch(P, a=-3):
    t = np.zeros((H, W), np.float32); q = spline(P, False, 40); s_ = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    for u in np.arange(0, s_[-1], 11):
        p = [tuple(np.int32([np.interp(k, s_, q[:, 0]), np.interp(k, s_, q[:, 1])])) for k in (u, u + 6)]; cv2.line(t, *p, a, 2, cv2.LINE_AA)
    return cv2.GaussianBlur(t, (0, 0), .8)


def sleeve(P, R, at, seed, amp=11):
    """creases fanning out of the bent elbow and bunching along the arm"""
    r = np.random.default_rng(seed); t = np.zeros((H, W), np.float32); q = spline(np.column_stack([np.asarray(P, float), R]), closed=False, n=60)
    for i in range(24):
        near = i < 13; k = int(np.clip((at + r.normal(0, .07) if near else r.uniform(.12, .97)) * len(q), 3, len(q) - 4)); c, rad = q[k, :2], q[k, 2]
        d = q[k + 3, :2] - q[k - 3, :2]; d /= np.hypot(*d); n = np.array([-d[1], d[0]]) * (1 if r.random() < .5 else -1); sl = r.normal(0, .55); ln = r.uniform(.5, 1.25)
        L = [c - n * rad * .95, c - n * rad * (.95 - ln * .5) + d * rad * sl * .5, c - n * rad * (.95 - ln) + d * rad * sl]
        z = np.zeros_like(t); cv2.polylines(z, [np.int32(spline(L, False, 10))], False, 1.0, int(r.integers(5, 10)), cv2.LINE_AA); t += z * r.uniform(-1, .8) * amp
    return cv2.GaussianBlur(t, (0, 0), 4.2)


def couple(img, env, t=0.0):
    global UNION
    UNION = np.zeros((H, W), np.float32)
    sw = lambda k, p=0: math.sin(t * 1.3 * k + p)
    lip = (530, 900); K = 352
    mh = Head(lip, K, 17, 1, MAN); wh = Head((lip[0] - 9, lip[1] + 1), K * .93, 17, -1, WOM)
    coatM, coatW = (.040, .075, .135), (.135, .036, .055)
    skin, skinW = (.50, .295, .205), (.62, .385, .280); hairM, hairW = (.055, .040, .034), (.085, .042, .028)
    scM, scW = (.12, .16, .18), (.40, .045, .060); wr = wrinkles()
    # --- her body (long coat, waist, hem flaring)
    P = [(690, 1085), (745, 1048), (820, 1075), (880, 1140), (908, 1250), (888, 1370), (872, 1450), (902, 1600), (958, 1790), (1000, 1990), (560, 1990), (565, 1700), (585, 1500), (585, 1330), (615, 1180)]
    ct = wr * 1.0 + line([(772, 1200), (752, 1400), (770, 1640), (800, 1990)], -7, 4, 2) + stitch([(782, 1200), (762, 1400), (780, 1640), (810, 1990)]) + line([(610, 1560), (640, 1760), (650, 1990)], 10, 26, 14) + line([(860, 1560), (900, 1760), (930, 1990)], 12, 30, 15) + line([(700, 1600), (700, 1780), (715, 1990)], -11, 26, 15)
    pk = [(640, 1600), (742, 1588), (746, 1628), (642, 1642)]; ct += line(pk, -7, 4, 1.8, True) + stitch([(646, 1634), (740, 1620)])
    shade(img, env, Mask().poly(P).get(), coatW, depth=60, tex=ct)
    for c in ((694, 1614), (858, 1482), (826, 1490)): shade(img, env, Mask().poly([(c[0] + 11 * math.cos(a), c[1] + 11 * math.sin(a)) for a in np.arange(0, 6.2, .7)]).get(), (.12, .07, .05), .6, 9)
    neck = Mask().poly(np.vstack([wh([(.115, .845), (.0, .70), (-.30, .60)]), [(820, 1090), (665, 1100)]])).get()
    shade(img, env, neck, (.78, .450, .315), depth=50, amb=.6, tex=neckt([[(690, 940), (672, 1010), (668, 1080)]]))
    # --- her long hair streaming from under the hat
    def flow(u, r):
        g = 9 * sw(1, u * 4); a = wh([(.05 - .40 * u, .16 + .14 * u)])[0]
        b = wh([(-.12 - .31 * u, .84 + .03 * u)])[0]; k = r.random()
        c = b + [34 + 22 * u, 108 - 22 * u]; d = c + [6 + 44 * u + g, 112 - 10 * u + 10 * k]
        e = d + [40 + 26 * u + 1.5 * g, 92 - 22 * u + 30 * k]; f = e + [26 + 34 * k + 3 * g, 60 + 60 * k - 40 * u]
        return [a, b, c, d, e, f]
    under = Mask()
    for u in np.linspace(.05, .95, 9):
        q = np.array(flow(u, np.random.default_rng(1))); q[4:] += [0, 26 * math.sin(u * 9)]; under.tube(q, [18, 25, 26, 21, 11, 1])
    st = strands(flow, 210, 5, 1.7).get()
    # --- his body (puffer jacket)
    legs = Mask().poly([(196, 1600), (186, 1780), (196, 1990), (540, 1990), (548, 1780), (552, 1600)]).get()
    shade(img, env, legs, (.030, .038, .060), depth=70, tex=wr * 1.3)
    P = [(330, 1015), (255, 1050), (192, 1125), (164, 1260), (163, 1440), (156, 1560), (160, 1660), (190, 1716), (370, 1732), (545, 1716), (578, 1660), (588, 1480), (582, 1290), (552, 1160), (480, 1060), (410, 1010)]
    shade(img, env, Mask().poly(P).get(), coatM, depth=60, tex=wr * .9 + line([(214, 1475), (236, 1550), (286, 1620)], -9, 5, 1.6) + stitch([(226, 1470), (248, 1544), (296, 1612)]) + quilt([(330, 1080), (362, 1300), (370, 1500), (370, 1650)], [200, 230, 230, 230], 94))
    hq = [(172, 1690), (300, 1712), (440, 1712), (562, 1690)]; shade(img, env, Mask().tube(hq, [24, 27, 27, 24]).get(), coatM, .5, 22, ribs(hq, [30] * 4, 9, 2.5))
    neck = Mask().poly(np.vstack([mh([(.13, .90), (.02, .70), (-.20, .52), (-.36, .52)]), [(290, 1050), (450, 1080)]])).get()
    shade(img, env, neck, (.62, .335, .225), depth=60, amb=.62, tex=neckt([[(355, 850), (420, 960), (440, 1060)], [(330, 880), (340, 980), (350, 1050)]]))
    P = np.array([(812, 1070), (872, 1122 + 5 * sw(1)), (930, 1128 + 10 * sw(1.2, 1)), (985, 1176 + 16 * sw(1.3, 2))]); R = [26, 27, 25, 27]
    fr = Mask(); q = spline(P, False); d = q[-1] - q[-6]; d /= np.hypot(*d); n = np.array([-d[1], d[0]])
    for i in range(9):
        o = P[-1] + n * (i - 4) * 6.2 + d * 20; fr.tube([o, o + d * 20 + n * 3, o + d * (38 + 7 * (i % 3)) + [0, 10]], [2.8, 2.4, 1.0])
    shade(img, env, fr.get(), scW, .7, 5); shade(img, env, Mask().tube(P, R).get(), scW, .6, 20, ribs(P, R))
    P = np.array([(652, 1082), (735, 1106), (828, 1066)]); R = [34, 42, 34]; shade(img, env, Mask().tube(P, R).get(), scW, .6, 30, ribs(P, R))
    # --- heads: hers first, his in front
    shade(img, env, Mask().tube([(lip[0] - 2, lip[1] - 34), (lip[0], lip[1] - 8), (lip[0] - 4, lip[1] + 14)], [15, 13, 10]).get(), skin, 0, 30)
    face(img, env, wh, WOM, skinW, False)
    hairtex = cv2.GaussianBlur(strands(lambda u, r: np.array(flow(u, r)) + np.linspace(.3, 1, 6)[:, None] * [r.normal(0, 9), 0], 46, 21, 1.6).get(), (0, 0), 1.5) * 8
    fly = strands(lambda u, r: np.array(flow(u, r)) + np.linspace(0, 1, 6)[:, None] * r.normal(0, 42, 2), 30, 8, .75).get()
    keep = UNION; UNION = None; uh = under.get()
    shade(img, env, st * (1 - uh), hairW, .55, 9)
    UNION = keep; shade(img, env, uh, hairW, .9, 26, hairtex)
    # front lock beside her face
    lk = strands(lambda u, r: wh([(.20 - .10 * u, .24), (.145 - .10 * u, .40), (.07 - .10 * u, .58), (.01 - .11 * u, .74 + .06 * r.random()), (-.06 - .12 * u, .86 + .26 * r.random())]), 60, 12, 1.5).get()
    shade(img, env, lk, hairW, .75, 12, cv2.GaussianBlur(strands(lambda u, r: wh([(.20 - .1 * u, .24), (.145 - .1 * u, .40), (.07 - .1 * u, .58), (.01 - .11 * u, .77), (-.1 - .12 * u, .98)]), 12, 13, 1.6).get(), (0, 0), 1.3) * 8)
    # knitted hat with a turned-up brim and pom
    pc = wh([(-.20, -.20)])[0]; pr = np.random.default_rng(2); pom = Mask()
    for i in range(230):
        a, rr = pr.uniform(0, 6.283), 46 + pr.normal(0, 4); e = pc + rr * np.array([math.cos(a), math.sin(a)])
        cv2.line(pom.m, tuple(np.int32(pc * SS * 16)), tuple(np.int32(e * SS * 16)), 255, 4, cv2.LINE_AA, 4)
    pt = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 1, (H, W)).astype(np.float32), (0, 0), 2.2) * 22
    shade(img, env, pom.get(), scW, .8, 40, pt)
    hat = [(.345, .21), (.335, .06), (.22, -.07), (.03, -.14), (-.18, -.12), (-.36, .0), (-.475, .20), (-.475, .43), (-.2, .40), (.1, .30)]
    tx = np.zeros((H, W), np.float32)
    for v in np.linspace(-.46, .36, 22):
        cv2.polylines(tx, [np.int32(spline(wh([(v, .46 - .33 * (v + .47)), (v * .80 - .03, .10 - .1 * v), (v * .30 - .13, -.17)]), False, 12))], False, 5, 5, cv2.LINE_AA)
    shade(img, env, Mask().poly(wh(hat)).get(), scW, .7, 44, cv2.GaussianBlur(tx, (0, 0), 1.8))
    bp = wh([(.375, .215), (.12, .30), (-.18, .395), (-.485, .475)]); br = [23, 27, 27, 25]
    shade(img, env, Mask().tube(bp, br).get(), scW, .7, 20, ribs(bp, br, 12, 4))
    # --- his head
    face(img, env, mh, MAN, skin, True)
    ear = Mask().poly(mh([(-.03, .47), (-.10, .45), (-.135, .52), (-.115, .61), (-.06, .66), (-.03, .60)])).get()
    hair = Mask().poly(mh([(.335, .175), (.375, .115), (.392, .02), (.335, -.075), (.19, -.125), (.0, -.12), (-.20, -.065), (-.37, .06), (-.455, .26), (-.448, .48), (-.40, .62), (-.32, .70), (-.215, .66), (-.155, .54), (-.125, .44), (-.055, .425), (-.032, .50), (-.018, .52), (-.004, .44), (.005, .34), (.05, .25), (.14, .20), (.25, .185)])).get()
    def comb(u, r):
        g = .30 + .73 * u + .01 * r.normal(); c = np.array([-.02, .50]); w = r.normal(0, .008, 2)
        Q = np.array([(.350, .13), (.375, .02), (.29, -.075), (.09, -.115), (-.14, -.075), (-.32, .06), (-.42, .27), (-.42, .50), (-.36, .66)])
        return mh(c + (Q - c) * g + np.linspace(0, 1, 9)[:, None] * w)
    inner = strands(comb, 58, 10, 1.3).get(); lkm = Mask(); rr = np.random.default_rng(23)
    for i in range(2, 6):      # separate locks breaking the outline of the quiff
        w = i / 14; b = np.array([.36 - .50 * w, .03 - .14 * math.sin(1.5 * min(1, w * 1.7 + .12))]); ln = rr.uniform(.035, .06)
        lkm.tube(mh([b + [.05, .055], b + [.018, .004], b + [-.030, -.020 - .2 * ln], b + [-.030 - ln, -.012 - .10 * ln]]), [9, 8, 4.5, .4])
    hs = lkm.get()
    shade(img, env, np.maximum(hair, hs), hairM, .75, 34, cv2.GaussianBlur(inner * hair, (0, 0), 1.1) * 7)
    et = np.zeros((H, W), np.float32)
    cv2.polylines(et, [np.int32(spline(mh([(-.045, .49), (-.085, .475), (-.112, .525), (-.098, .60), (-.065, .64)]), False))], False, -9, 6, cv2.LINE_AA); cv2.polylines(et, [np.int32(spline(mh([(-.05, .53), (-.078, .55), (-.062, .595)]), False))], False, -10, 9, cv2.LINE_AA)
    shade(img, env, ear, (.70, .345, .235), .8, 12, cv2.GaussianBlur(et, (0, 0), 2.2))
    P = np.array([(272, 1012), (345, 1056), (430, 1076), (498, 1066)]); R = [34, 45, 44, 32]
    shade(img, env, Mask().tube(P, R).get(), scM, .6, 32, ribs(P, R, 13))
    # --- his arm round her waist, gloved hand spread on her back
    glove(img, env, (752, 1408), -5, 1.12, (.05, .045, .045), wr)
    P = [(272, 1150), (282, 1290), (345, 1410), (480, 1452), (630, 1438), (748, 1412)]; R = [80, 76, 72, 58, 48, 39]
    shade(img, env, Mask().tube(P, R).get(), coatM, .55, 50, quilt(P, R, 62) + wr * .7 + sleeve(P, R, .42, 3, 9), fade=(262, 1120, 60))
    # --- her arm up, mitten resting on his cheek
    P = [(805, 1178), (742, 1222), (655, 1206), (560, 1118), (492, 1040)]; R = [66, 62, 54, 43, 33]
    mitt(img, env, (470, 1008), 236, .98, scW)
    shade(img, env, Mask().tube(P, R).get(), coatW, .55, 44, wr * .9 + sleeve(P, R, .40, 8, 14), fade=(818, 1165, 55))
    P, R = [(500, 1050), (474, 1016)], [37, 35]; shade(img, env, Mask().tube(P, R).get(), scW, .6, 18, ribs(P, R, 9, 3))
    # --- one continuous rim of sky light around both of them
    U = UNION; UNION = None
    d = cv2.distanceTransform((U > .5).astype(np.uint8), cv2.DIST_L2, 5); g = cv2.GaussianBlur(U, (0, 0), 7)
    nx, ny = -cv2.Sobel(g, cv2.CV_32F, 1, 0), -cv2.Sobel(g, cv2.CV_32F, 0, 1); l = np.hypot(nx, ny) + 1e-5; nx /= l; ny /= l
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    L = cv2.remap(env, (xx + nx * 120) / 8, (yy + ny * 120 - 70) / 8, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    w = np.exp(-(d / 5.5)**1.3) * U * np.clip(.75 - .6 * ny, .1, 1.3) * np.clip((H + 60 - yy) / 700, 0, 1)
    img += L * w[..., None] * 1.5


def glove(img, env, o, ang, k, col, wr):
    a = math.radians(ang); Rm = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]) * k
    T = lambda P: np.asarray(P, float) @ Rm.T + o
    M = Mask().poly(T([(-30, -30), (20, -36), (52, -32), (60, 4), (46, 36), (0, 36), (-30, 28)]))
    for y, l, b in ((25, 50, 10), (9, 64, 6), (-8, 66, 2), (-24, 56, -4)): M.tube(T([(34, y), (34 + l * .5, y + b * .4), (34 + l, y + b * 1.4)]), [12 * k, 11.5 * k, 9 * k])
    M.tube(T([(-6, -28), (20, -48), (50, -58)]), [13 * k, 12 * k, 9.5 * k])
    g = np.zeros((H, W), np.float32)
    for y, b in ((17, 8), (0, 4), (-17, -1)): cv2.polylines(g, [np.int32(T([(40, y), (66, y + b * .5), (96, y + b * 1.3)]))], False, -7, 4, cv2.LINE_AA)
    shade(img, env, M.get(), col, .55, 16, cv2.GaussianBlur(g, (0, 0), 2) + wr * .3)


def mitt(img, env, o, ang, k, col):
    a = math.radians(ang); Rm = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]) * k
    T = lambda P: np.asarray(P, float) @ Rm.T + o
    M = Mask().poly(T([(-20, -30), (30, -38), (84, -36), (118, -16), (122, 10), (98, 31), (40, 36), (-20, 30)]))
    M.tube(T([(18, 26), (46, 50), (78, 56)]), [17 * k, 17 * k, 13 * k])
    P = T([(-20, 0), (50, 0), (125, 0)]); shade(img, env, M.get(), col, .6, 26, ribs(P, [60, 60, 60], 9, 2.6))


def background(t=20.0, yaw=24, pitch=25, fov=54):
    cf = A.camera(math.radians(yaw), math.radians(pitch), 0, fov, W); aw, ah = W * 2 // 3, H * 2 // 3
    ca = A.camera(math.radians(yaw), math.radians(pitch), 0, fov, aw)
    rib, _ = A.ribs_at(17.0); rib[:, 6] *= 1.3; rib[:, 10:13] *= [2.3, .85, 1.6]; rib[1::2, 7] *= 1.3
    aur = np.zeros((ah, aw, 3), np.float32); A.aurora_pass(aur, ca, t + 80, rib, 56, 0, 0); aur = cv2.GaussianBlur(aur, (0, 0), 1.2)
    img = np.zeros((H, W, 3), np.float32); A.splat_stars(img, cf, A.STARS, t)
    A.compose(img, aur, cf, t + 80, 2, A.TREES2, np.array([.12, .55, .40], np.float32))
    return img


def snow(t, front):
    r = np.random.default_rng(11); sn = np.zeros((H, W), np.float32)
    for i in range(190):
        z = r.random()**2.2; near = i % 6 == 0; x, y = r.random() * W, (r.random() * H + t * (60 + 150 * z)) % H; x = (x + 26 * math.sin(t * .7 + i) + t * 22 * z) % W
        if near != bool(front) or (near and math.hypot(x - 540, y - 860) < 340): continue
        q = np.zeros((64, 64), np.float32); rad = 1.3 + 8.5 * z; cv2.circle(q, (512, 512), int(rad * 16), 1, -1, cv2.LINE_AA, 4); q = cv2.GaussianBlur(q, (0, 0), .6 + 1.9 * z) * (.42 - .30 * z)
        x0, y0 = int(x) - 32, int(y) - 32; a, b, c, d = max(x0, 0), min(x0 + 64, W), max(y0, 0), min(y0 + 64, H)
        if a < b and c < d: sn[c:d, a:b] += q[c - y0:d - y0, a - x0:b - x0]
    return sn[..., None] * np.array([.55, .8, .75], np.float32)


def frame(t=20.0, **k):
    c = f'bg_{t}_{sorted(k.items())}.npy'
    if not os.path.exists(c): np.save(c, background(t, **k))
    img = np.load(c)
    soft = cv2.GaussianBlur(img, (0, 0), 9); g = np.clip((np.arange(H) - 1130) / 200, 0, 1)[:, None, None].astype(np.float32)
    img = img * (1 - g) + soft * g
    env = cv2.GaussianBlur(cv2.resize(img, (W // 8, H // 8), interpolation=cv2.INTER_AREA), (0, 0), 7) * 1.5 + np.array([.03, .06, .06], np.float32)
    img = img + snow(t, 0)
    couple(img, env, t)
    img += snow(t, 1)
    o = A.grade(img, int(t * 30)).astype(np.float32) / 255
    o = o * .72 + o * o * (3 - 2 * o) * .28; l = o @ np.array([.2126, .7152, .0722], np.float32)
    o = l[..., None] + (o - l[..., None]) * 1.16
    return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)


if __name__ == '__main__':
    cv2.imwrite(sys.argv[1], frame()[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 94])
