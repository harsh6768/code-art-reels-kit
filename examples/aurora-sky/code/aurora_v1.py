"""Procedural aurora Reel renderer (1080x1920). Usage:
  python3 aurora.py still <time_s> <out.jpg> [scale]
  python3 aurora.py render <start_frame> <end_frame> <outdir>
"""
import sys, math, os
import numpy as np
import cv2
from numba import njit, prange

W, H, FPS = 1080, 1920, 30
DUR = 21.0
XF = 0.6  # cross-fade seconds
SHOTS = [(0.0, 7.3), (7.0, 14.3), (14.0, 21.0)]  # A, B, C (overlaps = fades)


# ---------------------------------------------------------------- noise
@njit(fastmath=True, inline='always')
def hash2(ix, iy):
    n = (ix * 374761393 + iy * 668265263) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFFFF) / 16777215.0


@njit(fastmath=True, inline='always')
def vnoise(x, y):
    fx = math.floor(x); fy = math.floor(y)
    ix = int(fx); iy = int(fy)
    ux = x - fx; uy = y - fy
    ux = ux * ux * (3.0 - 2.0 * ux); uy = uy * uy * (3.0 - 2.0 * uy)
    a = hash2(ix, iy); b = hash2(ix + 1, iy)
    c = hash2(ix, iy + 1); d = hash2(ix + 1, iy + 1)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy


@njit(fastmath=True, inline='always')
def fbm(x, y, oct):
    s = 0.0; a = 0.5; n = 0.0
    for i in range(oct):
        s += a * vnoise(x, y); n += a
        x = x * 2.03 + 11.7; y = y * 2.03 - 5.3; a *= 0.5
    return s / n


@njit(fastmath=True, inline='always')
def sstep(a, b, x):
    t = (x - a) / (b - a)
    if t < 0.0: t = 0.0
    if t > 1.0: t = 1.0
    return t * t * (3.0 - 2.0 * t)


# ---------------------------------------------------------------- aurora
@njit(fastmath=True, inline='always')
def march(dx, dy, dz, t, rib, K, jit, out):
    """Accumulate aurora emission along a ray (camera at origin, y up)."""
    out[0] = 0.0; out[1] = 0.0; out[2] = 0.0
    if dy < 0.015:
        return
    H0 = 1.0; H1 = 2.5
    wgt = min(1.0 / dy, 5.0) / K * 2.2
    hz = sstep(0.015, 0.16, dy)
    nr = rib.shape[0]
    for k in range(K):
        hn = (k + jit) / K
        h = H0 + (H1 - H0) * hn
        s = h / dy
        x = s * dx; z = s * dz
        d2 = x * x + z * z
        if d2 > 400.0:
            break
        fade = math.exp(-math.sqrt(d2) * 0.085) * hz
        w1 = vnoise(x * 0.45 + 3.1, z * 0.45 - t * 0.035) - 0.5
        w2 = vnoise(x * 1.25 - 7.0 + t * 0.05, z * 1.25 + 2.0) - 0.5
        xw = x + w2 * 0.55
        for j in range(nr):
            z0 = rib[j, 0]; amp = rib[j, 1]; fr = rib[j, 2]; ph = rib[j, 3]
            sp = rib[j, 4]; wd = rib[j, 5]; br = rib[j, 6]
            cz = (z0 + amp * math.sin(xw * fr + ph + t * sp)
                  + 0.45 * amp * math.sin(xw * fr * 2.3 + ph * 1.7 - t * sp * 1.4)
                  + w1 * 1.5 * amp + w2 * 0.35 * amp)
            dd = (z - cz) / wd
            dd2 = dd * dd
            if dd2 > 40.0:
                continue
            core = math.exp(-dd2)
            halo = 0.11 * math.exp(-dd2 * 0.10)
            xs = xw + 0.35 * (z - z0)
            sl = vnoise(xs * 2.6 + j * 17.3 + t * 0.32, t * 0.11 + j * 3.0)
            sm = vnoise(xs * 9.0 - j * 9.1 - t * 0.5, z * 0.6 + t * 0.2)
            sf = vnoise(xs * 38.0 + j * 5.0 + t * 0.9, z * 1.7)
            stri = (0.18 + 1.5 * sl * sl) * (0.22 + 1.5 * sm * sm * sm) * (0.45 + 1.1 * sf * sf) * 1.5
            pulse = 0.62 + 0.38 * math.sin(xw * 0.7 - t * 1.05 + j * 2.1)
            hh = hn / (0.28 + 0.95 * sl + 0.25 * sm)
            prof = sstep(0.0, 0.035, hn) * math.exp(-3.6 * hh) * (1.0 - sstep(0.85, 1.0, hn))
            dens = (core * stri + halo * (0.5 + sl)) * pulse * br * prof * fade * wgt
            if dens < 1e-5:
                continue
            a = sstep(0.0, 0.11, hh)
            b = sstep(0.22, 0.85, hh)
            r = rib[j, 7] + (0.10 - rib[j, 7]) * a
            g = rib[j, 8] + (1.00 - rib[j, 8]) * a
            bl = rib[j, 9] + (0.42 - rib[j, 9]) * a
            r += (rib[j, 10] - r) * b
            g += (rib[j, 11] - g) * b
            bl += (rib[j, 12] - bl) * b
            out[0] += r * dens; out[1] += g * dens; out[2] += bl * dens


