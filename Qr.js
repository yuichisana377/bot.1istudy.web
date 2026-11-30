/*@ver*/(window.__jsVer=window.__jsVer||{})["Qr.js"]="f2df133750";/*@end*/// Qr.js — 依存なしの小さなQRコード生成器（バイトモード・誤り訂正レベルM・バージョン1〜10）。
// 外部ライブラリを読み込まない方針（CSPで許可外のため）で、参加URLのQR表示用に自作した。
// 使い方：QrCode.svg('https://...', { size: 200 }) → 安全なSVG文字列（入力はSVGに埋め込まない）
(function (global) {
  'use strict';
  var ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // レベルM・バージョン1〜10
  var NUM_BLOCKS    = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver) {
    return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
  }
  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function rsDivisor(d) {
    var res = [], i, j;
    for (i = 0; i < d - 1; i++) res.push(0);
    res.push(1);
    var root = 1;
    for (i = 0; i < d; i++) {
      for (j = 0; j < d; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < d) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 2);
    }
    return res;
  }
  function rsRemainder(data, div) {
    var res = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ res.shift();
      res.push(0);
      div.forEach(function (c, i) { res[i] ^= gfMul(c, f); });
    });
    return res;
  }
  function utf8Bytes(s) {
    var enc = unescape(encodeURIComponent(s)), out = [];
    for (var i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
    return out;
  }
  function alignPositions(ver) {
    if (ver === 1) return [];
    var n = Math.floor(ver / 7) + 2;
    var step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    var res = [6];
    for (var pos = ver * 4 + 10; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }

  function encode(text) {
    var bytes = utf8Bytes(text), ver, ccBits;
    for (ver = 1; ver <= 10; ver++) {
      ccBits = ver <= 9 ? 8 : 16;
      if (4 + ccBits + bytes.length * 8 <= dataCodewords(ver) * 8) break;
    }
    if (ver > 10) return null; // 長すぎる（このURL用途では起きない）
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, ccBits);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCodewords(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0; for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
      data.push(v);
    }
    // ブロック分割 + 誤り訂正 + インターリーブ
    var nb = NUM_BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver];
    var raw = Math.floor(rawModules(ver) / 8);
    var numShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
    var div = rsDivisor(eccLen), blocks = [], pos = 0;
    for (i = 0; i < nb; i++) {
      var dat = data.slice(pos, pos + shortLen - eccLen + (i < numShort ? 0 : 1));
      pos += dat.length;
      var ecc = rsRemainder(dat, div);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) {
      blocks.forEach(function (blk, j) {
        if (i !== shortLen - eccLen || j >= numShort) all.push(blk[i]);
      });
    }
    return buildMatrix(ver, all);
  }

  function buildMatrix(ver, codewords) {
    var size = ver * 4 + 17, m = [], fn = [], y, x;
    for (y = 0; y < size; y++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setFn(px, py, dark) { if (px >= 0 && px < size && py >= 0 && py < size) { m[py][px] = dark; fn[py][px] = true; } }
    for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++)
        setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 2 && Math.max(Math.abs(dx), Math.abs(dy)) !== 4);
    }
    var i;
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var ap = alignPositions(ver);
    ap.forEach(function (ay, a) { ap.forEach(function (ax, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === ap.length - 1) || (a === ap.length - 1 && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
        setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    function formatBits(mask) { // レベルMの識別ビットは 0
      var d = (0 << 3) | mask, rem = d;
      for (var k = 0; k < 10; k++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((d << 10) | rem) ^ 0x5412;
      function bit(n) { return ((bits >>> n) & 1) !== 0; }
      for (var k2 = 0; k2 <= 5; k2++) setFn(8, k2, bit(k2));
      setFn(8, 7, bit(6)); setFn(8, 8, bit(7)); setFn(7, 8, bit(8));
      for (k2 = 9; k2 < 15; k2++) setFn(14 - k2, 8, bit(k2));
      for (k2 = 0; k2 < 8; k2++) setFn(size - 1 - k2, 8, bit(k2));
      for (k2 = 8; k2 < 15; k2++) setFn(8, size - 15 + k2, bit(k2));
      setFn(8, size - 8, true);
    }
    formatBits(0);
    if (ver >= 7) {
      var r = ver;
      for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (ver << 12) | r;
      for (i = 0; i < 18; i++) {
        var c = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, b = Math.floor(i / 3);
        setFn(a, b, c); setFn(b, a, c);
      }
    }
    // データ配置
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var xx = right - j, up = ((right + 1) & 2) === 0, yy = up ? size - 1 - vert : vert;
        if (!fn[yy][xx] && bi < codewords.length * 8) {
          m[yy][xx] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0;
          bi++;
        }
      }
    }
    function applyMask(mask) {
      for (var py = 0; py < size; py++) for (var px = 0; px < size; px++) {
        var inv;
        switch (mask) {
          case 0: inv = (px + py) % 2 === 0; break;
          case 1: inv = py % 2 === 0; break;
          case 2: inv = px % 3 === 0; break;
          case 3: inv = (px + py) % 3 === 0; break;
          case 4: inv = (Math.floor(px / 3) + Math.floor(py / 2)) % 2 === 0; break;
          case 5: inv = px * py % 2 + px * py % 3 === 0; break;
          case 6: inv = (px * py % 2 + px * py % 3) % 2 === 0; break;
          default: inv = ((px + py) % 2 + px * py % 3) % 2 === 0;
        }
        if (!fn[py][px] && inv) m[py][px] = !m[py][px];
      }
    }
    function penalty() { // 連続run・2x2塊・白黒バランスだけの簡易版
      var p = 0, py, px, run, dark = 0;
      for (py = 0; py < size; py++) {
        run = 1;
        for (px = 0; px < size; px++) {
          if (m[py][px]) dark++;
          if (px > 0 && m[py][px] === m[py][px - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
          if (py > 0 && px > 0 && m[py][px] === m[py][px - 1] && m[py][px] === m[py - 1][px] && m[py][px] === m[py - 1][px - 1]) p += 3;
        }
      }
      for (px = 0; px < size; px++) {
        run = 1;
        for (py = 1; py < size; py++) {
          if (m[py][px] === m[py - 1][px]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
      p += (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
      return p;
    }
    var best = 0, bestP = Infinity;
    for (var mk = 0; mk < 8; mk++) {
      applyMask(mk); formatBits(mk);
      var pp = penalty();
      if (pp < bestP) { bestP = pp; best = mk; }
      applyMask(mk);
    }
    applyMask(best); formatBits(best);
    return m;
  }

  // SVG文字列を返す（text自体はSVGに入らず、数値の座標だけを出力するのでXSSの心配は無い）
  function svg(text, opts) {
    var m = encode(String(text || ''));
    if (!m) return '';
    var n = m.length, q = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    var s = (opts && opts.size) || 200, t = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + t + ' ' + t +
      '" shape-rendering="crispEdges" role="img" aria-label="参加用QRコード"><rect width="' + t + '" height="' + t +
      '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }
  global.QrCode = { svg: svg, encode: encode };
})(window);
