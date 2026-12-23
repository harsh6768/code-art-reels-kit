import gzip, json, numpy as np
A = '/home/user/ara3d-data/package/assets/'
T = dict(Float32Array='<f4', Uint32Array='<u4', Uint16Array='<u2', Int16Array='<i2', Uint8Array='u1')
def pack(f):
    b = gzip.decompress(open(A + f, 'rb').read()); n = int.from_bytes(b[4:8], 'little'); m = json.loads(b[8:8 + n]); d = b[8 + n:]
    return m['meta'], {a['name']: np.frombuffer(d, T[a['type']], a['length'], a['offset']) for a in m['arrays']}
class MH:
    def __init__(s):
        s.bm, s.b = pack('base.pack'); m, a = pack('targets.pack'); s.t = m['targets']; s.a = a
    def target(s, n):
        o, c, q = s.t[n]; r = np.zeros((s.bm['vertexCount'], 3), np.float32); i = np.cumsum(s.a['idx'][o:o + c].astype(int))
        for k, ax in enumerate('xyz'):
            v = np.cumsum(s.a[ax + 'lo'][o:o + c].astype(np.int64) + (s.a[ax + 'hi'][o:o + c].astype(np.int64) << 8)).astype(np.int64) & 65535
            r[i, k] = np.where(v > 32767, v - 65536, v) * q
        return r