@njit(fastmath=True, parallel=True)
def aurora_pass(buf, cam, t, rib, K, lake, frame):
    h, w, _ = buf.shape
    F = cam[9]; cx = w * 0.5; cy = h * 0.5
    for y in prange(h):
        out = np.zeros(3, np.float32)
        for x in range(w):
            px = (x + 0.5 - cx); py = (cy - y - 0.5)
            dx = cam[0] * F + cam[3] * px + cam[6] * py
            dy = cam[1] * F + cam[4] * px + cam[7] * py
            dz = cam[2] * F + cam[5] * px + cam[8] * py
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + dz * dz)
            dx *= inv; dy *= inv; dz *= inv
            jit = hash2(x + frame * 131, y + frame * 71)
            mul = 1.0
            if dy < 0.0:
                if lake == 0:
                    buf[y, x, 0] = 0.0; buf[y, x, 1] = 0.0; buf[y, x, 2] = 0.0
                    continue
                az = math.atan2(dx, dz)
                dep = -dy
                rp = (fbm(az * 14.0 + t * 0.1, math.log(dep + 0.012) * 16.0 + t * 0.7, 3) - 0.5)
                rp2 = (vnoise(az * 60.0, math.log(dep + 0.012) * 60.0 - t * 1.4) - 0.5)
                dy = dep * (1.0 + 0.22 * rp + 0.05 * rp2) + 0.004
                dx += rp * 0.02 + rp2 * 0.006
                mul = 0.62 - 0.25 * sstep(0.0, 0.5, dep)
            march(dx, dy, dz, t, rib, K, jit, out)
            buf[y, x, 0] = out[0] * mul; buf[y, x, 1] = out[1] * mul; buf[y, x, 2] = out[2] * mul


# ---------------------------------------------------------------- stars
@njit(fastmath=True)
def splat_stars(img, cam, stars, t):
    h, w, _ = img.shape
    F = cam[9]; cx = w * 0.5; cy = h * 0.5
    for i in range(stars.shape[0]):
        sx = stars[i, 0]; sy = stars[i, 1]; sz = stars[i, 2]
        zc = sx * cam[0] + sy * cam[1] + sz * cam[2]
        if zc < 0.15:
            continue
        xc = sx * cam[3] + sy * cam[4] + sz * cam[5]
        yc = sx * cam[6] + sy * cam[7] + sz * cam[8]
        fx = cx + F * xc / zc; fy = cy - F * yc / zc
        if fx < -4 or fy < -4 or fx > w + 4 or fy > h + 4:
            continue
        mag = stars[i, 3] * (0.78 + 0.22 * math.sin(t * stars[i, 7] + stars[i, 8]))
        ext = sstep(0.0, 0.22, sy)  # dimmer near horizon
        mag *= ext
        sig = 0.62 + 0.5 * min(stars[i, 3], 3.0) ** 0.5 * 0.55
        rad = 2 if stars[i, 3] < 0.9 else 4
        ix = int(math.floor(fx)); iy = int(math.floor(fy))
        for yy in range(iy - rad, iy + rad + 1):
            if yy < 0 or yy >= h: continue
            for xx in range(ix - rad, ix + rad + 1):
                if xx < 0 or xx >= w: continue
                ddx = xx + 0.5 - fx; ddy = yy + 0.5 - fy
                g = math.exp(-(ddx * ddx + ddy * ddy) / (2.0 * sig * sig)) * mag / (sig * sig) * 0.5
                img[yy, xx, 0] += g * stars[i, 4]
                img[yy, xx, 1] += g * stars[i, 5]
                img[yy, xx, 2] += g * stars[i, 6]


