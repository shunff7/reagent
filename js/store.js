/* store.js — 本地数据：柜位、试剂、账号、变更记录（localStorage） */
(function (global) {
  'use strict';

  var KEY = 'labwx.data.v1';
  var SESSION_KEY = 'labwx.session.v1';
  var SESSION_DAYS = 30;

  function uid(p) { return (p || 'x') + '_' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  /* ---------- 口令 ---------- */
  function simpleHash(str) {
    var h1 = 0x811c9dc5, h2 = 0x1000193;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = (h1 ^ c) * 16777619 >>> 0;
      h2 = ((h2 + c) * 2654435761) >>> 0;
    }
    return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  function hashPwd(pwd, salt) {
    var raw = 'labwx$' + (salt || '') + '$' + pwd;
    var subtle = global.crypto && global.crypto.subtle && global.crypto.subtle.digest;
    if (subtle && global.TextEncoder) {
      // 注意：微信内置浏览器在 http 局域网下没有 subtle，会自动走下面的降级分支
      return global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (buf) {
        var arr = Array.prototype.slice.call(new Uint8Array(buf));
        return 's:' + arr.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }).catch(function () { return 'f:' + simpleHash(raw); });
    }
    return Promise.resolve('f:' + simpleHash(raw));
  }
  function checkPwd(pwd, user) {
    return hashPwd(pwd, user.salt).then(function (h) { return h === user.pwdHash; });
  }

  /* ---------- 演示数据 ---------- */
  function buildSeed() {
    var cabinets = [
      { id: 'c1', code: 'A-01', name: '有机试剂柜（一）', location: '主实验楼 3-101 · 东墙', note: '挥发性有机溶剂，柜内禁明火', layers: [1, 2, 3, 4] },
      { id: 'c2', code: 'A-02', name: '无机盐与缓冲试剂柜', location: '主实验楼 3-101 · 西墙', note: '按阴离子 / 阳离子分区存放', layers: [1, 2, 3, 4] },
      { id: 'c3', code: 'B-01', name: '酸碱储存柜（防腐）', location: '主实验楼 3-102 · 通风处', note: '酸与碱分层存放，禁止混放', layers: [1, 2, 3] },
      { id: 'c4', code: 'B-02', name: '指示剂 / 染色剂柜', location: '主实验楼 3-102 · 中部', note: '', layers: [1, 2, 3] },
      { id: 'c5', code: 'C-01', name: '危化品双锁柜', location: '危化品库 · 1F', note: '管制类试剂，双人双锁', layers: [1, 2] },
      { id: 'c6', code: 'C-02', name: '标准品与冷藏柜', location: '主实验楼 3-103 · 冷藏区', note: '2–8℃ 保存', layers: [1, 2, 3] }
    ];

    var raw = [
      ['c1', 1, 'A1', '无水乙醇', 'Ethanol, absolute', '酒精 乙醇', '64-17-5', 'C2H6O', '46.07', '500 mL', 4, 1, '≥99.7%', '国药集团', ['易燃', '刺激性'], 0, ''],
      ['c1', 1, 'A2', '乙醛', 'Acetaldehyde', '醋醛', '75-07-0', 'C2H4O', '44.05', '500 mL', 1, 1, '40%', '阿拉丁', ['易燃', '有毒'], 0, '易挥发，密封冷藏'],
      ['c1', 1, 'A3', '冰醋酸', 'Acetic acid, glacial', '乙酸 醋酸', '64-19-7', 'C2H4O2', '60.05', '500 mL', 3, 1, '≥99.5%', '国药集团', ['腐蚀', '易燃'], 1, ''],
      ['c1', 1, 'B1', '乙腈', 'Acetonitrile', '甲基氰', '75-05-8', 'C2H3N', '41.05', '500 mL', 3, 1, 'HPLC 级', 'Merck', ['易燃', '有毒'], 0, '色谱流动相专用'],
      ['c1', 2, 'A1', '无水乙醚', 'Diethyl ether', '乙醚 麻醉醚', '60-29-7', 'C4H10O', '74.12', '500 mL', 1, 1, 'AR', '国药集团', ['易燃', '易制毒'], 1, '避光低温，注意过氧化物'],
      ['c1', 2, 'A2', '丙酮', 'Acetone', '二甲基酮', '67-64-1', 'C3H6O', '58.08', '500 mL', 4, 2, 'AR', '西陇科学', ['易燃', '易制毒'], 1, ''],
      ['c1', 2, 'A3', '甲醇', 'Methanol', '木醇 甲基醇', '67-56-1', 'CH4O', '32.04', '500 mL', 4, 1, 'AR', '国药集团', ['易燃', '有毒'], 0, '严禁入口，须通风'],
      ['c1', 2, 'B1', '二甲基亚砜', 'Dimethyl sulfoxide', 'DMSO', '67-68-5', 'C2H6OS', '78.13', '500 mL', 3, 1, '≥99.9%', 'Sigma-Aldrich', ['刺激性'], 0, '易吸潮，用后密封'],
      ['c1', 3, 'A1', '四氢呋喃', 'Tetrahydrofuran', 'THF', '109-99-9', 'C4H8O', '72.11', '500 mL', 3, 1, 'AR', '国药集团', ['易燃', '易制毒'], 1, '久置生成过氧化物'],
      ['c1', 3, 'A2', '三氯甲烷', 'Chloroform', '氯仿', '67-66-3', 'CHCl3', '119.38', '500 mL', 3, 1, 'AR', '国药集团', ['有毒', '致癌'], 1, ''],
      ['c1', 3, 'B1', '正己烷', 'n-Hexane', '己烷', '110-54-3', 'C6H14', '86.18', '500 mL', 3, 1, 'AR', '阿拉丁', ['易燃', '有毒'], 0, ''],
      ['c1', 4, 'A1', '甲苯', 'Toluene', '甲基苯', '108-88-3', 'C7H8', '92.14', '500 mL', 3, 1, 'AR', '西陇科学', ['易燃', '有毒', '易制毒'], 1, ''],
      ['c1', 4, 'A2', '吡啶', 'Pyridine', '氮杂苯', '110-86-1', 'C5H5N', '79.10', '500 mL', 2, 1, 'AR', '国药集团', ['易燃', '有毒'], 0, '恶臭，通风操作'],
      ['c1', 4, 'B1', '石油醚', 'Petroleum ether', '石油精', '8032-32-4', '混合物', '', '500 mL', 3, 1, '沸程 60–90℃', '国药集团', ['易燃'], 0, ''],

      ['c2', 1, 'A1', '氯化钠', 'Sodium chloride', '食盐', '7647-14-5', 'NaCl', '58.44', '500 g', 5, 1, 'AR', '国药集团', [], 0, ''],
      ['c2', 1, 'A2', '磷酸二氢钠', 'Sodium dihydrogen phosphate', 'NaH2PO4', '7558-80-7', 'NaH2PO4', '119.98', '500 g', 3, 1, 'AR', '阿拉丁', [], 0, '配 PBS'],
      ['c2', 1, 'B1', '磷酸氢二钠', 'Disodium hydrogen phosphate', 'Na2HPO4', '7558-79-4', 'Na2HPO4', '141.96', '500 g', 3, 1, 'AR', '阿拉丁', [], 0, ''],
      ['c2', 2, 'A1', '三羟甲基氨基甲烷', 'Tris base', 'Tris 缓血酸胺', '77-86-1', 'C4H11NO3', '121.14', '500 g', 3, 1, '≥99.8%', 'Sigma-Aldrich', ['刺激性'], 0, '配 TAE / Tris 缓冲液'],
      ['c2', 2, 'A2', '乙二胺四乙酸', 'EDTA', '依地酸', '60-00-4', 'C10H16N2O8', '292.24', '250 g', 3, 1, 'AR', '国药集团', [], 0, ''],
      ['c2', 2, 'B1', '乙酸钠', 'Sodium acetate', '醋酸钠', '127-09-3', 'C2H3NaO2', '82.03', '500 g', 3, 1, 'AR', '国药集团', [], 0, ''],
      ['c2', 3, 'A1', '碳酸钠', 'Sodium carbonate', '纯碱 苏打', '497-19-8', 'Na2CO3', '105.99', '500 g', 3, 1, 'AR', '西陇科学', ['刺激性'], 0, ''],
      ['c2', 3, 'A2', '硫酸铜', 'Copper(II) sulfate pentahydrate', '胆矾 蓝矾', '7758-98-7', 'CuSO4·5H2O', '249.68', '500 g', 2, 1, 'AR', '国药集团', ['有害'], 0, ''],
      ['c2', 4, 'A1', '硝酸银', 'Silver nitrate', '硝酸银', '7761-88-8', 'AgNO3', '169.87', '100 g', 1, 1, 'AR', '国药集团', ['腐蚀', '氧化性'], 0, '避光保存'],
      ['c2', 4, 'A2', '氯化钾', 'Potassium chloride', 'KCl', '7447-40-7', 'KCl', '74.55', '500 g', 3, 1, 'AR', '国药集团', [], 0, ''],

      ['c3', 1, 'A1', '盐酸', 'Hydrochloric acid', '氢氯酸', '7647-01-0', 'HCl', '36.46', '500 mL', 3, 1, '36–38%', '国药集团', ['腐蚀', '易制毒'], 1, '通风橱内量取'],
      ['c3', 1, 'A2', '硫酸', 'Sulfuric acid', '浓硫酸', '7664-93-9', 'H2SO4', '98.08', '500 mL', 2, 1, '95–98%', '国药集团', ['腐蚀', '易制毒'], 1, '稀释时酸入水'],
      ['c3', 2, 'A1', '硝酸', 'Nitric acid', '硝镪水', '7697-37-2', 'HNO3', '63.01', '500 mL', 2, 1, '65–68%', '国药集团', ['腐蚀', '氧化性', '易制爆'], 1, ''],
      ['c3', 2, 'A2', '氢氧化钠', 'Sodium hydroxide', '烧碱 火碱 苛性钠', '1310-73-2', 'NaOH', '40.00', '500 g', 4, 1, 'AR', '西陇科学', ['腐蚀'], 0, '极易吸潮，用后密封'],
      ['c3', 3, 'A1', '氨水', 'Ammonium hydroxide', '氢氧化铵', '1336-21-6', 'NH3·H2O', '35.05', '500 mL', 2, 1, '25–28%', '国药集团', ['腐蚀', '刺激性'], 0, ''],
      ['c3', 3, 'A2', '过氧化氢', 'Hydrogen peroxide', '双氧水', '7722-84-1', 'H2O2', '34.01', '500 mL', 1, 1, '30%', '国药集团', ['氧化性', '腐蚀', '易制爆'], 1, '避光冷藏，远离还原剂'],

      ['c4', 1, 'A1', '酚酞', 'Phenolphthalein', '酚酞指示剂', '77-09-8', 'C20H14O4', '318.32', '25 g', 2, 1, 'IND', '国药集团', ['刺激性'], 0, ''],
      ['c4', 1, 'A2', '甲基橙', 'Methyl orange', '金莲橙D', '547-58-0', 'C14H14N3NaO3S', '327.33', '25 g', 2, 1, 'IND', '国药集团', ['有害'], 0, ''],
      ['c4', 2, 'A1', '考马斯亮蓝 G-250', 'Coomassie Brilliant Blue G-250', 'Bradford 染料', '6104-58-1', 'C47H48N3NaO7S2', '854.02', '5 g', 2, 1, '≥90%', 'Sigma-Aldrich', ['刺激性'], 0, 'Bradford 法测蛋白'],
      ['c4', 2, 'A2', '碘', 'Iodine', '碘片', '7553-56-2', 'I2', '253.81', '100 g', 2, 1, 'AR', '国药集团', ['腐蚀', '氧化性'], 0, '避光，与还原剂分开'],
      ['c4', 2, 'B1', '碘化钾', 'Potassium iodide', 'KI', '7681-11-0', 'KI', '166.00', '100 g', 2, 1, 'AR', '国药集团', [], 0, ''],
      ['c4', 3, 'A1', '琼脂糖', 'Agarose', '琼脂糖凝胶', '9012-36-6', '混合物', '', '100 g', 2, 1, '生化试剂', 'Biowest', [], 0, '核酸电泳制胶'],

      ['c5', 1, 'A1', '高锰酸钾', 'Potassium permanganate', '灰锰氧', '7722-64-7', 'KMnO4', '158.03', '500 g', 1, 1, 'AR', '国药集团', ['氧化性', '易制毒', '易制爆'], 1, ''],
      ['c5', 1, 'A2', '重铬酸钾', 'Potassium dichromate', '红矾钾', '7778-50-9', 'K2Cr2O7', '294.18', '500 g', 2, 1, 'AR', '国药集团', ['剧毒', '氧化性', '致癌'], 1, '含六价铬，废液单独回收'],
      ['c5', 2, 'A1', '氯化汞', 'Mercury(II) chloride', '升汞', '7487-94-7', 'HgCl2', '271.50', '100 g', 1, 1, 'AR', '国药集团', ['剧毒'], 1, '领用须登记去向'],
      ['c5', 2, 'A2', '叠氮化钠', 'Sodium azide', 'NaN3', '26628-22-8', 'NaN3', '65.01', '25 g', 1, 1, '≥99%', 'Sigma-Aldrich', ['剧毒', '易爆'], 1, '遇酸生成剧毒叠氮酸'],

      ['c6', 1, 'A1', '牛血清白蛋白', 'Bovine serum albumin', 'BSA', '9048-46-8', '混合物', '', '25 g', 0, 1, '≥98%', 'Sigma-Aldrich', ['冷藏'], 0, '2–8℃ 冷藏'],
      ['c6', 1, 'A2', '抗坏血酸', 'L-Ascorbic acid', '维生素C VC', '50-81-7', 'C6H8O6', '176.12', '100 g', 2, 1, 'AR', '国药集团', ['避光'], 0, '避光防潮'],
      ['c6', 2, 'A1', '葡萄糖', 'D-Glucose', '右旋糖', '50-99-7', 'C6H12O6', '180.16', '500 g', 3, 1, 'AR', '国药集团', [], 0, ''],
      ['c6', 2, 'A2', '蔗糖', 'Sucrose', '白糖 砂糖', '57-50-1', 'C12H22O11', '342.30', '500 g', 2, 1, 'AR', '国药集团', [], 0, ''],
      ['c6', 3, 'A1', '十二烷基硫酸钠', 'Sodium dodecyl sulfate', 'SDS 月桂基硫酸钠', '151-21-3', 'C12H25NaO4S', '288.38', '100 g', 2, 1, '≥99%', 'Sigma-Aldrich', ['刺激性'], 0, 'SDS-PAGE 用'],
      ['c6', 3, 'A2', '甘油', 'Glycerol', '丙三醇', '56-81-5', 'C3H8O3', '92.09', '500 mL', 3, 1, '≥99%', '国药集团', [], 0, '']
    ];

    var reagents = raw.map(function (a, i) {
      return {
        id: 'r' + (i + 1),
        name: a[3], en: a[4], alias: a[5], cas: a[6], formula: a[7], mw: a[8],
        spec: a[9], qty: a[10], minQty: a[11], unit: '瓶',
        purity: a[12], brand: a[13], cabinetId: a[0], layer: a[1], pos: a[2],
        hazards: a[14], controlled: !!a[15], note: a[16],
        photo: '', cid: '', smiles: '', inchiKey: '',
        updatedBy: '张老师', updatedAt: iso()
      };
    });

    var nowTs = Date.now();
    cabinets.forEach(function (c) { c.ts = nowTs; c.deleted = false; });
    reagents.forEach(function (r) { r.ts = nowTs; r.deleted = false; });

    return {
      version: 1,
      settings: {
        org: '化学实验教学中心 · 试剂查询',
        baseUrl: '',
        cloud: { provider: 'supabase', url: '', key: '', env: '', enabled: false, lastSync: 0, auto: true }
      },
      users: [],
      cabinets: cabinets,
      reagents: reagents,
      logs: []
    };
  }

  /* 空数据：已配置云同步的新设备用它，避免把演示数据推到云端 */
  function buildEmpty() {
    return {
      version: 1,
      settings: {
        org: '化学实验教学中心 · 试剂查询',
        baseUrl: '',
        cloud: { provider: '', url: '', key: '', env: '', enabled: false, lastSync: 0, auto: true }
      },
      users: [], cabinets: [], reagents: [], logs: []
    };
  }

  /* ---------- Store ---------- */
  var Store = {
    data: null,

    init: function () {
      var raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { }
      if (raw) {
        try { this.data = JSON.parse(raw); } catch (e) { this.data = null; }
      }
      var self = this;
      var ready;
      if (!this.data) {
        var lc = global.LAB_CONFIG || {};
        var cloudReady = !!(lc.env || (lc.url && lc.key));
        this.data = cloudReady ? buildEmpty() : buildSeed();
        ready = this._seedUsers();
      } else if (!this.data.users || !this.data.users.length) {
        ready = this._seedUsers();
      } else {
        ready = Promise.resolve(this.data);
      }
      return ready.then(function () {
        self.applyConfig();
        return self.data;
      });
    },

    /** 读取部署时写在 js/config.js 里的默认配置（填一次，所有设备生效） */
    applyConfig: function () {
      var cfg = global.LAB_CONFIG;
      if (!cfg) return;
      var c = this.cloudConfig();
      var changed = false;
      if (!c.enabled) {
        if (cfg.env) {
          c.provider = 'cloudbase';
          c.env = cfg.env;
          c.region = cfg.region || 'ap-shanghai';
          if (cfg.key) c.key = cfg.key;
          c.enabled = true;
          changed = true;
        } else if (cfg.url && cfg.key) {
          c.provider = 'supabase';
          c.url = cfg.url;
          c.key = cfg.key;
          c.enabled = true;
          changed = true;
        }
      }
      // 部署配置指定了腾讯云环境时，以 config.js 为准（用于临时切回老库取数据）
      if (cfg.provider === 'cloudbase' && cfg.env) {
        if (c.provider !== 'cloudbase' || c.env !== cfg.env) {
          c.provider = 'cloudbase';
          c.env = cfg.env;
          c.region = cfg.region || 'ap-shanghai';
          if (cfg.key) c.key = cfg.key;
          c.url = '';
          c.enabled = true;
          c.lastSync = 0;
          changed = true;
        }
      }
      // 部署配置指定了 Supabase 地址时，以 config.js 为准（用于从腾讯云整体切过来）
      if (cfg.provider === 'supabase' && cfg.url && cfg.key) {
        if (c.provider !== 'supabase' || c.url !== cfg.url || c.key !== cfg.key) {
          c.provider = 'supabase';
          c.url = cfg.url;
          c.key = cfg.key;
          c.authDomain = cfg.authDomain || 'lab.local';
          c.enabled = true;
          c.lastSync = 0;
          changed = true;
        }
      }
      // 写入方式每次都以 config.js 为准（老设备之前没这项，会一直是 undefined）
      if (cfg.writeMode && c.writeMode !== cfg.writeMode) { c.writeMode = cfg.writeMode; changed = true; }
      if (cfg.fn && c.fn !== cfg.fn) { c.fn = cfg.fn; changed = true; }
      // 显示姓名：以 config.js 的 names 为准（已登录的老会话也会跟着改）
      if (cfg.names) {
        (this.data.users || []).forEach(function (u) {
          if (cfg.names[u.username] && u.name !== cfg.names[u.username]) {
            u.name = cfg.names[u.username];
            changed = true;
          }
        });
        if (this._mem && cfg.names[this._mem.username]) this._mem.name = cfg.names[this._mem.username];
      }
      var s = this.data.settings || (this.data.settings = {});
      if (cfg.baseUrl && !s.baseUrl) { s.baseUrl = cfg.baseUrl; changed = true; }
      if (cfg.org && !s.org) { s.org = cfg.org; changed = true; }
      if (changed) this.save();
    },

    _seedUsers: function () {
      var self = this;
      var defs = [
        { username: 'admin', name: '张老师', role: 'admin', pwd: 'admin123' },
        { username: 'li', name: '李同学', role: 'member', pwd: 'lab123' }
      ];
      return Promise.all(defs.map(function (d) {
        var salt = Math.random().toString(36).slice(2, 10);
        return hashPwd(d.pwd, salt).then(function (h) {
          return { id: uid('u'), username: d.username, name: d.name, role: d.role, salt: salt, pwdHash: h, createdAt: iso() };
        });
      })).then(function (users) {
        self.data.users = users;
        self.save();
        return self.data;
      });
    },

    save: function () {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { console.error('保存失败', e); }
      if (global.Cloud && global.Cloud.onStoreSave) {
        try { global.Cloud.onStoreSave(); } catch (e) { }
      }
    },
    reset: function () {
      var cloud = this.data && this.data.settings && this.data.settings.cloud;
      this.data = buildSeed();
      if (cloud) this.data.settings.cloud = cloud;
      localStorage.removeItem(SESSION_KEY);
      this._mem = null;
      return this._seedUsers();
    },

    /* 柜位 */
    cabinets: function () { return this.data.cabinets.filter(function (c) { return !c.deleted; }); },
    allCabinets: function () { return this.data.cabinets.slice(); },
    cabinetById: function (id) {
      return this.data.cabinets.filter(function (c) { return c.id === id && !c.deleted; })[0] || null;
    },
    cabinetByCode: function (code) {
      if (!code) return null;
      var c = String(code).trim().toUpperCase();
      var list = this.data.cabinets.filter(function (x) { return !x.deleted; });
      return list.filter(function (x) { return x.code.toUpperCase() === c; })[0] ||
        list.filter(function (x) { return x.id === code; })[0] || null;
    },
    addCabinet: function (o) {
      var layers = o.layers && o.layers.length ? o.layers : [1, 2, 3];
      var c = {
        id: uid('c'), code: o.code, name: o.name, location: o.location || '',
        note: o.note || '', layers: layers, deleted: false, ts: Date.now()
      };
      this.data.cabinets.push(c); this.save(); return c;
    },
    updateCabinet: function (id, patch) {
      var c = this.cabinetById(id);
      if (c) { Object.assign(c, patch); c.ts = Date.now(); this.save(); }
      return c;
    },
    removeCabinet: function (id) {
      var ts = Date.now();
      this.data.cabinets.forEach(function (c) {
        if (c.id === id) { c.deleted = true; c.ts = ts; }
      });
      this.data.reagents.forEach(function (r) {
        if (r.cabinetId === id && !r.deleted) { r.deleted = true; r.ts = ts; }
      });
      this.save();
    },

    /* 试剂 */
    reagents: function () { return this.data.reagents.filter(function (r) { return !r.deleted; }); },
    allReagents: function () { return this.data.reagents.slice(); },
    reagentById: function (id) {
      return this.data.reagents.filter(function (r) { return r.id === id && !r.deleted; })[0] || null;
    },
    byCabinet: function (cid) {
      return this.data.reagents.filter(function (r) { return r.cabinetId === cid && !r.deleted; });
    },
    addReagent: function (o) {
      var me = this.me();
      var r = Object.assign({
        id: uid('r'), hazards: [], controlled: false, qty: 0, minQty: 1, unit: '瓶',
        alias: '', en: '', cas: '', formula: '', mw: '', spec: '', purity: '', brand: '', pos: '',
        note: '', photo: '', cid: '', smiles: '', inchiKey: '',
        updatedBy: me ? me.name : '访客', updatedAt: iso()
      }, o);
      r.deleted = false;
      r.ts = Date.now();
      this.data.reagents.push(r);
      this.save();
      this.log('新增', r.name, (this.cabinetById(r.cabinetId) || {}).code + ' · ' + r.layer + ' 层 · ' + r.qty + ' ' + r.unit);
      return r;
    },
    updateReagent: function (id, patch) {
      var r = this.data.reagents.filter(function (x) { return x.id === id && !x.deleted; })[0];
      if (!r) return null;
      Object.assign(r, patch);
      var me = this.me();
      r.updatedBy = me ? me.name : r.updatedBy;
      r.updatedAt = iso();
      r.ts = Date.now();
      this.save();
      return r;
    },
    removeReagent: function (id) {
      var r = this.reagentById(id);
      if (!r) return;
      r.deleted = true;
      r.ts = Date.now();
      this.save();
      this.log('删除', r.name, '');
    },
    adjustQty: function (id, delta) {
      var r = this.reagentById(id);
      if (!r) return null;
      var before = r.qty || 0;
      var after = Math.max(0, +(before + delta).toFixed(2));
      if (after === before) return { reagent: r, before: before, after: after, changed: false };
      r.qty = after;
      var me = this.me();
      r.updatedBy = me ? me.name : r.updatedBy;
      r.updatedAt = iso();
      r.ts = Date.now();
      this.save();
      this.log('数量', r.name, before + ' → ' + after + ' ' + r.unit);
      return { reagent: r, before: before, after: after, changed: true };
    },
    setQty: function (id, n) {
      var r = this.reagentById(id);
      if (!r) return null;
      var before = r.qty || 0;
      var after = Math.max(0, +n || 0);
      if (after === before) return { reagent: r, before: before, after: after, changed: false };
      r.qty = after;
      var me = this.me();
      r.updatedBy = me ? me.name : r.updatedBy;
      r.updatedAt = iso();
      r.ts = Date.now();
      this.save();
      this.log('盘点', r.name, before + ' → ' + after + ' ' + r.unit);
      return { reagent: r, before: before, after: after, changed: true };
    },

    /* 账号 */
    users: function () { return this.data.users.slice(); },
    userById: function (id) { return this.data.users.filter(function (u) { return u.id === id; })[0] || null; },
    login: function (username, pwd, keep) {
      var u = this.data.users.filter(function (x) { return x.username.toLowerCase() === String(username).trim().toLowerCase(); })[0];
      if (!u) return Promise.reject(new Error('账号不存在'));
      return checkPwd(pwd, u).then(function (ok) {
        if (!ok) throw new Error('密码不正确');
        Store.setSession(u, keep !== false);
        Store.log('登录', u.name, '');
        return u;
      });
    },

    /** 云函数/云账号校验通过后，用返回的账号信息建立本地会话 */
    loginWithCloud: function (u, keep) {
      var cfg = global.LAB_CONFIG || {};
      var admins = cfg.admins && cfg.admins.length ? cfg.admins : ['admin'];
      var role = admins.indexOf(u.username) >= 0 ? 'admin' : 'member';
      var displayName = (cfg.names && cfg.names[u.username]) || u.name || u.username;
      var local = this.data.users.filter(function (x) { return x.username === u.username; })[0];
      if (!local) {
        local = {
          id: uid('u'), username: u.username, name: displayName, role: role,
          salt: '', pwdHash: '', createdAt: iso()
        };
        this.data.users.push(local);
        this.save();
      } else {
        var dirty = false;
        if (local.role !== role) { local.role = role; dirty = true; }          // 以 config.js 的 admins 为准
        if (local.name !== displayName) { local.name = displayName; dirty = true; } // 以 config.js 的 names 为准
        if (dirty) this.save();
      }
      this.setSession(local, keep !== false);
      this.log('登录', local.name, '云账号');
      return local;
    },
    setSession: function (u, persist) {
      var payload = JSON.stringify({ userId: u.id, at: Date.now(), days: persist ? SESSION_DAYS : 0 });
      try {
        if (persist) localStorage.setItem(SESSION_KEY, payload);
        else sessionStorage.setItem(SESSION_KEY, payload);
      } catch (e) { }
      this._mem = u;
    },
    me: function () {
      if (this._mem) return this._mem;
      var raw = null;
      try { raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY); } catch (e) { }
      if (!raw) return null;
      try {
        var s = JSON.parse(raw);
        if (s.days > 0 && Date.now() - s.at > s.days * 86400000) { this.logout(); return null; }
        var u = this.userById(s.userId);
        this._mem = u;
        return u;
      } catch (e) { return null; }
    },
    logout: function () {
      this._mem = null;
      try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); } catch (e) { }
    },
    isAdmin: function () { var u = this.me(); return !!u && u.role === 'admin'; },
    addUser: function (o) {
      var self = this;
      var salt = Math.random().toString(36).slice(2, 10);
      return hashPwd(o.pwd, salt).then(function (h) {
        var u = { id: uid('u'), username: o.username, name: o.name, role: o.role || 'member', salt: salt, pwdHash: h, createdAt: iso() };
        self.data.users.push(u); self.save(); return u;
      });
    },

    /* 日志 */
    log: function (action, target, detail) {
      var u = this.me();
      this.data.logs.unshift({
        id: uid('l'), at: new Date().toISOString(), ts: Date.now(),
        userId: u ? u.id : '', userName: u ? u.name : '访客',
        action: action, target: target || '', detail: detail || ''
      });
      if (this.data.logs.length > 300) this.data.logs.length = 300;
      this.save();
    },
    logs: function (n) { return this.data.logs.slice(0, n || 100); },

    /* ---------- 云同步 ---------- */
    cloudConfig: function () {
      // 显示姓名：以 config.js 的 names 为准（已登录的老会话也会跟着改）
      if (cfg.names) {
        (this.data.users || []).forEach(function (u) {
          if (cfg.names[u.username] && u.name !== cfg.names[u.username]) {
            u.name = cfg.names[u.username];
            changed = true;
          }
        });
        if (this._mem && cfg.names[this._mem.username]) this._mem.name = cfg.names[this._mem.username];
      }
      var s = this.data.settings || (this.data.settings = {});
      if (!s.cloud) s.cloud = { provider: 'supabase', url: '', key: '', env: '', enabled: false, lastSync: 0, auto: true };
      return s.cloud;
    },
    setCloud: function (cfg) {
      Object.assign(this.cloudConfig(), cfg);
      this.save();
    },
    /** 需要同步的条目：柜位 / 试剂 / 记录 */
    syncRows: function () {
      var rows = [];
      this.data.cabinets.forEach(function (c) {
        rows.push({ id: 'cabinet:' + c.id, kind: 'cabinet', data: c, updated_at: c.ts || 1 });
      });
      this.data.reagents.forEach(function (r) {
        rows.push({ id: 'reagent:' + r.id, kind: 'reagent', data: r, updated_at: r.ts || 1 });
      });
      this.data.logs.forEach(function (l) {
        rows.push({ id: 'log:' + l.id, kind: 'log', data: l, updated_at: l.ts || 1 });
      });
      return rows;
    },
    /** 合并云端条目（按 updated_at 后写覆盖） */
    applySyncRows: function (rows) {
      var changed = 0;
      var arrs = { cabinet: this.data.cabinets, reagent: this.data.reagents, log: this.data.logs };
      (rows || []).forEach(function (row) {
        var arr = arrs[row.kind];
        if (!arr) return;
        var data = row.data || {};
        var id = String(row.id || '').split(':').slice(1).join(':') || data.id;
        if (!id) return;
        data.id = id;
        var remoteTs = row.updated_at || 0;
        var local = null;
        for (var i = 0; i < arr.length; i++) if (arr[i].id === id) { local = arr[i]; break; }
        if (!local) { arr.push(data); changed++; return; }
        if (remoteTs > (local.ts || 0)) { Object.assign(local, data); local.ts = remoteTs; changed++; }
      });
      if (changed) {
        this.data.logs.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
        if (this.data.logs.length > 300) this.data.logs.length = 300;
        this.save();
      }
      return changed;
    },

    /* 统计 */
    stats: function () {
      var rs = this.reagents(), zero = 0, low = 0, hz = 0, ctrl = 0;
      rs.forEach(function (r) {
        if ((r.qty || 0) <= 0) zero++;
        else if ((r.qty || 0) <= (r.minQty || 0)) low++;
        var lv = global.Hazards ? Hazards.level(r.hazards) : 0;
        if (lv >= 2) hz++;
        if (r.controlled) ctrl++;
      });
      return { reagents: rs.length, cabinets: this.cabinets().length, zero: zero, low: low, hazard: hz, controlled: ctrl };
    },

    exportJSON: function () { return JSON.stringify(this.data, null, 2); },
    importJSON: function (text) {
      var obj = JSON.parse(text);
      if (!obj || !obj.cabinets || !obj.reagents) throw new Error('文件格式不正确');
      // 导入数据里没有账号/设置时，保留本机现有的（避免导入后登不进去、云同步配置丢失）
      var keepUsers = (this.data && this.data.users) || [];
      var keepSettings = (this.data && this.data.settings) || {};
      if (!obj.users || !obj.users.length) obj.users = keepUsers;
      obj.settings = Object.assign({}, keepSettings, obj.settings || {});
      this.data = obj;
      this.save();
      return obj;
    }
  };

  Store.uid = uid;
  Store.iso = iso;
  Store.hashPwd = hashPwd;
  global.Store = Store;
  if (typeof module === 'object' && module.exports) module.exports = Store;
})(typeof window !== 'undefined' ? window : globalThis);
