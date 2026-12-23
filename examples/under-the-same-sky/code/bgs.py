"""python bgs.py <walk|close|end> <first> <last> <step> : sky and snow plates"""
import sys, os, math, numpy as np, cv2
sys.path.insert(0, '/home/user/aurora'); os.chdir('/home/user/aurora')
import aurora2 as A
W, H = 1080, 1920; OUT = '/home/user/k3/bg'
ez = lambda x: (lambda k: k * k * k * (k * (6 * k - 15) + 10))(min(1, max(0, x)))
def plan(mode, t):
    if mode == 'walk': return t, 2.6 + 10.6 * (t / 12)**1.15, 25 - 1.5 * ez(t / 11.6 * .92), 54, .75 + .25 * ez(t / 12)
    if mode == 'close': return 11.5 + t, 13.2 + 1.6 * ez(t / 8) + 2.2 * ez((t - 8.4) / 2.2), 25, 54 - 4 * ez(t / 15), 1 + .22 * ez((t - 8.4) / 1.8) * (1 - .4 * ez((t - 11) / 3))
    return 25 + t, 17.0 + 1.5 * t / 9, 25 - 9.5 * ez((t + .6) / 9.6), 54, 1.12 - .08 * t / 9
def plate(mode, t):
    g, T, pitch, fov, k = plan(mode, t); y, p = math.radians(24), math.radians(pitch); cf = A.camera(y, p, 0, fov, W); aw, ah = W // 2, H // 2; ca = A.camera(y, p, 0, fov, aw)
    rib, tot = A.ribs_at(T); rib = rib.copy(); rib[:, 6] *= 1.3 * k; rib[:, 10:13] *= [2.3, .85, 1.6]; rib[1::2, 7] *= 1.3
    aur = np.zeros((ah, aw, 3), np.float32); A.aurora_pass(aur, ca, g + 80, rib, 52, 0, 0); aur = cv2.GaussianBlur(aur, (0, 0), .9)
    img = np.zeros((H, W, 3), np.float32); A.splat_stars(img, cf, A.STARS, g); q = .35 + .65 * tot
    A.compose(img, aur, cf, g + 80, 2, A.TREES2, np.array([.12, .55, .40], np.float32) * q)
    if mode == 'close': soft = cv2.GaussianBlur(cv2.resize(img, (W // 2, H // 2), interpolation=cv2.INTER_AREA), (0, 0), 4.5); soft = cv2.resize(soft, (W, H)); m = np.clip((np.arange(H) - 1130) / 200, 0, 1)[:, None, None].astype(np.float32); img = img * (1 - m) + soft * m
    o = A.grade(img, int(g * 24)).astype(np.float32) / 255; o = o * .72 + o * o * (3 - 2 * o) * .28; l = o @ np.array([.2126, .7152, .0722], np.float32); o = l[..., None] + (o - l[..., None]) * 1.16
    return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)[:, :, ::-1]
if __name__ == '__main__':
    m, a, b, s = sys.argv[1], *map(int, sys.argv[2:5]); os.makedirs(OUT, exist_ok=True)
    for f in range(a, b, s):
        fn = f'{OUT}/{m}_{f:04d}.jpg'
        if not os.path.exists(fn): cv2.imwrite(OUT + f'/_{m}{f}.jpg', plate(m, f / 24), [1, 97]); os.rename(OUT + f'/_{m}{f}.jpg', fn)