# ---------------------------------------------------------------- landscape
@njit(fastmath=True, inline='always')
def wrap(a):
    while a > math.pi: a -= 2.0 * math.pi
    while a < -math.pi: a += 2.0 * math.pi
    return a


@njit(fastmath=True, inline='always')
def tree_cov(az, el, trees):
    """1 if (az, el) is covered by a pine silhouette."""
    for i in range(trees.shape[0]):
        top = trees[i, 1]; base = trees[i, 2]
        if el > top or el < base:
            continue
        da = abs(wrap(az - trees[i, 0])) * math.cos(el)
        w0 = trees[i, 3]
        if da > w0:
            continue
        u = (top - el) / (top - base)            # 0 at tip, 1 at base
        kk = trees[i, 4]
        saw = (u * kk + trees[i, 5]) % 1.0        # branch tiers
        tier = 0.42 + 0.58 * saw
        nz = vnoise(u * kk * 3.0 + i * 7.0, da / w0 * 6.0 + i)
        wdt = w0 * (u ** 0.85) * tier * (0.8 + 0.4 * nz)
        trunk = w0 * 0.045 * (0.3 + u)
        if da < wdt or da < trunk:
            return 1.0
    return 0.0


@njit(fastmath=True, inline='always')
def ridge(az, seed, f):
    n = fbm(az * f * 2.0 + seed, seed * 1.7, 5)
    r = 1.0 - abs(2.0 * vnoise(az * f + seed * 2.0, 4.2 + seed) - 1.0)
    r2 = 1.0 - abs(2.0 * vnoise(az * f * 2.7 + seed, 1.2 + seed) - 1.0)
    return 0.25 * n + 0.55 * r * r + 0.20 * r2


