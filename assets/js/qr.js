/* ==========================================================================
   Lightweight ISO/IEC 18004 QR Code SVG Generator (Versions 1–14, EC Level M)
   - Zero external CDN dependencies (renders PayOS EMVCo strings 100% locally)
   - Exports window.GY_QR.toSvg(text, opts) and window.GY_QR.encodeMatrix(text)
   ========================================================================== */
(function () {
  "use strict";

  // Total codewords, EC codewords per block, and block splits for Versions 1..14 (Level M)
  // [totalCodewords, ecPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2]
  const VER_M = {
    1:  [26,  10, 1, 16, 0, 0],
    2:  [44,  16, 1, 28, 0, 0],
    3:  [70,  26, 1, 44, 0, 0],
    4:  [100, 18, 2, 32, 0, 0],
    5:  [134, 24, 2, 43, 0, 0],
    6:  [172, 16, 4, 27, 0, 0],
    7:  [196, 18, 4, 31, 0, 0],
    8:  [242, 22, 2, 38, 2, 39],
    9:  [292, 22, 3, 36, 2, 37],
    10: [346, 26, 4, 43, 1, 44],
    11: [404, 30, 1, 50, 4, 51],
    12: [466, 22, 6, 36, 2, 37],
    13: [532, 22, 8, 37, 1, 38],
    14: [581, 24, 4, 40, 5, 41]
  };

  const ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
    11: [6, 30, 54],
    12: [6, 32, 58],
    13: [6, 34, 62],
    14: [6, 26, 46, 66]
  };

  // GF(256) with primitive polynomial 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecCount) {
    let poly = [1];
    for (let i = 0; i < ecCount; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const buf = new Uint8Array(data.length + ecCount);
    buf.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return buf.slice(data.length);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const enc = unescape(encodeURIComponent(str));
    const out = [];
    for (let i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
    return out;
  }

  function selectVersion(byteLen) {
    for (let v = 1; v <= 14; v++) {
      const spec = VER_M[v];
      const dataCap = spec[2] * spec[3] + spec[4] * spec[5];
      const headerBits = 4 + (v <= 9 ? 8 : 16);
      const totalBits = headerBits + byteLen * 8;
      if (Math.ceil(totalBits / 8) <= dataCap) return v;
    }
    throw new Error("QR payload exceeds Version 14 capacity");
  }

  function buildCodewords(bytes, version) {
    const spec = VER_M[version];
    const ecPerBlock = spec[1];
    const b1 = spec[2], d1 = spec[3], b2 = spec[4], d2 = spec[5];
    const dataCap = b1 * d1 + b2 * d2;

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }

    // Mode 0100 (Byte), Char count (8 bits for v<=9, 16 bits for v>=10)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxDataBits = dataCap * 8;
    const termLen = Math.min(4, maxDataBits - bits.length);
    for (let i = 0; i < termLen; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
      dataBytes.push(b);
    }
    let padToggle = 0;
    while (dataBytes.length < dataCap) {
      dataBytes.push(padToggle === 0 ? 0xec : 0x11);
      padToggle ^= 1;
    }

    const blocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = dataBytes.slice(offset, offset + d1);
      offset += d1;
      blocks.push(blk);
      ecBlocks.push(rsCompute(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = dataBytes.slice(offset, offset + d2);
      offset += d2;
      blocks.push(blk);
      ecBlocks.push(rsCompute(blk, ecPerBlock));
    }

    const result = [];
    const maxDataLen = Math.max(d1, d2);
    for (let col = 0; col < maxDataLen; col++) {
      for (let r = 0; r < blocks.length; r++) {
        if (col < blocks[r].length) result.push(blocks[r][col]);
      }
    }
    for (let col = 0; col < ecPerBlock; col++) {
      for (let r = 0; r < ecBlocks.length; r++) {
        result.push(ecBlocks[r][col]);
      }
    }
    return result;
  }

  function makeGrid(size) {
    return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  }

  function placeFinder(grid, isFunc, row, col) {
    const size = grid.length;
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = row + dr, c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        grid[r][c] = (inBox && (inOuter || inInner)) ? 1 : 0;
        isFunc[r][c] = 1;
      }
    }
  }

  function placeAlignment(grid, isFunc, row, col) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = row + dr, c = col + dc;
        if (isFunc[r][c]) return;
      }
    }
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = row + dr, c = col + dc;
        const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        grid[r][c] = dark ? 1 : 0;
        isFunc[r][c] = 1;
      }
    }
  }

  function bchFormatBits(maskIdx) {
    // EC Level M = 0b00
    const data = (0b00 << 3) | maskIdx;
    let rem = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= poly << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function bchVersionBits(version) {
    let rem = version << 12;
    const poly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= poly << (i - 12);
    }
    return (version << 12) | rem;
  }

  function drawFormatInfo(grid, isFunc, maskIdx) {
    const size = grid.length;
    const fmt = bchFormatBits(maskIdx);
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;

      // Vertical strip: (0..5,8), (7..8,8), (size-7..size-1,8)
      const rv = i < 6 ? i : (i < 8 ? i + 1 : size - 15 + i);
      grid[rv][8] = bit;
      isFunc[rv][8] = 1;

      // Horizontal strip: (8,size-1..size-8), (8,7), (8,5..0)
      const ch = i < 8 ? (size - 1 - i) : (i === 8 ? 7 : 14 - i);
      grid[8][ch] = bit;
      isFunc[8][ch] = 1;
    }
    grid[size - 8][8] = 1;
    isFunc[size - 8][8] = 1;
  }

  function drawVersionInfo(grid, isFunc, version) {
    if (version < 7) return;
    const size = grid.length;
    const bits = bchVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (bits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      grid[a][size - 11 + b] = bit;
      isFunc[a][size - 11 + b] = 1;
      grid[size - 11 + b][a] = bit;
      isFunc[size - 11 + b][a] = 1;
    }
  }

  function maskFn(maskIdx, r, c) {
    switch (maskIdx) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function penaltyScore(grid) {
    const n = grid.length;
    let score = 0;

    // Rule 1 & 3 (rows & cols)
    function evalLine(getCell) {
      let run = 0, last = -1;
      for (let i = 0; i < n; i++) {
        const v = getCell(i);
        if (v === last) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          last = v;
          run = 1;
        }
        if (i <= n - 11) {
          let p1 = true, p2 = true;
          const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
          const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
          for (let k = 0; k < 11; k++) {
            const cell = getCell(i + k);
            if (cell !== pat1[k]) p1 = false;
            if (cell !== pat2[k]) p2 = false;
          }
          if (p1 || p2) score += 40;
        }
      }
    }

    for (let r = 0; r < n; r++) evalLine((c) => grid[r][c]);
    for (let c = 0; c < n; c++) evalLine((r) => grid[r][c]);

    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) {
          score += 3;
        }
      }
    }

    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) dark += grid[r][c];
    }
    const pct = Math.abs(Math.floor((dark * 100) / (n * n)) - 50);
    score += Math.floor(pct / 5) * 10;
    return score;
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(String(text || ""));
    const version = selectVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    const size = version * 4 + 17;

    const baseGrid = makeGrid(size);
    const isFunc = makeGrid(size);
    for (let r = 0; r < size; r++) isFunc[r].fill(0);

    placeFinder(baseGrid, isFunc, 0, 0);
    placeFinder(baseGrid, isFunc, 0, size - 7);
    placeFinder(baseGrid, isFunc, size - 7, 0);

    const aligns = ALIGN_POS[version] || [];
    for (let i = 0; i < aligns.length; i++) {
      for (let j = 0; j < aligns.length; j++) {
        placeAlignment(baseGrid, isFunc, aligns[i], aligns[j]);
      }
    }

    for (let i = 8; i < size - 8; i++) {
      const bit = (i % 2 === 0) ? 1 : 0;
      if (!isFunc[6][i]) { baseGrid[6][i] = bit; isFunc[6][i] = 1; }
      if (!isFunc[i][6]) { baseGrid[i][6] = bit; isFunc[i][6] = 1; }
    }

    // Reserve format & version zones on isFunc
    drawFormatInfo(baseGrid, isFunc, 0);
    drawVersionInfo(baseGrid, isFunc, version);

    // Place data bits in zigzag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? (size - 1 - step) : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (!isFunc[r][c]) {
            let b = 0;
            if (bitIdx < totalBits) {
              b = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            baseGrid[r][c] = b;
          }
        }
      }
      upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;
    for (let m = 0; m < 8; m++) {
      const trial = baseGrid.map((row) => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskFn(m, r, c)) {
            trial[r][c] ^= 1;
          }
        }
      }
      drawFormatInfo(trial, isFunc, m);
      drawVersionInfo(trial, isFunc, version);
      const sc = penaltyScore(trial);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = m;
        bestGrid = trial;
      }
    }

    return bestGrid;
  }

  function toSvg(text, opts) {
    const o = opts || {};
    const sizePx = Number(o.size) || 220;
    const quiet = Number(o.margin) || 2;
    const fg = o.fg || "#0F172A";
    const bg = o.bg || "#FFFFFF";
    const matrix = encodeMatrix(text);
    const n = matrix.length;
    const vb = n + quiet * 2;
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${vb} ${vb}" shape-rendering="crispEdges" role="img" aria-label="Mã QR PayOS"><rect width="${vb}" height="${vb}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
  }

  function toDataUrl(text, opts) {
    const svg = toSvg(text, opts);
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  window.GY_QR = { encodeMatrix, toSvg, toDataUrl };
})();
