/* pubchem.js — 免费化学数据库对接（PubChem PUG REST，无需密钥，支持跨域） */
(function (global) {
  'use strict';

  var CACHE_KEY = 'labqr.pubchem.v1';
  var TTL = 1000 * 60 * 60 * 24 * 30;

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { return {}; }
  }
  function writeCache(c) {
    try {
      var keys = Object.keys(c);
      if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(function (k) { delete c[k]; });
      localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) { }
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () {
        if (!done) { done = true; reject(new Error('请求超时，请检查网络后重试')); }
      }, ms || 9000);
      promise.then(function (v) {
        if (!done) { done = true; clearTimeout(t); resolve(v); }
      }, function (e) {
        if (!done) { done = true; clearTimeout(t); reject(e); }
      });
    });
  }

  function getJSON(url) {
    var p = fetch(url, { headers: { Accept: 'application/json' }, mode: 'cors' }).then(function (res) {
      if (res.status === 404) throw new Error('NOT_FOUND');
      if (res.status === 429 || res.status === 503) throw new Error('BUSY');
      if (!res.ok) throw new Error('服务返回 ' + res.status);
      return res.json();
    });
    return withTimeout(p, 9000);
  }

  var PubChem = {
    imageUrl: function (cid, size) {
      // PubChem 只接受固定尺寸档位，取不超过请求值的最大档
      var valid = [100, 250, 300, 500];
      var want = size || 300;
      var s = valid[0];
      for (var i = 0; i < valid.length; i++) if (valid[i] <= want) s = valid[i];
      return 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/' + encodeURIComponent(cid) +
        '/PNG?record_type=2d&image_size=' + s + 'x' + s;
    },

    link: {
      compound: function (q) {
        return q ? 'https://pubchem.ncbi.nlm.nih.gov/#query=' + encodeURIComponent(q) : 'https://pubchem.ncbi.nlm.nih.gov/';
      },
      structure: function (smiles) {
        return 'https://pubchem.ncbi.nlm.nih.gov/#query=' + encodeURIComponent(smiles);
      },
      chemspider: function (q) {
        return 'https://www.chemspider.com/Search.aspx?q=' + encodeURIComponent(q || '');
      },
      chebi: function (q) {
        return 'https://www.ebi.ac.uk/chebi/searchId.do?chebiId=' + encodeURIComponent(q || '');
      },
      nist: function (q) {
        return 'https://webbook.nist.gov/cgi/cbook.cgi?Name=' + encodeURIComponent(q || '') + '&Units=SI';
      },
      sigma: function (q) {
        return 'https://www.sigmaaldrich.com/CN/zh/search/' + encodeURIComponent(q || '');
      }
    },

    /**
     * 按名称 / 中文名 / CAS / 分子式 查询
     * @returns Promise<{cid, name, formula, mw, iupac, smiles, inchiKey, url}>
     */
    lookup: function (query) {
      var q = String(query || '').trim();
      if (!q) return Promise.reject(new Error('请输入名称或 CAS 号'));
      var cache = readCache();
      var ck = 'n:' + q.toLowerCase();
      if (cache[ck] && Date.now() - cache[ck].t < TTL) return Promise.resolve(cache[ck].v);

      var url = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/' + encodeURIComponent(q) +
        '/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES,InChIKey,Title/JSON';

      return getJSON(url).then(function (json) {
        var p = (json.PropertyTable && json.PropertyTable.Properties && json.PropertyTable.Properties[0]) || null;
        if (!p) throw new Error('NOT_FOUND');
        var out = {
          cid: p.CID,
          name: p.Title || p.IUPACName || '',
          iupac: p.IUPACName || '',
          formula: p.MolecularFormula || '',
          mw: p.MolecularWeight ? String(p.MolecularWeight) : '',
          smiles: p.CanonicalSMILES || p.ConnectivitySMILES || p.SMILES || '',
          inchiKey: p.InChIKey || '',
          url: 'https://pubchem.ncbi.nlm.nih.gov/compound/' + p.CID
        };
        cache[ck] = { t: Date.now(), v: out };
        writeCache(cache);
        return out;
      }).catch(function (err) {
        if (err.message === 'NOT_FOUND') {
          throw new Error('PubChem 未收录「' + q + '」，可改用英文名或 CAS 号再试');
        }
        if (err.message === 'BUSY') throw new Error('PubChem 暂时繁忙（503），稍后再试');
        if (err.name === 'TypeError') throw new Error('无法连接 PubChem，请检查网络');
        throw err;
      });
    },

    /** 用 SMILES 反查 CID，可用于结构式入库 */
    cidBySmiles: function (smiles) {
      var s = String(smiles || '').trim();
      if (!s) return Promise.reject(new Error('请输入 SMILES'));
      var url = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/' + encodeURIComponent(s) + '/cids/JSON';
      return getJSON(url).then(function (json) {
        var list = (json.IdentifierList && json.IdentifierList.CID) || [];
        if (!list.length) throw new Error('NOT_FOUND');
        return list[0];
      }).catch(function (err) {
        if (err.message === 'NOT_FOUND') throw new Error('该结构在 PubChem 中没有匹配记录');
        throw err;
      });
    },

    /** 按 CID 取完整信息，用于结构式检索后回填 */
    byCid: function (cid) {
      var url = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/' + encodeURIComponent(cid) +
        '/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES,InChIKey,Title/JSON';
      return getJSON(url).then(function (json) {
        var p = (json.PropertyTable && json.PropertyTable.Properties && json.PropertyTable.Properties[0]) || null;
        if (!p) throw new Error('NOT_FOUND');
        return {
          cid: p.CID,
          name: p.Title || p.IUPACName || '',
          iupac: p.IUPACName || '',
          formula: p.MolecularFormula || '',
          mw: p.MolecularWeight ? String(p.MolecularWeight) : '',
          smiles: p.CanonicalSMILES || p.ConnectivitySMILES || '',
          inchiKey: p.InChIKey || '',
          url: 'https://pubchem.ncbi.nlm.nih.gov/compound/' + p.CID
        };
      });
    },

    cachedImage: function (cid) {
      var cache = readCache();
      var k = 'c:' + cid;
      if (cache[k]) return cache[k].v;
      return '';
    }
  };

  global.PubChem = PubChem;
  if (typeof module === 'object' && module.exports) module.exports = PubChem;
})(typeof window !== 'undefined' ? window : globalThis);