@njit(fastmath=True, parallel=True)
def compose(img, aur, cam, t, scene, trees, amb):
    """img holds stars on entry; composited HDR on exit."""
    h, w, _ = img.shape
    ah, aw, _ = aur.shape
    F = cam[9]; cx = w * 0.5; cy = h * 0.5
    sxs = aw / w; sys_ = ah / h
    for y in prange(h):
        for x in range(w):
            px = (x + 0.5 - cx); py = (cy - y - 0.5)
            dx = cam[0] * F + cam[3] * px + cam[6] * py
            dy = cam[1] * F + cam[4] * px + cam[7] * py
            dz = cam[2] * F + cam[5] * px + cam[8] * py
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + dz * dz)
            dx *= inv; dy *= inv; dz *= inv
            el = math.asin(dy); az = math.atan2(dx, dz)
            # bilinear aurora sample
            fx = (x + 0.5) * sxs - 0.5; fy = (y + 0.5) * sys_ - 0.5
            if fx < 0.0: fx = 0.0
            if fy < 0.0: fy = 0.0
            x0 = int(fx); y0 = int(fy)
            if x0 > aw - 2: x0 = aw - 2
            if y0 > ah - 2: y0 = ah - 2
            ux = fx - x0; uy = fy - y0
            if ux > 1.0: ux = 1.0
            if uy > 1.0: uy = 1.0
            ar = 0.0; ag = 0.0; ab = 0.0
            w00 = (1 - ux) * (1 - uy); w10 = ux * (1 - uy); w01 = (1 - ux) * uy; w11 = ux * uy
            ar = aur[y0, x0, 0] * w00 + aur[y0, x0 + 1, 0] * w10 + aur[y0 + 1, x0, 0] * w01 + aur[y0 + 1, x0 + 1, 0] * w11
            ag = aur[y0, x0, 1] * w00 + aur[y0, x0 + 1, 1] * w10 + aur[y0 + 1, x0, 1] * w01 + aur[y0 + 1, x0 + 1, 1] * w11
            ab = aur[y0, x0, 2] * w00 + aur[y0, x0 + 1, 2] * w10 + aur[y0 + 1, x0, 2] * w01 + aur[y0 + 1, x0 + 1, 2] * w11

            ela = abs(el)
            # night sky gradient + airglow near horizon
            g = math.exp(-ela * 3.2)
            sr = 0.004 + 0.016 * g + amb[0] * 0.05 * g
            sg = 0.007 + 0.034 * g + amb[1] * 0.05 * g
            sb = 0.020 + 0.050 * g + amb[2] * 0.05 * g
            # milky way band (great circle)
            mwn = dx * 0.55 + dy * 0.45 - dz * 0.70
            band = math.exp(-(mwn * mwn) / 0.035)
            if band > 0.01 and el > 0.0:
                mx = dx * 0.6 + dz * 0.5; my = dy * 0.8 - dx * 0.3
                n1 = fbm(mx * 5.0 + 9.0, my * 5.0, 5)
                n2 = fbm(mx * 13.0 - 4.0, my * 13.0 + 2.0, 4)
                dust = sstep(0.42, 0.7, n2)
                mw = band * (0.25 + 1.3 * n1 * n1) * (1.0 - 0.75 * dust * band) * 0.045
                sr += mw * 0.95; sg += mw * 0.9; sb += mw * 1.25
            cr = sr; cg = sg; cb = sb
            if el >= 0.0:
                cr += img[y, x, 0]; cg += img[y, x, 1]; cb += img[y, x, 2]
            cr += ar; cg += ag; cb += ab

            if scene == 0:
                # ---- mountains + lake
                refl = el < 0.0
                rip = 0.0
                e2 = el
                az2 = az
                if refl:
                    rip = fbm(az * 14.0 + t * 0.1, math.log(ela + 0.012) * 16.0 + t * 0.7, 3) - 0.5
                    e2 = ela * (1.0 + 0.22 * rip) + 0.004
                    az2 = az + rip * 0.02
                m_far = 0.05 + 0.25 * ridge(az2, 3.0, 2.6)
                m_near = 0.012 + 0.10 * ridge(az2, 11.0, 3.4) * (0.55 + 0.45 * math.sin(az2 * 1.3 + 1.0))
                hit = 0
                lr = 0.0; lg = 0.0; lb = 0.0
                if e2 < m_near:
                    hit = 1
                    dpt = (m_near - e2) / 0.10
                    tex = fbm(az2 * 60.0, e2 * 240.0, 4)
                    snow = sstep(0.35, 0.62, tex + 0.25 * (1.0 - dpt)) * (0.25 + 0.75 * sstep(0.0, 0.5, dpt + 0.2))
                    rim = math.exp(-dpt * 14.0)
                    lum = 0.010 + 0.050 * snow + 0.07 * rim
                    lr = lum * (0.35 + amb[0]); lg = lum * (0.55 + amb[1]); lb = lum * (0.75 + amb[2])
                elif e2 < m_far:
                    hit = 1
                    dpt = (m_far - e2) / 0.22
                    tex = fbm(az2 * 46.0 + 5.0 + e2 * 60.0, e2 * 70.0, 5)
                    snow = sstep(0.3, 0.6, tex + 0.3 * (1.0 - dpt))
                    rim = math.exp(-dpt * 10.0)
                    lum = 0.028 + 0.075 * snow + 0.10 * rim
                    lr = lum * (0.40 + amb[0]) + 0.010; lg = lum * (0.60 + amb[1]) + 0.022; lb = lum * (0.85 + amb[2]) + 0.035
                if hit == 0 and e2 < 0.03 and e2 < 0.012 + 0.016 * vnoise(az2 * 9.0, 1.0):
                    # far-shore tree line
                    tl = 0.012 + 0.010 * vnoise(az2 * 260.0, 2.0) + 0.008 * vnoise(az2 * 70.0, 5.0)
                    if e2 < tl:
                        hit = 1; lr = 0.004; lg = 0.008; lb = 0.010
                if hit == 1:
                    if refl:
                        k = 0.55 - 0.2 * sstep(0.0, 0.5, ela)
                        cr = lr * k + sr * 0.3; cg = lg * k + sg * 0.3; cb = lb * k + sb * 0.3
                    else:
                        cr = lr; cg = lg; cb = lb
                elif refl:
                    # water: reflected sky is already in aurora buffer; tint + glints
                    k = 0.6
                    gl = vnoise(az * 160.0, math.log(ela + 0.012) * 90.0 - t * 2.2)
                    gl = sstep(0.78, 1.0, gl) * 0.35
                    cr = sr * k + ar * (1.0 + gl); cg = sg * k + ag * (1.0 + gl); cb = sb * k + ab * (1.0 + gl) + 0.004
                # thin mist line at the shore
                mist = math.exp(-(el * el) / 0.00012) * 0.05
                cr += mist * (0.5 + amb[0]); cg += mist * (0.7 + amb[1]); cb += mist * (0.9 + amb[2])
            elif scene == 2:
                # ---- snowy hill + cabin
                gline = 0.035 + 0.05 * fbm(az * 2.2 + 4.0, 1.0, 3) + 0.05 * math.sin(az * 1.1 + 0.6)
                cabx = 0.60
                gcab = 0.035 + 0.05 * fbm(cabx * 2.2 + 4.0, 1.0, 3) + 0.05 * math.sin(cabx * 1.1 + 0.6)
                da = wrap(az - cabx)
                # far soft hills behind
                hl = gline + 0.05 + 0.06 * ridge(az, 21.0, 1.6)
                if el < hl:
                    dpt = (hl - el) / 0.08
                    lum = 0.022 + 0.05 * math.exp(-dpt * 8.0) + 0.03 * fbm(az * 30.0, el * 120.0, 3)
                    cr = lum * (0.4 + amb[0]); cg = lum * (0.6 + amb[1]); cb = lum * (0.9 + amb[2]) + 0.01
                # cabin
                cb0 = gcab - 0.004
                if abs(da) < 0.062 and el > cb0 and el < cb0 + 0.048:
                    plank = 0.6 + 0.4 * vnoise(da * 40.0, el * 420.0)
                    cr = 0.018 * plank; cg = 0.013 * plank; cb = 0.012 * plank
                    # window + door
                    if abs(da + 0.022) < 0.013 and el > cb0 + 0.016 and el < cb0 + 0.036:
                        fl = 0.9 + 0.1 * math.sin(t * 7.0) * vnoise(t * 3.0, 1.0)
                        cross = 1.0
                        if abs(da + 0.022) < 0.0012 or abs(el - (cb0 + 0.026)) < 0.0012:
                            cross = 0.15
                        cr = 1.9 * fl * cross; cg = 1.05 * fl * cross; cb = 0.32 * fl * cross
                    if abs(da - 0.026) < 0.009 and el < cb0 + 0.034:
                        cr = 0.010; cg = 0.007; cb = 0.006
                rf = cb0 + 0.048 + (0.074 - abs(da)) * 0.42
                if abs(da) < 0.074 and el >= cb0 + 0.044 and el < rf:
                    edge = rf - el
                    if edge < 0.008:   # snow on roof
                        s = 0.085 + 0.03 * vnoise(da * 200.0, 3.0)
                        cr = s * (0.5 + amb[0]); cg = s * (0.75 + amb[1]); cb = s * (1.0 + amb[2])
                    else:
                        cr = 0.012; cg = 0.010; cb = 0.010
                # chimney
                if abs(da - 0.03) < 0.006 and el >= cb0 + 0.05 and el < cb0 + 0.082:
                    cr = 0.012; cg = 0.010; cb = 0.010
                # snow ground
                if el < gline:
                    dpt = gline - el
                    tex = fbm(az * 50.0 / (1.0 + dpt * 6.0), dpt * 260.0 / (1.0 + dpt * 5.0), 4)
                    drift = fbm(az * 7.0, dpt * 30.0, 3)
                    lum = 0.045 + 0.06 * drift + 0.025 * tex + 0.05 * math.exp(-dpt * 30.0)
                    lum *= (1.0 - 0.45 * sstep(0.0, 0.6, dpt))
                    sp = hash2(int(az * 2600.0), int(dpt * 9000.0 / (1.0 + dpt * 6.0)))
                    spark = 0.0
                    if sp > 0.9975:
                        spark = 0.25 * (0.5 + 0.5 * math.sin(t * 5.0 + sp * 9000.0))
                    cr = lum * (0.45 + 1.1 * amb[0]) + spark
                    cg = lum * (0.70 + 1.1 * amb[1]) + spark
                    cb = lum * (1.00 + 1.1 * amb[2]) + spark
                    # warm window light spilling on the snow
                    wl = math.exp(-((da + 0.03) ** 2) / 0.004 - ((el - cb0 + 0.03) ** 2) / 0.0012) * 0.22
                    cr += wl * 1.0; cg += wl * 0.5; cb += wl * 0.12
                # window glow halo
                gh = math.exp(-((da + 0.022) ** 2 + (el - cb0 - 0.026) ** 2) / 0.0009) * 0.10
                cr += gh * 1.0; cg += gh * 0.5; cb += gh * 0.12

            if trees.shape[0] > 0 and tree_cov(az, el, trees) > 0.5:
                cr = 0.0035; cg = 0.006; cb = 0.008
            img[y, x, 0] = cr; img[y, x, 1] = cg; img[y, x, 2] = cb


