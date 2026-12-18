// =============================================================
// 录像工具 tools/record.mjs 专用：给 MediaRecorder 录出来的 WebM 补上总时长。
// 浏览器的 MediaRecorder 边录边写，文件头里没有 Duration：播放器上看不到一共多长、进度条拖不动。
// 这里在 Segment → Info 里补一个 Duration（已经有就改它的值），别的字节原样不动。
//   import { fixWebmDuration } from './record/webm.mjs';
//   const out = fixWebmDuration(buf, 毫秒);   // 返回新的 Buffer
// =============================================================

// EBML 的元素号：长度看第一个字节最高的 1 在哪一位，元素号连同那一位一起算
function idAt(b, i) {
  let len = 1, mask = 0x80;
  while (len <= 4 && !(b[i] & mask)) { len++; mask >>= 1; }
  if (len > 4) throw new Error('WebM 里有读不懂的元素号（位置 ' + i + '）');
  return { len, id: b.readUIntBE(i, len) };
}
// EBML 的大小：长度规则同上，值去掉那一位；全是 1 表示“大小未知”（边录边写的 Segment、Cluster 就是这样）
function sizeAt(b, i) {
  let len = 1, mask = 0x80;
  while (len <= 8 && !(b[i] & mask)) { len++; mask >>= 1; }
  if (len > 8) throw new Error('WebM 里有读不懂的大小（位置 ' + i + '）');
  let v = b[i] & (mask - 1), all = v === mask - 1;
  for (let k = 1; k < len; k++) { v = v * 256 + b[i + k]; all = all && b[i + k] === 0xff; }
  return { len, v, unknown: all };
}
// 8 个字节长的大小
function size8(n) {
  const s = Buffer.alloc(8);
  s[0] = 0x01;
  s.writeUIntBE(n, 2, 6);
  return s;
}

const EBML = 0x1A45DFA3, SEGMENT = 0x18538067, INFO = 0x1549A966, DURATION = 0x4489, SCALE = 0x2AD7B1;

export function fixWebmDuration(buf, ms) {
  let i = 0;
  const h = idAt(buf, i);
  if (h.id !== EBML) throw new Error('不是 WebM 文件');
  const hs = sizeAt(buf, i + h.len);
  i += h.len + hs.len + hs.v;
  const s = idAt(buf, i);
  if (s.id !== SEGMENT) throw new Error('WebM 里找不到 Segment');
  const ss = sizeAt(buf, i + s.len);
  const segStart = i;
  let j = i + s.len + ss.len;
  while (j < buf.length) {
    const e = idAt(buf, j), es = sizeAt(buf, j + e.len), body = j + e.len + es.len;
    if (es.unknown) break;   // 到了大小未知的 Cluster 还没见到 Info
    if (e.id === INFO) {
      const end = body + es.v;
      let scale = 1000000, at = -1, atLen = 0;
      for (let k = body; k < end;) {
        const c = idAt(buf, k), cs = sizeAt(buf, k + c.len), cb = k + c.len + cs.len;
        if (c.id === SCALE) scale = buf.readUIntBE(cb, cs.v);
        if (c.id === DURATION) { at = cb; atLen = cs.v; }
        k = cb + cs.v;
      }
      const value = ms * 1000000 / scale;   // Duration 的单位是 TimecodeScale 纳秒
      if (at >= 0) {
        const out = Buffer.from(buf);
        if (atLen === 8) out.writeDoubleBE(value, at); else out.writeFloatBE(value, at);
        return out;
      }
      const dur = Buffer.alloc(11);
      dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88;   // Duration，大小 8
      dur.writeDoubleBE(value, 3);
      const content = Buffer.concat([buf.subarray(body, end), dur]);
      const out = Buffer.concat([buf.subarray(0, j + e.len), size8(content.length), content, buf.subarray(end)]);
      if (!ss.unknown) {   // Segment 写了大小的话，大小也跟着改（MediaRecorder 写的是“大小未知”，一般走不到这里）
        const grow = out.length - buf.length;
        if (ss.len !== 8) throw new Error('Segment 的大小不是 8 个字节长，没法改');
        size8(ss.v + grow).copy(out, segStart + s.len);
      }
      return out;
    }
    j = body + es.v;
  }
  throw new Error('WebM 里找不到 Info');
}
