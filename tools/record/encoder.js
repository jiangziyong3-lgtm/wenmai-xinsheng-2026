// =============================================================
// 录像工具 tools/record.mjs 专用，在浏览器的空白页里执行（record.mjs 读这个文件、用远程调试塞进页面，不是网站的文件）。
// 把收到的 JPEG 画面按真实时间一帧帧画到 canvas 上，用 canvas.captureStream + MediaRecorder 录成 WebM；
// 再把做好的 WebM 放进 <video>，跳到几个时刻取画面，拼成一张分镜图。
//   __rec.init(w, h, fps, bitsPerSecond)  → 用的格式（'video/webm;codecs=vp9' 等）
//   __rec.push([{ at, b64 }])            画面先全部存进来（at：在视频里第几毫秒出现；JPEG 原样存，播的时候才解码）
//   __rec.start(总毫秒)  __rec.elapsed()  开始按真实时间播、录；从开始录到现在多少毫秒；录到总毫秒就自己停
//   __rec.finish()                       等录完 → { bytes, mime, drawn, dark: [[开始毫秒, 结束毫秒], …], lag }
//                                        dark：很暗、像黑屏的几段；lag：画面最多比该出现的时刻晚了多少毫秒（解码跟不上时）
//   __rec.read(起, 长)                   录好的 WebM 的一段，base64
//   __rec.load(b64)  __rec.sheet(items)  拼分镜图：items = [{ t: 秒, label }]，cols 列 → { png: base64, light: [每格平均亮度] }
// =============================================================
window.__rec = (() => {
  let W = 1280, H = 720, cv, ctx, rec, mime = '', chunks = [], blob = null, total = 0, t0 = 0, running = false;
  let all = [], idx = 0, cur = null, drawn = 0, stopped = null, lag = 0;
  const pending = new Map();   // 第几帧 → { bmp }：提前解码好的后面几帧
  const want = k => {
    if (k >= all.length || pending.has(k)) return;
    const e = { bmp: null };
    createImageBitmap(all[k].blob).then(b => { e.bmp = b; });
    pending.set(k, e);
  };
  const tiny = document.createElement('canvas');
  tiny.width = 32; tiny.height = 18;
  const tctx = tiny.getContext('2d', { willReadFrequently: true });
  const dark = [];   // 很暗的画面出现在哪几段（毫秒）
  let darkFrom = -1;

  const lightOf = img => {
    tctx.drawImage(img, 0, 0, 32, 18);
    const d = tctx.getImageData(0, 0, 32, 18).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return s / (d.length / 4);
  };

  const toBlob = b64 => {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: 'image/jpeg' });
  };

  function tick() {
    if (!running) return;
    const el = performance.now() - t0;
    let changed = false;
    for (let k = idx; k < idx + 6; k++) want(k);
    while (idx < all.length && all[idx].at <= el) {
      const e = pending.get(idx);
      if (!e || !e.bmp) break;   // 还没解码好：下一拍再换
      lag = Math.max(lag, el - all[idx].at);
      if (cur) cur.close();
      cur = e.bmp;
      pending.delete(idx);
      idx++;
      changed = true;
      want(idx + 5);
    }
    if (cur) {
      ctx.drawImage(cur, 0, 0, W, H);   // 每一拍都重画：captureStream 才会按 30 帧/秒出帧
      if (changed) {
        drawn++;
        const l = lightOf(cur), at = all[idx - 1].at;   // 平均亮度 0–255；结算页的深色底约 14，真黑屏是 0–3
        if (l < 6 && darkFrom < 0) darkFrom = at;
        if (l >= 6 && darkFrom >= 0) { dark.push([darkFrom, at]); darkFrom = -1; }
      }
    }
    if (el >= total) {
      running = false;
      if (darkFrom >= 0) dark.push([darkFrom, total]);
      setTimeout(() => rec.stop(), 60);
      return;
    }
    requestAnimationFrame(tick);
  }

  return {
    init(w, h, fps, bps) {
      W = w; H = h;
      cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      document.body.style.margin = '0';
      document.body.appendChild(cv);
      ctx = cv.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
      if (!mime) throw new Error('这个浏览器的 MediaRecorder 不能录 WebM');
      rec = new MediaRecorder(cv.captureStream(fps), { mimeType: mime, videoBitsPerSecond: bps });
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      stopped = new Promise(r => { rec.onstop = r; });
      return mime;
    },
    // 全部画面先存进来（JPEG 原样，不解码），播的时候只提前解码后面几帧
    push(list) {
      for (const f of list) all.push({ at: f.at, blob: toBlob(f.b64) });
      return all.length;
    },
    async start(ms) {
      total = ms;
      // 先把第一帧画上去再开始录，开头不会有一下黑的
      if (all.length) { cur = await createImageBitmap(all[0].blob); ctx.drawImage(cur, 0, 0, W, H); drawn++; idx = 1; }
      for (let k = idx; k < idx + 6; k++) want(k);
      await new Promise(r => setTimeout(r, 300));
      rec.start(1000);
      t0 = performance.now();
      running = true;
      requestAnimationFrame(tick);
      return true;
    },
    elapsed: () => (running ? performance.now() - t0 : total),
    async finish() {
      await stopped;
      blob = new Blob(chunks, { type: mime });
      return { bytes: blob.size, mime, drawn, dark, lag: Math.round(lag) };
    },
    read(start, len) {
      return new Promise((ok, bad) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.onerror = () => bad(r.error);
        r.readAsDataURL(blob.slice(start, start + len));
      });
    },
    // 拼分镜图用的 WebM（补过时长的那一份），分几次塞进来
    parts: [],
    load(b64) {
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      this.parts.push(bytes);
      return this.parts.length;
    },
    async sheet(items, cols) {
      const video = document.createElement('video');
      video.muted = true;
      video.src = URL.createObjectURL(new Blob(this.parts, { type: 'video/webm' }));
      await new Promise((ok, bad) => { video.onloadeddata = ok; video.onerror = () => bad(new Error('视频打不开：' + (video.error && video.error.message))); });
      const duration = video.duration;
      const cw = 640, ch = 360, bar = 40, rows = Math.ceil(items.length / cols);
      const out = document.createElement('canvas');
      out.width = cw * cols; out.height = (ch + bar) * rows;
      const o = out.getContext('2d');
      o.fillStyle = '#111';
      o.fillRect(0, 0, out.width, out.height);
      const light = [];
      for (let n = 0; n < items.length; n++) {
        const it = items[n];
        await new Promise((ok, bad) => {
          const timer = setTimeout(() => bad(new Error('跳到第 ' + it.t + ' 秒，等了 15 秒还没好')), 15000);
          video.onseeked = () => { clearTimeout(timer); ok(); };
          video.currentTime = Math.min(it.t, Math.max(0, (isFinite(duration) ? duration : it.t) - 0.05));
        });
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const x = (n % cols) * cw, y = Math.floor(n / cols) * (ch + bar);
        o.drawImage(video, x, y, cw, ch);
        light.push(Math.round(lightOf(video)));
        o.fillStyle = '#111';
        o.fillRect(x, y + ch, cw, bar);
        o.fillStyle = '#f1ead8';
        o.font = '22px "Microsoft YaHei", "SimHei", sans-serif';
        o.textBaseline = 'middle';
        o.fillText(it.label, x + 14, y + ch + bar / 2, cw - 28);
      }
      URL.revokeObjectURL(video.src);
      return { png: out.toDataURL('image/png').split(',')[1], light, duration };
    },
  };
})();
true;