# ---------------------------------------------------------------- scene setup
def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def camera(yaw, pitch, roll, fov_deg, w):
    cyw, syw, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    f = np.array([cp * syw, sp, cp * cyw])
    r = np.array([cyw, 0.0, -syw])
    u = np.array([-sp * syw, cp, -sp * cyw])
    cr, sr = math.cos(roll), math.sin(roll)
    r2 = r * cr + u * sr
    u2 = u * cr - r * sr
    F = (w * 0.5) / math.tan(math.radians(fov_deg) * 0.5)
    return np.array([*f, *r2, *u2, F], np.float32)


# ribbon rows: z0, amp, freq, phase, speed, width, bright, bottom rgb, top rgb
RIBS = [
    np.array([  # A: three layered curtains over the lake
        [1.9, 0.38, 0.85, 0.3, 0.30, 0.060, 1.45, 0.95, 0.25, 0.60, 0.50, 0.16, 0.95],
        [3.3, 0.55, 0.60, 2.1, -0.22, 0.085, 1.30, 0.10, 1.00, 0.40, 0.10, 0.55, 1.00],
        [5.6, 0.80, 0.42, 4.0, 0.18, 0.130, 1.5, 0.20, 0.90, 0.85, 0.85, 0.15, 0.55],
    ], np.float32),
    np.array([  # B: curtains overhead -> corona
        [-0.25, 0.30, 1.10, 0.9, 0.34, 0.050, 0.95, 1.00, 0.28, 0.62, 0.55, 0.15, 1.00],
        [0.45, 0.34, 0.90, 3.0, -0.28, 0.055, 0.90, 0.10, 1.00, 0.42, 0.12, 0.50, 1.00],
        [1.35, 0.45, 0.70, 5.2, 0.24, 0.070, 0.95, 0.15, 0.95, 0.80, 0.90, 0.14, 0.50],
        [-1.20, 0.40, 0.80, 1.7, -0.20, 0.065, 0.80, 0.10, 0.95, 0.55, 0.25, 0.30, 1.00],
    ], np.float32),
    np.array([  # C: curtains sweeping diagonally above the cabin
        [1.5, 0.36, 0.95, 1.2, 0.32, 0.055, 1.10, 0.10, 1.00, 0.42, 0.50, 0.15, 0.98],
        [2.6, 0.50, 0.66, 3.6, -0.24, 0.075, 1.05, 1.00, 0.26, 0.60, 0.90, 0.15, 0.50],
        [4.4, 0.70, 0.46, 0.4, 0.20, 0.110, 1.20, 0.18, 0.92, 0.85, 0.15, 0.40, 1.00],
    ], np.float32),
]
AMB = [np.array([0.10, 0.55, 0.38], np.float32),
       np.array([0.10, 0.5, 0.4], np.float32),
       np.array([0.12, 0.55, 0.40], np.float32)]


