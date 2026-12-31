import { fnv1a } from './static';

// 枠と背景のエディタ (/frame/:shortId とワークベンチの 4 背景, docs/ui-workbench.md「枠」) のクライアント。
// 合成の規則は docs/worker-protocol-payload-finish.md「stage」の frame と同じ。テンプレートリテラルなのでバッククォートと ${ は書かない。
export const frameJs = `
(function () {
  'use strict';

  var WORK_MAX = 1280;
  var SCAN_MAX = 480;
  var THUMB_MAX = 360;
  var SHELF_HEIGHT = 140;
  // 狭い画面は、上に残るプレビューと下の操作のあいだが狭いので棚を低くする。
  var SHELF_HEIGHT_NARROW = 88;
  var SHELF_MAX_WIDTH = 224;
  var MAX_STROKES = 200;
  var MAX_STROKE_POINTS = 2000;
  var MAX_TOTAL_POINTS = 20000;
  var MIN_SIZE = 0.02;
  var HEX_RE = /^#[0-9a-fA-F]{6}$/;
  var FALLBACK_LINE = { color: '#4a3152', width: 0.6, pattern: 'solid' };
  var FALLBACK_RIM = { color: '#2e2236', width: 0.25 };
  // 斜線の線の柄（docs/worker-protocol-payload-finish.md「stage」の frame）。値は線の幅 w に対する比。
  var SLASH = { period: 2.2, thickness: 0.14, offset: 0.34 };
  // 斜線が見える太さの下限（長辺に対する %）。斜線に切り替えたとき、これより細ければここまで上げる。
  var SLASH_MIN_WIDTH = 1.2;
  var SIDE_KEYS = ['top', 'right', 'bottom', 'left'];
  // 辺の名前から [x0, y0, x1, y1] の添字へ。
  var EDGE_INDEX = { left: 0, top: 1, right: 2, bottom: 3 };
  var EDGE_SIDE = ['left', 'top', 'right', 'bottom'];

  function r4(v) { return Math.round(v * 10000) / 10000; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function clampCoord(v) { return clamp(v, -1, 2); }
  function isHex(v) { return typeof v === 'string' && HEX_RE.test(v); }

  // ---- 状態から決まるもの (DOM を持たない) ----
  function darken(hex) {
    return '#' + [1, 3, 5].map(function (i) {
      return ('0' + Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.65).toString(16)).slice(-2);
    }).join('');
  }

  function previewAspect(width, height) {
    var a = width / height;
    return a < 0.79 ? 'portrait' : a > 1.27 ? 'landscape' : 'square';
  }

  // catalog の stage.frame が欠くところを埋めた、worker が省略した値に使うもの。
  function baseDefaults(defaults) {
    var d = defaults || {};
    var line = d.line || {};
    var rim = d.rim || {};
    var expand = d.expand;
    var margin = {};
    SIDE_KEYS.forEach(function (k) {
      margin[k] = typeof expand === 'boolean' ? expand : !expand || expand[k] !== false;
    });
    return {
      line: {
        color: isHex(line.color) ? line.color.toLowerCase() : FALLBACK_LINE.color,
        width: typeof line.width === 'number' ? line.width : FALLBACK_LINE.width,
        pattern: line.pattern === 'slash' ? 'slash' : FALLBACK_LINE.pattern
      },
      rim: {
        color: isHex(rim.color) ? rim.color.toLowerCase() : FALLBACK_RIM.color,
        width: typeof rim.width === 'number' ? rim.width : FALLBACK_RIM.width
      },
      paper: isHex(d.paper) ? d.paper.toLowerCase() : null,
      margin: margin,
      sides: d.sides || null
    };
  }

  function initialState(d) {
    return {
      framed: true,
      box: [0, 0, 1, 1],
      sides: { top: 'out', right: 'cut', bottom: 'cut', left: 'cut' },
      backdrop: null,
      lineOn: true,
      lineColor: d.line.color,
      lineWidth: d.line.width,
      linePattern: d.line.pattern,
      rimColor: d.rim.color,
      rimWidth: d.rim.width,
      paper: null,
      // 辺ごとの余白の有無（frame.expand）と、出力範囲の辺 [x0, y0, x1, y1]（null は自動。frame.canvas）。
      margin: { top: d.margin.top, right: d.margin.right, bottom: d.margin.bottom, left: d.margin.left },
      edges: [null, null, null, null],
      strokes: [],
      shadowOn: false,
      shadowKeep: null
    };
  }

  function copyState(s) {
    return {
      framed: s.framed,
      box: s.box.slice(),
      sides: { top: s.sides.top, right: s.sides.right, bottom: s.sides.bottom, left: s.sides.left },
      backdrop: s.backdrop ? { kind: s.backdrop.kind, name: s.backdrop.name, color: s.backdrop.color } : null,
      lineOn: s.lineOn,
      lineColor: s.lineColor,
      lineWidth: s.lineWidth,
      linePattern: s.linePattern,
      rimColor: s.rimColor,
      rimWidth: s.rimWidth,
      paper: s.paper,
      margin: { top: s.margin.top, right: s.margin.right, bottom: s.margin.bottom, left: s.margin.left },
      edges: s.edges.slice(),
      // 描き終えたストロークは書き換えないので、配列だけ写せばよい。
      strokes: s.strokes.slice(),
      shadowOn: s.shadowOn,
      shadowKeep: s.shadowKeep
    };
  }

  function findByName(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  // 柄と一緒に出す線と紙の見本。セットが無いカタログは recipe の既定の 1 色だけになる。
  function swatchSets(data, d) {
    if (data.sets && data.sets.length) return data.sets;
    return [{ name: '', lines: [{ line: d.line.color, rim: d.rim.color }], papers: ['#ffffff'] }];
  }

  function swatchSet(data, d, backdrop, fallbackName) {
    var sets = swatchSets(data, d);
    var entry = backdrop && backdrop.kind === 'pattern' ? findByName(data.backdrops, backdrop.name) : null;
    return (entry && findByName(sets, entry.set)) || findByName(sets, fallbackName) || sets[0];
  }

  // 柄を替えた状態。別のセットの柄なら、選んでいた線と紙は同じ順番の見本に移す。
  function withBackdrop(s, name, data, d, fallbackSet) {
    var next = copyState(s);
    var from = swatchSet(data, d, s.backdrop, fallbackSet);
    next.backdrop = { kind: 'pattern', name: name };
    var to = swatchSet(data, d, next.backdrop, from.name);
    if (from === to) return next;
    for (var i = 0; i < from.lines.length; i++) {
      if (from.lines[i].line !== s.lineColor || !to.lines[i]) continue;
      next.lineColor = to.lines[i].line;
      if (s.rimColor === from.lines[i].rim) next.rimColor = to.lines[i].rim;
      break;
    }
    var j = from.papers.indexOf(s.paper);
    if (j >= 0 && to.papers[j]) next.paper = to.papers[j];
    return next;
  }

  function effectivePaper(s, data, d) {
    if (s.paper) return s.paper;
    var entry = s.backdrop && s.backdrop.kind === 'pattern' ? findByName(data.backdrops, s.backdrop.name) : null;
    return (entry && entry.paper) || d.paper || '#ffffff';
  }

  function sameBand(a, b) {
    return a && b ? a.color === b.color && a.width === b.width : a === b;
  }

  // stage の options。compact (ワークベンチ) は catalog の既定どおりの線・縁・余白を書かず、worker に埋めさせる。
  // 紙の色はおまかせなら常に書かない (worker が柄の paper を使う)。
  function buildOptions(s, compact, d) {
    var options = {};
    if (s.backdrop) options.backdrop = s.backdrop.kind === 'solid' ? s.backdrop.color : s.backdrop.name;
    if (!s.shadowOn) options.shadow_from = null;
    else if (s.shadowKeep) options.shadow_from = s.shadowKeep;
    if (!s.framed) return options;
    var line = s.lineOn && s.lineWidth > 0 ? { color: s.lineColor, width: r4(s.lineWidth) } : null;
    var rim = s.lineOn && s.rimWidth > 0 ? { color: s.rimColor, width: r4(s.rimWidth) } : null;
    var frame = {
      box: s.box.map(r4),
      sides: { top: s.sides.top, right: s.sides.right, bottom: s.sides.bottom, left: s.sides.left }
    };
    var margin = { top: s.margin.top, right: s.margin.right, bottom: s.margin.bottom, left: s.margin.left };
    var edges = s.edges.map(function (v) { return v === null ? null : r4(v); });
    if (compact) {
      if (!sameBand(line, d.line.width > 0 ? d.line : null)) frame.line = line;
      if (!sameBand(rim, d.rim.width > 0 ? d.rim : null)) frame.rim = rim;
      if (s.paper) frame.paper = s.paper;
      if (SIDE_KEYS.some(function (k) { return margin[k] !== d.margin[k]; })) frame.expand = margin;
      if (edges.some(function (v) { return v !== null; })) frame.canvas = edges;
    } else {
      if (line) line.pattern = s.linePattern;
      frame.line = line;
      frame.rim = rim;
      if (s.paper) frame.paper = s.paper;
      frame.expand = margin;
      frame.canvas = edges;
    }
    if (s.strokes.length) {
      frame.strokes = s.strokes.map(function (stroke) {
        return { mode: stroke.mode, width: stroke.width, points: stroke.points.map(function (p) { return [p[0], p[1]]; }) };
      });
    }
    options.frame = frame;
    return options;
  }

  // ---- 画像 ----
  var images = {};
  var imageListeners = [];
  function cachedImage(url) {
    var img = images[url];
    if (!img) {
      img = images[url] = new Image();
      img.onload = function () { imageListeners.forEach(function (fn) { fn(); }); };
      img.src = url;
    }
    return img;
  }
  function ready(img) { return !!img && img.complete && img.naturalWidth > 0; }

  function loadFirst(urls) {
    return new Promise(function (resolve, reject) {
      var i = 0;
      function next() {
        if (i >= urls.length) return reject(new Error('画像を読み込めません: ' + urls[0]));
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = next;
        img.src = urls[i++];
      }
      next();
    });
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function alphaBBox(source, maxSide) {
    var scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    var w = Math.max(1, Math.round(source.width * scale));
    var h = Math.max(1, Math.round(source.height * scale));
    var cx = makeCanvas(w, h).getContext('2d');
    cx.drawImage(source, 0, 0, w, h);
    var data = cx.getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 0) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h];
  }

  // ---- 合成 (docs/worker-protocol-payload-finish.md「stage」の frame) ----
  // pic は絵の px 寸法 {w, h}。surface は層を縮めて持つ作業用 canvas の組。
  function lineWidthPct(s) { return s.lineOn && s.lineWidth > 0 ? s.lineWidth : 0; }
  function rimWidthPct(s) { return s.lineOn && s.rimWidth > 0 ? s.rimWidth : 0; }
  // 枠全体（外の rim + line + 内の rim）の半幅。cut の境目と自動 canvas はこの縁で決まる。
  function frameHalfPct(s) { return lineWidthPct(s) / 2 + rimWidthPct(s); }
  // 納品画像の長辺に対する % を、x / y の分数に直す。
  function pctToX(pct, pic) { return (pct / 100) * Math.max(pic.w, pic.h) / pic.w; }
  function pctToY(pct, pic) { return (pct / 100) * Math.max(pic.w, pic.h) / pic.h; }
  function boxOf(s) { return s.framed ? s.box : [0, 0, 1, 1]; }

  function makeSurface(figure, outline, pic, maxSide) {
    var scale = Math.min(1, maxSide / Math.max(pic.w, pic.h));
    var w = Math.max(1, Math.round(pic.w * scale));
    var h = Math.max(1, Math.round(pic.h * scale));
    var sf = { w: w, h: h, pic: pic, fig: makeCanvas(w, h), out: makeCanvas(w, h), mask: makeCanvas(w, h), mFig: makeCanvas(w, h), mOut: makeCanvas(w, h) };
    if (figure) sf.fig.getContext('2d').drawImage(figure, 0, 0, w, h);
    if (outline) sf.out.getContext('2d').drawImage(outline, 0, 0, w, h);
    return sf;
  }

  function drawStroke(sf, stroke, from) {
    var mctx = sf.mask.getContext('2d');
    var pts = stroke.points;
    mctx.save();
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    mctx.lineWidth = (stroke.width / 100) * Math.max(sf.w, sf.h);
    if (stroke.mode === 'erase') {
      mctx.globalCompositeOperation = 'destination-out';
      mctx.strokeStyle = '#000';
      mctx.fillStyle = '#000';
    } else {
      mctx.globalCompositeOperation = 'source-over';
      mctx.strokeStyle = '#fff';
      mctx.fillStyle = '#fff';
    }
    if (pts.length === 1) {
      mctx.beginPath();
      mctx.arc(pts[0][0] * sf.w, pts[0][1] * sf.h, mctx.lineWidth / 2, 0, Math.PI * 2);
      mctx.fill();
    } else {
      var start = Math.max(0, from - 1);
      mctx.beginPath();
      mctx.moveTo(pts[start][0] * sf.w, pts[start][1] * sf.h);
      for (var i = start + 1; i < pts.length; i++) mctx.lineTo(pts[i][0] * sf.w, pts[i][1] * sf.h);
      mctx.stroke();
    }
    mctx.restore();
  }

  // [lo, hi) に中心が入る画素の範囲。
  function pixelSpan(lo, hi, size) {
    return [clamp(Math.ceil(lo * size - 0.5), 0, size), clamp(Math.ceil(hi * size - 0.5), 0, size)];
  }

  function clearBand(sf, x0, y0, x1, y1) {
    var xs = pixelSpan(x0, x1, sf.w);
    var ys = pixelSpan(y0, y1, sf.h);
    if (xs[1] > xs[0] && ys[1] > ys[0]) sf.mask.getContext('2d').clearRect(xs[0], ys[0], xs[1] - xs[0], ys[1] - ys[0]);
  }

  function rebuildMask(sf, s) {
    var mctx = sf.mask.getContext('2d');
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, sf.w, sf.h);
    mctx.fillStyle = '#fff';
    mctx.fillRect(0, 0, sf.w, sf.h);
    if (!s.framed) return;
    var hx = pctToX(frameHalfPct(s), sf.pic);
    var hy = pctToY(frameHalfPct(s), sf.pic);
    var b = s.box;
    // 切る辺は枠の内縁を境にした半平面。画素の中心が残る側にあれば残す。
    if (s.sides.left === 'cut') mctx.clearRect(0, 0, clamp(Math.ceil((b[0] + hx) * sf.w - 0.5), 0, sf.w), sf.h);
    if (s.sides.right === 'cut') {
      var rs = clamp(Math.floor((b[2] - hx) * sf.w - 0.5) + 1, 0, sf.w);
      mctx.clearRect(rs, 0, sf.w - rs, sf.h);
    }
    if (s.sides.top === 'cut') mctx.clearRect(0, 0, sf.w, clamp(Math.ceil((b[1] + hy) * sf.h - 0.5), 0, sf.h));
    if (s.sides.bottom === 'cut') {
      var bs = clamp(Math.floor((b[3] - hy) * sf.h - 0.5) + 1, 0, sf.h);
      mctx.clearRect(0, bs, sf.w, sf.h - bs);
    }
    // behind の辺は、その辺の枠の帯（角まで含む）の下だけ抜く。枠は背景側にあるので、枠がキャラの上に見える。
    var bx0 = b[0] - hx, by0 = b[1] - hy, bx1 = b[2] + hx, by1 = b[3] + hy;
    if (s.sides.top === 'behind') clearBand(sf, bx0, b[1] - hy, bx1, b[1] + hy);
    if (s.sides.right === 'behind') clearBand(sf, b[2] - hx, by0, b[2] + hx, by1);
    if (s.sides.bottom === 'behind') clearBand(sf, bx0, b[3] - hy, bx1, b[3] + hy);
    if (s.sides.left === 'behind') clearBand(sf, b[0] - hx, by0, b[0] + hx, by1);
    for (var i = 0; i < s.strokes.length; i++) drawStroke(sf, s.strokes[i], 0);
  }

  function applyMask(sf) {
    var pairs = [[sf.fig, sf.mFig], [sf.out, sf.mOut]];
    for (var i = 0; i < pairs.length; i++) {
      var c = pairs[i][1].getContext('2d');
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, sf.w, sf.h);
      c.drawImage(pairs[i][0], 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(sf.mask, 0, 0);
      c.globalCompositeOperation = 'source-over';
    }
  }

  function autoRect(sf, s) {
    if (!s.framed) return [0, 0, 1, 1];
    var scale = Math.min(1, SCAN_MAX / Math.max(sf.w, sf.h));
    var sum = makeCanvas(Math.max(1, Math.round(sf.w * scale)), Math.max(1, Math.round(sf.h * scale)));
    var sctx = sum.getContext('2d');
    sctx.drawImage(sf.mOut, 0, 0, sum.width, sum.height);
    sctx.drawImage(sf.mFig, 0, 0, sum.width, sum.height);
    var vis = alphaBBox(sum, SCAN_MAX);
    var hx = pctToX(frameHalfPct(s), sf.pic);
    var hy = pctToY(frameHalfPct(s), sf.pic);
    var b = s.box;
    var r = [b[0] - hx, b[1] - hy, b[2] + hx, b[3] + hy];
    if (vis) r = [Math.min(r[0], vis[0]), Math.min(r[1], vis[1]), Math.max(r[2], vis[2]), Math.max(r[3], vis[3])];
    var mx = pctToX(4, sf.pic);
    var my = pctToY(4, sf.pic);
    var m = s.margin;
    return [
      clamp(r[0] - mx, m.left ? -1 : 0, 2),
      clamp(r[1] - my, m.top ? -1 : 0, 2),
      clamp(r[2] + mx, -1, m.right ? 2 : 1),
      clamp(r[3] + my, -1, m.bottom ? 2 : 1)
    ];
  }

  function outputRect(s, auto) {
    if (!s.framed) return [0, 0, 1, 1];
    return auto.map(function (v, i) { return s.edges[i] === null ? v : s.edges[i]; });
  }

  // view は描く先の写像 {X, Y} (絵の分数 → CSS px) と、絵の 1px あたりの CSS px、出力範囲、dpr。
  function fillArea(g, view, rect, style) {
    var x = view.X(rect[0]), y = view.Y(rect[1]);
    g.fillStyle = style;
    g.fillRect(x, y, view.X(rect[2]) - x, view.Y(rect[3]) - y);
  }

  function drawPattern(g, x, y, w, h, entry, aspect) {
    var previews = entry && entry.previews;
    if (previews) {
      var url = previews[aspect];
      var img = url ? cachedImage(url) : null;
      if (!ready(img)) {
        // 読み込み中と欠けた形は、読めている別の形で代える。
        Object.keys(previews).some(function (k) {
          var other = url ? images[previews[k]] : cachedImage(previews[k]);
          if (ready(other)) img = other;
          return ready(other);
        });
      }
      if (ready(img)) {
        // 箱を覆うように拡大して左上に合わせる。
        var z = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.drawImage(img, x, y, img.naturalWidth * z, img.naturalHeight * z);
        g.restore();
        return;
      }
    } else if (entry && entry.thumbnail) {
      var thumb = cachedImage(entry.thumbnail);
      if (ready(thumb)) {
        // 柄は box の長辺で正規化した座標で描かれる (左上原点) ので、サムネイルを長辺比で拡大し左上から敷き詰めると倍率が揃う。
        var k = Math.max(w, h) / Math.max(thumb.naturalWidth, thumb.naturalHeight);
        var pat = g.createPattern(thumb, 'repeat');
        pat.setTransform(new DOMMatrix([k, 0, 0, k, x, y]));
        g.save();
        g.fillStyle = pat;
        g.fillRect(x, y, w, h);
        g.restore();
        return;
      }
    }
    g.fillStyle = '#c9c9d0';
    g.fillRect(x, y, w, h);
  }

  var slashTiles = {};
  // u = (x + y) / √2 の周期の縞なので、x・y とも周期 × √2 の正方形を敷けば継ぎ目なく続く。
  // 座標は出力キャンバスの左上を原点にした納品の px。
  function slashPattern(g, s, view, pic) {
    var w = (lineWidthPct(s) / 100) * Math.max(pic.w, pic.h);
    var period = SLASH.period * w;
    var side = period * Math.SQRT2;
    var n = Math.max(4, Math.min(512, Math.round(side * view.scale * view.dpr)));
    var key = [w, n, s.lineColor].join(',');
    var tile = slashTiles[key];
    if (!tile) {
      tile = slashTiles[key] = makeCanvas(n, n);
      var tctx = tile.getContext('2d');
      var img = tctx.createImageData(n, n);
      var rgb = [parseInt(s.lineColor.slice(1, 3), 16), parseInt(s.lineColor.slice(3, 5), 16), parseInt(s.lineColor.slice(5, 7), 16)];
      var s1 = 0.2 * period;
      var s2 = s1 + SLASH.offset * w;
      var t = SLASH.thickness * w;
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var x = ((c + 0.5) / n) * side;
          var y = ((r + 0.5) / n) * side;
          var phase = ((x + y) / Math.SQRT2) % period;
          var a = Math.max(clamp(Math.min(phase - s1, s1 + t - phase) + 0.5, 0, 1), clamp(Math.min(phase - s2, s2 + t - phase) + 0.5, 0, 1));
          var o = (r * n + c) * 4;
          img.data[o] = rgb[0];
          img.data[o + 1] = rgb[1];
          img.data[o + 2] = rgb[2];
          img.data[o + 3] = Math.round(a * 255);
        }
      }
      tctx.putImageData(img, 0, 0);
    }
    var pat = g.createPattern(tile, 'repeat');
    var k = (side * view.scale) / n;
    pat.setTransform(new DOMMatrix([k, 0, 0, k, view.X(view.rect[0]), view.Y(view.rect[1])]));
    return pat;
  }

  function drawRing(g, s, view, pic, halfPct, color) {
    if (halfPct <= 0) return;
    var hx = pctToX(halfPct, pic);
    var hy = pctToY(halfPct, pic);
    var b = s.box;
    g.fillStyle = color;
    var ox0 = view.X(b[0] - hx), oy0 = view.Y(b[1] - hy), ox1 = view.X(b[2] + hx), oy1 = view.Y(b[3] + hy);
    var ix0 = view.X(b[0] + hx), iy0 = view.Y(b[1] + hy), ix1 = view.X(b[2] - hx), iy1 = view.Y(b[3] - hy);
    if (ix1 <= ix0 || iy1 <= iy0) {
      g.fillRect(ox0, oy0, ox1 - ox0, oy1 - oy0);
      return;
    }
    g.beginPath();
    g.rect(ox0, oy0, ox1 - ox0, oy1 - oy0);
    g.rect(ix0, iy0, ix1 - ix0, iy1 - iy0);
    g.fill('evenodd');
  }

  // 背景、枠の線 (rim の色でリング全体を塗り、その上に line のリング)、層の順。紙は呼び出し側が先に塗る。
  function paintPicture(g, s, view, sf, data, paper) {
    var pic = sf.pic;
    var b = boxOf(s);
    var x = view.X(b[0]), y = view.Y(b[1]);
    var w = view.X(b[2]) - x, h = view.Y(b[3]) - y;
    var bd = s.backdrop;
    if (bd && bd.kind === 'solid') {
      g.fillStyle = bd.color;
      g.fillRect(x, y, w, h);
    } else {
      drawPattern(g, x, y, w, h, bd ? findByName(data.backdrops, bd.name) : null, previewAspect((b[2] - b[0]) * pic.w, (b[3] - b[1]) * pic.h));
    }
    if (s.framed) {
      drawRing(g, s, view, pic, frameHalfPct(s), s.rimColor);
      if (s.linePattern === 'slash' && lineWidthPct(s) > 0) {
        drawRing(g, s, view, pic, lineWidthPct(s) / 2, paper);
        drawRing(g, s, view, pic, lineWidthPct(s) / 2, slashPattern(g, s, view, pic));
      } else {
        drawRing(g, s, view, pic, lineWidthPct(s) / 2, s.lineColor);
      }
    }
    var fx = view.X(0), fy = view.Y(0);
    g.drawImage(sf.mOut, fx, fy, view.X(1) - fx, view.Y(1) - fy);
    g.drawImage(sf.mFig, fx, fy, view.X(1) - fx, view.Y(1) - fy);
  }

  // 出力範囲 rect だけを、幅 width / 高さ height (CSS px) の canvas に描く。
  function drawCropped(cv, s, sf, rect, data, d, width, height) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.max(1, Math.round(width * dpr)), ph = Math.max(1, Math.round(height * dpr));
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    var view = {
      X: function (v) { return ((v - rect[0]) / (rect[2] - rect[0])) * width; },
      Y: function (v) { return ((v - rect[1]) / (rect[3] - rect[1])) * height; },
      scale: width / ((rect[2] - rect[0]) * sf.pic.w),
      rect: rect,
      dpr: dpr
    };
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingQuality = 'high';
    var paper = effectivePaper(s, data, d);
    fillArea(g, view, rect, paper);
    paintPicture(g, s, view, sf, data, paper);
  }

  function rectAspect(rect, pic) {
    return ((rect[2] - rect[0]) * pic.w) / ((rect[3] - rect[1]) * pic.h);
  }

  // ---- 部品 ----
  // config: {roots, canvas, stage, shelf, note, data: {backdrops, sets, defaults, solidColor}, compact, baseFrame, initial, shelfScope, onChange}
  // compact はワークベンチ: 出力そのものを器の中に映し、options は catalog の既定を省く。
  function mount(config) {
    var data = config.data;
    var compact = !!config.compact;
    var d = baseDefaults(data.defaults);
    var canvas = config.canvas;
    var stageEl = config.stage;
    var ctx = canvas.getContext('2d');

    function $all(sel) {
      var found = [];
      config.roots.forEach(function (root) {
        if (root.matches(sel)) found.push(root);
        found = found.concat(Array.prototype.slice.call(root.querySelectorAll(sel)));
      });
      return found;
    }
    function $(sel) { return $all(sel)[0] || null; }
    function each(sel, type, fn) {
      $all(sel).forEach(function (el) { el.addEventListener(type, function (e) { fn(el, e); }); });
    }

    var state = initialState(d);
    var baseBox = [0, 0, 1, 1];
    var ui = { tool: 'box', brush: 2, cursor: null, preview: null, group: null };
    var history = [];
    var future = [];
    var gesturing = false;
    var submittedKey = null;
    var key = null;
    var pic = null;
    var main = null;
    var thumb = null;
    var scratch = null;
    var auto = [0, 0, 1, 1];
    var maskDirty = true;
    var layersDirty = true;
    var autoDirty = true;
    var thumbStale = true;
    var thumbRect = [0, 0, 1, 1];
    var shelf = [];
    var loadToken = 0;

    function patternButtons() { return $all('[data-fr-backdrop]'); }

    function syncGroup() {
      var name = state.backdrop && state.backdrop.kind === 'pattern' ? state.backdrop.name : null;
      patternButtons().forEach(function (el) {
        if (el.getAttribute('data-fr-backdrop') === name) ui.group = el.getAttribute('data-fr-in');
      });
    }

    function shownSetName() {
      return ui.group && ui.group.indexOf('set:') === 0 ? ui.group.slice(4) : null;
    }

    function currentSet() { return swatchSet(data, d, state.backdrop, shownSetName()); }

    function invalidate() {
      maskDirty = true;
      thumbStale = true;
    }

    // ---- 取り消し ----
    function begin() {
      if (gesturing) return;
      gesturing = true;
      history.push(copyState(state));
      if (history.length > 200) history.shift();
      future = [];
    }
    function end() { gesturing = false; }

    function restore(snap) {
      state = snap;
      invalidate();
      syncGroup();
      syncControls();
      changed();
    }
    function undo() {
      if (!history.length) return;
      future.push(copyState(state));
      restore(history.pop());
    }
    function redo() {
      if (!future.length) return;
      history.push(copyState(state));
      restore(future.pop());
    }

    // ---- 作業用の合成 ----
    function refresh() {
      if (maskDirty) {
        rebuildMask(main, state);
        maskDirty = false;
        layersDirty = true;
      }
      if (layersDirty) {
        applyMask(main);
        layersDirty = false;
        autoDirty = true;
      }
      if (autoDirty) {
        auto = autoRect(main, state);
        autoDirty = false;
      }
    }

    function canvasRect() { return outputRect(state, auto); }

    function canvasValid() {
      var c = canvasRect();
      return c[0] < c[2] && c[1] < c[3];
    }

    function compose(sf, s) {
      rebuildMask(sf, s);
      applyMask(sf);
      return outputRect(s, autoRect(sf, s));
    }

    // ---- 表示範囲 ----
    var view = [0, 0, 1, 1];
    var cssW = 1;
    var cssH = 1;
    var dpr = 1;

    function recomputeView() {
      if (!pic) return;
      refresh();
      var c = canvasRect();
      var b = boxOf(state);
      var r = [Math.min(0, b[0], c[0]), Math.min(0, b[1], c[1]), Math.max(1, b[2], c[2]), Math.max(1, b[3], c[3])];
      var pad = compact ? 0.02 : 0.08;
      var px = (r[2] - r[0]) * pad;
      var py = (r[3] - r[1]) * pad;
      view = [r[0] - px, r[1] - py, r[2] + px, r[3] + py];
      layout();
    }

    function layout() {
      if (!pic) return;
      var narrow = window.matchMedia('(max-width: 860px)').matches;
      var availW = compact ? stageEl.clientWidth : Math.max(200, stageEl.clientWidth - 16);
      var availH = compact ? stageEl.clientHeight : Math.max(240, window.innerHeight * (narrow ? 0.45 : 0.66));
      if (availW <= 0 || availH <= 0) return;
      var vwPx = (view[2] - view[0]) * pic.w;
      var vhPx = (view[3] - view[1]) * pic.h;
      var s = Math.min(availW / vwPx, availH / vhPx);
      cssW = Math.max(1, Math.floor(vwPx * s));
      cssH = Math.max(1, Math.floor(vhPx * s));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      schedule();
    }

    function X(x) { return ((x - view[0]) / (view[2] - view[0])) * cssW; }
    function Y(y) { return ((y - view[1]) / (view[3] - view[1])) * cssH; }
    function fromEvent(e) {
      var rect = canvas.getBoundingClientRect();
      return [
        view[0] + ((e.clientX - rect.left) / rect.width) * (view[2] - view[0]),
        view[1] + ((e.clientY - rect.top) / rect.height) * (view[3] - view[1])
      ];
    }

    // ---- 描画 ----
    var rafId = 0;
    var listDirty = false;
    function schedule() {
      listDirty = true;
      scheduleMain();
    }
    function scheduleMain() {
      if (rafId) return;
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        render();
        if (listDirty) {
          listDirty = false;
          renderThumbs();
          renderShelf();
        }
      });
    }

    var hatch = null;
    function hatchPattern() {
      if (hatch) return hatch;
      var c = makeCanvas(10, 10);
      var h = c.getContext('2d');
      h.strokeStyle = 'rgba(255,255,255,0.18)';
      h.lineWidth = 1;
      h.beginPath();
      h.moveTo(0, 10);
      h.lineTo(10, 0);
      h.stroke();
      hatch = ctx.createPattern(c, 'repeat');
      return hatch;
    }

    var HANDLE_R = 6;
    function handlePoints(r) {
      var mx = (r[0] + r[2]) / 2;
      var my = (r[1] + r[3]) / 2;
      return [
        { id: 'nw', x: r[0], y: r[1], hx: -1, hy: -1 },
        { id: 'ne', x: r[2], y: r[1], hx: 1, hy: -1 },
        { id: 'se', x: r[2], y: r[3], hx: 1, hy: 1 },
        { id: 'sw', x: r[0], y: r[3], hx: -1, hy: 1 },
        { id: 'n', x: mx, y: r[1], hx: 0, hy: -1 },
        { id: 'e', x: r[2], y: my, hx: 1, hy: 0 },
        { id: 's', x: mx, y: r[3], hx: 0, hy: 1 },
        { id: 'w', x: r[0], y: my, hx: -1, hy: 0 }
      ];
    }

    function drawHandles(r, color, list) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      ctx.strokeRect(X(r[0]), Y(r[1]), X(r[2]) - X(r[0]), Y(r[3]) - Y(r[1]));
      var hs = list || handlePoints(r);
      for (var i = 0; i < hs.length; i++) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.rect(X(hs[i].x) - HANDLE_R / 2 - 1, Y(hs[i].y) - HANDLE_R / 2 - 1, HANDLE_R + 2, HANDLE_R + 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    function render() {
      if (!pic) return;
      refresh();
      var s = ui.preview ? withBackdrop(state, ui.preview, data, d, currentSet().name) : state;
      var cr = canvasRect();
      var mapping = { X: X, Y: Y, scale: cssW / ((view[2] - view[0]) * pic.w), rect: cr, dpr: dpr };
      var paper = effectivePaper(s, data, d);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (compact) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(X(cr[0]), Y(cr[1]), X(cr[2]) - X(cr[0]), Y(cr[3]) - Y(cr[1]));
        ctx.clip();
        fillArea(ctx, mapping, cr, paper);
        paintPicture(ctx, s, mapping, main, data, paper);
        ctx.restore();
      } else {
        fillArea(ctx, mapping, view, paper);
        paintPicture(ctx, s, mapping, main, data, paper);
        drawOutputGuides(cr);
      }

      if (!s.framed) return;
      if (ui.tool === 'box') drawHandles(state.box, '#f2c94c');
      if (ui.tool === 'canvas') drawHandles(cr, '#7c9cf5', canvasHandles());
      if ((ui.tool === 'erase' || ui.tool === 'restore') && ui.cursor) {
        var rad = (ui.brush / 100) * Math.max(pic.w, pic.h) * mapping.scale / 2;
        ctx.strokeStyle = ui.tool === 'erase' ? '#ff7b80' : '#5fbf7b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(X(ui.cursor[0]), Y(ui.cursor[1]), Math.max(1, rad), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawOutputGuides(cr) {
      // 出力範囲の外は暗くしてハッチをかける。
      var cx0 = X(cr[0]), cy0 = Y(cr[1]), cx1 = X(cr[2]), cy1 = Y(cr[3]);
      ctx.beginPath();
      ctx.rect(0, 0, cssW, cssH);
      ctx.rect(cx0, cy0, cx1 - cx0, cy1 - cy0);
      ctx.fillStyle = 'rgba(16,18,28,0.62)';
      ctx.fill('evenodd');
      ctx.fillStyle = hatchPattern();
      ctx.fill('evenodd');

      // 画像の枠
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(120,120,140,0.7)';
      ctx.setLineDash([2, 3]);
      ctx.strokeRect(X(0), Y(0), X(1) - X(0), Y(1) - Y(0));

      // 出力範囲の辺は、自動なら破線、固定なら実線。
      ctx.strokeStyle = '#7c9cf5';
      ctx.lineWidth = 1.5;
      var segs = [[cx0, cy0, cx0, cy1], [cx0, cy0, cx1, cy0], [cx1, cy0, cx1, cy1], [cx0, cy1, cx1, cy1]];
      for (var e = 0; e < 4; e++) {
        ctx.setLineDash(state.framed && state.edges[e] !== null ? [] : [6, 4]);
        ctx.beginPath();
        ctx.moveTo(segs[e][0], segs[e][1]);
        ctx.lineTo(segs[e][2], segs[e][3]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 選んでいる組のサムネイルだけを描くので、開いていない組の画像は読まない。
    function renderThumbs() {
      if (!thumb) return;
      var buttons = patternButtons().filter(function (el) { return !el.hidden && el.querySelector('canvas').clientWidth > 0; });
      if (!buttons.length) return;
      if (thumbStale) {
        thumbRect = compose(thumb, state);
        thumbStale = false;
      }
      var fallback = currentSet().name;
      buttons.forEach(function (el) {
        var cv = el.querySelector('canvas');
        var s = withBackdrop(state, el.getAttribute('data-fr-backdrop'), data, d, fallback);
        drawCropped(cv, s, thumb, thumbRect, data, d, cv.clientWidth, cv.clientWidth / rectAspect(thumbRect, pic));
      });
    }

    // ---- 候補の棚 ----
    function shelfStorageKey() { return 'chimera:frame-shelf:' + config.shelfScope + ':' + key; }

    function itemKey(s) { return JSON.stringify(copyState(s)); }

    function saveShelf() {
      try {
        sessionStorage.setItem(shelfStorageKey(), JSON.stringify(shelf.map(function (item) { return item.state; })));
      } catch (e) { /* 保存できなくても、この画面では使える */ }
    }

    function loadShelf() {
      var stored = [];
      try { stored = JSON.parse(sessionStorage.getItem(shelfStorageKey()) || '[]'); } catch (e) { stored = []; }
      shelf = [];
      (Array.isArray(stored) ? stored : []).forEach(function (s) {
        if (!s || !Array.isArray(s.box) || !s.sides || !s.margin || !Array.isArray(s.edges) || !Array.isArray(s.strokes)) return;
        if (s.backdrop && s.backdrop.kind === 'pattern' && !findByName(data.backdrops, s.backdrop.name)) return;
        shelf.push({ state: s, cache: null });
      });
      buildShelf();
    }

    function removeShelf(item) {
      var i = shelf.indexOf(item);
      shelf.splice(i, 1);
      saveShelf();
      buildShelf();
      var next = config.shelf.querySelectorAll('.fr-slot-x')[Math.min(i, shelf.length - 1)] || $('[data-fr-keep]');
      if (next) next.focus();
      schedule();
      notify();
    }

    function buildShelf() {
      var el = config.shelf;
      el.textContent = '';
      el.hidden = shelf.length === 0;
      shelf.forEach(function (item, i) {
        var wrap = document.createElement('div');
        wrap.className = 'fr-slot-wrap';
        var slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'fr-slot';
        slot.setAttribute('aria-label', '候補 ' + (i + 1));
        slot.appendChild(document.createElement('canvas'));
        slot.addEventListener('click', function () { pickShelf(item); });
        var remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'fr-slot-x';
        remove.textContent = '×';
        remove.setAttribute('aria-label', '候補 ' + (i + 1) + ' を外す');
        remove.addEventListener('click', function () { removeShelf(item); });
        wrap.appendChild(slot);
        wrap.appendChild(remove);
        el.appendChild(wrap);
      });
    }

    function renderShelf() {
      if (!scratch) return;
      var current = itemKey(state);
      var slots = config.shelf.querySelectorAll('.fr-slot');
      shelf.forEach(function (item, i) {
        var slot = slots[i];
        var on = itemKey(item.state) === current;
        slot.classList.toggle('fr-slot-on', on);
        slot.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (!item.cache || item.cache.layers.pic !== pic) {
          var rect = compose(scratch, item.state);
          var layers = { pic: pic, mOut: makeCanvas(scratch.w, scratch.h), mFig: makeCanvas(scratch.w, scratch.h) };
          layers.mOut.getContext('2d').drawImage(scratch.mOut, 0, 0);
          layers.mFig.getContext('2d').drawImage(scratch.mFig, 0, 0);
          item.cache = { layers: layers, rect: rect };
        }
        var aspect = rectAspect(item.cache.rect, pic);
        var shelfHeight = window.matchMedia('(max-width: 900px)').matches ? SHELF_HEIGHT_NARROW : SHELF_HEIGHT;
        var width = Math.min(SHELF_MAX_WIDTH, shelfHeight * aspect);
        var cv = slot.querySelector('canvas');
        cv.style.width = width + 'px';
        cv.style.height = width / aspect + 'px';
        drawCropped(cv, item.state, item.cache.layers, item.cache.rect, data, d, width, width / aspect);
      });
    }

    function pickShelf(item) {
      begin();
      state = copyState(item.state);
      end();
      invalidate();
      syncGroup();
      syncControls();
      changed();
    }

    // ---- 操作 ----
    var drag = null;
    function activeRect() { return ui.tool === 'canvas' ? canvasRect() : state.box; }

    // 出力範囲で動かせるのは余白ありの辺だけ。余白なしの辺は元画像の端に留まる。
    function edgeMovable(i) { return state.margin[EDGE_SIDE[i]]; }

    function canvasHandles() {
      return handlePoints(canvasRect()).filter(function (h) {
        return (h.hx < 0 && edgeMovable(0)) || (h.hx > 0 && edgeMovable(2)) || (h.hy < 0 && edgeMovable(1)) || (h.hy > 0 && edgeMovable(3));
      });
    }

    function hitHandle(r, e) {
      var tol = e.pointerType === 'touch' ? 18 : 10;
      var rect = canvas.getBoundingClientRect();
      var hs = ui.tool === 'canvas' ? canvasHandles() : handlePoints(r);
      var best = null;
      var bestD = tol;
      for (var i = 0; i < hs.length; i++) {
        var dx = rect.left + X(hs[i].x) - e.clientX;
        var dy = rect.top + Y(hs[i].y) - e.clientY;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= bestD) { best = hs[i]; bestD = dist; }
      }
      return best;
    }

    function inside(r, p) { return p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3]; }

    function applyRectDrag(g, p) {
      var dx = p[0] - g.start[0];
      var dy = p[1] - g.start[1];
      var s = g.rect;
      var r;
      if (g.mode === 'move') {
        var w = s[2] - s[0];
        var h = s[3] - s[1];
        var nx = clamp(s[0] + dx, -1, 2 - w);
        var ny = clamp(s[1] + dy, -1, 2 - h);
        r = [nx, ny, nx + w, ny + h];
      } else {
        r = s.slice();
        if (g.handle.hx < 0) r[0] = clamp(s[0] + dx, -1, s[2] - MIN_SIZE);
        if (g.handle.hx > 0) r[2] = clamp(s[2] + dx, s[0] + MIN_SIZE, 2);
        if (g.handle.hy < 0) r[1] = clamp(s[1] + dy, -1, s[3] - MIN_SIZE);
        if (g.handle.hy > 0) r[3] = clamp(s[3] + dy, s[1] + MIN_SIZE, 2);
      }
      g.moved = true;
      if (ui.tool === 'canvas') {
        // 動かした辺だけを固定する。余白なしの辺は自動のまま。
        for (var i = 0; i < 4; i++) if (r[i] !== s[i] && edgeMovable(i)) state.edges[i] = r[i];
        thumbStale = true;
      } else {
        state.box = r;
        invalidate();
      }
    }

    function strokePointCount() {
      var n = 0;
      for (var i = 0; i < state.strokes.length; i++) n += state.strokes[i].points.length;
      return n;
    }

    function newStroke(p) {
      var s = { mode: ui.tool, width: r4(Math.max(0.2, ui.brush)), points: [[r4(clampCoord(p[0])), r4(clampCoord(p[1]))]] };
      state.strokes.push(s);
      return s;
    }

    function addPoint(p) {
      var stroke = drag.stroke;
      var last = stroke.points[stroke.points.length - 1];
      var q = [r4(clampCoord(p[0])), r4(clampCoord(p[1]))];
      var dx = (q[0] - last[0]) * pic.w;
      var dy = (q[1] - last[1]) * pic.h;
      if (Math.sqrt(dx * dx + dy * dy) < 0.5) return;
      if (stroke.points.length >= MAX_STROKE_POINTS) {
        drag.stroke = stroke = newStroke(last);
      }
      stroke.points.push(q);
      drawStroke(main, stroke, stroke.points.length - 1);
      layersDirty = true;
      thumbStale = true;
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (!pic || !state.framed || e.button > 0) return;
      var p = fromEvent(e);
      if (ui.tool === 'box' || ui.tool === 'canvas') {
        var r = activeRect();
        var handle = hitHandle(r, e);
        if (!handle && (ui.tool === 'canvas' || !inside(r, p))) return;
        begin();
        drag = { mode: handle ? 'resize' : 'move', handle: handle, start: p, rect: r.slice() };
      } else {
        begin();
        drag = { mode: 'brush', stroke: newStroke(p) };
        drawStroke(main, drag.stroke, 0);
        layersDirty = true;
        thumbStale = true;
      }
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      scheduleMain();
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!pic) return;
      var p = fromEvent(e);
      ui.cursor = p;
      if (drag) {
        if (drag.mode === 'brush') {
          var events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
          if (!events.length) events = [e];
          for (var i = 0; i < events.length; i++) addPoint(fromEvent(events[i]));
          scheduleMain();
        } else {
          applyRectDrag(drag, p);
          schedule();
        }
        return;
      }
      if (!state.framed) {
        canvas.style.cursor = '';
      } else if (ui.tool === 'box' || ui.tool === 'canvas') {
        var r = activeRect();
        var h = hitHandle(r, e);
        canvas.style.cursor = h ? (h.hx && h.hy ? (h.hx * h.hy > 0 ? 'nwse-resize' : 'nesw-resize') : h.hx ? 'ew-resize' : 'ns-resize') : ui.tool === 'box' && inside(r, p) ? 'move' : 'default';
      }
      scheduleMain();
    });

    function finish() {
      if (!drag) return;
      var moved = drag.mode === 'brush' || drag.moved;
      if (!moved) history.pop();
      drag = null;
      end();
      if (!moved) return;
      syncControls();
      changed();
    }
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
    canvas.addEventListener('pointerleave', function () { if (!drag) { ui.cursor = null; scheduleMain(); } });

    // ---- コントロール ----
    function setPill(el, on) {
      el.classList.toggle('wb-pill-on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    function setSelected(el, cls, on) {
      el.classList.toggle(cls, on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    function setValue(sel, value) {
      var el = $(sel);
      if (el) el.value = value;
    }
    function setText(sel, value) {
      var el = $(sel);
      if (el) el.textContent = value;
    }

    // 見本はセットが替わったときだけ作り直し、選択の表示はその場で切り替える (フォーカスを失わない)。
    function syncSwatches(sel, keyed, values, label, onPick) {
      var box = $(sel);
      if (!box || box.getAttribute('data-fr-set') === keyed) return;
      box.setAttribute('data-fr-set', keyed);
      box.textContent = '';
      values.forEach(function (value) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'fr-sw';
        b.style.background = value.color;
        b.setAttribute('data-fr-value', value.color);
        b.setAttribute('aria-label', label + ' ' + value.color);
        b.addEventListener('click', function () { onPick(value); });
        box.appendChild(b);
      });
    }

    function commit(mutate, remask) {
      begin();
      mutate();
      end();
      if (remask) invalidate();
      syncControls();
      changed();
    }

    function pickLine(l) {
      commit(function () {
        state.lineOn = true;
        state.lineColor = l.color;
        state.rimColor = l.rim;
        if (!(state.lineWidth > 0)) state.lineWidth = d.line.width || FALLBACK_LINE.width;
      }, true);
    }

    function pickPaper(p) { commit(function () { state.paper = p.color; }); }

    function syncControls() {
      var set = currentSet();
      var bd = state.backdrop;
      $all('[data-fr-group]').forEach(function (el) { setPill(el, el.getAttribute('data-fr-group') === ui.group); });
      patternButtons().forEach(function (el) {
        el.hidden = el.getAttribute('data-fr-in') !== ui.group;
        setSelected(el, 'fr-pat-on', !!bd && bd.kind === 'pattern' && bd.name === el.getAttribute('data-fr-backdrop'));
      });
      $all('[data-fr-backdrop-solid]').forEach(function (el) { setPill(el, !!bd && bd.kind === 'solid'); });
      if (bd && bd.kind === 'solid') {
        setValue('#fr-solid-color', bd.color);
        var hex = $('#fr-solid-hex');
        if (hex && document.activeElement !== hex) hex.value = bd.color;
      }
      $all('[data-fr-framed]').forEach(function (el) { setPill(el, (el.getAttribute('data-fr-framed') === 'on') === state.framed); });
      $all('[data-fr-frame-only]').forEach(function (el) { el.hidden = !state.framed; });
      syncSwatches('[data-fr-lines]', set.name, set.lines.map(function (l) { return { color: l.line, rim: l.rim }; }), '線', pickLine);
      $all('[data-fr-lines] [data-fr-value]').forEach(function (el) {
        setSelected(el, 'fr-sw-on', state.lineOn && el.getAttribute('data-fr-value') === state.lineColor);
      });
      $all('[data-fr-line-none]').forEach(function (el) { setPill(el, !state.lineOn); });
      setValue('#fr-line-color', state.lineColor);
      setValue('#fr-line-width', String(state.lineWidth));
      setText('#fr-line-readout', String(state.lineWidth));
      $all('[data-fr-paper-auto]').forEach(function (el) { setPill(el, state.paper === null); });
      syncSwatches('[data-fr-papers]', set.name, set.papers.map(function (c) { return { color: c }; }), '紙', pickPaper);
      $all('[data-fr-papers] [data-fr-value]').forEach(function (el) {
        setSelected(el, 'fr-sw-on', el.getAttribute('data-fr-value') === state.paper);
      });
      setValue('#fr-paper', effectivePaper(state, data, d));
      $all('[data-fr-side]').forEach(function (el) {
        setPill(el, state.sides[el.getAttribute('data-fr-side')] === el.getAttribute('data-fr-side-mode'));
      });
      $all('[data-fr-line-pattern]').forEach(function (el) { setPill(el, el.getAttribute('data-fr-line-pattern') === state.linePattern); });
      setValue('#fr-rim-color', state.rimColor);
      setValue('#fr-rim-width', String(state.rimWidth));
      setText('#fr-rim-readout', String(state.rimWidth));
      $all('[data-fr-margin]').forEach(function (el) {
        setPill(el, state.margin[el.getAttribute('data-fr-margin')] === (el.getAttribute('data-fr-margin-mode') === 'on'));
      });
      $all('[data-fr-edge-reset]').forEach(function (el) {
        el.hidden = state.edges[EDGE_INDEX[el.getAttribute('data-fr-edge-reset')]] === null;
      });
      $all('[data-fr-shadow]').forEach(function (el) { setPill(el, (el.getAttribute('data-fr-shadow') === 'on') === state.shadowOn); });
      var rangeTool = $('[data-fr-tool="canvas"]');
      if (rangeTool) {
        rangeTool.hidden = !SIDE_KEYS.some(function (k) { return state.margin[k]; });
        if (ui.tool === 'canvas' && rangeTool.hidden) ui.tool = 'box';
      }
      $all('[data-fr-tool]').forEach(function (el) { setPill(el, el.getAttribute('data-fr-tool') === ui.tool); });
      setValue('#fr-brush', String(ui.brush));
      setText('#fr-brush-readout', String(ui.brush));
      updateStatus();
    }

    function options() { return buildOptions(state, compact, d); }

    function setStatus(text, isError, linkHref, linkText) {
      var el = $('#fr-status');
      el.textContent = text;
      el.setAttribute('data-kind', isError ? 'error-limit' : '');
      el.classList.toggle('fr-over', !!isError);
      if (linkHref) {
        el.appendChild(document.createTextNode(' '));
        var a = document.createElement('a');
        a.href = linkHref;
        a.textContent = linkText;
        el.appendChild(a);
      }
    }

    function updateStatus() {
      var submit = $('#fr-submit');
      if (!submit) return;
      var strokes = state.strokes.length;
      var points = strokePointCount();
      var over = strokes > MAX_STROKES || points > MAX_TOTAL_POINTS;
      setText('#fr-count-strokes', String(strokes));
      setText('#fr-count-points', String(points));
      $('#fr-count-strokes').parentNode.classList.toggle('fr-over', over);
      $('#fr-undo').disabled = !history.length;
      $('#fr-redo').disabled = !future.length;
      $('#fr-clear-strokes').disabled = !strokes;
      var same = submittedKey !== null && submittedKey === JSON.stringify(options());
      var flipped = !!pic && !canvasValid();
      submit.disabled = over || flipped || same || !pic;
      if (over) setStatus('ストロークか点が上限を超えています。ブラシを減らしてください。', true);
      else if (flipped) setStatus('出力範囲の辺が向かいの辺を越えています。範囲の辺を動かすか自動に戻してください。', true);
      else if (!same && $('#fr-status').getAttribute('data-kind') === 'error-limit') setStatus('', false);
    }

    function notify() { if (config.onChange) config.onChange(); }

    function changed() {
      recomputeView();
      updateStatus();
      schedule();
      notify();
    }

    each('[data-fr-group]', 'click', function (el) {
      ui.group = el.getAttribute('data-fr-group');
      syncControls();
      schedule();
      notify();
    });
    each('[data-fr-backdrop]', 'click', function (el) {
      var name = el.getAttribute('data-fr-backdrop');
      ui.preview = null;
      commit(function () { state = withBackdrop(state, name, data, d, currentSet().name); });
    });
    each('[data-fr-backdrop]', 'pointerenter', function (el, e) {
      if (e.pointerType !== 'mouse') return;
      ui.preview = el.getAttribute('data-fr-backdrop');
      scheduleMain();
    });
    each('[data-fr-backdrop]', 'pointerleave', function () {
      if (!ui.preview) return;
      ui.preview = null;
      scheduleMain();
    });
    each('[data-fr-backdrop-solid]', 'click', function () {
      commit(function () {
        var color = state.backdrop && state.backdrop.kind === 'solid' ? state.backdrop.color : $('#fr-solid-color').value;
        state.backdrop = { kind: 'solid', color: color };
      });
    });

    // 入力中の値は 1 回の取り消しにまとめる。
    function bindInput(sel, apply) {
      each(sel, 'input', function (el) {
        begin();
        if (apply(el.value) === false) return;
        syncControls();
        changed();
      });
      each(sel, 'change', function () { end(); });
    }
    function setSolid(color) { state.backdrop = { kind: 'solid', color: color }; }
    bindInput('#fr-solid-color', setSolid);
    bindInput('#fr-solid-hex', function (v) {
      if (!HEX_RE.test(v)) return false;
      setSolid(v.toLowerCase());
    });
    bindInput('#fr-line-color', function (v) {
      state.lineOn = true;
      state.lineColor = v;
      state.rimColor = darken(v);
      invalidate();
    });
    bindInput('#fr-line-width', function (v) {
      state.lineOn = true;
      state.lineWidth = r4(parseFloat(v));
      invalidate();
    });
    bindInput('#fr-paper', function (v) { state.paper = v; });
    bindInput('#fr-rim-color', function (v) { state.rimColor = v; });
    bindInput('#fr-rim-width', function (v) {
      state.rimWidth = r4(parseFloat(v));
      invalidate();
    });

    each('[data-fr-framed]', 'click', function (el) {
      commit(function () { state.framed = el.getAttribute('data-fr-framed') === 'on'; }, true);
    });
    each('[data-fr-box-reset]', 'click', function () {
      commit(function () { state.box = baseBox.slice(); }, true);
    });
    each('[data-fr-line-none]', 'click', function () {
      commit(function () { state.lineOn = false; }, true);
    });
    each('[data-fr-paper-auto]', 'click', function () {
      commit(function () { state.paper = null; });
    });
    each('[data-fr-side]', 'click', function (el) {
      commit(function () { state.sides[el.getAttribute('data-fr-side')] = el.getAttribute('data-fr-side-mode'); }, true);
    });
    each('[data-fr-line-pattern]', 'click', function (el) {
      var pattern = el.getAttribute('data-fr-line-pattern');
      if (pattern === state.linePattern) return;
      commit(function () {
        state.linePattern = pattern;
        if (pattern === 'slash' && state.lineWidth < SLASH_MIN_WIDTH) state.lineWidth = SLASH_MIN_WIDTH;
      }, true);
    });
    each('[data-fr-margin]', 'click', function (el) {
      var side = el.getAttribute('data-fr-margin');
      var on = el.getAttribute('data-fr-margin-mode') === 'on';
      if (state.margin[side] === on) return;
      commit(function () {
        state.margin[side] = on;
        if (!on) state.edges[EDGE_INDEX[side]] = null;
      }, true);
    });
    each('[data-fr-edge-reset]', 'click', function (el) {
      commit(function () { state.edges[EDGE_INDEX[el.getAttribute('data-fr-edge-reset')]] = null; }, true);
    });
    each('[data-fr-shadow]', 'click', function (el) {
      commit(function () { state.shadowOn = el.getAttribute('data-fr-shadow') === 'on'; });
    });

    each('[data-fr-shuffle]', 'click', function () {
      var names = patternButtons().filter(function (el) {
        // 夜の柄は、夜の組を開いているときだけ当たる。
        return el.getAttribute('data-fr-in') === ui.group && (ui.group === 'night' || !el.hasAttribute('data-fr-night'));
      }).map(function (el) { return el.getAttribute('data-fr-backdrop'); }).filter(function (name) {
        return !(state.backdrop && state.backdrop.name === name);
      });
      if (!names.length) return;
      var name = names[Math.floor(Math.random() * names.length)];
      commit(function () { state = withBackdrop(state, name, data, d, currentSet().name); });
    });
    each('[data-fr-keep]', 'click', function () {
      var current = itemKey(state);
      if (shelf.some(function (item) { return itemKey(item.state) === current; })) return;
      shelf.push({ state: copyState(state), cache: null });
      saveShelf();
      buildShelf();
      schedule();
      notify();
    });

    // ---- /frame だけの道具 ----
    each('[data-fr-tool]', 'click', function (el) {
      ui.tool = el.getAttribute('data-fr-tool');
      canvas.style.cursor = ui.tool === 'erase' || ui.tool === 'restore' ? 'none' : 'default';
      syncControls();
      scheduleMain();
    });
    each('#fr-brush', 'input', function (el) {
      ui.brush = parseFloat(el.value);
      setText('#fr-brush-readout', String(ui.brush));
      scheduleMain();
    });
    each('#fr-undo', 'click', undo);
    each('#fr-redo', 'click', redo);
    each('#fr-clear-strokes', 'click', function () {
      if (!state.strokes.length) return;
      commit(function () { state.strokes = []; }, true);
    });
    if ($('#fr-undo')) {
      document.addEventListener('keydown', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
        var t = e.target;
        if (t && t.tagName === 'INPUT' && t.type === 'text') return;
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      });
    }

    function newKey() {
      var id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
      return 'gui:frame:' + key + ':' + id;
    }

    each('#fr-submit', 'click', function (submit) {
      var built = options();
      var snapshot = JSON.stringify(built);
      submit.disabled = true;
      setStatus('送信中', false);
      fetch('/api/v1/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'stage',
          payload: { generation_id: key, options: built },
          idempotency_key: newKey(),
          created_by: 'gui'
        })
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body }; });
        })
        .then(function (r) {
          if (!r.ok) {
            var msg = r.body && r.body.error && r.body.error.message ? r.body.error.message : '送信に失敗しました';
            setStatus(msg, true);
            submit.disabled = false;
            return;
          }
          submittedKey = snapshot;
          setStatus('stage を積みました。', false, '/work/' + key + '?at=' + key, 'ワークベンチで見る');
          updateStatus();
        })
        .catch(function () {
          setStatus('送信に失敗しました', true);
          submit.disabled = false;
        });
    });

    // ---- 絵の読み込みと初期状態 ----
    function validRect(r) {
      return Array.isArray(r) && r.length === 4 && r.every(function (v) { return typeof v === 'number'; }) && r[0] < r[2] && r[1] < r[3];
    }

    function applySides(sides) {
      if (!sides) return;
      SIDE_KEYS.forEach(function (k) { if (sides[k] === 'cut' || sides[k] === 'out' || sides[k] === 'behind') state.sides[k] = sides[k]; });
    }

    // 枠つきの stage の出力を開いたときの復元。
    function applyInitial(opts) {
      if (typeof opts.backdrop === 'string') {
        state.backdrop = HEX_RE.test(opts.backdrop) ? { kind: 'solid', color: opts.backdrop.toLowerCase() } : { kind: 'pattern', name: opts.backdrop };
      }
      // 省略は「納品の影を継ぐ」なので影ありに戻す。
      state.shadowOn = opts.shadow_from !== null;
      if (typeof opts.shadow_from === 'string') state.shadowKeep = opts.shadow_from;
      var f = opts.frame;
      if (!f) return;
      if (validRect(f.box)) state.box = f.box.slice();
      applySides(f.sides);
      if (f.line === null && f.rim === null) state.lineOn = false;
      else {
        if (f.line === null) state.lineWidth = 0;
        else if (f.line) {
          if (isHex(f.line.color)) state.lineColor = f.line.color.toLowerCase();
          if (typeof f.line.width === 'number') state.lineWidth = f.line.width;
          if (f.line.pattern === 'solid' || f.line.pattern === 'slash') state.linePattern = f.line.pattern;
        }
        if (f.rim === null) state.rimWidth = 0;
        else if (f.rim) {
          if (isHex(f.rim.color)) state.rimColor = f.rim.color.toLowerCase();
          if (typeof f.rim.width === 'number') state.rimWidth = f.rim.width;
        }
      }
      if (isHex(f.paper)) state.paper = f.paper.toLowerCase();
      if (typeof f.expand === 'boolean') SIDE_KEYS.forEach(function (k) { state.margin[k] = f.expand; });
      else if (f.expand && typeof f.expand === 'object') SIDE_KEYS.forEach(function (k) { state.margin[k] = f.expand[k] !== false; });
      if (Array.isArray(f.canvas) && f.canvas.length === 4) {
        state.edges = f.canvas.map(function (v) { return typeof v === 'number' ? v : null; });
      }
      SIDE_KEYS.forEach(function (k) { if (!state.margin[k]) state.edges[EDGE_INDEX[k]] = null; });
      if (Array.isArray(f.strokes)) state.strokes = f.strokes.map(function (s) { return { mode: s.mode, width: s.width, points: s.points.map(function (p) { return [p[0], p[1]]; }) }; });
    }

    function initState() {
      if (compact) {
        if (config.baseFrame) {
          state.box = config.baseFrame.box.slice();
          applySides(config.baseFrame.sides);
        }
        baseBox = state.box.slice();
        var candidates = data.backdrops.filter(function (b) { return !b.night; });
        if (candidates.length) state.backdrop = { kind: 'pattern', name: candidates[Math.floor(Math.random() * candidates.length)].name };
        else state.backdrop = { kind: 'solid', color: data.solidColor || '#ffffff' };
      } else {
        if (data.backdrops.length) state.backdrop = { kind: 'pattern', name: data.backdrops[0].name };
        else state.backdrop = { kind: 'solid', color: data.solidColor || '#ffffff' };
        applySides(d.sides);
      }
      var first = patternButtons()[0];
      ui.group = first ? first.getAttribute('data-fr-in') : null;
      syncGroup();
    }

    function note(text) {
      if (!config.note) return;
      config.note.textContent = text;
      config.note.hidden = text === '';
    }

    function usePicture(figure, outline, fallback) {
      pic = figure ? { w: figure.naturalWidth, h: figure.naturalHeight } : fallback;
      main = makeSurface(figure, outline, pic, WORK_MAX);
      thumb = makeSurface(figure, outline, pic, THUMB_MAX);
      scratch = makeSurface(figure, outline, pic, THUMB_MAX);
      invalidate();
    }

    // picture: {key, figure: [url, 代わりの url...], outline: [url...], width, height}
    function setPicture(picture) {
      if (picture.key === key) return;
      var token = ++loadToken;
      var first = key === null;
      key = picture.key;
      pic = main = thumb = scratch = null;
      // ストロークと固定した出力範囲は、描いた絵にしか意味がない。
      if (!first) {
        state.strokes = [];
        state.edges = [null, null, null, null];
      }
      history = [];
      future = [];
      drag = null;
      gesturing = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      loadShelf();
      syncControls();
      note('読み込み中');
      var fallback = { w: picture.width || 1024, h: picture.height || 1536 };
      var outline = loadFirst(picture.outline).catch(function (err) {
        if (!compact) throw err;
        return null;
      });
      Promise.all([loadFirst(picture.figure), outline])
        .then(function (loaded) {
          if (token !== loadToken) return;
          usePicture(loaded[0], loaded[1], fallback);
          if (first && !compact) {
            var fig = alphaBBox(main.fig, SCAN_MAX);
            if (fig) {
              var fh = fig[3] - fig[1];
              state.box = [clampCoord(fig[0] - 0.04), clampCoord(fig[1] + 0.3 * fh), clampCoord(fig[2] + 0.04), Math.min(1, fig[3] + 0.02)];
            } else {
              state.box = [0.1, 0.3, 0.9, 1];
            }
            baseBox = state.box.slice();
            if (config.initial) applyInitial(config.initial);
            syncGroup();
          }
          note('');
          syncControls();
          recomputeView();
          schedule();
          notify();
        })
        .catch(function (err) {
          if (token !== loadToken) return;
          console.error(err);
          note(err.message);
          if (!compact) return;
          // 層が読めなくても背景と枠は選べて、積める。
          usePicture(null, null, fallback);
          recomputeView();
          schedule();
        });
    }

    imageListeners.push(schedule);
    if (compact && window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(stageEl);
    else window.addEventListener('resize', function () { layout(); });

    initState();
    syncControls();

    return { setPicture: setPicture, options: options };
  }

  window.ChimeraFrame = {
    mount: mount,
    baseDefaults: baseDefaults,
    initialState: initialState,
    withBackdrop: withBackdrop,
    previewAspect: previewAspect,
    buildOptions: buildOptions
  };

  var page = document.getElementById('frame-editor');
  if (!page) return;
  var init = JSON.parse(page.getAttribute('data-initial') || '{}');
  mount({
    roots: [page],
    canvas: page.querySelector('#fr-canvas'),
    stage: page.querySelector('#fr-stage'),
    shelf: page.querySelector('[data-fr-shelf]'),
    note: page.querySelector('#fr-loading'),
    data: init.frame,
    initial: init.initial,
    shelfScope: 'frame'
  }).setPicture({ key: init.base.short_id, figure: [init.layers.figure], outline: [init.layers.outline], width: init.base.width, height: init.base.height });
})();
`;

export const frameAssetVersion = fnv1a(frameJs);
