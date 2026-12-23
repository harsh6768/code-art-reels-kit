import sys, os, math, numpy as np, cv2
sys.path.insert(0, '/home/user/aurora'); os.chdir('/home/user/aurora')
import couple as C
C.couple = lambda *a, **k: None; sf = C.snow; C.snow = lambda t, f: sf(t, 0) if not f else np.zeros((1920, 1080, 3), np.float32)
bg = C.frame()[:, :, ::-1].astype(np.float32) / 255
i = cv2.imread(sys.argv[1], -1).astype(np.float32) / 65535; i = cv2.resize(i, (1080, 1920), interpolation=cv2.INTER_AREA if i.shape[0] > 1920 else cv2.INTER_CUBIC) if i.shape[0] != 1920 else i
a = np.clip(i[..., 3:], 0, 1); f = np.clip(i[..., :3], 0, 1.2)
f = f * .94; f = f + .10 * f * (1 - f) * (f - .45) * 4                       # a touch of contrast
soft = cv2.GaussianBlur(cv2.resize(bg, (270, 480), interpolation=cv2.INTER_AREA), (0, 0), 7); soft = cv2.resize(soft, (1080, 1920))
ab = cv2.GaussianBlur(a, (0, 0), 7)[..., None]; wrap = np.clip(1 - ab, 0, 1) * a; f = f + wrap * soft * .55
sh = cv2.GaussianBlur(a, (0, 0), 40)[..., None]; o = bg * (1 - .22 * sh)
o = o * (1 - a) + f * a if len(sys.argv) > 3 else o * (1 - a) + np.where(a > 0, f, 0) * a
br = cv2.GaussianBlur(np.clip(o - .62, 0, 1), (0, 0), 14); o = 1 - (1 - np.clip(o, 0, 1)) * (1 - .5 * np.clip(br, 0, 1))
o = 1 - (1 - o) * (1 - np.clip(sf(20.0, 1)[..., ::-1], 0, 1) * .9)
g = np.random.default_rng(1).normal(0, .006, (1920, 1080, 1)).astype(np.float32)
cv2.imwrite(sys.argv[2], (np.clip(o + g, 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])