def make_trees(scene):
    rng = np.random.default_rng(40 + scene)
    rows = []
    if scene == 0:   # two big framing pines on the near shore + a few smaller
        rows.append([-0.47, 0.50, -1.0, 0.20, 26, 0.1])
        rows.append([-0.62, 0.30, -1.0, 0.16, 22, 0.5])
        rows.append([0.56, 0.36, -1.0, 0.17, 24, 0.7])
        rows.append([0.70, 0.56, -1.0, 0.22, 28, 0.3])
    elif scene == 1:  # ring of pines seen from below
        n = 11
        for i in range(n):
            az = i * 2 * math.pi / n + rng.uniform(-0.16, 0.16)
            top = rng.uniform(0.92, 1.24)
            rows.append([az, top, -0.3, rng.uniform(0.15, 0.22), rng.integers(22, 32), rng.uniform(0, 1)])
        for i in range(7):
            az = rng.uniform(0, 2 * math.pi)
            rows.append([az, rng.uniform(0.6, 0.85), -0.3, rng.uniform(0.10, 0.14), rng.integers(18, 26), rng.uniform(0, 1)])
    else:  # pines around the cabin
        for az, top, w0 in [(0.36, 0.20, 0.050), (0.44, 0.15, 0.040), (0.78, 0.23, 0.055),
                            (0.86, 0.16, 0.042), (0.93, 0.12, 0.034), (0.22, 0.11, 0.030),
                            (1.05, 0.19, 0.048), (0.05, 0.085, 0.024), (-0.06, 0.10, 0.028)]:
            rows.append([az, top, -0.05, w0, 18, rng.uniform(0, 1)])
    return np.array(rows, np.float32)


