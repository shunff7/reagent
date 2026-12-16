/* ui.js — 界面与交互（手机 / 微信内置浏览器优先） */
(function (global) {
  'use strict';

  var Store = global.Store, Search = global.Search, PubChem = global.PubChem, Hazards = global.Hazards, Cloud = global.Cloud;
  var esc = Search.esc;
  var UI = {};

  /* ============ 基础 ============ */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  var ICON = {
    alert: '<path d="M12 4 2.8 20h18.4L12 4z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    printer: '<path d="M7 9V4h10v5"/><path d="M5 9h14a2 2 0 0 1 2 2v5h-4v4H7v-4H3v-5a2 2 0 0 1 2-2z"/>',
    camera: '<path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.4" r="3.2"/>',
    arrow: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m16.4 16.4 4.6 4.6"/>',
    box: '<path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    check: '<path d="M4 12.5 9.5 18 20 7"/>'
  };
  function ic(name, size, sw) {
    var p = ICON[name]; if (!p) return '';
    var s = size || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  function toast(msg, type, action) {
    var root = document.getElementById('toastRoot');
    if (action) {
      // 同一时间只保留一个可撤销的提示，避免误点旧提示
      Array.prototype.slice.call(root.querySelectorAll('.toast')).forEach(function (n) { n.remove(); });
    }
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.innerHTML = '<span>' + esc(msg) + '</span>';
    if (action && action.label) {
      var b = document.createElement('button');
      b.textContent = action.label;
      b.onclick = function () { el.remove(); action.onClick(); };
      el.appendChild(b);
    }
    root.appendChild(el);
    var life = action ? 4200 : 1800;
    setTimeout(function () {
      el.style.transition = 'opacity .2s, transform .2s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(function () { el.remove(); }, 220);
    }, life);
  }

  function openSheet(title, bodyHTML, onMount) {
    var root = document.getElementById('sheetRoot');
    var mask = document.createElement('div');
    mask.className = 'sheet-mask';
    mask.innerHTML = '<div class="sheet"><div class="sheet-head"><h3>' + esc(title) + '</h3>' +
      '<button class="sheet-x" aria-label="关闭">×</button></div><div class="sheet-body"></div></div>';
    $('.sheet-body', mask).innerHTML = bodyHTML;
    root.appendChild(mask);
    var closed = false;
    function close() {
      if (closed) return; closed = true;
      mask.style.opacity = '0';
      setTimeout(function () { mask.remove(); }, 160);
    }
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    $('.sheet-x', mask).addEventListener('click', close);
    if (onMount) onMount($('.sheet-body', mask), close);
    return close;
  }
  function closeSheets() { document.getElementById('sheetRoot').innerHTML = ''; }

  function relTime(v) {
    var d = new Date(v); if (isNaN(d)) return '';
    var diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' 天前';
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function fmtDate(v) {
    if (!v) return '—';
    var d = new Date(v); if (isNaN(d)) return '—';
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function fmtDateTime(v) {
    var d = new Date(v); if (isNaN(d)) return '—';
    return fmtDate(v) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function baseUrl() {
    var s = (Store.data.settings.baseUrl || '').trim();
    if (s) return s.replace(/\/+$/, '') + '/';
    return location.href.split('#')[0];
  }
  function cabUrl(code) { return baseUrl() + '#/c/' + encodeURIComponent(code); }

  function qrSvg(text, cell) {
    try {
      var q = qrcode(0, 'M');
      q.addData(text, 'Byte');
      q.make();
      return q.createSvgTag({ cellSize: cell || 3, margin: 1, scalable: true });
    } catch (e) {
      return '<span class="hint">二维码生成失败</span>';
    }
  }

  function cabOf(r) { return Store.cabinetById(r.cabinetId) || { code: '—', name: '未归档' }; }
  function layerLabel(c, l) {
    if (c && c.layerLabels && c.layerLabels[String(l)]) return c.layerLabels[String(l)];
    return l + ' 层';
  }
  function layerText(r) { return layerLabel(cabOf(r), r.layer) + (r.pos ? ' · ' + r.pos : ''); }
  function layerSummary(c) {
    var layers = (c && c.layers) || [];
    var labels = (c && c.layerLabels) || {};
    var plain = layers.filter(function (l) { return !labels[String(l)]; }).length;
    var extra = layers.filter(function (l) { return labels[String(l)]; }).map(function (l) { return labels[String(l)]; });
    if (!extra.length) return layers.length + ' 层';
    return plain + ' 层 + ' + extra.join(' + ');
  }
  function needLogin() {
    if (Store.me()) return true;
    toast('请先登录再修改数据', 'err');
    location.hash = '#/login?next=' + encodeURIComponent(location.hash || '#/');
    return false;
  }

  /* ============ 组件 ============ */
  function hzChip(h) {
    var o = Hazards.get(h);
    var lv = o ? o.level : 1;
    var cls = lv >= 3 ? 'chip danger' : (lv === 2 ? 'chip warn' : 'chip hz');
    return '<span class="' + cls + '">' + esc(h) + '</span>';
  }

  function hazChips(r, max) {
    var hs = r.hazards || [];
    if (!hs.length) return '';
    return '<span class="hzmini">' + hs.slice(0, max || 3).map(hzChip).join('') + '</span>';
  }

  function hazardBox(r) {
    var hs = r.hazards || [];
    if (!hs.length) return '';
    var lv = Hazards.level(hs);
    var tips = Hazards.tips(hs, hs.length <= 2 ? hs.length : 2);
    var words = Hazards.words(hs, 4);
    return '<div class="hz-box lv' + Math.max(1, lv) + '">' +
      '<div class="hz-title">' + ic('alert', 15) + (lv >= 3 ? '高危试剂 · 务必按规程操作' : lv === 2 ? '有毒有害 · 注意防护' : '操作提示') + '</div>' +
      '<div class="hz-words">' + words.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
      tips.map(function (t) { return '<div class="hz-tip"><b>' + esc(t.name) + '：</b>' + esc(t.tip) + '</div>'; }).join('') +
      '</div>';
  }

  function qtyClass(r) {
    if ((r.qty || 0) <= 0) return 'zero';
    if ((r.qty || 0) <= (r.minQty || 0)) return 'low';
    return '';
  }

  function stepperHTML(r, big) {
    var q = r.qty || 0;
    return '<div class="stepper' + (big ? ' big' : '') + '">' +
      '<button data-act="dec" data-id="' + r.id + '"' + (q <= 0 ? ' disabled' : '') + ' aria-label="减少">−</button>' +
      '<div class="qty" data-qty-text="' + r.id + '">' + q + '<small>' + esc(r.unit || '瓶') + '</small></div>' +
      '<button data-act="inc" data-id="' + r.id + '" aria-label="增加">＋</button>' +
      '</div>';
  }

  function reagentRow(r, opts) {
    opts = opts || {};
    var c = cabOf(r);
    var sub = [];
    if (!opts.hideCab) sub.push(esc(c.code) + ' · ' + esc(layerText(r)));
    if (r.cas) sub.push('<span class="mono">' + esc(r.cas) + '</span>');
    if (r.formula) sub.push('<span class="mono">' + esc(r.formula) + '</span>');
    if (r.spec) sub.push(esc(r.spec));
    return '<div class="rrow" data-open="' + r.id + '">' +
      '<div class="rmain">' +
      '<div class="rname">' + Search.highlight(r.name, opts.q) + '</div>' +
      '<div class="rsub">' + sub.join(' · ') + '</div>' +
      (r.hazards && r.hazards.length ? hazChips(r, 3) : '') +
      '</div>' +
      stepperHTML(r) +
      '</div>';
  }

  function layerTabsHTML(c, state) {
    var all = Store.byCabinet(c.id);
    var layers = c.layers || [1];
    return '<div class="tabs">' +
      '<button class="chip click' + (state.layer === 'all' ? ' on' : '') + '" data-layer="all">全部 ' + all.length + '</button>' +
      layers.map(function (l) {
        var n = all.filter(function (r) { return String(r.layer) === String(l); }).length;
        return '<button class="chip click' + (String(state.layer) === String(l) ? ' on' : '') + '" data-layer="' + l + '">' + layerLabel(c, l) + ' ' + n + '</button>';
      }).join('') + '</div>';
  }

  function filterTabsHTML(state) {
    var items = [['all', '全部'], ['hz', '有毒有害'], ['ctrl', '管制'], ['zero', '缺货']];
    return '<div class="tabs" style="padding-top:4px">' + items.map(function (it) {
      return '<button class="chip click' + (state.filter === it[0] ? ' on' : '') + '" data-filter="' + it[0] + '">' + it[1] + '</button>';
    }).join('') + '</div>';
  }

  /* ============ 数据操作（带撤销） ============ */
  function changeQty(id, delta) {
    if (!needLogin()) return;
    var r = Store.reagentById(id);
    if (!r) return;
    var res = Store.adjustQty(id, delta);
    if (!res.changed) {
      toast(delta < 0 ? '已经是 0 ' + r.unit + '了' : '没有变化');
      return;
    }
    updateQtyDOM(id, res.after);
    toast(r.name + '：' + res.before + ' → ' + res.after + ' ' + r.unit, 'ok', {
      label: '撤销',
      onClick: function () {
        Store.setQty(id, res.before);
        updateQtyDOM(id, res.before);
        toast('已撤销');
      }
    });
  }

  function updateQtyDOM(id, qty) {
    var r = Store.reagentById(id);
    $$('[data-qty-text="' + id + '"]').forEach(function (el) {
      var unit = el.querySelector('small');
      el.innerHTML = qty + (unit ? unit.outerHTML : '<small>' + esc(r ? r.unit : '') + '</small>');
    });
    $$('[data-open="' + id + '"]').forEach(function (row) {
      var dec = row.querySelector('[data-act="dec"]');
      if (dec) dec.disabled = qty <= 0;
    });
  }

  function bindRowEvents(root) {
    root.addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]');
      if (act) {
        e.stopPropagation();
        var id = act.getAttribute('data-id');
        var a = act.getAttribute('data-act');
        if (a === 'inc') changeQty(id, 1);
        else if (a === 'dec') changeQty(id, -1);
        return;
      }
      var open = e.target.closest('[data-open]');
      if (open) location.hash = '#/r/' + open.getAttribute('data-open');
    });
  }

  /* ============ 登录 ============ */
  UI.login = function (params) {
    var cc = (Cloud && Cloud.cfg) ? Cloud.cfg() : {};
    var cloudAuth = Cloud && Cloud.enabled && Cloud.enabled() && cc.provider === 'supabase';
    return '<div class="login-wrap"><div class="card pad" style="width:100%;max-width:380px">' +
      '<div style="text-align:center;margin-bottom:16px">' +
      '<div class="brand-mark" style="width:48px;height:48px;border-radius:15px;font-size:21px;margin:0 auto 10px">试</div>' +
      '<h1 style="font-size:19px">登录后修改数据</h1>' +
      '<div class="tip" style="font-size:12.5px;color:var(--muted);margin-top:4px">查询不需要登录，加减数量、录入时需要</div></div>' +
      '<div class="form">' +
      '<div class="field"><label>账号</label><input id="lu" type="text" autocapitalize="off" autocorrect="off" placeholder="账号"></div>' +
      '<div class="field"><label>密码</label><input id="lp" type="password" placeholder="••••••"></div>' +
      '<label class="check" id="keepBox" style="min-height:42px"><input type="checkbox" id="keep" checked>在这台手机上保持登录 30 天</label>' +
      '<button class="btn primary block" id="loginBtn">登录</button>' +
      '<div id="loginErr" style="color:var(--red);font-size:12.5px;min-height:17px;text-align:center"></div>' +
      (cloudAuth ? '<div style="text-align:center;font-size:11.5px;color:var(--muted)">账号由管理员分配，忘了密码找管理员</div>'
        : '<div style="text-align:center;font-size:11.5px;color:var(--muted)">演示账号 admin / admin123</div>') +
      '</div></div></div>';
  };

  function bindLogin() {
    var u = $('#lu'), p = $('#lp'), err = $('#loginErr'), btn = $('#loginBtn');
    if (!u || !p || !btn) return;   // 页面结构对不上就跳过，避免点一下崩掉
    var keep = $('#keep');
    if (!keep) { keep = document.createElement('input'); keep.type = 'checkbox'; keep.checked = true; }
    if ($('#keepBox')) {
      keep.addEventListener('change', function () {
        $('#keepBox').classList.toggle('on', keep.checked);
      });
      $('#keepBox').classList.toggle('on', keep.checked);
    }
    var next = '#/';
    var m = location.hash.match(/[?&]next=([^&]+)/);
    if (m) { try { next = decodeURIComponent(m[1]); } catch (e) { next = '#/'; } }
    if (!next || next.indexOf('#/login') === 0) next = '#/';
    function submit() {
      var user = (u.value || '').trim(), pwd = p.value || '';
      if (!user || !pwd) { err.textContent = '请输入账号和密码'; return; }
      btn.disabled = true; btn.textContent = '登录中…';
      var ccfg = (Cloud && Cloud.cfg) ? Cloud.cfg() : {};
      var useCloudAuth = Cloud && Cloud.enabled && Cloud.enabled() &&
        (ccfg.writeMode === 'function' || (ccfg.provider === 'supabase' && !!ccfg.url));
      var job = useCloudAuth
        ? Cloud.login(user, pwd).then(function (r) { return Store.loginWithCloud(r.user, keep.checked); })
          .catch(function (e) {
            // 云登录失败时把真实原因显示出来（不再静默退回本地，否则看不出问题）
            var m = (e && e.message) || '登录失败';
            if (/账号或密码不正确/.test(m)) throw e;
            throw new Error('云登录失败：' + m);
          })
        : Store.login(user, pwd, keep.checked);
      job.then(function (me) {
        toast('欢迎，' + me.name, 'ok');
        location.hash = next;
      }).catch(function (e) {
        var m = e.message || '登录失败';
        if (m === 'UNAUTHORIZED') m = '账号或密码不正确';
        err.textContent = m;
      }).then(function () {
        btn.disabled = false; btn.textContent = '登录';
      });
    }
    btn.addEventListener('click', submit);
    p.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
  }

  /* ============ 柜位目录（首页） ============ */
  UI.home = function () {
    var st = Store.stats();
    var cabs = Store.cabinets();
    var me = Store.me();
    var recent = Store.logs(50).filter(function (l) { return l.action === '数量' || l.action === '盘点' || l.action === '新增'; }).slice(0, 3);

    return '<div class="page-head"><div>' +
      '<div class="eyebrow">' + (me ? esc(me.name) + '，你好' : '未登录 · 可浏览') + '</div>' +
      '<h1>全部试剂</h1>' +
      '<div class="sub">扫柜门二维码可直接打开对应柜位</div></div></div>' +

      '<div class="card pad" style="display:flex;gap:10px;text-align:center">' +
      statItem(st.reagents, '种试剂') + divLine() +
      statItem(st.cabinets, '个柜位') + divLine() +
      statItem(st.hazard, '有毒有害') + divLine() +
      statItem(st.zero + st.low, '需补货') +
      '</div>' +

      (recent.length ? '<div class="card pad" style="margin-top:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
        '<b style="font-size:14px">最近变动</b><a href="#/logs" style="font-size:12.5px">全部</a></div>' +
        '<div class="tl">' + recent.map(function (l) {
          return '<div class="tl-item"><span class="tl-dot"></span><div><div class="tl-main">' +
            esc(l.userName) + ' ' + esc(l.action) + ' ' + esc(l.target) + (l.detail ? ' <span style="color:var(--muted)">' + esc(l.detail) + '</span>' : '') +
            '</div><div class="tl-time">' + relTime(l.at) + '</div></div></div>';
        }).join('') + '</div></div>' : '') +

      '<div class="eyebrow" style="margin:18px 0 10px">柜位目录</div>' +
      '<div class="grid cabs">' + cabs.map(cabCard).join('') + '</div>';
  };

  function divLine() { return '<div style="width:1px;background:var(--line)"></div>'; }
  function statItem(n, label) {
    return '<div style="flex:1"><div style="font-size:21px;font-weight:700;font-variant-numeric:tabular-nums">' + n + '</div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-top:1px">' + esc(label) + '</div></div>';
  }

  function cabCard(c) {
    var rs = Store.byCabinet(c.id);
    var hz = rs.filter(function (r) { return Hazards.isHazardous(r.hazards); }).length;
    var zero = rs.filter(function (r) { return (r.qty || 0) <= 0; }).length;
    return '<a class="cab" href="#/c/' + encodeURIComponent(c.code) + '">' +
      '<div class="cab-main">' +
      '<span class="cab-code">' + esc(c.code) + '</span>' +
      '<div class="cab-name">' + esc(c.name) + '</div>' +
      '<div class="cab-meta"><span><b>' + rs.length + '</b> 种</span><span><b>' + layerSummary(c) + '</b></span>' +
      (hz ? '<span style="color:#7c3aed">有毒有害 <b style="color:#7c3aed">' + hz + '</b></span>' : '') +
      (zero ? '<span style="color:var(--red)">缺货 <b style="color:var(--red)">' + zero + '</b></span>' : '') +
      '</div></div>' +
      '<div class="cab-right">' + ic('arrow', 18) + '</div></a>';
  }

  /* ============ 柜位详情 ============ */
  var cabCtx = null;

  UI.cabinet = function (params) {
    var c = Store.cabinetByCode(params.code);
    if (!c) {
      cabCtx = null;
      return '<div class="page-head"><div><a href="#/" style="font-size:13px;color:var(--muted)">← 全部柜位</a>' +
        '<h1 style="margin-top:6px">没有找到柜位</h1><div class="sub">' + esc(params.code || '') + ' 可能已被删除</div></div></div>' +
        '<div class="empty"><div class="emoji">🔍</div><h4>二维码无效</h4><p>请核对柜门标签，或联系管理员重新打印。</p>' +
        '<div style="margin-top:14px"><a class="btn" href="#/">回到柜位目录</a></div></div>';
    }
    var state = { layer: params.layer || 'all', filter: 'all' };
    cabCtx = { c: c, state: state };

    var total = Store.byCabinet(c.id).length;
    var hz = Store.byCabinet(c.id).filter(function (r) { return Hazards.isHazardous(r.hazards); }).length;

    return '<div class="page-head"><div>' +
      '<a href="#/" style="font-size:13px;color:var(--muted)">← 全部柜位</a>' +
      '<h1 style="margin-top:6px"><span class="cab-code" style="font-size:13px;vertical-align:4px">' + esc(c.code) + '</span> ' + esc(c.name) + '</h1>' +
      '<div class="sub">' + esc(c.location) + ' · ' + total + ' 种' + (hz ? ' · 有毒有害 ' + hz : '') + '</div>' +
      (c.note ? '<div class="sub" style="margin-top:3px">' + esc(c.note) + '</div>' : '') +
      '</div><div class="spacer"></div>' +
      '<a class="btn sm primary" href="#/add?cab=' + c.id + '">' + ic('plus', 15) + ' 录入</a></div>' +
      '<div class="card pad" style="padding:12px 12px 8px">' +
      '<div id="layerTabs">' + layerTabsHTML(c, state) + '</div>' +
      '<div id="filterTabs">' + filterTabsHTML(state) + '</div></div>' +
      '<div id="list" style="margin-top:12px"></div>';
  };

  UI.bindCabinet = function () {
    var ctx = cabCtx;
    if (!ctx) return;
    var c = ctx.c, state = ctx.state;

    function filtered() {
      var rs = Store.byCabinet(c.id).slice();
      if (state.layer !== 'all') rs = rs.filter(function (r) { return String(r.layer) === String(state.layer); });
      if (state.filter === 'hz') rs = rs.filter(function (r) { return Hazards.isHazardous(r.hazards); });
      if (state.filter === 'ctrl') rs = rs.filter(function (r) { return r.controlled; });
      if (state.filter === 'zero') rs = rs.filter(function (r) { return (r.qty || 0) <= (r.minQty || 0); });
      return rs.sort(function (a, b) {
        if (a.layer !== b.layer) return a.layer - b.layer;
        return String(a.pos || '').localeCompare(String(b.pos || ''));
      });
    }

    function paint() {
      var rs = filtered();
      var box = $('#list');
      if (!box) return;
      if (!rs.length) {
        box.innerHTML = '<div class="card pad"><div class="empty"><div class="emoji">🧪</div><h4>这里还没有试剂</h4>' +
          '<p>' + (state.filter !== 'all' ? '换个筛选条件看看' : '点右上角「录入」把试剂加进来') + '</p></div></div>';
        return;
      }
      if (state.layer === 'all') {
        var byLayer = {};
        rs.forEach(function (r) { (byLayer[r.layer] = byLayer[r.layer] || []).push(r); });
        box.innerHTML = Object.keys(byLayer).sort(function (a, b) { return a - b; }).map(function (l) {
          return '<div class="layer-title"><span class="bar"></span>' + layerLabel(c, l) + '<span class="n">' + byLayer[l].length + ' 种</span></div>' +
            '<div class="rlist">' + byLayer[l].map(function (r) { return reagentRow(r, { hideCab: true }); }).join('') + '</div>';
        }).join('');
      } else {
        box.innerHTML = '<div class="rlist">' + rs.map(function (r) { return reagentRow(r, { hideCab: true }); }).join('') + '</div>';
      }
    }

    var lt = $('#layerTabs');
    if (lt) lt.addEventListener('click', function (e) {
      var b = e.target.closest('[data-layer]'); if (!b) return;
      state.layer = b.getAttribute('data-layer');
      $$('#layerTabs .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      paint();
    });
    var ft = $('#filterTabs');
    if (ft) ft.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]'); if (!b) return;
      state.filter = b.getAttribute('data-filter');
      $$('#filterTabs .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      paint();
    });
    paint();
    bindRowEvents($('#list'));
  };

  /* ============ 试剂详情 ============ */
  UI.reagent = function (params) {
    var r = Store.reagentById(params.id);
    if (!r) {
      return '<div class="page-head"><div><a href="#/" style="font-size:13px;color:var(--muted)">← 返回</a><h1>试剂不存在</h1></div></div>';
    }
    var c = cabOf(r);
    var logs = Store.logs(80).filter(function (l) { return l.target === r.name; }).slice(0, 4);
    var backHash = '#/c/' + encodeURIComponent(c.code);

    return '<div id="rdetail"><div class="page-head" style="margin-bottom:10px"><div>' +
      '<a href="' + backHash + '" style="font-size:13px;color:var(--muted)">← ' + esc(c.code) + ' · ' + esc(layerText(r)) + '</a></div></div>' +

      '<div class="detail-top">' +
      '<h1>' + esc(r.name) + '</h1>' +
      (r.en ? '<div class="en">' + esc(r.en) + '</div>' : '') +
      '<div class="pillbox">' +
      (r.qty > 0 ? '<span class="chip ok">在库</span>' : '<span class="chip danger">已用完</span>') +
      (r.qty <= (r.minQty || 0) && r.qty > 0 ? '<span class="chip warn">库存偏低</span>' : '') +
      (r.controlled ? '<span class="chip danger">管制试剂</span>' : '') +
      (r.hazards || []).map(hzChip).join('') +
      '</div></div>' +

      hazardBox(r) +

      '<div class="card pad" style="margin-top:12px;display:flex;align-items:center;gap:12px">' +
      '<div style="flex:1"><div style="font-size:11px;color:var(--muted);font-weight:600">当前数量</div>' +
      '<div style="font-size:30px;font-weight:700;line-height:1.15" data-qty-text="' + r.id + '">' + (r.qty || 0) + '<small style="font-size:13px;font-weight:500;color:var(--muted);margin-left:3px">' + esc(r.unit) + '</small></div></div>' +
      '<div class="stepper big">' +
      '<button data-act="dec" data-id="' + r.id + '"' + (r.qty <= 0 ? ' disabled' : '') + '>−</button>' +
      '<button data-act="inc" data-id="' + r.id + '">＋</button></div></div>' +

      '<div class="inline" style="margin-top:10px">' +
      '<button class="btn sm" id="btnSetQty">盘点 / 直接改数量</button>' +
      '<a class="btn sm" id="btnEdit" href="#/add?edit=' + r.id + '">编辑信息</a></div>' +

      '<div class="card pad" style="margin-top:14px"><div class="structure" id="structureBox">' +
      '<div style="font-size:12.5px;color:var(--muted)">正在获取结构式…</div></div></div>' +

      '<div class="card pad" style="margin-top:12px"><div class="kv">' +
      kv('CAS 号', r.cas) + kv('分子式', r.formula) + kv('分子量', r.mw) + kv('规格', r.spec) +
      kv('纯度 / 级别', r.purity) + kv('品牌', r.brand) +
      kv('存放位置', c.code + ' · ' + layerText(r)) + kv('最近更新', fmtDate(r.updatedAt) + ' ' + esc(r.updatedBy || '')) +
      '</div>' +
      (r.note ? '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">' +
        '<div style="font-size:11px;color:var(--muted);font-weight:600;margin-bottom:3px">备注</div>' +
        '<div style="font-size:13.5px;color:var(--ink2)">' + esc(r.note) + '</div></div>' : '') +
      '</div>' +

      (logs.length ? '<div class="card pad" style="margin-top:12px">' +
        '<div class="eyebrow" style="margin-bottom:8px">最近记录</div><div class="tl">' +
        logs.map(function (l) {
          return '<div class="tl-item"><span class="tl-dot"></span><div><div class="tl-main">' +
            esc(l.userName) + ' · ' + esc(l.action) + (l.detail ? ' <span style="color:var(--muted)">' + esc(l.detail) + '</span>' : '') +
            '</div><div class="tl-time">' + relTime(l.at) + '</div></div></div>';
        }).join('') + '</div></div>' : '') +

      (Store.isAdmin() ? '<div style="margin:16px 0 8px"><button class="btn danger block" id="btnDel">删除这条试剂</button></div>' : '') +
      '</div>';
  };

  function kv(k, v) {
    return '<div><div class="k">' + esc(k) + '</div><div class="v">' + (v ? esc(v) : '—') + '</div></div>';
  }

  function bindReagent(r) {
    document.getElementById('rdetail').addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]');
      if (act) {
        e.preventDefault();
        changeQty(r.id, act.getAttribute('data-act') === 'inc' ? 1 : -1);
        var box = document.querySelector('.stepper.big [data-act="dec"]');
        if (box) box.disabled = (Store.reagentById(r.id).qty || 0) <= 0;
      }
    });
    var btnSet = $('#btnSetQty');
    if (btnSet) btnSet.onclick = function () {
      if (!needLogin()) return;
      openSheet('盘点数量', '<div class="form">' +
        '<div class="field"><label>实际数量（' + esc(r.unit) + '）</label>' +
        '<input type="number" id="setQty" inputmode="decimal" step="0.5" min="0" value="' + (r.qty || 0) + '"></div>' +
        '<div class="tip" style="font-size:12px;color:var(--muted)">改动会记入变更记录</div>' +
        '<button class="btn primary block" id="setOk">保存</button></div>', function (body, close) {
          var inp = $('#setQty', body);
          inp.focus(); inp.select();
          $('#setOk', body).onclick = function () {
            var n = parseFloat(inp.value);
            if (isNaN(n) || n < 0) { toast('请输入正确的数量', 'err'); return; }
            var res = Store.setQty(r.id, n);
            close();
            toast('已更新为 ' + res.after + ' ' + r.unit, 'ok');
            setTimeout(function () { App.refresh(); }, 60);
          };
        });
    };
    var btnDel = $('#btnDel');
    if (btnDel) btnDel.onclick = function () {
      if (!confirm('删除「' + r.name + '」？')) return;
      var c = cabOf(r);
      Store.removeReagent(r.id);
      toast('已删除');
      location.hash = '#/c/' + encodeURIComponent(c.code);
    };
    var box = $('#structureBox');
    if (box) mountStructure(box, r);
  }

  function showStructure(box, r, cid) {
    if (r && r.structImg) {
      box.innerHTML = '<img alt="结构式" src="' + r.structImg + '">';
      return;
    }
    if (cid) {
      loadStructure(box, r, PubChem.imageUrl(cid, 500), cid, r.cas || r.en || r.name, false, '');
    } else {
      loadStructure(box, r, cactusUrl(r.cas || r.en || r.name), '', r.cas || r.en || r.name, true, '');
    }
  }

  function cactusUrl(q) {
    return 'https://cactus.nci.nih.gov/chemical/structure/' + encodeURIComponent(q || '') + '/image?width=1200';
  }

  /**
   * 加载并裁切结构式图片；PubChem 挂了自动换 CACTUS 再试一次
   */
  function loadStructure(box, r, url, cid, q, isCactus, firstErr) {
    var img = document.createElement('img');
    img.alt = '结构式';
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      if (img.dataset.trim) return;
      img.dataset.trim = '1';
      box.innerHTML = '';
      box.appendChild(img);
      var t = trimImage(img, 460);
      if (t) {
        img.src = t;
        try { Store.updateReagent(r.id, { structImg: t, cid: cid || r.cid || '' }); } catch (e) { }
      }
    };
    img.onerror = function () {
      if (!isCactus) {
        loadStructure(box, r, cactusUrl(q), cid, q, true, 'PubChem 暂时不可用');
        return;
      }
      box.innerHTML = '<div style="padding:10px;text-align:center;font-size:12px;color:var(--muted);line-height:1.7">' +
        esc(firstErr || '结构式加载失败') +
        '<br><a href="' + PubChem.link.compound(q) + '" target="_blank" rel="noopener">在 PubChem 中检索</a>' +
        ' · <button class="btn sm" id="retryStruct" style="min-height:28px;padding:0 8px;margin-left:4px">重试</button></div>';
      var rb = $('#retryStruct', box);
      if (rb) rb.onclick = function () {
        box.innerHTML = '<div style="font-size:12.5px;color:var(--muted)">正在获取结构式…</div>';
        mountStructure(box, r);
      };
    };
    img.src = url;
    box.innerHTML = '<div style="font-size:12.5px;color:var(--muted)">正在获取结构式…</div>';
    box.appendChild(img);
    img.style.visibility = 'hidden';
    img.addEventListener('load', function () { img.style.visibility = 'visible'; });
  }

  function trimImage(imgEl, maxSide) {
    try {
      var w = imgEl.naturalWidth, h = imgEl.naturalHeight;
      if (!w || !h) return '';
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d'); ctx.drawImage(imgEl, 0, 0);
      var d = ctx.getImageData(0, 0, w, h).data;
      var minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        if (d[i + 3] > 20 && (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240)) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (maxX < 0) return '';
      var pad = Math.round(Math.max(w, h) * 0.04);
      minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
      maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
      var bw = maxX - minX + 1, bh = maxY - minY + 1;
      var scale = Math.min((maxSide || 460) / Math.max(bw, bh), 4);
      var out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(bw * scale));
      out.height = Math.max(1, Math.round(bh * scale));
      var o = out.getContext('2d');
      o.imageSmoothingQuality = 'high';
      o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
      o.drawImage(c, minX, minY, bw, bh, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    } catch (e) { return ''; }
  }

  function mountStructure(box, r) {
    if (r.structImg) {
      box.innerHTML = '<img alt="结构式" src="' + r.structImg + '">';
      return;
    }
    var q = r.cas || r.en || r.name;
    if (r.cid) { showStructure(box, r, r.cid); return; }

    box.innerHTML = '<div style="font-size:12.5px;color:var(--muted)">正在获取结构式…</div>';
    PubChem.lookup(q).then(function (info) {
      Store.updateReagent(r.id, { cid: info.cid, smiles: info.smiles, inchiKey: info.inchiKey });
      if (!box.isConnected) return;
      loadStructure(box, r, PubChem.imageUrl(info.cid, 500), info.cid, q, false, '');
    }).catch(function (err) {
      if (!box.isConnected) return;
      // PubChem 查询失败：直接用 CACTUS 画结构，保证详情页不空着
      loadStructure(box, r, cactusUrl(q), '', q, true, err.message);
    });
  }

  /* ============ 检索 ============ */
  var searchQ = '';

  UI.search = function (params) {
    var q0 = params.q || '';
    searchQ = q0;
    return '<div class="page-head"><div><div class="eyebrow">全库</div><h1>找试剂</h1>' +
      '<div class="sub">名称 / 别名 / CAS / 分子式，输入「乙」就有乙醛、乙醇、乙腈</div></div></div>' +
      '<div class="searchbox">' + ic('search', 20) +
      '<input id="q" type="search" placeholder="乙醇 / 64-17-5 / C2H6O / 酒精" value="' + esc(q0) + '" autocomplete="off" enterkeyhint="search">' +
      '</div>' +
      '<div class="quick" id="quickBox"></div>' +
      '<div class="result-count"><span id="cnt"></span><span id="clearWrap"></span></div>' +
      '<div id="results"></div>';
  };

  UI.bindSearch = function () {
    var q0 = searchQ;
    var recent = [];
    try { recent = JSON.parse(localStorage.getItem('labwx.recent') || '[]'); } catch (e) { }

    var input = $('#q'), timer = null;

      function saveRecent(q) {
        if (!q) return;
        var list = [];
        try { list = JSON.parse(localStorage.getItem('labwx.recent') || '[]'); } catch (e) { }
        list = [q].concat(list.filter(function (x) { return x !== q; })).slice(0, 8);
        try { localStorage.setItem('labwx.recent', JSON.stringify(list)); } catch (e) { }
      }

      function paintQuick(list) {
        var box = $('#quickBox');
        if (!list.length) { box.innerHTML = '<span style="font-size:12px;color:var(--muted)">试试：</span>' +
          ['乙醇', '盐酸', '丙酮', 'NaOH', '64-17-5'].map(function (w) {
            return '<button class="chip click" data-q="' + esc(w) + '">' + esc(w) + '</button>';
          }).join(''); return; }
        box.innerHTML = '<span style="font-size:12px;color:var(--muted)">最近：</span>' +
          list.map(function (w) { return '<button class="chip click" data-q="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') +
          '<button class="chip click" data-clear="1" style="color:var(--muted)">清除</button>';
      }

      function run(save) {
        var q = input.value.trim();
        if (save && q) { saveRecent(q); }
        if (!q) {
          $('#cnt').textContent = '';
          $('#results').innerHTML = '<div class="empty"><div class="emoji">🔍</div><h4>搜点什么</h4><p>支持中文名、别名、CAS 号、分子式、英文名</p></div>';
          return;
        }
        var res = Search.search(Store.reagents(), q, {
          extra: function (r) {
            var c = cabOf(r);
            return [{ text: c.code, w: .5, label: '柜号' }, { text: c.name, w: .42, label: '柜位' }, { text: layerText(r), w: .3, label: '层' }];
          }
        });
        $('#cnt').textContent = '找到 ' + res.length + ' 条';
        if (!res.length) {
          $('#results').innerHTML = '<div class="empty"><div class="emoji">🧫</div><h4>库里没有「' + esc(q) + '」</h4>' +
            '<p>可以换个关键词，或去 PubChem 查它的结构和信息，再录入到柜位。</p>' +
            '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
            '<a class="btn sm" href="' + PubChem.link.compound(q) + '" target="_blank" rel="noopener">在 PubChem 查</a>' +
            '<a class="btn sm primary" href="#/add?name=' + encodeURIComponent(q) + '">录入这个试剂</a></div></div>';
          return;
        }
        $('#results').innerHTML = '<div class="rlist">' + res.slice(0, 50).map(function (x) {
          return reagentRow(x.item, { q: q });
        }).join('') + '</div>' + (res.length > 50 ? '<div style="text-align:center;font-size:12px;color:var(--muted);margin-top:10px">仅显示前 50 条</div>' : '');
      }

      input.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { run(false); }, 120);
      });
      input.addEventListener('change', function () { run(true); });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { input.blur(); run(true); } });

      $('#quickBox').addEventListener('click', function (e) {
        var b = e.target.closest('[data-q]');
        if (b) { input.value = b.getAttribute('data-q'); run(true); return; }
        if (e.target.closest('[data-clear]')) {
          localStorage.removeItem('labwx.recent'); paintQuick([]);
        }
      });

      paintQuick(recent);
      run(false);
      if (!q0) setTimeout(function () { input.focus(); }, 200);
      bindRowEvents($('#results'));
  };

  /* ============ 录入 / 编辑 ============ */
  UI.add = function (params) {
    var editing = params.edit ? Store.reagentById(params.edit) : null;
    var cabs = Store.cabinets();
    var curCab = editing ? editing.cabinetId : (params.cab || (cabs[0] && cabs[0].id) || '');
    var curLayer = editing ? String(editing.layer) : String(params.layer || '1');
    var picked = (editing && editing.hazards) || [];
    var preName = params.name || '';

    function layerOptions(cabId, sel) {
      var c = Store.cabinetById(cabId);
      var layers = (c && c.layers) || [1, 2, 3];
      return layers.map(function (l) {
        return '<option value="' + l + '"' + (String(sel) === String(l) ? ' selected' : '') + '>' + layerLabel(c, l) + '</option>';
      }).join('');
    }

    var hzList = Hazards.list().map(function (h) { return h.name; });

    return '<div class="page-head"><div>' +
      '<a href="#/" style="font-size:13px;color:var(--muted)">← 返回</a>' +
      '<h1 style="margin-top:6px">' + (editing ? '编辑试剂' : '录入试剂') + '</h1>' +
      '<div class="sub">拍一张标签照片自动识别，或手动填写</div></div></div>' +

      '<div class="form" id="addForm">' +
      '<div class="field"><label>标签照片</label>' +
      '<div class="shot" id="shot"><div class="shot-act">' + ic('camera', 26) +
      '<div style="margin-top:4px">点击拍照 / 从相册选择</div>' +
      '<div style="font-size:11px;color:var(--muted);margin-top:2px">自动识别名称、CAS、规格</div></div></div>' +
      '<input type="file" id="photoFile" accept="image/*" capture="environment" hidden>' +
      '<div class="inline"><button class="btn sm" id="btnOCR" disabled>识别文字</button>' +
      '<span style="font-size:11.5px;color:var(--muted)" id="ocrHint">首次识别需联网下载引擎</span></div>' +
      '</div>' +

      '<div class="field"><label>试剂名称 <span class="req">*</span></label>' +
      '<div class="inline" style="flex-wrap:nowrap"><input type="text" id="fName" style="flex:1;min-width:0" placeholder="如 乙醛" value="' + esc(editing ? editing.name : preName) + '">' +
      '<button class="btn" id="btnPC" type="button" style="flex:0 0 auto">补全</button></div>' +
      '<div class="tip">「补全」会按 CAS / 英文名从 PubChem 取分子式、分子量、结构式</div>' +
      '</div>' +

      '<div class="row2">' +
      '<div class="field"><label>CAS 号</label><input type="text" id="fCas" inputmode="text" placeholder="75-07-0" value="' + esc(editing ? editing.cas : '') + '"></div>' +
      '<div class="field"><label>规格</label><input type="text" id="fSpec" placeholder="500 mL" value="' + esc(editing ? editing.spec : '') + '"></div>' +
      '</div>' +

      '<div class="row2">' +
      '<div class="field"><label>数量</label><input type="number" id="fQty" inputmode="decimal" step="0.5" min="0" value="' + (editing ? editing.qty : 1) + '"></div>' +
      '<div class="field"><label>单位</label><input type="text" id="fUnit" placeholder="瓶 / 盒 / 支" value="' + esc(editing ? editing.unit : '瓶') + '"></div>' +
      '</div>' +

      '<div class="row2">' +
      '<div class="field"><label>存放柜位 <span class="req">*</span></label><select id="fCab">' + cabs.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === curCab ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>层 <span class="req">*</span></label><select id="fLayer">' + layerOptions(curCab, curLayer) + '</select></div>' +
      '</div>' +

      '<div class="field"><label>危险类别（选中后会显示警示词和防护提示）</label>' +
      '<div class="pillbox" id="hzBox">' + hzList.map(function (h) {
        var lv = Hazards.get(h).level;
        return '<label class="check' + (picked.indexOf(h) >= 0 ? ' on' : '') + '" style="min-height:40px">' +
          '<input type="checkbox" value="' + esc(h) + '"' + (picked.indexOf(h) >= 0 ? ' checked' : '') + '>' + esc(h) +
          (lv >= 3 ? '<span style="font-size:10px;color:var(--red);font-weight:700">高危</span>' : '') + '</label>';
      }).join('') + '</div>' +
      '<div id="hzPreview" style="margin-top:8px"></div></div>' +

      '<div class="field"><label>备注</label><textarea id="fNote" placeholder="存放要求、用途、注意事项">' + esc(editing ? editing.note : '') + '</textarea></div>' +

      '<button class="btn primary block" id="btnSave" style="margin-top:4px">' + (editing ? '保存修改' : '确认录入') + '</button>' +
      '<div style="height:8px"></div>' +
      '</div>';
  };

  function bindAdd(editing) {
    var photo = editing ? (editing.photo || '') : '';
    var shot = $('#shot');
    if (photo) { shot.innerHTML = '<img src="' + photo + '" alt="照片">'; }

    shot.addEventListener('click', function () { $('#photoFile').click(); });
    $('#photoFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        photo = rd.result;
        shot.innerHTML = '<img src="' + photo + '" alt="照片">';
        $('#btnOCR').disabled = false;
      };
      rd.readAsDataURL(f);
    });

    $('#fCab').addEventListener('change', function () {
      var c = Store.cabinetById(this.value);
      var layers = (c && c.layers) || [1];
      $('#fLayer').innerHTML = layers.map(function (l) {
        return '<option value="' + l + '">' + layerLabel(c, l) + '</option>';
      }).join('');
    });

    function renderHzPreview() {
      var hs = $$('#hzBox input:checked').map(function (x) { return x.value; });
      var box = $('#hzPreview');
      if (!hs.length) { box.innerHTML = ''; return; }
      var lv = Hazards.level(hs);
      box.innerHTML = '<div class="hz-box lv' + Math.max(1, lv) + '"><div class="hz-title">' + ic('alert', 14) +
        (lv >= 3 ? '高危试剂' : lv === 2 ? '有毒有害' : '注意') + '</div>' +
        '<div class="hz-words">' + Hazards.words(hs, 4).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
        '<div class="hz-tip">' + esc(Hazards.tips(hs, 1)[0] ? Hazards.tips(hs, 1)[0].tip : '') + '</div></div>';
    }
    $('#hzBox').addEventListener('change', function (e) {
      var lab = e.target.closest('.check');
      if (lab) lab.classList.toggle('on', e.target.checked);
      renderHzPreview();
    });
    renderHzPreview();

    /* OCR */
    function loadTesseract() {
      if (global.Tesseract) return Promise.resolve(global.Tesseract);
      return new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
        s.onload = function () { res(global.Tesseract); };
        s.onerror = function () { rej(new Error('识别引擎加载失败（需联网）')); };
        document.head.appendChild(s);
      });
    }
    $('#btnOCR').addEventListener('click', function () {
      if (!photo) return;
      var btn = this;
      btn.disabled = true; btn.textContent = '识别中…';
      $('#ocrHint').textContent = '正在加载识别引擎…';
      loadTesseract().then(function (T) {
        return T.recognize(photo, 'chi_sim+eng', {
          logger: function (m) {
            if (m.status === 'recognizing text') $('#ocrHint').textContent = '识别中 ' + Math.round((m.progress || 0) * 100) + '%';
          }
        });
      }).then(function (res) {
        var text = (res && res.data && res.data.text) || '';
        var p = Search.parseLabel(text);
        if (p.name && !$('#fName').value) $('#fName').value = p.name;
        if (p.cas) $('#fCas').value = p.cas;
        if (p.spec) $('#fSpec').value = p.spec;
        $('#ocrHint').textContent = p.hits.length ? '已识别：' + p.hits.join('、') + '，请核对' : '没识别到字段，请手动填写';
        toast('识别完成', 'ok');
      }).catch(function (e) {
        $('#ocrHint').textContent = '识别失败：' + e.message;
      }).then(function () {
        btn.disabled = false; btn.textContent = '识别文字';
      });
    });

    /* PubChem 补全 */
    $('#btnPC').addEventListener('click', function () {
      var q = ($('#fCas').value || '').trim() || ($('#fName').value || '').trim();
      if (!q) { toast('先填名称或 CAS', 'err'); return; }
      var btn = this;
      btn.disabled = true; btn.textContent = '查询…';
      PubChem.lookup(q).then(function (info) {
        if (!$('#fName').value) $('#fName').value = info.name || '';
        if (!$('#fSpec').value && info.formula) $('#fSpec').value = '';
        uiPending = info;
        var tip = $('#pcTip');
        if (!tip) {
          tip = document.createElement('div');
          tip.id = 'pcTip';
          tip.style.cssText = 'font-size:12px;color:var(--brand-d);margin-top:6px';
          $('#btnPC').parentNode.parentNode.appendChild(tip);
        }
        tip.innerHTML = 'PubChem · CID ' + info.cid + ' · ' + esc(info.formula || '') + ' · M ' + esc(info.mw || '') +
          ' · <a href="' + info.url + '" target="_blank" rel="noopener" style="color:var(--brand-d)">查看</a>';
        toast('已补全分子式与结构式', 'ok');
      }).catch(function (e) {
        toast(e.message, 'err');
      }).then(function () {
        btn.disabled = false; btn.textContent = '补全';
      });
    });

    var uiPending = null;

    /* 保存 */
    $('#btnSave').addEventListener('click', function () {
      if (!needLogin()) return;
      var name = ($('#fName').value || '').trim();
      if (!name) { toast('请填写试剂名称', 'err'); $('#fName').focus(); return; }
      var cabId = $('#fCab').value;
      var payload = {
        name: name,
        cas: ($('#fCas').value || '').trim(),
        spec: ($('#fSpec').value || '').trim(),
        qty: parseFloat($('#fQty').value) || 0,
        unit: ($('#fUnit').value || '瓶').trim() || '瓶',
        cabinetId: cabId,
        layer: +$('#fLayer').value || 1,
        hazards: $$('#hzBox input:checked').map(function (x) { return x.value; }),
        controlled: $$('#hzBox input:checked').map(function (x) { return x.value; })
          .some(function (h) { return h === '易制毒' || h === '易制爆' || h === '剧毒'; }),
        note: ($('#fNote').value || '').trim(),
        photo: photo || ''
      };
      if (uiPending) {
        payload.cid = uiPending.cid || '';
        payload.smiles = uiPending.smiles || '';
        payload.inchiKey = uiPending.inchiKey || '';
        payload.formula = uiPending.formula || '';
        payload.mw = uiPending.mw || '';
      }
      var c = Store.cabinetById(cabId);
      if (editing) {
        Store.updateReagent(editing.id, payload);
        toast('已保存', 'ok');
        location.hash = '#/r/' + editing.id;
      } else {
        Store.addReagent(payload);
        toast('已录入：' + name, 'ok');
        location.hash = c ? '#/c/' + encodeURIComponent(c.code) : '#/';
      }
    });
  }

  /* ============ 管理 ============ */
  var CLOUD_SQL = [
    'create table if not exists public.items (',
    '  id text primary key,',
    '  kind text not null,',
    '  data jsonb not null,',
    '  updated_at bigint not null',
    ');',
    'alter table public.items enable row level security;',
    'drop policy if exists "lab read" on public.items;',
    'drop policy if exists "lab write" on public.items;',
    'drop policy if exists "lab update" on public.items;',
    'create policy "lab read" on public.items for select using (true);',
    'create policy "lab write" on public.items for insert with check (true);',
    'create policy "lab update" on public.items for update using (true) with check (true);'
  ].join('\n');

  function cloudCardHTML() {
    var cfg = Store.cloudConfig();
    var st = Cloud.status;
    var provider = cfg.provider || 'supabase';
    var chipText = !cfg.enabled ? '未开启' : (st.state === 'ok' ? '已连接' : st.state === 'err' ? '同步出错' : '已配置');
    var chipCls = !cfg.enabled ? '' : (st.state === 'ok' ? 'brand' : st.state === 'err' ? 'danger' : '');
    return '<div class="card pad" style="margin-top:12px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
      '<b style="font-size:14.5px">云同步 · 多人共享</b>' +
      '<span class="chip ' + chipCls + '" id="cloudChip">' + esc(chipText) + '</span></div>' +
      '<div style="font-size:12.5px;color:var(--muted);margin-top:6px">接一个免费数据库，所有人扫码看到的就是同一份数据；不接则是各存各的。</div>' +

      '<div class="field" style="margin-top:10px"><label>云服务</label>' +
      '<select id="cloudProvider">' +
      '<option value="cloudbase"' + (provider === 'cloudbase' ? ' selected' : '') + '>腾讯云开发（国内，推荐）</option>' +
      '<option value="supabase"' + (provider === 'supabase' ? ' selected' : '') + '>Supabase（国外节点）</option>' +
      '</select></div>' +

      '<div id="cfCloudbase" style="margin-top:10px;' + (provider === 'cloudbase' ? '' : 'display:none') + '">' +
      '<div class="field"><label>环境 ID</label>' +
      '<input type="text" id="cloudEnv" autocapitalize="off" autocorrect="off" placeholder="lab-1a2b3c4d" value="' + esc(cfg.env || '') + '"></div>' +
      '<div class="row2" style="margin-top:8px">' +
      '<div class="field"><label>地域</label><select id="cloudRegion">' +
      ['ap-shanghai|上海（默认）', 'ap-guangzhou|广州', 'ap-singapore|新加坡'].map(function (x) {
        var v = x.split('|')[0];
        return '<option value="' + v + '"' + ((cfg.region || 'ap-shanghai') === v ? ' selected' : '') + '>' + x.split('|')[1] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>Publishable Key（可留空）</label>' +
      '<input type="text" id="cloudKeyCB" autocapitalize="off" autocorrect="off" placeholder="控制台 API Key 里生成" value="' + esc(cfg.provider === "cloudbase" ? (cfg.key || "") : "") + '"></div>' +
      '</div>' +
      '<details style="margin-top:10px"><summary style="font-size:12.5px;color:var(--brand-d);cursor:pointer;font-weight:600">怎么配置（腾讯云，5 步）</summary>' +
      '<div style="font-size:12px;color:var(--ink2);line-height:1.9;margin-top:8px">' +
      '1. 打开 <b>tcb.cloud.tencent.com/dev</b>，微信扫码登录并实名，开通云开发 → 新建环境，记下<b>环境 ID</b> 和<b>地域</b><br>' +
      '2. <b>数据库</b> → 新建集合 <b>items</b> → 权限选「<b>自定义安全规则</b>」，填 <code>{"read": true, "write": true}</code><br>' +
      '3. <b>身份认证</b> → <b>匿名登录</b>：开启<br>' +
      '4. <b>HTTP 网关 → 跨域设置</b>：把本系统访问域名加进去（本地调试加 <code>localhost:8080</code>），约 10 分钟生效<br>' +
      '5. 可选：<b>API Key</b> → 生成 Publishable Key，填到上面（新环境建议填）' +
      '</div></details></div>' +

      '<div id="cfSupabase" style="margin-top:10px;' + (provider === 'supabase' ? '' : 'display:none') + '">' +
      '<div class="field"><label>Supabase 项目地址</label>' +
      '<input type="text" id="cloudUrl" autocapitalize="off" autocorrect="off" placeholder="https://xxxx.supabase.co" value="' + esc(cfg.url || '') + '"></div>' +
      '<div class="field" style="margin-top:8px"><label>anon public key</label>' +
      '<input type="text" id="cloudKey" autocapitalize="off" autocorrect="off" placeholder="eyJhbGciOiJIUzI1NiIs..." value="' + esc(cfg.key || '') + '"></div>' +
      '<details style="margin-top:10px"><summary style="font-size:12.5px;color:var(--brand-d);cursor:pointer;font-weight:600">怎么配置（Supabase，3 步）</summary>' +
      '<div style="font-size:12px;color:var(--ink2);line-height:1.8;margin-top:8px">' +
      '1. 打开 <b>supabase.com</b> 注册，新建项目（Region 选 Singapore）<br>' +
      '2. 左侧 <b>SQL Editor</b> → 粘贴下面的语句 → Run<br>' +
      '3. <b>Project Settings → API</b> → 复制 Project URL 和 anon public key 填到上面' +
      '</div>' +
      '<pre style="white-space:pre-wrap;font-size:11px;line-height:1.5;background:var(--bg);border-radius:10px;padding:10px;margin-top:8px;overflow:auto;border:1px solid var(--line)">' + esc(CLOUD_SQL) + '</pre>' +
      '<button class="btn sm" id="copySql">复制 SQL</button></details></div>' +

      '<div class="inline" style="margin-top:10px">' +
      '<button class="btn sm primary" id="cloudSave">保存并同步</button>' +
      '<button class="btn sm" id="cloudSync">立即同步</button>' +
      (cfg.enabled ? '<button class="btn sm danger" id="cloudOff">关闭同步</button>' : '') +
      '</div>' +
      '<div id="cloudMsg" style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.6">' +
      esc(cfg.enabled ? (st.msg || '已配置，等待同步') : '未开启：数据只存在这台设备') +
      (cfg.lastSync ? '<br>上次同步：' + fmtDateTime(new Date(cfg.lastSync).toISOString()) : '') + '</div>' +
      cloudDiagHTML() +
      '</div>';
  }

  function cloudDiagHTML() {
    var cfg = Store.cloudConfig();
    var a = (Cloud && Cloud.authState) ? Cloud.authState() : { state: 'na', exp: 0 };
    var host = cfg.provider === 'supabase'
      ? String(cfg.url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
      : (cfg.env || '');
    var tokenTxt = '';
    if (a.state === 'valid') tokenTxt = '登录令牌有效 · 约 ' + Math.max(1, Math.round((a.exp - Date.now()) / 60000)) + ' 分钟后过期（会自动续期）';
    else if (a.state === 'expired') tokenTxt = '登录令牌已过期（写入前会自动续期）';
    else if (a.state === 'none') tokenTxt = '未登录数据库账号（只能查看，不能写入）';
    return '<div style="font-size:11.5px;color:var(--muted);margin-top:6px;line-height:1.7">' +
      '数据库：' + esc(host || '未设置') +
      (tokenTxt ? '<br>' + esc(tokenTxt) : '') + '</div>';
  }

  function paintCloudStatus() {
    var chip = $('#cloudChip'), msg = $('#cloudMsg');
    if (!chip || !msg) return;
    var cfg = Store.cloudConfig();
    var st = Cloud.status;
    chip.textContent = !cfg.enabled ? '未开启' : (st.state === 'ok' ? '已连接' : st.state === 'err' ? '同步出错' : '已配置');
    chip.className = 'chip ' + (!cfg.enabled ? '' : (st.state === 'ok' ? 'brand' : st.state === 'err' ? 'danger' : ''));
    msg.textContent = st.msg || (cfg.enabled ? '已配置' : '未开启：数据只存在这台设备');
  }
  Cloud.onStatus(function () { paintCloudStatus(); });

  UI.admin = function () {
    var me = Store.me();
    var st = Store.stats();
    var isAdmin = !!me && me.role === 'admin';
    return '<div class="page-head"><div><div class="eyebrow">管理</div><h1>设置</h1></div></div>' +

      '<div class="card pad" style="display:flex;align-items:center;gap:12px">' +
      '<div style="width:44px;height:44px;border-radius:50%;background:var(--brand-l);color:var(--brand-d);display:grid;place-items:center;font-weight:700;font-size:16px">' +
      esc(String(me.name).slice(0, 1)) + '</div>' +
      '<div style="flex:1"><div style="font-weight:700">' + esc(me.name) + '</div>' +
      '<div style="font-size:12px;color:var(--muted)">' + esc(me.username) + ' · ' + (isAdmin ? '管理员' : '成员') + '</div></div>' +
      '<button class="btn sm" id="btnLogout">退出</button></div>' +

      (isAdmin ? '<div class="card pad" style="margin-top:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
        '<b style="font-size:14.5px">二维码标签</b><a class="btn sm" href="#/labels">' + ic('printer', 15) + ' 打印</a></div>' +
        '<div style="font-size:12.5px;color:var(--muted)">打印后贴在柜门上，微信「扫一扫」即可打开该柜的试剂清单。</div>' +
        '<div class="field" style="margin-top:10px"><label style="font-size:12px">二维码里的服务地址</label>' +
        '<input type="text" id="setBase" placeholder="http://192.168.1.20:8080" value="' + esc(Store.data.settings.baseUrl || '') + '">' +
        '<div class="tip">手机要能访问这个地址；填局域网 IP，手机连同一 Wi-Fi 即可。</div></div>' +
        '<button class="btn sm primary" id="saveBase" style="margin-top:10px">保存地址</button></div>' : '') +

      (isAdmin ? cloudCardHTML() : '') +

      '<div class="card pad" style="margin-top:12px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:14.5px">柜位</b>' +
      (isAdmin ? '<button class="btn sm" id="btnAddCab">' + ic('plus', 14) + ' 新增</button>' : '') + '</div>' +
      '<div class="rlist">' + Store.cabinets().map(function (c) {
        var n = Store.byCabinet(c.id).length;
        return '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:12px">' +
          '<div style="flex:1;min-width:0"><div style="font-weight:650;font-size:14px"><span class="cab-code">' + esc(c.code) + '</span> ' + esc(c.name) + '</div>' +
          '<div style="font-size:11.5px;color:var(--muted);margin-top:2px">' + layerSummary(c) + ' · ' + n + ' 种</div></div>' +
          (isAdmin ? '<button class="btn sm" data-qr="' + c.id + '">标签</button>' +
            '<button class="btn sm danger" data-delcab="' + c.id + '">删</button>' : '') + '</div>';
      }).join('') + '</div></div>' +

      (isAdmin ? '<div class="card pad" style="margin-top:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:14.5px">账号</b>' +
        '<button class="btn sm" id="btnAddUser">' + ic('plus', 14) + ' 添加</button></div>' +
        '<div class="rlist">' + Store.users().map(function (u) {
          return '<div style="display:flex;align-items:center;gap:8px;padding:8px 4px;border-bottom:1px solid var(--line)">' +
            '<div style="flex:1;font-size:14px">' + esc(u.name) + ' <span style="font-size:12px;color:var(--muted)">' + esc(u.username) + '</span></div>' +
            '<span class="chip ' + (u.role === 'admin' ? 'brand' : '') + '">' + (u.role === 'admin' ? '管理员' : '成员') + '</span></div>';
        }).join('') + '</div></div>' : '') +

      '<div class="card pad" style="margin-top:12px">' +
      '<b style="font-size:14.5px">数据</b>' +
      '<div style="font-size:12.5px;color:var(--muted);margin:6px 0 10px">本机缓存 ' + st.reagents + ' 种试剂；云端为准。换手机或清理缓存前请先导出备份。</div>' +
      '<div class="inline"><button class="btn sm" id="btnExport">导出备份</button>' +
      (isAdmin ? '<button class="btn sm" id="btnImport">导入</button>' +
        '<button class="btn sm danger" id="btnReset">恢复演示</button>' : '') +
      '<input type="file" id="importFile" accept="application/json" hidden></div></div>' +

      '<div style="text-align:center;margin-top:16px;font-size:11.5px;color:var(--muted)">' +
      '<a href="#/logs" style="color:var(--muted)">变更记录</a> · 试剂柜 v1.0</div>';
  };

  function bindCloud() {
    var save = $('#cloudSave'), sync = $('#cloudSync'), off = $('#cloudOff');
    function msg(t, isErr) {
      var el = $('#cloudMsg');
      if (el) { el.textContent = t; el.style.color = isErr ? 'var(--red)' : 'var(--muted)'; }
    }
    var sel = $('#cloudProvider');
    if (sel) sel.onchange = function () {
      var v = sel.value;
      var a = $('#cfCloudbase'), b = $('#cfSupabase');
      if (a) a.style.display = v === 'cloudbase' ? '' : 'none';
      if (b) b.style.display = v === 'supabase' ? '' : 'none';
    };
    if (save) save.onclick = function () {
      var provider = ($('#cloudProvider') && $('#cloudProvider').value) || 'supabase';
      var cfg = { provider: provider, enabled: true, auto: true };
      if (provider === 'cloudbase') {
        cfg.env = (($('#cloudEnv') || {}).value || '').trim();
        cfg.region = (($('#cloudRegion') || {}).value || 'ap-shanghai');
        cfg.key = (($('#cloudKeyCB') || {}).value || '').trim();
        if (!cfg.env) { toast('请填写云开发环境 ID', 'err'); return; }
      } else {
        cfg.url = (($('#cloudUrl') || {}).value || '').trim();
        cfg.key = (($('#cloudKey') || {}).value || '').trim();
        if (!cfg.url || !cfg.key) { toast('地址和 key 都要填', 'err'); return; }
      }
      save.disabled = true; save.textContent = '连接中…';
      Cloud.test(cfg).then(function () {
        Store.setCloud(cfg);
        return Cloud.sync();
      }).then(function () {
        toast('云同步已开启', 'ok');
        msg('已连接，正在共享数据');
        App.refresh();
      }).catch(function (e) {
        msg(e.message, true);
        toast(e.message, 'err');
      }).then(function () {
        save.disabled = false; save.textContent = '保存并同步';
      });
    };
    if (sync) sync.onclick = function () {
      sync.disabled = true;
      Cloud.sync().then(function () { toast('已同步', 'ok'); App.refresh(); })
        .catch(function (e) { toast(e.message, 'err'); })
        .then(function () { sync.disabled = false; });
    };
    if (off) off.onclick = function () {
      if (!confirm('关闭云同步？本机数据保留，但不再与其他人共享。')) return;
      Store.setCloud({ enabled: false });
      toast('已关闭云同步');
      App.refresh();
    };
    var copy = $('#copySql');
    if (copy) copy.onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(CLOUD_SQL).then(function () { toast('SQL 已复制', 'ok'); }, function () { prompt('复制 SQL', CLOUD_SQL); });
      else prompt('复制 SQL', CLOUD_SQL);
    };
  }

  function bindAdmin() {
    var me = Store.me();
    var isAdmin = !!me && me.role === 'admin';
    function on(sel, fn) { var el = $(sel); if (el) fn(el); }
    bindCloud();
    on('#btnLogout', function (el) {
      el.onclick = function () {
        Store.logout();
        toast('已退出');
        location.hash = '#/login?next=' + encodeURIComponent('#/');
      };
    });

    /* ---- 以下仅管理员可见（成员页面里这些元素不存在，全部用 on() 包一层） ---- */
    if (isAdmin) {
      on('#saveBase', function (el) {
        el.onclick = function () {
          Store.data.settings.baseUrl = ($('#setBase').value || '').trim();
          Store.save();
          toast('已保存，请重新打印标签', 'ok');
        };
      });
    }
    $$('[data-qr]').forEach(function (b) {
      b.onclick = function () { openCabTag(b.getAttribute('data-qr')); };
    });
    $$('[data-delcab]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-delcab');
        var c = Store.cabinetById(id);
        var n = Store.byCabinet(id).length;
        if (!confirm('删除柜位「' + c.code + ' ' + c.name + '」？柜内 ' + n + ' 种试剂记录也会删除。')) return;
        Store.removeCabinet(id);
        toast('已删除');
        App.refresh();
      };
    });
    on('#btnAddCab', function (el) {
      el.onclick = function () {
        openSheet('新增柜位', '<div class="form">' +
          '<div class="field"><label>柜号 <span class="req">*</span></label><input id="ncCode" placeholder="A-03"></div>' +
          '<div class="field"><label>名称 <span class="req">*</span></label><input id="ncName" placeholder="有机试剂柜（二）"></div>' +
          '<div class="field"><label>位置</label><input id="ncLoc" placeholder="主实验楼 3-101 · 南墙"></div>' +
          '<div class="field"><label>层数</label><input id="ncLayers" type="number" min="1" max="12" value="3"></div>' +
          '<button class="btn primary block" id="ncOk">创建</button></div>', function (body, close) {
            $('#ncOk', body).onclick = function () {
              var code = ($('#ncCode', body).value || '').trim().toUpperCase();
              var name = ($('#ncName', body).value || '').trim();
              if (!code || !name) { toast('柜号和名称必填', 'err'); return; }
              if (Store.cabinetByCode(code)) { toast('柜号已存在', 'err'); return; }
              var n = Math.max(1, Math.min(12, parseInt($('#ncLayers', body).value, 10) || 3));
              var layers = []; for (var i = 1; i <= n; i++) layers.push(i);
              Store.addCabinet({ code: code, name: name, location: $('#ncLoc', body).value, layers: layers });
              close(); toast('已创建 ' + code, 'ok'); App.refresh();
            };
          });
      };
    });
    on('#btnAddUser', function (el) {
      el.onclick = function () {
        openSheet('添加成员', '<div class="form">' +
          '<div class="field"><label>姓名</label><input id="nuName"></div>' +
          '<div class="field"><label>账号（拼音）</label><input id="nuUser" autocapitalize="off"></div>' +
          '<div class="field"><label>初始密码</label><input id="nuPwd" value="lab123"></div>' +
          '<div class="field"><label>角色</label><select id="nuRole"><option value="member">成员</option><option value="admin">管理员</option></select></div>' +
          '<button class="btn primary block" id="nuOk">创建</button></div>', function (body, close) {
            $('#nuOk', body).onclick = function () {
              var name = ($('#nuName', body).value || '').trim();
              var user = ($('#nuUser', body).value || '').trim();
              var pwd = ($('#nuPwd', body).value || '').trim();
              if (!name || !user || !pwd) { toast('请填写完整', 'err'); return; }
              if (Store.users().some(function (x) { return x.username === user; })) { toast('账号已存在', 'err'); return; }
              Store.addUser({ name: name, username: user, pwd: pwd, role: $('#nuRole', body).value }).then(function () {
                close(); toast('已创建 ' + user, 'ok'); App.refresh();
              });
            };
          });
      };
    });
    on('#btnExport', function (el) {
      el.onclick = function () {
        var blob = new Blob([Store.exportJSON()], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'reagent-backup-' + Store.iso() + '.json';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        toast('已导出备份', 'ok');
      };
    });
    on('#btnImport', function (el) {
      el.onclick = function () { var f = $('#importFile'); if (f) f.click(); };
    });
    on('#importFile', function (el) {
      el.onchange = function (e) {
        var f = e.target.files && e.target.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          try { Store.importJSON(rd.result); toast('导入成功', 'ok'); location.hash = '#/'; App.refresh(); }
          catch (err) { toast('导入失败：' + err.message, 'err'); }
        };
        rd.readAsText(f);
      };
    });
    on('#btnReset', function (el) {
      el.onclick = function () {
        if (!confirm('恢复演示数据？当前试剂与记录会被覆盖。')) return;
        Store.reset().then(function () { toast('已恢复', 'ok'); location.hash = '#/'; App.refresh(); });
      };
    });
  }

  function openCabTag(id) {
    var c = Store.cabinetById(id);
    if (!c) return;
    var rs = Store.byCabinet(c.id);
    openSheet('柜位二维码 · ' + c.code,
      '<div class="label-grid" style="grid-template-columns:1fr">' + cabTagHTML(c, rs) + '</div>' +
      '<div class="inline" style="margin-top:12px"><button class="btn primary" id="doPrint">打印</button>' +
      '<button class="btn" id="copyLink">复制链接</button></div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-top:8px;word-break:break-all">' + esc(cabUrl(c.code)) + '</div>',
      function (body) {
        $('#doPrint', body).onclick = function () { App.printOnly(); };
        $('#copyLink', body).onclick = function () {
          var url = cabUrl(c.code);
          if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('已复制链接', 'ok'); }, function () { prompt('复制链接', url); });
          else prompt('复制链接', url);
        };
      });
  }

  function cabTagHTML(c, rs) {
    rs = rs || Store.byCabinet(c.id);
    return '<div class="tag"><div class="tag-qr">' + qrSvg(cabUrl(c.code), 5) + '</div>' +
      '<div class="tag-txt"><div class="tag-code">' + esc(c.code) + '</div>' +
      '<div class="tag-name">' + esc(c.name) + '</div>' +
      '<div class="tag-sub">' + esc(c.location) + '</div>' +
      '<div class="tag-sub">' + layerSummary(c) + ' · ' + rs.length + ' 种试剂</div>' +
      '<div class="tag-sub">微信扫一扫查看</div></div></div>';
  }

  /* ============ 标签打印 ============ */
  UI.labels = function () {
    return '<div class="page-head"><div>' +
      '<a href="#/admin" style="font-size:13px;color:var(--muted)">← 设置</a>' +
      '<h1 style="margin-top:6px">柜门二维码</h1>' +
      '<div class="sub">打印后贴在柜门上，微信扫描即可打开</div></div>' +
      '<div class="spacer"></div><div class="inline no-print"><button class="btn primary sm" id="btnPrint">' + ic('printer', 15) + ' 打印</button></div></div>' +
      '<div class="card pad no-print" style="font-size:12.5px">' +
      '<div style="color:var(--muted)">标签链接：<span style="word-break:break-all;color:var(--ink2)">' + esc(baseUrl()) + '#/c/…</span></div>' +
      '<div style="color:var(--muted);margin-top:4px">手机要能打开这个地址（同一 Wi-Fi + 电脑局域网 IP）。</div></div>' +
      '<div id="tagArea"></div>';
  };

  function bindLabels() {
    var cabs = Store.cabinets();
    $('#tagArea').innerHTML = '<div class="label-grid">' + cabs.map(function (c) { return cabTagHTML(c); }).join('') + '</div>';
    $('#btnPrint').onclick = function () { App.printOnly(); };
  }

  /* ============ 变更记录 ============ */
  UI.logs = function () {
    var logs = Store.logs(150);
    return '<div class="page-head"><div>' +
      '<a href="#/" style="font-size:13px;color:var(--muted)">← 返回</a>' +
      '<h1 style="margin-top:6px">变更记录</h1><div class="sub">谁在什么时候改了什么</div></div></div>' +
      '<div class="card pad">' + (logs.length ? '<div class="tl">' + logs.map(function (l) {
        var color = l.action === '数量' || l.action === '盘点' ? 'var(--amber)' : l.action === '删除' ? 'var(--red)' : 'var(--brand)';
        return '<div class="tl-item"><span class="tl-dot" style="background:' + color + ';box-shadow:0 0 0 3px rgba(13,148,136,.12)"></span>' +
          '<div><div class="tl-main"><b>' + esc(l.userName) + '</b> ' + esc(l.action) + ' ' + esc(l.target) +
          (l.detail ? ' <span style="color:var(--muted)">' + esc(l.detail) + '</span>' : '') + '</div>' +
          '<div class="tl-time">' + fmtDateTime(l.at) + '</div></div></div>';
      }).join('') + '</div>' : '<div class="empty"><div class="emoji">📝</div><h4>还没有记录</h4></div>') + '</div>';
  };

  /* ============ 导出给 app.js ============ */
  UI.bindLogin = bindLogin;
  UI.bindAdd = bindAdd;
  UI.bindReagent = bindReagent;
  UI.bindAdmin = bindAdmin;
  UI.bindLabels = bindLabels;
  UI.bindRowEvents = bindRowEvents;
  UI.toast = toast;
  UI.openSheet = openSheet;
  UI.closeSheets = closeSheets;
  UI.qrSvg = qrSvg;
  UI.cabUrl = cabUrl;

  global.UI = UI;
})(window);
