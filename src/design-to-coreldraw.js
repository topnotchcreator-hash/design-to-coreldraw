/*!
 * Design to CorelDRAW
 * Turns an SVG or a simple JSON layout into a CorelDRAW VBA macro (.bas)
 * that rebuilds the design with editable shapes and paragraph text.
 * Copyright (c) 2026 James Paul, Top Notch Creator (https://www.topnotchcreator.com)
 * MIT License: keep this notice in copies. Not affiliated with Corel Corporation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DesignToCorel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MM = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 };
  const ITEM_TYPES = ['text', 'rect', 'ellipse', 'line', 'path', 'image'];

  /* ---------- small helpers ---------- */

  const r3 = (n) => { const v = Math.round(n * 1000) / 1000; return v === 0 ? 0 : v; };

  function num(v, fallback) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function lengthToMm(value) {
    const m = /^\s*([\d.eE+-]+)\s*(mm|cm|in|pt|pc|px)?\s*$/.exec(String(value == null ? '' : value));
    if (!m || !Number.isFinite(parseFloat(m[1]))) return null;
    return parseFloat(m[1]) * MM[m[2] || 'px'];
  }

  /* ---------- colour ---------- */

  const NAMED = {
    black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', lime: '00ff00', blue: '0000ff',
    yellow: 'ffff00', orange: 'ffa500', purple: '800080', gray: '808080', grey: '808080', navy: '000080',
    maroon: '800000', teal: '008080', silver: 'c0c0c0', gold: 'ffd700', brown: 'a52a2a', pink: 'ffc0cb',
    cyan: '00ffff', magenta: 'ff00ff', beige: 'f5f5dc', ivory: 'fffff0', olive: '808000', cream: 'fffdd0',
  };

  // Returns null for "none", or { rgb:[r,g,b], alpha } / { cmyk:[c,m,y,k], alpha }
  function parseColor(value, warn) {
    if (value == null || value === '') return null;
    if (typeof value === 'object') {
      if (Array.isArray(value.cmyk) && value.cmyk.length === 4) {
        return { cmyk: value.cmyk.map((n) => Math.max(0, Math.min(100, Math.round(num(n, 0))))), alpha: 1 };
      }
      if (Array.isArray(value.rgb)) return { rgb: value.rgb.slice(0, 3).map(byte), alpha: 1 };
      return null;
    }
    const s = String(value).trim().toLowerCase();
    if (s === 'none' || s === 'transparent') return null;
    let m = /^#([0-9a-f]{3,8})$/.exec(s);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
      if (h.length === 6 || h.length === 8) {
        return {
          rgb: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)),
          alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1,
        };
      }
    }
    m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean);
      const alpha = p[3] == null ? 1 : /%$/.test(p[3]) ? num(p[3], 100) / 100 : num(p[3], 1);
      return { rgb: p.slice(0, 3).map((v) => byte(/%$/.test(v) ? num(v, 0) * 2.55 : v)), alpha };
    }
    if (NAMED[s]) return parseColor('#' + NAMED[s]);
    if (warn) warn('Colour "' + value + '" was not recognised, so black was used.');
    return { rgb: [0, 0, 0], alpha: 1 };
  }

  function byte(v) { return Math.max(0, Math.min(255, Math.round(num(v, 0)))); }

  /* ---------- minimal XML reader (same code in the browser and in Node) ---------- */

  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, e) => {
      const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
      if (e[0] !== '#') return named[e.toLowerCase()];
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
  }

  function parseXml(src) {
    const rootNode = { tag: '#root', attrs: {}, children: [] };
    const stack = [rootNode];
    const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[\s\S]*?\])*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/gi;
    let m;
    while ((m = re.exec(src))) {
      const top = stack[stack.length - 1];
      if (m[1] != null) top.children.push({ text: m[1] });
      else if (m[2]) {
        const name = m[2].replace(/^svg:/, '');
        for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === name) { stack.length = i; break; }
      } else if (m[3]) {
        const node = { tag: m[3].replace(/^svg:/, ''), attrs: {}, children: [] };
        const ar = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        let a;
        while ((a = ar.exec(m[4]))) node.attrs[a[1]] = decodeEntities(a[2] != null ? a[2] : a[3]);
        top.children.push(node);
        if (!m[5]) stack.push(node);
      } else if (m[6]) top.children.push({ text: decodeEntities(m[6]) });
    }
    return rootNode;
  }

  /* ---------- 2D transforms: [a b c d e f] ---------- */

  const IDENT = [1, 0, 0, 1, 0, 0];
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const isUpright = (m) => Math.abs(m[1]) < 1e-6 && Math.abs(m[2]) < 1e-6 && m[0] > 0 && m[3] > 0;
  const meanScale = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

  function parseTransform(str) {
    let out = IDENT;
    const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
    let t;
    while ((t = re.exec(str || ''))) {
      const v = t[2].split(/[\s,]+/).filter(Boolean).map(Number);
      const rad = ((v[0] || 0) * Math.PI) / 180;
      let m = IDENT;
      if (t[1] === 'matrix' && v.length === 6) m = v;
      else if (t[1] === 'translate') m = [1, 0, 0, 1, v[0] || 0, v[1] || 0];
      else if (t[1] === 'scale') m = [v[0], 0, 0, v[1] == null ? v[0] : v[1], 0, 0];
      else if (t[1] === 'rotate') {
        const c = Math.cos(rad), s = Math.sin(rad), cx = v[1] || 0, cy = v[2] || 0;
        m = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
      } else if (t[1] === 'skewX') m = [1, 0, Math.tan(rad), 1, 0, 0];
      else if (t[1] === 'skewY') m = [1, Math.tan(rad), 0, 1, 0, 0];
      out = mul(out, m);
    }
    return out;
  }

  /* ---------- path data -> absolute M / L / C / Z ---------- */

  const ARGC = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

  function parsePath(d) {
    const segs = [];
    const blocks = String(d || '').match(/[MLHVCSQTAZ][^MLHVCSQTAZ]*/gi) || [];
    let x = 0, y = 0, sx = 0, sy = 0, prev = '', px = 0, py = 0, open = false;
    const start = () => { if (!open) { segs.push(['M', x, y]); open = true; } };

    for (const block of blocks) {
      const letter = block[0], up = letter.toUpperCase(), rel = letter !== up;
      const args = readNumbers(block.slice(1), up === 'A');
      if (up === 'Z') { if (open) segs.push(['Z']); x = sx; y = sy; open = false; prev = 'Z'; continue; }
      const n = ARGC[up];
      for (let i = 0; i + n <= args.length; i += n) {
        const a = args.slice(i, i + n);
        const cmd = up === 'M' && i > 0 ? 'L' : up;
        const ax = (v) => (rel ? x + v : v), ay = (v) => (rel ? y + v : v);
        if (cmd === 'M') {
          x = ax(a[0]); y = ay(a[1]); sx = x; sy = y; segs.push(['M', x, y]); open = true;
        } else if (cmd === 'L' || cmd === 'H' || cmd === 'V') {
          start();
          const nx = cmd === 'V' ? x : ax(a[0]), ny = cmd === 'H' ? y : ay(cmd === 'V' ? a[0] : a[1]);
          x = nx; y = ny; segs.push(['L', x, y]);
        } else if (cmd === 'C' || cmd === 'S') {
          start();
          let c1x, c1y, k = 0;
          if (cmd === 'C') { c1x = ax(a[0]); c1y = ay(a[1]); k = 2; }
          else if (prev === 'C' || prev === 'S') { c1x = 2 * x - px; c1y = 2 * y - py; }
          else { c1x = x; c1y = y; }
          const c2x = ax(a[k]), c2y = ay(a[k + 1]), ex = ax(a[k + 2]), ey = ay(a[k + 3]);
          segs.push(['C', c1x, c1y, c2x, c2y, ex, ey]);
          px = c2x; py = c2y; x = ex; y = ey;
        } else if (cmd === 'Q' || cmd === 'T') {
          start();
          let qx, qy, k = 0;
          if (cmd === 'Q') { qx = ax(a[0]); qy = ay(a[1]); k = 2; }
          else if (prev === 'Q' || prev === 'T') { qx = 2 * x - px; qy = 2 * y - py; }
          else { qx = x; qy = y; }
          const ex = ax(a[k]), ey = ay(a[k + 1]);
          segs.push(['C', x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey]);
          px = qx; py = qy; x = ex; y = ey;
        } else if (cmd === 'A') {
          start();
          const ex = ax(a[5]), ey = ay(a[6]);
          for (const c of arcToCurves(x, y, a[0], a[1], a[2], a[3], a[4], ex, ey)) segs.push(c);
          x = ex; y = ey;
        }
        prev = cmd;
      }
    }
    return segs;
  }

  // Arc flags may be written with no separator ("a1 1 0 01.5.5"), so read them one digit at a time.
  function readNumbers(str, isArc) {
    const out = [];
    const re = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy;
    let i = 0;
    while (i < str.length) {
      if (/[\s,]/.test(str[i])) { i++; continue; }
      const pos = out.length % 7;
      if (isArc && (pos === 3 || pos === 4) && /[01]/.test(str[i])) { out.push(+str[i]); i++; continue; }
      re.lastIndex = i;
      const m = re.exec(str);
      if (!m) { i++; continue; }
      out.push(parseFloat(m[0]));
      i = re.lastIndex;
    }
    return out;
  }

  function arcToCurves(x1, y1, rx, ry, rot, large, sweep, x2, y2) {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (x1 === x2 && y1 === y2) return [];
    if (!rx || !ry) return [['L', x2, y2]];
    const phi = (rot * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
    const l = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
    if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const den = rx * rx * yp * yp + ry * ry * xp * xp;
    const f = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
    const cxp = (f * rx * yp) / ry, cyp = (-f * ry * xp) / rx;
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
    const t1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
    let dt = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t1;
    if (sweep && dt < 0) dt += 2 * Math.PI;
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), step = dt / n;
    const k = (4 / 3) * Math.tan(step / 4);
    const pt = (u, v) => [cx + rx * u * cos - ry * v * sin, cy + rx * u * sin + ry * v * cos];
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = t1 + i * step, b = a + step;
      const p1 = pt(Math.cos(a) - k * Math.sin(a), Math.sin(a) + k * Math.cos(a));
      const p2 = pt(Math.cos(b) + k * Math.sin(b), Math.sin(b) - k * Math.cos(b));
      const e = i === n - 1 ? [x2, y2] : pt(Math.cos(b), Math.sin(b));
      out.push(['C', p1[0], p1[1], p2[0], p2[1], e[0], e[1]]);
    }
    return out;
  }

  const mapSegs = (segs, m) => segs.map((s) => {
    const out = [s[0]];
    for (let i = 1; i < s.length; i += 2) out.push(...apply(m, s[i], s[i + 1]));
    return out;
  });

  /* ---------- text measuring (rough, only used to size frames) ---------- */

  function textWidth(str, size, weight) {
    let w = 0;
    for (const ch of str) {
      if (/[ilIj.,:;'|!]/.test(ch)) w += 0.3;
      else if (/[ frt()\-]/.test(ch)) w += 0.36;
      else if (/[mwMW@%]/.test(ch)) w += 0.9;
      else if (/[A-Z\u20a6]/.test(ch)) w += 0.7;
      else w += 0.56;
    }
    return w * size * (weight >= 600 ? 1.08 : 1);
  }

  function weightOf(v) {
    if (v == null) return 400;
    const s = String(v).toLowerCase();
    const names = { thin: 100, extralight: 200, light: 300, normal: 400, regular: 400, medium: 500, semibold: 600, bold: 700, bolder: 700, extrabold: 800, black: 900, heavy: 900 };
    return names[s.replace(/[\s-]/g, '')] || num(s, 400);
  }

  /* ---------- SVG -> layout ---------- */

  const INHERIT = ['fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'font-weight', 'font-style',
    'text-anchor', 'fill-opacity', 'stroke-opacity', 'letter-spacing', 'visibility'];
  const SKIP = new Set(['defs', 'style', 'title', 'desc', 'metadata', 'clipPath', 'mask', 'linearGradient',
    'radialGradient', 'pattern', 'filter', 'marker', 'symbol', 'script']);

  function svgToLayout(src, options) {
    const opt = options || {};
    const warnings = [];
    const warn = (t) => { if (!warnings.includes(t)) warnings.push(t); };
    const doc = parseXml(src);
    const svg = doc.children.find((c) => c.tag === 'svg');
    if (!svg) throw new Error('This file does not look like an SVG.');

    const ids = {}, rules = [];
    (function walk(node) {
      if (!node.children) return;
      if (node.attrs.id) ids[node.attrs.id] = node;
      if (node.tag === 'style') {
        const css = node.children.map((c) => c.text || '').join('').replace(/\/\*[\s\S]*?\*\//g, '');
        const re = /([^{}]+)\{([^{}]*)\}/g;
        let m;
        while ((m = re.exec(css))) for (const sel of m[1].split(',')) rules.push([sel.trim(), parseDecl(m[2])]);
      }
      node.children.forEach(walk);
    })(svg);

    const vb = (svg.attrs.viewBox || '').split(/[\s,]+/).map(Number);
    const hasVb = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
    let wMm = lengthToMm(svg.attrs.width), hMm = lengthToMm(svg.attrs.height);
    if (!wMm && !hasVb) throw new Error('The SVG has no width, height or viewBox, so its page size is unknown.');
    const box = hasVb ? vb : [0, 0, wMm / MM.px, (hMm || wMm) / MM.px];
    if (!wMm) wMm = hMm ? (hMm * box[2]) / box[3] : box[2] * MM.px;
    if (opt.widthMm > 0) wMm = opt.widthMm;
    const k = wMm / box[2];
    hMm = box[3] * k;

    const items = [];
    const base = { fill: '#000', 'font-size': '16', 'font-family': 'Arial', 'text-anchor': 'start', 'stroke-width': '1' };
    visitChildren(svg, [k, 0, 0, k, -box[0] * k, -box[1] * k], styleOf(svg, base), 1, 0);
    return { layout: { page: { width: wMm, height: hMm, unit: 'mm' }, items }, warnings };

    function parseDecl(s) {
      const out = {};
      for (const part of String(s || '').split(';')) {
        const i = part.indexOf(':');
        if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).replace(/!important/, '').trim();
      }
      return out;
    }

    function styleOf(node, parent) {
      const st = {};
      for (const p of INHERIT) if (parent[p] != null) st[p] = parent[p];
      const own = Object.assign({}, node.attrs);
      const classes = (node.attrs.class || '').split(/\s+/);
      for (const [sel, decl] of rules) {
        if (sel === node.tag || sel === '#' + node.attrs.id || (sel[0] === '.' && classes.includes(sel.slice(1)))) Object.assign(own, decl);
      }
      Object.assign(own, parseDecl(node.attrs.style));
      for (const p of INHERIT.concat(['opacity', 'display', 'clip-path', 'mask', 'filter'])) {
        if (own[p] == null || own[p] === 'inherit') continue;
        st[p] = own[p] === 'currentColor' ? '#000' : own[p];
      }
      if (own['font-size'] != null) {
        const f = String(own['font-size']), up = fontPx(parent);
        st['font-size'] = String(/r?em$/.test(f) ? num(f, 1) * (/rem$/.test(f) ? 16 : up) : /%$/.test(f) ? (num(f, 100) * up) / 100 : toPx(f, up));
      }
      return st;
    }

    function toPx(v, fallback) {
      const mm = lengthToMm(v);
      return mm == null ? fallback : mm / MM.px;
    }
    function fontPx(st) { return num(st['font-size'], 16); }

    function visitChildren(node, m, st, opacity, depth) {
      for (const c of node.children) if (c.tag) visit(c, m, st, opacity, depth + 1);
    }

    function visit(node, mParent, stParent, opParent, depth) {
      if (SKIP.has(node.tag) || depth > 60) return;
      const st = styleOf(node, stParent);
      if (st.display === 'none' || st.visibility === 'hidden') return;
      const m = mul(mParent, parseTransform(node.attrs.transform));
      const op = opParent * num(st.opacity, 1);
      const a = node.attrs;
      if (st['clip-path'] || st.mask) warn('Clipping masks are not carried over. Use PowerClip in CorelDRAW for those objects.');
      if (st.filter) warn('Shadows, blurs and other effects are not carried over.');
      const n = (key, d) => { const v = a[key]; return v == null ? d || 0 : /%$/.test(v) ? (num(v, 0) / 100) * (/^(y|height|cy|ry|y1|y2)$/.test(key) ? box[3] : box[2]) : toPx(v, d || 0); };

      switch (node.tag) {
        case 'g': case 'a': case 'svg':
          return visitChildren(node, node.tag === 'svg' ? mul(m, [1, 0, 0, 1, n('x'), n('y')]) : m, st, op, depth);
        case 'use': {
          const ref = ids[String(a.href || a['xlink:href'] || '').slice(1)];
          if (!ref) return;
          const mu = mul(m, [1, 0, 0, 1, n('x'), n('y')]);
          return ref.tag === 'symbol' ? visitChildren(ref, mu, st, op, depth + 1) : visit(ref, mu, st, op, depth + 1);
        }
        case 'rect': {
          const w = n('width'), h = n('height');
          if (!(w > 0 && h > 0)) return;
          let rx = a.rx != null ? n('rx') : a.ry != null ? n('ry') : 0;
          rx = Math.min(rx, w / 2, h / 2);
          const x = n('x'), y = n('y');
          if (isUpright(m)) {
            const p = apply(m, x, y);
            return push(node, { type: 'rect', x: p[0], y: p[1], w: w * m[0], h: h * m[3], radius: rx * Math.min(m[0], m[3]) }, st, m, op);
          }
          const c = rx ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${rx} 0 0 1 ${x + w} ${y + rx}V${y + h - rx}A${rx} ${rx} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${rx} 0 0 1 ${x} ${y + h - rx}V${y + rx}A${rx} ${rx} 0 0 1 ${x + rx} ${y}Z`
            : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
          return push(node, { type: 'path', segs: mapSegs(parsePath(c), m) }, st, m, op);
        }
        case 'circle': case 'ellipse': {
          const rx = node.tag === 'circle' ? n('r') : n('rx'), ry = node.tag === 'circle' ? rx : n('ry');
          if (!(rx > 0 && ry > 0)) return;
          const cx = n('cx'), cy = n('cy');
          if (isUpright(m)) {
            const p = apply(m, cx - rx, cy - ry);
            return push(node, { type: 'ellipse', x: p[0], y: p[1], w: 2 * rx * m[0], h: 2 * ry * m[3] }, st, m, op);
          }
          const d = `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
          return push(node, { type: 'path', segs: mapSegs(parsePath(d), m) }, st, m, op);
        }
        case 'line': {
          const p = apply(m, n('x1'), n('y1')), q = apply(m, n('x2'), n('y2'));
          return push(node, { type: 'line', x1: p[0], y1: p[1], x2: q[0], y2: q[1] }, st, m, op);
        }
        case 'polyline': case 'polygon': {
          const v = readNumbers(a.points || '');
          if (v.length < 4) return;
          const segs = [];
          for (let i = 0; i + 1 < v.length; i += 2) segs.push([i ? 'L' : 'M', v[i], v[i + 1]]);
          if (node.tag === 'polygon') segs.push(['Z']);
          return push(node, { type: 'path', segs: mapSegs(segs, m) }, st, m, op);
        }
        case 'path': {
          const segs = parsePath(a.d);
          if (segs.length > 1) push(node, { type: 'path', segs: mapSegs(segs, m) }, st, m, op);
          return;
        }
        case 'image': {
          const p = apply(m, n('x'), n('y'));
          warn('Pictures come through as grey placeholder boxes. Import each picture in CorelDRAW and place it over its box.');
          items.push({ type: 'image', name: a.id || 'Picture', x: p[0], y: p[1], w: n('width') * meanScale(m), h: n('height') * meanScale(m) });
          return;
        }
        case 'text': return visitText(node, m, st, op);
        case 'foreignObject': return warn('Some text was stored as web page content (foreignObject) and was skipped.');
        default: warn('"' + node.tag + '" objects are not supported yet and were skipped.');
      }
    }

    function paint(value) {
      const g = /^url\(["']?#([^"')]+)["']?\)/.exec(value || '');
      if (!g) return parseColor(value, warn);
      let node = ids[g[1]];
      if (!node) return null;
      const geometry = node;
      for (let i = 0; i < 5 && node && !node.children.some((c) => c.tag === 'stop'); i++) node = ids[String(node.attrs.href || node.attrs['xlink:href'] || '').slice(1)];
      const stops = node ? node.children.filter((c) => c.tag === 'stop').map((c) => {
        const d = Object.assign({}, c.attrs, parseDecl(c.attrs.style));
        return parseColor(d['stop-color'] || '#000', warn);
      }).filter(Boolean) : [];
      if (!stops.length) return null;
      if (geometry.tag !== 'linearGradient' || stops.length < 2) {
        warn('Radial gradients and patterns were replaced with a flat colour.');
        return stops[0];
      }
      if (stops.length > 2) warn('Gradients with more than two colours use only the first and last colour.');
      warn('Check the direction of gradients in CorelDRAW. They may need turning.');
      const f = (key, d) => { const v = geometry.attrs[key]; return v == null ? d : num(v, d) / (/%$/.test(v) ? 100 : 1); };
      const angle = (-Math.atan2(f('y2', 0) - f('y1', 0), f('x2', 1) - f('x1', 0)) * 180) / Math.PI;
      return { gradient: [stops[0], stops[stops.length - 1]], angle: r3(angle), alpha: 1 };
    }

    function push(node, item, st, m, op) {
      const fill = item.type === 'line' ? null : paint(st.fill);
      const stroke = paint(st.stroke);
      const sw = toPx(st['stroke-width'], 1) * meanScale(m);
      if (!fill && !(stroke && sw > 0)) return;
      if (node.attrs.id) item.name = node.attrs.id;
      if (fill) item.fill = fill;
      if (stroke && sw > 0) { item.stroke = stroke.gradient ? stroke.gradient[0] : stroke; item.strokeWidth = sw; }
      item.opacity = op * (fill ? fill.alpha * num(st['fill-opacity'], 1) : stroke.alpha * num(st['stroke-opacity'], 1));
      items.push(item);
    }

    // Collects tspans into lines, then keeps the whole block as ONE paragraph text frame.
    function visitText(node, m, st, op) {
      const lines = [];
      let cur = null, mixed = false;
      const first = (v) => (v == null ? null : num(String(v).split(/[\s,]+/)[0], null));
      const newLine = (x, y, s) => { cur = { x, y, text: '', st: s }; lines.push(cur); };
      const x0 = first(node.attrs.x) || 0, y0 = first(node.attrs.y) || 0;
      newLine(x0, y0 + dyOf(node, st), st);

      (function walk(n, s) {
        for (const c of n.children) {
          if (c.text != null) {
            const t = c.text.replace(/[\t\r\n]+/g, ' ').replace(/ {2,}/g, ' ');
            if (!cur.text && t.trim()) cur.st = s;
            else if (t.trim() && (s.fill !== cur.st.fill || s['font-weight'] !== cur.st['font-weight'] || s['font-size'] !== cur.st['font-size'])) mixed = true;
            cur.text += t;
          } else if (c.tag === 'tspan') {
            const cs = styleOf(c, s);
            const nx = first(c.attrs.x), ny = first(c.attrs.y), dy = dyOf(c, cs);
            const y = (ny != null ? ny : cur.y) + dy;
            if (Math.abs(y - cur.y) > fontPx(cs) * 0.5) {
              if (cur.text.trim()) newLine(nx != null ? nx : cur.x, y, cs);
              else { cur.y = y; if (nx != null) cur.x = nx; }
            } else if (nx != null && !cur.text.trim()) { cur.x = nx; cur.y = y; }
            walk(c, cs);
          } else if (c.tag === 'textPath') warn('Text on a curve was skipped.');
        }
      })(node, st);

      const used = lines.map((l) => Object.assign(l, { text: l.text.trim() })).filter((l) => l.text);
      if (!used.length) return;
      if (mixed) warn('Some lines mix colours, weights or sizes. The whole line takes the style of its first words.');

      // A change of size, weight, colour or font starts a new frame.
      const blocks = [];
      for (const l of used) {
        const b = blocks[blocks.length - 1];
        const key = ['fill', 'font-size', 'font-weight', 'font-family', 'font-style', 'text-anchor'].map((p) => l.st[p]).join('|');
        const last = b && b.lines[b.lines.length - 1];
        const gap = last ? l.y - last.y : 0;
        const same = b && b.key === key && gap > 0 && Math.abs(l.x - last.x) < 1 && gap < fontPx(l.st) * 2.6;
        if (same) b.lines.push(l); else blocks.push({ key, lines: [l] });
      }

      for (const b of blocks) {
        const s = b.lines[0].st, size = fontPx(s), weight = weightOf(s['font-weight']);
        const widths = b.lines.map((l) => textWidth(l.text, size, weight));
        const widest = Math.max(...widths);
        const w = widest * 1.18 + size * 0.4;
        const gaps = b.lines.slice(1).map((l, i) => l.y - b.lines[i].y);
        const lead = gaps.length ? Math.min(...gaps) : size * 1.2;
        const anchor = s['text-anchor'];
        const x = b.lines[0].x - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0);
        const y = b.lines[0].y - size * 0.95;
        const h = (b.lines[b.lines.length - 1].y - b.lines[0].y) + size * 1.35;
        let text = b.lines[0].text;
        for (let i = 1; i < b.lines.length; i++) {
          const blank = gaps[i - 1] > lead * 1.4;
          const flows = opt.reflow && !blank && widths[i - 1] > widest * 0.7;
          text += (flows ? ' ' : blank ? '\n\n' : '\n') + b.lines[i].text;
        }
        if (s['letter-spacing'] && num(s['letter-spacing'], 0)) warn('Letter spacing is not carried over. Set it again in CorelDRAW if you need it.');
        const sc = meanScale(m), p = apply(m, x, y);
        const color = paint(s.fill);
        if (!color) continue;
        const item = {
          type: 'text', name: node.attrs.id || text.split('\n')[0].slice(0, 30), text,
          x: p[0], y: p[1], w: w * sc, h: h * sc,
          font: String(s['font-family']).split(',')[0].replace(/["']/g, '').trim() || 'Arial',
          size: (size * sc) / MM.pt, weight, italic: /italic|oblique/.test(s['font-style'] || ''),
          align: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left',
          color: color.gradient ? color.gradient[0] : color,
          opacity: op * color.alpha * num(s['fill-opacity'], 1),
        };
        if (gaps.length) item.leading = (lead * sc) / MM.pt;
        const angle = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
        if (Math.abs(angle) > 0.01) item.rotate = angle;
        items.push(item);
      }
    }

    function dyOf(node, st) {
      const v = String(node.attrs.dy == null ? '' : node.attrs.dy).split(/[\s,]+/)[0];
      if (!v) return 0;
      return /em$/.test(v) ? num(v, 0) * fontPx(st) : num(v, 0);
    }
  }

  /* ---------- JSON layout -> checked layout in mm ---------- */

  function normaliseLayout(input, options) {
    const opt = options || {};
    const warnings = [];
    const warn = (t) => { if (!warnings.includes(t)) warnings.push(t); };
    if (!input || !input.page || !Array.isArray(input.items)) throw new Error('The layout needs a "page" and a list of "items".');
    const u = MM[input.page.unit || 'mm'];
    if (!u) throw new Error('Unknown page unit "' + input.page.unit + '". Use mm, cm, in, pt or px.');
    const pw = num(input.page.width) * u, ph = num(input.page.height) * u;
    if (!(pw > 0 && ph > 0)) throw new Error('The page needs a width and a height above zero.');
    const zoom = opt.widthMm > 0 ? opt.widthMm / pw : 1;
    const k = u * zoom;
    const items = [];

    input.items.forEach((it, i) => {
      const where = 'Item ' + (i + 1) + (it && it.name ? ' (' + it.name + ')' : '');
      if (!it || !ITEM_TYPES.includes(it.type)) return warn(where + ' has an unknown type and was skipped.');
      const need = it.type === 'line' ? ['x1', 'y1', 'x2', 'y2'] : it.type === 'path' ? [] : ['x', 'y', 'w', 'h'];
      const bad = need.filter((p) => !Number.isFinite(num(it[p])));
      if (bad.length) return warn(where + ' is missing ' + bad.join(', ') + ' and was skipped.');
      const o = { type: it.type, name: it.name || '' };
      for (const p of need) o[p] = num(it[p]) * k;
      const col = (v) => (v && (v.rgb || v.cmyk) && v.alpha != null ? v : parseColor(v, warn));
      const g = it.fill && Array.isArray(it.fill.gradient) ? it.fill.gradient.map(col).filter(Boolean) : null;
      const fill = g ? (g.length > 1 ? { gradient: [g[0], g[g.length - 1]], angle: num(it.fill.angle, 0), alpha: num(it.fill.alpha, 1) } : g[0]) : col(it.fill);
      if (fill) o.fill = fill;
      const stroke = col(it.stroke);
      if (stroke) { o.stroke = stroke; o.strokeWidth = num(it.strokeWidth, 0.25 / u) * k; }
      o.opacity = Math.max(0, Math.min(1, num(it.opacity, 1) * (it.opacity == null && fill && fill.alpha != null ? fill.alpha : 1)));
      if (it.type === 'rect') o.radius = Math.min(num(it.radius, 0) * k, o.w / 2, o.h / 2);
      if (it.type === 'path') {
        o.segs = (Array.isArray(it.segs) ? it.segs.filter((s) => 'MLCZ'.includes(s[0])) : parsePath(it.d)).map((s) => s.map((v, j) => (j ? num(v, 0) * k : v)));
        if (o.segs.length < 2) return warn(where + ' has no usable path data and was skipped.');
      }
      if (it.type === 'text') {
        o.text = String(it.text == null ? '' : it.text).replace(/\r\n?/g, '\n');
        if (!o.text.trim()) return warn(where + ' has no text and was skipped.');
        o.font = it.font || 'Arial';
        o.size = num(it.size, 12) * zoom;
        o.weight = weightOf(it.weight);
        o.italic = !!it.italic;
        o.align = ['left', 'center', 'right', 'justify'].includes(it.align) ? it.align : 'left';
        o.color = col(it.color) || { rgb: [0, 0, 0], alpha: 1 };
        o.leading = it.leading ? num(it.leading) * zoom : it.lineHeight ? num(it.lineHeight) * o.size : 0;
        o.rotate = num(it.rotate, 0);
      }
      if (['rect', 'ellipse', 'path'].includes(o.type) && !o.fill && !o.stroke) return warn(where + ' has no fill or outline and was skipped.');
      items.push(o);
    });
    if (!items.length) throw new Error('Nothing in this file could be converted.');
    return { layout: { page: { width: pw * zoom, height: ph * zoom, unit: 'mm' }, items }, warnings };
  }

  /* ---------- layout -> VBA ---------- */

  // .bas files are plain ANSI text, so anything outside ASCII (the naira sign, curly quotes,
  // accents) is written as ChrW(code) to stop CorelDRAW showing the wrong character.
  function vbaTokens(str) {
    const out = [];
    let run = '';
    const flush = () => { if (run) out.push('"' + run + '"'); run = ''; };
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c === 10) { flush(); out.push('vbCr'); }
      else if (c === 34) run += '""';
      else if (c >= 32 && c < 127) run += str[i];
      else if (c >= 127) { flush(); out.push('ChrW(' + (c > 32767 ? c - 65536 : c) + ')'); }
      if (run.length > 180) flush();
    }
    flush();
    return out.length ? out : ['""'];
  }

  const vbaString = (s) => vbaTokens(String(s).slice(0, 60)).join(' & ');

  function vbaColor(c, cmyk) {
    if (c.cmyk) return 'DC_Cmyk(' + c.cmyk.join(', ') + ')';
    return 'DC_Rgb(' + c.rgb.join(', ') + (cmyk ? ', True' : ', False') + ')';
  }

  function fontStyle(weight, italic) {
    const names = [[150, 'Thin'], [250, 'ExtraLight'], [350, 'Light'], [450, 'Normal'], [550, 'Medium'], [650, 'SemiBold'], [750, 'Bold'], [850, 'ExtraBold'], [Infinity, 'Heavy']];
    const n = names.find((x) => weight < x[0])[1];
    if (n === 'Normal') return italic ? 'cdrItalicFontStyle' : 'cdrNormalFontStyle';
    return 'cdr' + n + (italic ? 'Italic' : '') + 'FontStyle';
  }

  function layoutToVba(layout, options) {
    const opt = options || {};
    const H = layout.page.height;
    const cmyk = opt.color === 'cmyk';
    const y = (v) => r3(H - v);
    const calls = [];
    const fonts = [];

    for (const it of layout.items) {
      const L = [];
      const nm = vbaString(it.name || it.type);
      if (it.type === 'rect') L.push(`Set s = DC_Rect(${[r3(it.x), y(it.y + it.h), r3(it.w), r3(it.h), r3(it.radius || 0)].join(', ')})`);
      else if (it.type === 'ellipse') L.push(`Set s = DC_Ellipse(${[r3(it.x + it.w / 2), y(it.y + it.h / 2), r3(it.w / 2), r3(it.h / 2)].join(', ')})`);
      else if (it.type === 'line') L.push(`Set s = DC_Line(${[r3(it.x1), y(it.y1), r3(it.x2), y(it.y2)].join(', ')})`);
      else if (it.type === 'image') L.push(`Set s = DC_Rect(${[r3(it.x), y(it.y + it.h), r3(it.w), r3(it.h), 0].join(', ')})`);
      else if (it.type === 'path') {
        L.push('DC_PathStart');
        for (const s of it.segs) {
          if (s[0] === 'M') L.push(`DC_MoveTo ${r3(s[1])}, ${y(s[2])}`);
          else if (s[0] === 'L') L.push(`DC_LineTo ${r3(s[1])}, ${y(s[2])}`);
          else if (s[0] === 'C') L.push(`DC_CurveTo ${r3(s[5])}, ${y(s[6])}, ${r3(s[1])}, ${y(s[2])}, ${r3(s[3])}, ${y(s[4])}`);
          else L.push('DC_ClosePath');
        }
        L.push('Set s = DC_PathEnd()');
      } else if (it.type === 'text') {
        const toks = vbaTokens(it.text);
        L.push('t = ' + toks.slice(0, 4).join(' & '));
        for (let i = 4; i < toks.length; i += 4) L.push('t = t & ' + toks.slice(i, i + 4).join(' & '));
        if (!fonts.includes(it.font)) fonts.push(it.font);
        const align = { left: 'cdrLeftAlignment', center: 'cdrCenterAlignment', right: 'cdrRightAlignment', justify: 'cdrFullJustifyAlignment' }[it.align];
        L.push(`Set s = DC_Text(${[r3(it.x), y(it.y), r3(it.x + it.w), y(it.y + it.h)].join(', ')}, t, ${vbaString(it.font)}, ${r3(it.size)}, ${fontStyle(it.weight, it.italic)}, ${align}, ${r3(it.leading || 0)})`);
        L.push(`DC_Fill s, ${vbaColor(it.color, cmyk)}`);
        if (it.rotate) L.push(`DC_Rotate s, ${r3(-it.rotate)}, ${r3(it.x)}, ${y(it.y)}`);
      }
      if (it.type === 'image') {
        L.push('DC_Fill s, DC_Rgb(217, 217, 217, False)', 'DC_NoOutline s');
      } else if (it.type !== 'text') {
        if (it.fill && it.fill.gradient) L.push(`DC_Gradient s, ${vbaColor(it.fill.gradient[0], cmyk)}, ${vbaColor(it.fill.gradient[1], cmyk)}, ${r3(it.fill.angle || 0)}`);
        else if (it.fill) L.push(`DC_Fill s, ${vbaColor(it.fill, cmyk)}`);
        else L.push('DC_NoFill s');
        if (it.type === 'line' && !it.stroke) L.push('DC_Outline s, 0.25, DC_Rgb(0, 0, 0, False)');
        else if (it.stroke) L.push(`DC_Outline s, ${r3(it.strokeWidth)}, ${vbaColor(it.stroke, cmyk)}`);
        else L.push('DC_NoOutline s');
      }
      if (it.opacity != null && it.opacity < 0.995) L.push(`DC_Opacity s, ${Math.round((1 - it.opacity) * 100)}`);
      L.push(`DC_Name s, ${nm}`);
      calls.push(L);
    }

    // VBA refuses procedures over 64 KB, so long designs are split into parts.
    const parts = [[]];
    let count = 0;
    for (const L of calls) {
      let rest = L;
      while (rest.length) {
        if (count >= 400) { parts.push([]); count = 0; }
        const take = rest.slice(0, 400 - count);
        parts[parts.length - 1].push(...take, '');
        count += take.length;
        rest = rest.slice(take.length);
      }
    }

    const module = 'DesignToCorel';
    const out = [
      `Attribute VB_Name = "${module}"`,
      "' Made with Design to CorelDRAW, a free tool by James Paul from Top Notch Creator",
      "' https://www.topnotchcreator.com",
      "' https://github.com/topnotchcreator-hash/design-to-coreldraw",
      "' This credit is only in the macro. Nothing is added to your design.",
      "' How to use: in CorelDRAW press Alt+F11, choose File > Import File, pick this file,",
      "' click inside the Sub BuildDesign below, then press F5.",
      "' It opens a NEW document. It does not change any file you already have open.",
      '',
      'Private doc As Object, lyr As Object, crv As Object, sp As Object',
      'Private s As Object',
      'Private t As String, problems As String',
      'Private ox As Double, oy As Double',
      '',
      'Public Sub BuildDesign()',
      '    problems = ""',
      '    On Error GoTo Failed',
      '    Set doc = CreateDocument()',
      '    doc.Unit = cdrMillimeter',
      '    doc.ReferencePoint = cdrTopLeft',
      `    doc.ActivePage.SetSize ${r3(layout.page.width)}, ${r3(H)}`,
      '    Set lyr = doc.ActiveLayer',
      '    DC_FindOrigin',
      `    DC_CheckFonts Array(${(fonts.length ? fonts : ['Arial']).map(vbaString).join(', ')})`,
      ...parts.map((_, i) => `    DC_Part${i + 1}`),
      '    doc.ClearSelection',
      '    If problems = "" Then',
      '        MsgBox "Design ready. Click any text with the Text tool to edit it." & vbCr & vbCr & "Free tool by Top Notch Creator, www.topnotchcreator.com", vbInformation, "Design to CorelDRAW"',
      '    Else',
      '        MsgBox "Design ready, but please check:" & vbCr & problems, vbExclamation, "Design to CorelDRAW"',
      '    End If',
      '    Exit Sub',
      'Failed:',
      '    MsgBox "The macro stopped: " & Err.Description, vbCritical, "Design to CorelDRAW"',
      'End Sub',
      '',
    ];
    parts.forEach((p, i) => {
      if (p[p.length - 1] === '') p.pop();
      out.push(`Private Sub DC_Part${i + 1}()`, ...p.map((l) => (l ? '    ' + l : '')), 'End Sub', '');
    });
    out.push(HELPERS);
    return out.join('\n').replace(/\r?\n/g, '\r\n');
  }

  // Objects are late bound on purpose: a feature missing from an older CorelDRAW version
  // is then reported in the closing message, not a compile error that stops everything.
  const HELPERS = `' ---------- helpers ----------

Private Sub DC_Note(ByVal msg As String)
    If InStr(problems, msg) = 0 Then problems = problems & vbCr & "- " & msg
End Sub

Private Sub DC_FindOrigin()
    ox = 0
    oy = 0
    On Error Resume Next
    ox = doc.ActivePage.LeftX
    oy = doc.ActivePage.BottomY
End Sub

Private Sub DC_CheckFonts(ByVal wanted As Variant)
    Dim i As Long, j As Long, n As Long, found As Boolean, f As String
    On Error Resume Next
    n = 0
    n = Application.FontList.Count
    If n = 0 Then Exit Sub
    For i = LBound(wanted) To UBound(wanted)
        found = False
        For j = 1 To n
            f = ""
            f = Application.FontList(j)
            If LCase(f) = LCase(wanted(i)) Then
                found = True
                Exit For
            End If
        Next j
        If Not found Then DC_Note "Font not installed: " & wanted(i)
    Next i
End Sub

Private Function DC_Rgb(ByVal r As Long, ByVal g As Long, ByVal b As Long, ByVal toCmyk As Boolean) As Object
    Dim c As Object
    Set c = CreateRGBColor(r, g, b)
    If toCmyk Then c.ConvertToCMYK
    Set DC_Rgb = c
End Function

Private Function DC_Cmyk(ByVal c As Long, ByVal m As Long, ByVal y As Long, ByVal k As Long) As Object
    Set DC_Cmyk = CreateCMYKColor(c, m, y, k)
End Function

Private Function DC_Rect(ByVal x As Double, ByVal y As Double, ByVal w As Double, ByVal h As Double, ByVal r As Double) As Object
    If r > 0 Then
        Set DC_Rect = lyr.CreateRectangle2(ox + x, oy + y, w, h, r, r, r, r)
    Else
        Set DC_Rect = lyr.CreateRectangle2(ox + x, oy + y, w, h)
    End If
End Function

Private Function DC_Ellipse(ByVal cx As Double, ByVal cy As Double, ByVal rx As Double, ByVal ry As Double) As Object
    Set DC_Ellipse = lyr.CreateEllipse2(ox + cx, oy + cy, rx, ry)
End Function

Private Function DC_Line(ByVal x1 As Double, ByVal y1 As Double, ByVal x2 As Double, ByVal y2 As Double) As Object
    Set DC_Line = lyr.CreateLineSegment(ox + x1, oy + y1, ox + x2, oy + y2)
End Function

Private Sub DC_PathStart()
    Set crv = CreateCurve(doc)
End Sub

Private Sub DC_MoveTo(ByVal x As Double, ByVal y As Double)
    Set sp = crv.CreateSubPath(ox + x, oy + y)
End Sub

Private Sub DC_LineTo(ByVal x As Double, ByVal y As Double)
    sp.AppendLineSegment ox + x, oy + y
End Sub

Private Sub DC_CurveTo(ByVal x As Double, ByVal y As Double, ByVal c1x As Double, ByVal c1y As Double, ByVal c2x As Double, ByVal c2y As Double)
    sp.AppendCurveSegment2 ox + x, oy + y, ox + c1x, oy + c1y, ox + c2x, oy + c2y
End Sub

Private Sub DC_ClosePath()
    sp.Closed = True
End Sub

Private Function DC_PathEnd() As Object
    Set DC_PathEnd = lyr.CreateCurve(crv)
End Function

Private Function DC_Text(ByVal l As Double, ByVal tp As Double, ByVal r As Double, ByVal b As Double, ByVal txt As String, ByVal fnt As String, ByVal sz As Double, ByVal sty As Long, ByVal algn As Long, ByVal leading As Double) As Object
    Dim q As Object, i As Long, over As Boolean
    Set q = lyr.CreateParagraphText(ox + l, oy + tp, ox + r, oy + b, txt)
    On Error Resume Next
    q.Text.Story.Font = fnt
    q.Text.Story.Size = sz
    q.Text.Story.Style = sty
    If Err.Number <> 0 Then DC_Note "Check the font and weight of: " & Left(txt, 25)
    Err.Clear
    q.Text.Story.Alignment = algn
    If leading > 0 Then
        q.Text.Story.LineSpacingType = cdrPointLineSpacing
        q.Text.Story.LineSpacing = leading
    End If
    If Err.Number <> 0 Then DC_Note "Check the alignment and line spacing of: " & Left(txt, 25)
    Err.Clear
    ' Make the frame taller if the words do not fit.
    For i = 1 To 20
        over = False
        over = q.Text.Overflow
        If Not over Then Exit For
        q.SizeHeight = q.SizeHeight * 1.12
    Next i
    If over Then DC_Note "Text does not fit its box: " & Left(txt, 25)
    Set DC_Text = q
End Function

Private Sub DC_Fill(ByVal q As Object, ByVal c As Object)
    q.Fill.ApplyUniformFill c
End Sub

Private Sub DC_NoFill(ByVal q As Object)
    q.Fill.ApplyNoFill
End Sub

Private Sub DC_Gradient(ByVal q As Object, ByVal c1 As Object, ByVal c2 As Object, ByVal ang As Double)
    On Error Resume Next
    q.Fill.ApplyFountainFill c1, c2, cdrLinearFountainFill, ang
    If Err.Number <> 0 Then
        Err.Clear
        q.Fill.ApplyUniformFill c1
        DC_Note "A gradient was replaced with a flat colour."
    End If
End Sub

Private Sub DC_Outline(ByVal q As Object, ByVal w As Double, ByVal c As Object)
    q.Outline.Width = w
    q.Outline.Color.CopyAssign c
End Sub

Private Sub DC_NoOutline(ByVal q As Object)
    q.Outline.SetNoOutline
End Sub

Private Sub DC_Opacity(ByVal q As Object, ByVal pct As Long)
    On Error Resume Next
    q.Transparency.ApplyUniformTransparency pct
    If Err.Number <> 0 Then DC_Note "Some transparency could not be applied."
End Sub

Private Sub DC_Rotate(ByVal q As Object, ByVal ang As Double, ByVal cx As Double, ByVal cy As Double)
    On Error Resume Next
    q.RotateEx ang, ox + cx, oy + cy
    If Err.Number <> 0 Then DC_Note "Some rotated text needs turning by hand."
End Sub

Private Sub DC_Name(ByVal q As Object, ByVal nm As String)
    On Error Resume Next
    q.Name = nm
End Sub
`;

  /* ---------- layout -> SVG preview ---------- */

  function layoutToSvg(layout) {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const css = (c) => {
      if (!c) return 'none';
      if (c.gradient) return css(c.gradient[0]);
      const v = c.rgb || [0, 1, 2].map((i) => Math.round(255 * (1 - c.cmyk[i] / 100) * (1 - c.cmyk[3] / 100)));
      return `rgb(${v.join(',')})`;
    };
    let defs = '';
    const body = layout.items.map((it, i) => {
      let fill = css(it.fill);
      if (it.fill && it.fill.gradient) {
        const a = (-(it.fill.angle || 0) * Math.PI) / 180, c = Math.cos(a) / 2, s = Math.sin(a) / 2;
        defs += `<linearGradient id="dcg${i}" x1="${r3(0.5 - c)}" y1="${r3(0.5 - s)}" x2="${r3(0.5 + c)}" y2="${r3(0.5 + s)}"><stop stop-color="${css(it.fill.gradient[0])}"/><stop offset="1" stop-color="${css(it.fill.gradient[1])}"/></linearGradient>`;
        fill = `url(#dcg${i})`;
      }
      const look = `fill="${fill}" stroke="${css(it.stroke)}" stroke-width="${r3(it.strokeWidth || 0)}" opacity="${r3(it.opacity == null ? 1 : it.opacity)}"`;
      if (it.type === 'rect') return `<rect x="${r3(it.x)}" y="${r3(it.y)}" width="${r3(it.w)}" height="${r3(it.h)}" rx="${r3(it.radius || 0)}" ${look}/>`;
      if (it.type === 'ellipse') return `<ellipse cx="${r3(it.x + it.w / 2)}" cy="${r3(it.y + it.h / 2)}" rx="${r3(it.w / 2)}" ry="${r3(it.h / 2)}" ${look}/>`;
      if (it.type === 'line') return `<line x1="${r3(it.x1)}" y1="${r3(it.y1)}" x2="${r3(it.x2)}" y2="${r3(it.y2)}" ${look}/>`;
      if (it.type === 'path') return `<path d="${it.segs.map((s) => s[0] + s.slice(1).map(r3).join(' ')).join('')}" ${look}/>`;
      if (it.type === 'image') return `<rect x="${r3(it.x)}" y="${r3(it.y)}" width="${r3(it.w)}" height="${r3(it.h)}" fill="#d9d9d9"/>`;
      const size = it.size * MM.pt, lead = (it.leading || it.size * 1.2) * MM.pt;
      const rows = [];
      for (const para of it.text.split('\n')) {
        let row = '';
        for (const word of para.split(' ')) {
          const next = row ? row + ' ' + word : word;
          if (row && textWidth(next, size, it.weight) > it.w * 1.02) { rows.push(row); row = word; } else row = next;
        }
        rows.push(row);
      }
      const ax = it.align === 'center' ? it.x + it.w / 2 : it.align === 'right' ? it.x + it.w : it.x;
      const anchor = { center: 'middle', right: 'end' }[it.align] || 'start';
      const turn = it.rotate ? ` transform="rotate(${r3(it.rotate)} ${r3(it.x)} ${r3(it.y)})"` : '';
      return `<g opacity="${r3(it.opacity == null ? 1 : it.opacity)}"${turn}><rect class="dc-frame" x="${r3(it.x)}" y="${r3(it.y)}" width="${r3(it.w)}" height="${r3(it.h)}" fill="none"/>` +
        `<text font-family="${esc(it.font)}, Arial, sans-serif" font-size="${r3(size)}" font-weight="${it.weight}" font-style="${it.italic ? 'italic' : 'normal'}" text-anchor="${anchor}" fill="${css(it.color)}">` +
        rows.map((r, j) => `<tspan x="${r3(ax)}" y="${r3(it.y + size * 0.95 + j * lead)}">${esc(r)}</tspan>`).join('') + '</text></g>';
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r3(layout.page.width)} ${r3(layout.page.height)}"><defs>${defs}</defs><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`;
  }

  /* ---------- one call that does it all ---------- */

  function convert(source, options) {
    const text = String(source || '').replace(/^\uFEFF/, '').trim();
    if (!text) throw new Error('The file is empty.');
    let result;
    if (text[0] === '<') {
      const a = svgToLayout(text, options);
      const b = normaliseLayout(a.layout, {});
      result = { layout: b.layout, warnings: a.warnings.concat(b.warnings) };
      if (!b.layout.items.some((i) => i.type === 'text')) {
        result.warnings.unshift('No live text was found. The words were probably turned into outlines when the SVG was exported. Export again with text kept as text.');
      }
    } else {
      let json;
      // AI tools often wrap JSON in a code fence.
      try { json = JSON.parse(text.replace(/^```\w*\s*/, '').replace(/```$/, '')); }
      catch (e) { throw new Error('This is not an SVG or a valid JSON layout. ' + e.message); }
      result = normaliseLayout(json, options);
    }
    result.vba = layoutToVba(result.layout, options);
    result.preview = layoutToSvg(result.layout);
    return result;
  }

  return { convert, svgToLayout, normaliseLayout, layoutToVba, layoutToSvg, parsePath, parseColor, lengthToMm };
});
