/* hazards.js — 危险类别 → 警示词 / 提示语（用于列表徽标与详情提示） */
(function (global) {
  'use strict';

  var LIST = [
    {
      name: '剧毒', level: 3,
      words: ['双人操作', '专柜上锁', '废液回收'],
      tip: '少量接触或吸入即可致命。必须双人操作、专柜上锁、领用登记；废液单独收集，严禁倒入下水道。'
    },
    {
      name: '致癌', level: 3,
      words: ['避免吸入', '戴手套', '最小用量'],
      tip: '致癌或疑似致癌物。避免吸入粉尘/蒸气与皮肤接触，称量后立即密封，尽量在通风橱内完成。'
    },
    {
      name: '易爆', level: 3,
      words: ['远离热源', '禁摩擦撞击', '单独存放'],
      tip: '爆炸性物质。远离热源、火花与摩擦撞击，单独存放，禁止与酸类、金属粉末混放。'
    },
    {
      name: '腐蚀', level: 2,
      words: ['护目镜', '耐酸碱手套', '冲洗 15 分钟'],
      tip: '强腐蚀。佩戴护目镜与耐酸碱手套；溅到皮肤或眼睛立即用大量清水冲洗至少 15 分钟并就医。'
    },
    {
      name: '有毒', level: 2,
      words: ['避免吸入', '通风橱', '戴手套'],
      tip: '有毒。避免吸入蒸气与皮肤接触，操作在通风橱内完成，用后立即盖紧瓶盖。'
    },
    {
      name: '易燃', level: 2,
      words: ['远离火源', '防静电', '盖紧瓶盖'],
      tip: '易燃。远离明火、电火花与静电，禁止在敞口容器中加热；用后立即盖紧，存放于阴凉处。'
    },
    {
      name: '氧化性', level: 2,
      words: ['远离还原剂', '远离有机物', '避免受热'],
      tip: '强氧化性。远离还原剂、有机物与热源，禁止与可燃物混放，配制时缓慢加入并冷却。'
    },
    {
      name: '遇水反应', level: 2,
      words: ['隔绝水汽', '干燥保存', '缓慢加料'],
      tip: '遇水剧烈反应。密封防潮保存，取用器具必须干燥，禁止直接加水。'
    },
    {
      name: '易制毒', level: 2,
      words: ['管制试剂', '领用登记', '双人双锁'],
      tip: '易制毒化学品。按管制要求登记领用与去向，专柜双人双锁，账物相符备查。'
    },
    {
      name: '易制爆', level: 2,
      words: ['管制试剂', '领用登记', '双人双锁'],
      tip: '易制爆化学品。专柜双人双锁存放，领用、退回均需登记，严禁私自留存或转借。'
    },
    {
      name: '刺激性', level: 1,
      words: ['通风', '护目镜'],
      tip: '有刺激性。保持通风，避免蒸气刺激眼睛与呼吸道，必要时佩戴护目镜。'
    },
    {
      name: '有害', level: 1,
      words: ['避免接触', '洗手'],
      tip: '有害物质。避免长时间皮肤接触，操作后洗手，废液按实验室规定处理。'
    },
    {
      name: '易挥发', level: 1,
      words: ['密封', '通风'],
      tip: '易挥发。用后立即密封，避免在高温处存放，取用保持通风。'
    },
    {
      name: '冷藏', level: 0,
      words: ['2–8℃', '尽快放回'],
      tip: '需冷藏。2–8℃ 保存，取出后尽快放回，避免反复冻融。'
    },
    {
      name: '避光', level: 0,
      words: ['棕色瓶', '避光保存'],
      tip: '需避光。使用棕色瓶或黑纸包裹，存放于避光橱柜。'
    }
  ];

  var MAP = {};
  LIST.forEach(function (h) { MAP[h.name] = h; });

  var API = {
    list: function () { return LIST.slice(); },
    names: function () { return LIST.map(function (h) { return h.name; }); },
    get: function (name) { return MAP[String(name || '').trim()] || null; },

    /** 一组危害标签里的最高危险等级（0–3） */
    level: function (hazards) {
      var max = 0;
      (hazards || []).forEach(function (n) {
        var h = MAP[n];
        if (h && h.level > max) max = h.level;
      });
      return max;
    },

    /** 取前 n 个「警示词」，去重 */
    words: function (hazards, n) {
      var out = [];
      (hazards || []).forEach(function (name) {
        var h = MAP[name];
        if (!h) return;
        (h.words || []).forEach(function (w) {
          if (out.indexOf(w) < 0) out.push(w);
        });
      });
      return out.slice(0, n || 3);
    },

    /** 取最危险的前 n 条提示语 */
    tips: function (hazards, n) {
      var hs = (hazards || []).map(function (x) { return MAP[x]; })
        .filter(Boolean)
        .sort(function (a, b) { return b.level - a.level; });
      return hs.slice(0, n || 2).map(function (h) { return { name: h.name, level: h.level, tip: h.tip }; });
    },

    /** 标签名 → 主题色（1 轻 / 2 中 / 3 重） */
    tone: function (name) {
      var h = MAP[name];
      if (!h) return 1;
      return h.level >= 3 ? 3 : (h.level === 2 ? 2 : 1);
    },

    /** 是否属于「有毒有害」范畴（用于筛选） */
    isHazardous: function (hazards) { return API.level(hazards) >= 2; }
  };

  global.Hazards = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
