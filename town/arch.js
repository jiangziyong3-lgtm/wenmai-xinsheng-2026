function cloudPlatform(x, z) {
  const S = 36, G = group(street, x, 0, z);
  const P = (a, b, c, w, h, d, col) => {const m=part(G,a*S,b*S,c*S,w*S,h*S,d*S,0xffffff);m.material=col;return m};
  const H = 9.5, W = 26, L = 15, PW = 6, hw = 3, hx = 13, hd = 7.5, SPR = 4, APX = 6.2, N = 5, DY = (APX - SPR) / N;
  const ST = surface(2, 6, 4, 0x9c9486), DK = surface(2, 5, 3, 0x7b7468),
        TR = surface(2, 9, 1, 0x877f72), LT = surface(2, 6, 4, 0xb2a998);

  // stepped plinth courses + battered side masses flanking the passage
  for (const s of [-1, 1]) {
    P(s * 8.35, 0.45, 0, 10.5, 0.9, L + 1.4, LT);
    P(s * 8.30, 1.35, 0, 10.4, 0.9, L + 1.0, TR);
    P(s * 8.00, (1.8 + H) / 2, 0, 10, H - 1.8, L, ST);
  }

  // spandrel mass above the vault
  P(0, (APX + H) / 2, 0, PW, H - APX, L, ST);

  // polygonal stepped arch (corbelled barrel) + voussoir ring on both faces
  for (let i = 0; i < N; i++) {
    const y = SPR + i * DY + DY / 2, f = hw * Math.cos((i + 1) / N * Math.PI / 2);
    if (f < 0.06) P(0, y, 0, PW, DY, L, ST);
    else for (const s of [-1, 1]) P(s * (hw + f) / 2, y, 0, hw - f, DY, L, ST);
    for (const s of [-1, 1]) for (const q of [-1, 1])
      P(q * (f + 0.32), y, s * (hd + 0.18), 0.64, DY * 0.88, 0.36, DK);
  }

  // tapering side buttresses (stepped batter)
  for (const s of [-1, 1]) for (const bz of [-5, 0, 5]) for (let k = 0; k < 4; k++) {
    const p = 1.5 - k * 0.36;
    P(s * (hx + p / 2), k * 2.3 + 1.15, bz, p, 2.3, 3.4, k % 2 ? TR : ST);
  }

  // shallow engraved banding trim, split around the passage mouth
  for (const y of [2.6, 4.5, 6.4, 8.3]) {
    for (const s of [-1, 1]) P(s * (hx + 0.06), y, 0, 0.12, 0.17, L + 0.3, DK);
    for (const s of [-1, 1]) {
      if (y > APX) P(0, y, s * (hd + 0.06), W + 0.3, 0.17, 0.12, DK);
      else for (const q of [-1, 1]) P(q * 8.15, y, s * (hd + 0.06), 10.3, 0.17, 0.12, DK);
    }
  }

  // top paving, parapets and coping stones
  P(0, H + 0.06, 0, W - 1.2, 0.12, L - 1.2, LT);
  for (const s of [-1, 1]) {
    P(0, H + 0.55, s * (hd - 0.25), W, 1.1, 0.5, ST);
    P(0, H + 1.16, s * (hd - 0.25), W + 0.3, 0.16, 0.72, LT);
    P(s * (hx - 0.25), H + 0.55, 0, 0.5, 1.1, L, ST);
    P(s * (hx - 0.25), H + 1.16, 0, 0.72, 0.16, L + 0.3, LT);
  }
}