TREES = [make_trees(i) for i in range(3)]


def make_stars():
    rng = np.random.default_rng(7)
    n = 9000
    v = rng.normal(size=(n, 3)); v[:, 1] = np.abs(v[:, 1])
    # extra density along the milky way band
    m = rng.normal(size=(9000, 3)); m[:, 1] = np.abs(m[:, 1])
    m /= np.linalg.norm(m, axis=1, keepdims=True)
    nrm = np.array([0.55, 0.45, -0.70]); nrm /= np.linalg.norm(nrm)
    dist = m @ nrm
    m = m[np.abs(dist) < rng.uniform(0, 0.28, size=len(m))]
    v = np.vstack([v, m])
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    n = len(v)
    mag = 0.05 * (rng.pareto(1.45, n) + 0.25)
    mag = np.minimum(mag, 6.0)
    temp = rng.uniform(0, 1, n)
    col = np.stack([0.75 + 0.45 * temp, 0.85 + 0.1 * temp, 1.25 - 0.55 * temp], 1)
    tw = np.stack([rng.uniform(1.5, 6.0, n), rng.uniform(0, 6.28, n)], 1)
    return np.hstack([v, mag[:, None], col, tw]).astype(np.float32)


STARS = make_stars()


def shot_cam(i, u, t, w):
    """u = 0..1 progress within the shot."""
    e = ease(u)
    if i == 0:   # wide: slow pan across the lake with a gentle push-in
        return camera(math.radians(-13 + 26 * u), math.radians(21 + 3 * e), math.radians(0.0), 64 - 5 * u, w)
    if i == 1:   # straight up through the pines, slowly rotating
        return camera(math.radians(20 + 50 * u), math.radians(83 - 5 * u), math.radians(-6 * u), 74 - 4 * u, w)
    # tilt up from the cabin into the sky
    return camera(math.radians(33 - 5 * e), math.radians(11 + 37 * ease(u * 1.15)), math.radians(2 * e), 62, w)


