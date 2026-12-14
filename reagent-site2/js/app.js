/* app.js — 启动、路由（hash）、登录守卫、打印 */
(function (global) {
  'use strict';

  /* 兜底：脚本报错时不至于一直白屏，至少把错误写出来 */
  global.addEventListener('error', function (e) {
    try {
      var boot = document.getElementById('boot');
      if (boot && !boot.hidden) {
        boot.innerHTML = '<div class="boot-logo">加载失败</div>' +
          '<div class="boot-tip">' + String((e && e.message) || '脚本错误') + '</div>';
      } else {
        var view = document.getElementById('view');
        if (view && !view.innerHTML.trim()) {
          view.innerHTML = '<div class="card pad" style="margin:16px"><b>页面出错</b>' +
            '<div style="font-size:13px;color:#6f8794;margin-top:8px">' +
            String((e && e.message) || '脚本错误') + '<br>请刷新重试；仍不行请把本段文字发给管理员。</div></div>';
        }
      }
    } catch (_) { }
  });

  var Store = global.Store, UI = global.UI, Cloud = global.Cloud;
  var App = {};

  var ROUTES = [
    { re: /^#?\/?$/, view: 'home', auth: false },
    { re: /^#\/login$/, view: 'login', auth: false },
    { re: /^#\/c\/([^/?#]+)$/, view: 'cabinet', auth: false, keys: ['code'] },
    { re: /^#\/r\/([^/?#]+)$/, view: 'reagent', auth: false, keys: ['id'] },
    { re: /^#\/search$/, view: 'search', auth: false },
    { re: /^#\/add$/, view: 'add', auth: true },
    { re: /^#\/admin$/, view: 'admin', auth: true },
    { re: /^#\/labels$/, view: 'labels', auth: true },
    { re: /^#\/logs$/, view: 'logs', auth: false }
  ];

  var NAV = { home: 'home', search: 'search', add: 'add' };
  var TITLES = { home: '试剂柜', search: '找试剂', add: '录入试剂', admin: '设置', labels: '柜门二维码', logs: '变更记录', login: '登录' };

  function parseQuery(qs) {
    var out = {};
    if (!qs) return out;
    qs.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { out[k] = v; }
    });
    return out;
  }

  function match(hash) {
    var qi = hash.indexOf('?');
    var path = qi < 0 ? hash : hash.slice(0, qi);
    var params = parseQuery(qi < 0 ? '' : hash.slice(qi + 1));
    for (var i = 0; i < ROUTES.length; i++) {
      var m = path.match(ROUTES[i].re);
      if (m) {
        (ROUTES[i].keys || []).forEach(function (k, idx) {
          try { params[k] = decodeURIComponent(m[idx + 1]); } catch (e) { params[k] = m[idx + 1]; }
        });
        return { view: ROUTES[i].view, auth: ROUTES[i].auth, params: params, path: path };
      }
    }
    return { view: 'home', auth: false, params: {}, path: '#/' };
  }

  function syncChrome() {
    var org = document.getElementById('orgName');
    if (org) org.textContent = String((Store.data.settings && Store.data.settings.org) || '实验室试剂查询');
    var key = NAV[match(location.hash || '#/').view] || '';
    $$('[data-nav]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-nav') === key);
    });
    var dot = document.getElementById('cloudDot');
    if (dot && Cloud) {
      var on = Cloud.enabled();
      var st = Cloud.status.state;
      dot.className = 'cloud-dot' + (!on ? '' : (st === 'ok' ? ' on' : st === 'err' ? ' err' : ' busy'));
      dot.title = on ? (Cloud.status.msg || '云同步') : '云同步未开启';
    }
  }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }

  App.render = function (keepScroll) {
    var hash = location.hash || '#/';
    var route = match(hash);
    var view = document.getElementById('view');
    if (!view) return;

    if (route.auth && !Store.me()) {
      location.replace('#/login?next=' + encodeURIComponent(hash));
      return;
    }

    UI.closeSheets();
    document.body.classList.toggle('is-login', route.view === 'login');
    var y = window.scrollY || 0;

    var html = '';
    switch (route.view) {
      case 'login': html = UI.login(route.params); break;
      case 'home': html = UI.home(); break;
      case 'cabinet': html = UI.cabinet(route.params); break;
      case 'reagent': html = UI.reagent(route.params); break;
      case 'search': html = UI.search(route.params); break;
      case 'add': html = UI.add(route.params); break;
      case 'admin': html = UI.admin(); break;
      case 'labels': html = UI.labels(); break;
      case 'logs': html = UI.logs(); break;
      default: html = UI.home();
    }
    view.innerHTML = html;
    syncChrome();

    // 绑定
    try {
      if (route.view === 'login') UI.bindLogin();
      else if (route.view === 'cabinet') UI.bindCabinet();
      else if (route.view === 'search') UI.bindSearch();
      else if (route.view === 'reagent') {
        var r = Store.reagentById(route.params.id);
        if (r) UI.bindReagent(r);
      } else if (route.view === 'add') UI.bindAdd(route.params.edit ? Store.reagentById(route.params.edit) : null);
      else if (route.view === 'admin') UI.bindAdmin();
      else if (route.view === 'labels') UI.bindLabels();
    } catch (e) { console.error(e); }

    // 标题：柜位页用柜名，方便微信里识别
    var t = TITLES[route.view] || '试剂柜';
    if (route.view === 'cabinet') {
      var c = Store.cabinetByCode(route.params.code);
      if (c) t = c.code + ' ' + c.name;
    } else if (route.view === 'reagent') {
      var rr = Store.reagentById(route.params.id);
      if (rr) t = rr.name;
    }
    document.title = t + ' · 试剂柜';

    if (keepScroll) window.scrollTo(0, y);
    else window.scrollTo(0, 0);
  };

  App.refresh = function () { App.render(true); };

  App.printOnly = function (selector) {
    var src = selector ? document.querySelector(selector)
      : (document.querySelector('.sheet .sheet-body .label-grid') || document.querySelector('.sheet .sheet-body') || document.querySelector('.label-grid'));
    if (!src) { window.print(); return; }
    var box = document.createElement('div');
    box.id = 'printRoot';
    var clone = src.cloneNode(true);
    clone.removeAttribute('id');
    box.appendChild(clone);
    document.body.appendChild(box);
    document.body.classList.add('is-printing');
    setTimeout(function () {
      window.print();
      setTimeout(function () {
        box.remove();
        document.body.classList.remove('is-printing');
      }, 400);
    }, 80);
  };

  App.boot = function () {
    Store.init().then(function () {
      var boot = document.getElementById('boot');
      var app = document.getElementById('app');
      if (boot) boot.hidden = true;
      if (app) app.hidden = false;

      document.getElementById('btnAdmin').addEventListener('click', function () {
        location.hash = Store.me() ? '#/admin' : '#/login?next=' + encodeURIComponent('#/admin');
      });

      window.addEventListener('hashchange', function () { App.render(false); });

      // 云同步：启动时拉一次，回到前台时若超过 30 秒再拉一次
      if (Cloud && Cloud.enabled()) {
        Cloud.sync().catch(function () { });
      }
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'visible' || !Cloud || !Cloud.enabled()) return;
        var last = Store.cloudConfig().lastSync || 0;
        if (Date.now() - last > 30000) Cloud.sync().catch(function () { });
      });

      // 微信里从二维码进来时，hash 可能带参数，直接渲染
      if (!location.hash) location.replace('#/');
      App.render(false);

      // 处理从微信收藏/历史恢复时的滚动
      window.addEventListener('pageshow', function () { syncChrome(); });
    }).catch(function (e) {
      var boot = document.getElementById('boot');
      if (boot) boot.innerHTML = '<div class="boot-logo">加载失败</div><div class="boot-tip">' + (e && e.message ? e.message : e) + '</div>';
    });
  };

  global.App = App;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', App.boot);
  else App.boot();
})(window);
