/* search.js — 模糊检索、扫码内容解析、标签文字解析（纯函数，可在 Node 中测试） */
(function (global) {
  'use strict';

  /* ---------- 规范化 ---------- */
  function norm(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/[\uFF01-\uFF5E]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/\u3000/g, ' ')
      .replace(/\s+/g, '')
      .replace(/[·・•_/\\（）()【】\[\]{}<>《》"'“”‘’,，;；:：]/g, '')
      .toLowerCase();
  }

  /* ---------- 子序列匹配度 ---------- */
  function subseqScore(q, t) {
    if (!q || !t) return 0;
    var i = 0, j = 0, gaps = 0, last = -1;
    while (i < q.length && j < t.length) {
      if (q.charAt(i) === t.charAt(j)) {
        if (last >= 0) gaps += (j - last - 1);
        last = j;
        i++;
      }
      j++;
    }
    if (i < q.length) return 0;
    var span = last + 1;
    var density = q.length / Math.max(span, 1);
    var penalty = Math.min(0.45, gaps / Math.max(span, 1));
    return Math.max(0, Math.min(1, density * (1 - penalty) * (0.55 + 0.45 * Math.min(1, q.length / 3))));
  }

  /* ---------- 单字段打分 ---------- */
  function scoreField(q, text, weight) {
    var t = norm(text);
    if (!q || !t) return 0;
    if (t === q) return 100 * weight;
    if (t.indexOf(q) === 0) return (90 - Math.min(18, (t.length - q.length) * 1.5)) * weight;
    var idx = t.indexOf(q);
    if (idx > 0) {
      return (78 - Math.min(16, idx * 1.2) - Math.min(12, (t.length - q.length) * 0.8)) * weight;
    }
    var ss = subseqScore(q, t);
    if (ss > 0.05) return 58 * ss * weight;
    return 0;
  }

  var DEFAULT_FIELDS = [
    { key: 'name', w: 1.0, label: '名称' },
    { key: 'alias', w: 0.94, label: '别名' },
    { key: 'cas', w: 0.97, label: 'CAS' },
    { key: 'en', w: 0.86, label: '英文名' },
    { key: 'formula', w: 0.8, label: '分子式' },
    { key: 'brand', w: 0.42, label: '品牌' },
    { key: 'purity', w: 0.4, label: '纯度' },
    { key: 'spec', w: 0.38, label: '规格' },
    { key: 'note', w: 0.26, label: '备注' }
  ];

  /* 常见实验室缩写 → 中文名（数据里只有中文名时也能用缩写搜到） */
  var SYNONYMS = [
    ['PVA', '聚乙烯醇'], ['PVP', '聚乙烯吡咯烷酮'], ['PEG', '聚乙二醇'], ['PAA', '聚丙烯酸'],
    ['PAAm', '聚丙烯酰胺'], ['CMC', '羧甲基纤维素'], ['HPMC', '羟丙基甲基纤维素'],
    ['SA', '海藻酸钠'], ['CS', '壳聚糖'], ['SDS', '十二烷基硫酸钠'],
    ['Tris', '三羟甲基氨基甲烷'], ['EDTA', '乙二胺四乙酸'], ['BSA', '牛血清白蛋白'],
    ['DMSO', '二甲基亚砜'], ['DMF', '二甲基甲酰胺'], ['THF', '四氢呋喃'],
    ['APTES', '氨丙基三乙氧基硅烷'], ['KH550', '氨丙基三乙氧基硅烷'],
    ['KH570', '甲基丙烯酰氧丙基三甲氧基硅烷'], ['TSB', '胰蛋白胨大豆肉汤'],
    ['PDA', '聚多巴胺'], ['DA', '盐酸多巴胺'], ['PEI', '聚乙烯亚胺'],
    ['CTAB', '十六烷基三甲基溴化铵'], ['SBF', '模拟体液'], ['GelMA', '明胶'],
    ['PCL', '聚己内酯'], ['PLGA', '聚乳酸'], ['HA', '羟基磷灰石'],
    ['PBS', '磷酸盐缓冲液'], ['TMB', '四甲基联苯胺'], ['MES', '吗啉乙磺酸']
  ];

  /**
   * 模糊检索
   * @param {Array} items 试剂数组
   * @param {string} query 关键词，可按空格分词
   * @param {object} opts {extra(item)=>[{w,text,label}], fields, filter(item)}
   */
  function search(items, query, opts) {
    opts = opts || {};
    var q = String(query || '').trim();
    if (!q) return [];
    var tokens = q.split(/\s+/).filter(Boolean).map(norm).filter(Boolean);
    if (!tokens.length) return [];
    var fields = opts.fields || DEFAULT_FIELDS;
    var extraFn = opts.extra || function () { return []; };

    var out = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (opts.filter && !opts.filter(item)) continue;
      var pool = [];
      for (var f = 0; f < fields.length; f++) {
        var v = item[fields[f].key];
        if (v !== undefined && v !== null && v !== '') pool.push({ text: String(v), w: fields[f].w, label: fields[f].label });
      }
      // 缩写匹配：名称里含"聚乙烯醇"时，搜 "PVA" 也能命中
      var nm = norm(item.name);
      for (var s = 0; s < SYNONYMS.length; s++) {
        if (nm.indexOf(norm(SYNONYMS[s][1])) >= 0) {
          pool.push({ text: SYNONYMS[s][0], w: 0.9, label: '缩写' });
        }
      }
      var ex = extraFn(item) || [];
      for (var e = 0; e < ex.length; e++) if (ex[e] && ex[e].text) pool.push(ex[e]);

      var total = 0, miss = false, hits = {};
      for (var t = 0; t < tokens.length; t++) {
        var best = 0, bestLabel = '';
        for (var p = 0; p < pool.length; p++) {
          var sc = scoreField(tokens[t], pool[p].text, pool[p].w);
          if (sc > best) { best = sc; bestLabel = pool[p].label || ''; }
        }
        if (best <= 0) { miss = true; break; }
        total += best;
        if (bestLabel && !hits[bestLabel]) hits[bestLabel] = true;
      }
      if (miss) continue;
      // 归一化：多词命中的平均分 + 覆盖加成
      var score = total / tokens.length + (tokens.length > 1 ? 6 : 0);
      out.push({ item: item, score: score, labels: Object.keys(hits) });
    }
    out.sort(function (a, b) {
      if (Math.abs(b.score - a.score) > 0.8) return b.score - a.score;
      var qa = (a.item.qty || 0) > 0 ? 1 : 0, qb = (b.item.qty || 0) > 0 ? 1 : 0;
      if (qa !== qb) return qb - qa;
      return String(a.item.name).localeCompare(String(b.item.name), 'zh-Hans-CN');
    });
    return out;
  }

  /* ---------- 高亮 ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function highlight(text, query) {
    var raw = String(text === null || text === undefined ? '' : text);
    var q = String(query || '').trim().split(/\s+/).filter(Boolean)[0] || '';
    if (!q) return esc(raw);
    var lower = raw.toLowerCase(), ql = q.toLowerCase(), out = '', i = 0;
    while (true) {
      var at = lower.indexOf(ql, i);
      if (at < 0) { out += esc(raw.slice(i)); break; }
      out += esc(raw.slice(i, at)) + '<mark>' + esc(raw.slice(at, at + q.length)) + '</mark>';
      i = at + q.length;
    }
    return out;
  }

  /* ---------- 扫码内容解析 ---------- */
  function parseScan(text) {
    var s = String(text || '').trim();
    if (!s) return { type: 'unknown', raw: s };
    var m = s.match(/[#/]c\/([A-Za-z0-9_\-%.]+)/);
    if (m) return { type: 'cabinet', code: decodeURIComponent(m[1]) };
    m = s.match(/[#/]r\/([A-Za-z0-9_\-%.]+)/);
    if (m) return { type: 'reagent', id: decodeURIComponent(m[1]) };
    m = s.match(/^LABQR[:\-](CAB|REAGENT)?[:\-]?([A-Za-z0-9_\-]+)$/i);
    if (m) return m[1] && m[1].toUpperCase() === 'REAGENT'
      ? { type: 'reagent', id: m[2] }
      : { type: 'cabinet', code: m[2] };
    if (/^[A-Za-z]{1,3}[-_]?\d{1,4}$/.test(s)) return { type: 'cabinet', code: s };
    return { type: 'unknown', raw: s };
  }

  /* ---------- 标签文字解析（OCR 结果 → 字段） ---------- */
  var ELEMENTS = ['H','He','Li','Be','B','C','N','O','F','Ne','Na','Mg','Al','Si','P','S','Cl','Ar','K','Ca','Sc','Ti','V','Cr','Mn','Fe','Co','Ni','Cu','Zn','Ga','Ge','As','Se','Br','Kr','Rb','Sr','Y','Zr','Nb','Mo','Tc','Ru','Rh','Pd','Ag','Cd','In','Sn','Sb','Te','I','Xe','Cs','Ba','La','Ce','Pr','Nd','Pm','Sm','Eu','Gd','Tb','Dy','Ho','Er','Tm','Yb','Lu','Hf','Ta','W','Re','Os','Ir','Pt','Au','Hg','Tl','Pb','Bi','Po','At','Rn'];
  var ELCACHE = {};
  ELEMENTS.forEach(function (e) { ELCACHE[e] = 1; });

  function validFormula(s) {
    if (!s || s.length < 2 || s.length > 24) return false;
    var re = /([A-Z][a-z]?)(\d*)/g, m, count = 0, onlyKnown = true;
    var consumed = 0;
    while ((m = re.exec(s)) !== null) {
      consumed = m.index + m[0].length;
      count++;
      if (!ELCACHE[m[1]]) onlyKnown = false;
    }
    if (consumed !== s.length || count < 2 || !onlyKnown) return false;
    var heavy = /[A-Z][a-z]?(?![\d])?/.test(s);
    return heavy && /[A-Z]/.test(s);
  }

  function casValid(cas) {
    if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return false;
    var body = cas.replace(/-/g, '');
    var check = +body.charAt(body.length - 1);
    var sum = 0, weight = 0;
    for (var i = body.length - 2; i >= 0; i--) sum += (+body.charAt(i)) * (++weight);
    return sum % 10 === check;
  }

  function parseLabel(text) {
    var raw = String(text || '');
    var out = { raw: raw, name: '', cas: '', formula: '', spec: '', purity: '', expire: '', batch: '', hits: [] };
    var compact = raw.replace(/\s+/g, ' ');

    // CAS：优先通过校验位的
    var casCandidates = compact.match(/\d{2,7}-\d{2}-\d/g) || [];
    for (var i = 0; i < casCandidates.length; i++) {
      if (casValid(casCandidates[i])) { out.cas = casCandidates[i]; break; }
    }
    if (!out.cas && casCandidates.length) out.cas = casCandidates[0];

    // 分子式
    var fCandidates = compact.match(/[A-Z][a-z]?(?:\d{0,3}[A-Z][a-z]?\d{0,3})+/g) || [];
    for (var f = 0; f < fCandidates.length; f++) {
      if (validFormula(fCandidates[f])) { out.formula = fCandidates[f]; break; }
    }

    // 规格
    var spec = compact.match(/(\d+(?:\.\d+)?)\s*(mL|ML|ml|L|kg|KG|g|G|mg|MG|μg|ug|µg)(?![A-Za-z])/);
    if (spec) out.spec = spec[1] + ' ' + spec[2].replace(/ML|ml/g, 'mL').replace(/KG|kg/g, 'kg').replace(/MG|mg/g, 'mg');

    // 纯度 / 含量
    var purity = compact.match(/(?:含量|纯度|assay|purity)?\s*[≥>≧]?\s*(\d{2,3}(?:\.\d+)?)\s*%/i);
    if (purity) out.purity = '≥' + purity[1] + '%';

    // 有效期
    var dates = compact.match(/(20\d{2})\s*[-.\/年]\s*(\d{1,2})(?:\s*[-.\/月]\s*(\d{1,2}))?/g) || [];
    if (dates.length) {
      var last = dates[dates.length - 1].replace(/[年月]/g, '-').replace(/[日\/.]/g, '-').replace(/-+$/, '');
      var parts = last.split('-').filter(Boolean);
      if (parts.length >= 2) out.expire = parts[0] + '-' + ('0' + parts[1]).slice(-2) + '-' + ('0' + (parts[2] || '1')).slice(-2);
    }

    // 批号
    var batch = compact.match(/(?:批号|生产批号|Lot|LOT|Batch)[:：\s]*([A-Za-z0-9\-]{3,20})/);
    if (batch) out.batch = batch[1];

    // 名称：优先含中文、靠前、不含说明性关键词的一行
    var lines = raw.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var bad = /(有限公司|公司|厂|生产|地址|电话|说明|警告|危险|规格|批号|有效期|净含量|CAS|编号|执行标准|储存|运输)/;
    for (var l = 0; l < lines.length; l++) {
      var line = lines[l];
      var cjk = (line.match(/[\u4e00-\u9fa5]/g) || []).length;
      if (cjk >= 2 && line.length <= 24 && !bad.test(line) && !/\d{2,}/.test(line)) { out.name = line; break; }
    }
    if (!out.name) {
      for (var l2 = 0; l2 < lines.length; l2++) {
        var cjk2 = (lines[l2].match(/[\u4e00-\u9fa5]/g) || []).length;
        if (cjk2 >= 2 && lines[l2].length <= 30 && !bad.test(lines[l2])) { out.name = lines[l2]; break; }
      }
    }

    ['name', 'cas', 'formula', 'spec', 'purity', 'expire', 'batch'].forEach(function (k) {
      if (out[k]) out.hits.push(k);
    });
    return out;
  }

  var API = {
    norm: norm,
    scoreField: scoreField,
    subseqScore: subseqScore,
    search: search,
    highlight: highlight,
    esc: esc,
    parseScan: parseScan,
    parseLabel: parseLabel,
    casValid: casValid,
    validFormula: validFormula,
    DEFAULT_FIELDS: DEFAULT_FIELDS
  };

  global.Search = API;
  if (typeof module === 'object' && module.exports) module.exports = API;

})(typeof window !== 'undefined' ? window : globalThis);