def meteor(img, cam, t0, t):
    """short shooting star"""
    u = (t - t0) / 0.7
    if u < 0 or u > 1: return
    a = np.array([0.30, 0.80, 0.52]); b = np.array([0.05, 0.62, 0.78])
    h, w, _ = img.shape
    F = cam[9]
    for s in np.linspace(0, 1, 140):
        uu = u - s * 0.22
        if uu < 0: continue
        p = a + (b - a) * uu; p /= np.linalg.norm(p)
        zc = p @ cam[0:3]
        if zc < 0.1: continue
        x = w / 2 + F * (p @ cam[3:6]) / zc; y = h / 2 - F * (p @ cam[6:9]) / zc
        if 1 <= x < w - 2 and 1 <= y < h - 2:
            br = (1 - s) ** 2 * math.sin(math.pi * u) * 0.9
            img[int(y):int(y) + 2, int(x):int(x) + 2] += br * np.array([0.9, 1.0, 1.1], np.float32)


def render_shot(i, t, w, h, frame, K=56, asc=2 / 3):
    t0, t1 = SHOTS[i]
    u = (t - t0) / (t1 - t0)
    aw, ah = int(w * asc), int(h * asc)
    cam_a = shot_cam(i, u, t, aw)
    cam_f = shot_cam(i, u, t, w)
    aur = np.zeros((ah, aw, 3), np.float32)
    tt = t + i * 40.0
    aurora_pass(aur, cam_a, tt, RIBS[i], K, 1 if i == 0 else 0, frame)
    aur = cv2.GaussianBlur(aur, (0, 0), 0.7)
    img = np.zeros((h, w, 3), np.float32)
    stars = STARS
    if w != W:
        stars = STARS.copy(); stars[:, 3] *= (w / W) ** 1.2
    splat_stars(img, cam_f, stars, t)
    if i == 0: meteor(img, cam_f, 3.4, t)
    if i == 1: meteor(img, cam_f, 11.2 - 7.0 + 0.0, t - 7.0)
    compose(img, aur, cam_f, tt, i, TREES[i], AMB[i])
    return img


def grade(img, frame):
    h, w, _ = img.shape
    small = cv2.resize(img, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    b1 = cv2.GaussianBlur(small, (0, 0), 3.0 * w / 1080)
    b2 = cv2.GaussianBlur(small, (0, 0), 14.0 * w / 1080)
    bloom = cv2.resize(b1 * 0.10 + b2 * 0.12, (w, h), interpolation=cv2.INTER_LINEAR)
    x = img + bloom
    x = 1.0 - np.exp(-x * 1.75)
    x = np.power(np.clip(x, 0, 1), 1 / 2.2)
    # gentle contrast + saturation
    x = x * x * (3 - 2 * x) * 0.55 + x * 0.45
    l = x @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    x = l[..., None] + (x - l[..., None]) * 1.12
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v = 1.0 - 0.22 * (((xx / w - 0.5) * 1.1) ** 2 + ((yy / h - 0.5)) ** 2) * 2.0
    x *= v[..., None]
    rng = np.random.default_rng(frame)
    x += rng.normal(0, 0.006, (h, w, 1)).astype(np.float32)
    return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)


def render_time(t, w=W, h=H, frame=0):
    acc = None; wsum = 0.0
    for i, (t0, t1) in enumerate(SHOTS):
        if t < t0 or t >= t1: continue
        wt = 1.0
        if i > 0 and t < t0 + 0.3: wt = ease((t - t0) / 0.3)
        if i < len(SHOTS) - 1 and t > t1 - 0.3: wt = 1.0 - ease((t - (t1 - 0.3)) / 0.3)
        if wt <= 0.001: continue
        im = render_shot(i, t, w, h, frame)
        acc = im * wt if acc is None else acc + im * wt
        wsum += wt
    acc /= max(wsum, 1e-6)
    out = grade(acc, frame)
    # fade in / out
    f = min(1.0, t / 0.5, (DUR - t) / 0.5 + 0.02)
    if f < 1.0:
        out = (out.astype(np.float32) * ease(f)).astype(np.uint8)
    return out


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'still':
        t = float(sys.argv[2]); sc = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
        im = render_time(t, int(W * sc), int(H * sc), int(t * FPS))
        cv2.imwrite(sys.argv[3], im[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 92])
    else:
        a, b, out = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
        for fr in range(a, b):
            p = f'{out}/f{fr:04d}.jpg'
            if os.path.exists(p): continue
            im = render_time(fr / FPS, W, H, fr)
            cv2.imwrite(p + '.tmp.jpg', im[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 97])
            os.replace(p + '.tmp.jpg', p)
