/* cloud.js — 云同步（Supabase / 腾讯云开发 CloudBase），离线优先，按条目后写覆盖 */
(function (global) {
  'use strict';

  var Store = global.Store;
  var TABLE = 'items';
  var CB_SDK = 'https://static.cloudbase.net/cloudbase-js-sdk/3.11.3/cloudbase.full.js';
  var CB_SDK_LATEST = 'https://static.cloudbase.net/cloudbase-js-sdk/latest/cloudbase.full.js';

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () {
        if (!done) { done = true; reject(new Error('网络超时，稍后再试')); }
      }, ms || 15000);
      promise.then(function (v) {
        if (!done) { done = true; clearTimeout(t); resolve(v); }
      }, function (e) {
        if (!done) { done = true; clearTimeout(t); reject(e); }
      });
    });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (global.cloudbase) { resolve(); return; }
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('云开发 SDK 加载失败（检查网络）')); };
      document.head.appendChild(s);
    });
  }

  function docId(key) { return String(key).replace(/[^A-Za-z0-9_-]/g, '_'); }

  /* ---------------- Supabase ---------------- */
  var supabase = {
    base: function (c) { return String(c.url || '').replace(/\/+$/, '') + '/rest/v1/' + TABLE; },
    headers: function (c) {
      // 匿名读：只带 apikey（新版 publishable key 不是 JWT，别塞进 Authorization）
      return {
        apikey: c.key,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      };
    },
    /* ---- Supabase Auth（免费版自带，用来实现"没账号不能写"） ---- */
    authKey: 'labws.sb.auth',
    session: function () {
      try { return JSON.parse(localStorage.getItem('labws.sb.auth') || 'null'); } catch (e) { return null; }
    },
    setSession: function (v) {
      try { if (v) localStorage.setItem('labws.sb.auth', JSON.stringify(v)); else localStorage.removeItem('labws.sb.auth'); } catch (e) { }
    },
    login: function (c, username, password) {
      var root = String(c.url || '').replace(/\/+$/, '');
      var email = String(username).indexOf('@') > 0 ? username : (username + '@' + (c.authDomain || 'lab.local'));
      return withTimeout(fetch(root + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { apikey: c.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password })
      }), 15000).then(function (res) {
        return res.json().then(function (j) {
          if (res.ok) return j;
          var msg = (j && (j.error_description || j.msg || j.error)) || ('登录失败 HTTP ' + res.status);
          if (/invalid login credentials/i.test(msg)) throw new Error('账号或密码不正确');
          if (/email not confirmed/i.test(msg)) throw new Error('这个账号还没验证邮箱（Supabase 后台点确认，或关掉邮箱验证）');
          throw new Error(msg);
        });
      }).then(function (j) {
        var sess = {
          access_token: j.access_token,
          refresh_token: j.refresh_token,
          exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
          email: email
        };
        supabase.setSession(sess);
        return sess;
      });
    },
    /** 用 refresh_token 换新 token（Supabase 的 access_token 默认 1 小时就过期） */
    _refreshPromise: null,
    refresh: function (c) {
      var self = this;
      if (this._refreshPromise) return this._refreshPromise;   // 同一时刻只刷新一次，避免 refresh_token 轮换冲突
      var s = this.session();
      if (!s || !s.refresh_token) return Promise.reject(new Error('UNAUTHORIZED'));
      var root = String(c.url || '').replace(/\/+$/, '');
      var job = withTimeout(fetch(root + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: c.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      }), 15000).then(function (res) {
        return res.json().then(function (j) {
          if (!res.ok || !j.access_token) {
            supabase.setSession(null);
            throw new Error('UNAUTHORIZED');
          }
          var ns = {
            access_token: j.access_token,
            refresh_token: j.refresh_token || s.refresh_token,
            exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
            email: s.email
          };
          supabase.setSession(ns);
          return ns;
        });
      });
      this._refreshPromise = job;
      var clear = function () { self._refreshPromise = null; };
      job.then(clear, clear);
      return job;
    },
    /** 登录令牌当前状态（给设置页显示用） */
    authState: function () {
      var s = this.session();
      if (!s || !s.access_token) return { state: 'none', exp: 0 };
      if (s.exp && Date.now() < s.exp) return { state: 'valid', exp: s.exp };
      return { state: 'expired', exp: s.exp || 0 };
    },
    /** 有会话且没过期就直接用，快过期/已过期就自动续期 */
    ensure: function (c) {
      var s = this.session();
      if (!s) return Promise.resolve(null);
      if (s.exp && Date.now() < s.exp) return Promise.resolve(s);
      return this.refresh(c);
    },
    writeHeaders: function (c) {
      var s = this.session();
      var h = {
        apikey: c.key,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      };
      if (s && s.access_token) h.Authorization = 'Bearer ' + s.access_token;
      return h;
    },
    pull: function (c) {
      // 用查询参数传 apikey、只发简单请求：不触发 CORS 预检，微信内置浏览器里更稳
      var url = this.base(c) + '?select=id,kind,data,updated_at&apikey=' + encodeURIComponent(c.key || '');
      return withTimeout(fetch(url, { headers: { Accept: 'application/json' } }), 15000)
        .then(function (res) {
          if (res.status === 401 || res.status === 403) throw new Error('密钥不对（401/403），检查 anon key');
          if (res.status === 404) throw new Error('找不到 items 表，先执行建表 SQL');
          if (!res.ok) throw new Error('读取失败 HTTP ' + res.status);
          return res.json();
        })
        .then(function (rows) {
          if (!Array.isArray(rows)) throw new Error('返回格式不对，确认地址是 Supabase 项目 URL');
          return rows;
        })
        .catch(function (e) {
          if (e && e.name === 'TypeError') {
            throw new Error('连不上数据库（Failed to fetch）：微信里请点右上角「在浏览器中打开」');
          }
          throw e;
        });
    },
    push: function (c, rows) {
      var self = this;
      var chunks = [];
      for (var i = 0; i < rows.length; i += 200) chunks.push(rows.slice(i, i + 200));
      function send(chunk, retried) {
        return withTimeout(fetch(self.base(c) + '?on_conflict=id', {
          method: 'POST',
          headers: Object.assign(self.writeHeaders(c), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify(chunk)
        }), 15000).then(function (res) {
          if (res.status === 401) {
            if (retried) { self.setSession(null); throw new Error('UNAUTHORIZED'); }
            // 令牌刚好过期：刷新一次再重试
            return self.refresh(c).then(function () { return send(chunk, true); }, function () {
              self.setSession(null); throw new Error('UNAUTHORIZED');
            });
          }
          if (res.status === 403) throw new Error('没有写入权限（检查数据库 RLS 策略）');
          if (!res.ok) throw new Error('上传失败 HTTP ' + res.status);
        });
      }
      return chunks.reduce(function (p, chunk) {
        return p.then(function () { return send(chunk, false); });
      }, Promise.resolve());
    },
    test: function (c) {
      return this.pull(c).then(function (rows) { return rows.length; });
    }
  };

  /* ---------------- 腾讯云开发 CloudBase ---------------- */
  var cloudbase = {
    _app: null,
    _env: '',
    fullSnapshot: true,   // 体验版只能"读全部、改本人"，所以每台设备写自己的快照文档

    deviceId: function () {
      try {
        var d = localStorage.getItem('labwx.device');
        if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('labwx.device', d); }
        return d;
      } catch (e) { return 'dev-anon'; }
    },

    init: function (c) {
      var self = this;
      if (!c.env) return Promise.reject(new Error('请填写云开发环境 ID（如 lab-1a2b3c）'));
      if (this._app && this._env === c.env) return Promise.resolve(this._app);
      return loadScript(CB_SDK).catch(function () {
        return loadScript(CB_SDK_LATEST);   // 指定版本加载失败时退回 latest
      }).then(function () {
        if (!global.cloudbase) throw new Error('云开发 SDK 未就绪');
        var opts = { env: c.env };
        if (c.region) opts.region = c.region;
        if (c.key) opts.accessKey = c.key;   // Publishable Key：v3 推荐，免登录
        var app = global.cloudbase.init(opts);

        // 有 Publishable Key 就不需要匿名登录（v3 官方推荐做法）
        if (c.key) {
          self._app = app; self._env = c.env;
          return app;
        }

        // 没有 key 时退回旧版匿名登录
        var auth;
        try { auth = (typeof app.auth === 'function') ? app.auth({ persistence: 'local' }) : app.auth; } catch (e) { auth = null; }
        var login;
        if (auth && typeof auth.signInAnonymously === 'function') {
          login = Promise.resolve(auth.signInAnonymously()).then(function (res) {
            if (res && res.error) throw new Error(res.error.message || res.error.code || '匿名登录失败');
            return res;
          });
        } else if (auth && typeof auth.anonymousAuthProvider === 'function') {
          login = auth.anonymousAuthProvider().signIn();
        } else {
          login = Promise.resolve();
        }

        return Promise.resolve(login)
          .catch(function (e) {
            var m = (e && (e.message || e.errMsg)) || String(e);
            if (/already|exist/i.test(m)) return null;  // 已登录，继续
            if (/cors|cross-origin|failed to fetch|network|networkerror|timeout|blocked/i.test(m)) {
              throw new Error('请求被浏览器拦住了（跨域）：请用云开发给的 tcloudbaseapp.com 域名打开');
            }
            throw new Error('需要 Publishable Key：API Key 页面生成后填到 config.js 的 key（匿名登录方式在新环境已停用）');
          })
          .then(function () { self._app = app; self._env = c.env; return app; });
      });
    },

    pull: function (c) {
      var self = this;
      return this.init(c).then(function (app) {
        var db = app.database();
        var all = [];
        function page(skip) {
          return db.collection(TABLE).skip(skip).limit(100).get().then(function (res) {
            var arr = (res && res.data) || [];
            all = all.concat(arr);
            return arr.length === 100 ? page(skip + 100) : all;
          });
        }
        return page(0).then(function (docs) {
          // 快照文档（每台设备一份）+ 兼容早期的单条文档
          var merged = {};
          docs.forEach(function (d) {
            if (d.kind === 'snapshot' && Array.isArray(d.rows)) {
              d.rows.forEach(function (row) {
                if (!row || !row.id) return;
                if (!merged[row.id] || (row.updated_at || 0) > (merged[row.id].updated_at || 0)) merged[row.id] = row;
              });
            } else if (d.data) {
              var kind = d.kind || 'reagent';
              var id = d.data.id;
              if (!id) return;
              var row = { id: kind + ':' + id, kind: kind, data: d.data, updated_at: d.updated_at || 0 };
              if (!merged[row.id] || row.updated_at > (merged[row.id].updated_at || 0)) merged[row.id] = row;
            }
          });
          return Object.keys(merged).map(function (k) { return merged[k]; });
        });
      }).catch(function (e) {
        var msg = (e && (e.message || e.errMsg)) || String(e);
        if (/permission|denied|401|403/i.test(msg)) throw new Error('没有读写权限：集合 items 的权限选「读取全部数据，修改本人数据」');
        if (/cors|cross-origin|failed to fetch|networkerror|network error/i.test(msg)) throw new Error('跨域失败：当前域名不在白名单。体验版不能自己加域名，请把页面部署到"静态网站托管"，用它给的 tcloudbaseapp.com 域名打开');
        if (/collection.*not.*exist|not found|does not exist/i.test(msg)) throw new Error('集合 items 不存在：文档型数据库 → 新建集合 items');
        if (/env|environment/i.test(msg)) throw new Error('环境 ID 不对：' + msg);
        throw e;
      });
    },

    /* 每台设备写自己的一份快照文档：这样只用"读全部、改本人"的权限就能多人共享 */
    push: function (c, rows) {
      var self = this;
      return this.init(c).then(function (app) {
        // 函数模式：写操作走云函数，由函数校验账号 token
        if (c.writeMode === 'function') {
          var tok = Cloud.tokenStore();
          return Cloud.callFn('write', {
            token: tok && tok.token ? tok.token : '',
            device: self.deviceId(),
            rows: rows
          });
        }
        var dev = self.deviceId();
        var col = app.database().collection(TABLE);
        return Promise.resolve(col.doc('snap_' + dev).set({
          kind: 'snapshot',
          device: dev,
          rows: rows,
          updated_at: Date.now()
        })).catch(function (e) {
          throw new Error('写入失败：' + ((e && (e.message || e.errMsg)) || e));
        });
      });
    },

    test: function (c) {
      return this.pull(c).then(function (rows) { return rows.length; });
    }
  };

  var PROVIDERS = { supabase: supabase, cloudbase: cloudbase };

  /* ---------------- 同步器 ---------------- */
  var Cloud = {
    status: { state: 'off', msg: '云同步未开启', at: 0 },
    busy: false,
    _timer: null,
    _applying: false,
    _listeners: [],

    cfg: function () { return Store.cloudConfig(); },
    provider: function () {
      var p = this.cfg().provider || 'supabase';
      return PROVIDERS[p] || PROVIDERS.supabase;
    },
    enabled: function () {
      var c = this.cfg();
      if (!c.enabled) return false;
      return (c.provider || 'supabase') === 'cloudbase' ? !!c.env : !!(c.url && c.key);
    },
    onStatus: function (fn) { this._listeners.push(fn); },

    /* ---------- 账号 token（函数写入模式） ---------- */
    tokenStore: function () {
      try { return JSON.parse(localStorage.getItem('labwx.cloudtoken') || 'null'); } catch (e) { return null; }
    },
    setToken: function (v) {
      try {
        if (v) localStorage.setItem('labwx.cloudtoken', JSON.stringify(v));
        else localStorage.removeItem('labwx.cloudtoken');
      } catch (e) { }
    },
    callFn: function (action, data) {
      var c = this.cfg();
      return this.provider().init(c).then(function (app) {
        if (!app || typeof app.callFunction !== 'function') throw new Error('当前 SDK 不支持云函数调用');
        return withTimeout(app.callFunction({ name: c.fn || 'sync', data: Object.assign({ action: action }, data || {}) }), 12000);
      }).then(function (res) {
        var r = res && res.result;
        if (!r) throw new Error('云函数没有返回结果');
        if (r.code === 'UNAUTHORIZED') { Cloud.setToken(null); throw new Error('UNAUTHORIZED'); }
        if (r.code) throw new Error(r.message || r.code);
        return r;
      });
    },
    login: function (username, password) {
      var c = this.cfg();
      var p = this.provider();
      // Supabase：用自带的 Auth 登录，写入时带它的 access_token
      if (p && typeof p.login === 'function') {
        return p.login(c, username, password).then(function (s) {
          var uname = (s && s.email) ? String(s.email).split('@')[0] : username;
          return { token: s.access_token, user: { username: uname, name: uname, role: 'member' }, exp: s.exp };
        });
      }
      return this.callFn('login', { username: username, password: password }).then(function (r) {
        if (!r.token) throw new Error('登录失败');
        Cloud.setToken({ token: r.token, user: r.user, exp: r.exp });
        return r;
      });
    },

    /** 当前登录令牌状态（设置页显示用） */
    authState: function () {
      try {
        var p = this.provider();
        return (p && p.authState) ? p.authState() : { state: 'na', exp: 0 };
      } catch (e) { return { state: 'na', exp: 0 }; }
    },

    setStatus: function (state, msg) {      this.status = { state: state, msg: msg || '', at: Date.now() };
      this._listeners.forEach(function (fn) { try { fn(Cloud.status); } catch (e) { } });
    },

    onStoreSave: function () {
      if (this._applying) return;
      var c = this.cfg();
      if (!c.enabled || !c.auto) return;
      this.schedule(1500);
    },

    schedule: function (delay) {
      var self = this;
      if (!this.enabled()) return;
      clearTimeout(this._timer);
      this._timer = setTimeout(function () { self.sync(); }, delay || 1500);
    },

    sync: function () {
      var self = this;
      var c = this.cfg();
      if (!this.enabled()) {
        this.setStatus('off', '云同步未开启');
        return Promise.resolve(false);
      }
      if (this.busy) return Promise.resolve(false);
      this.busy = true;
      this.setStatus('syncing', '同步中…');
      var p = this.provider();

      return p.pull(c)
        .then(function (rows) {
          var remoteTs = {};
          rows.forEach(function (r) { remoteTs[r.id] = r.updated_at || 0; });

          self._applying = true;
          var changed = 0;
          try { changed = Store.applySyncRows(rows); } finally { self._applying = false; }

          var changedRows = Store.syncRows().filter(function (r) {
            return (r.updated_at || 0) > (remoteTs[r.id] || 0);
          });
          // 快照模式：有任何变化（或云端还是空的）就推一份完整快照
          var push = p.fullSnapshot
            ? ((changedRows.length || rows.length === 0) ? Store.syncRows() : [])
            : changedRows;
          if (!push.length) return { pulled: rows.length, pushed: 0 };
          // 写入前先确认 token 还有效（过期就自动用 refresh_token 续期）
          return (p.ensure ? p.ensure(c) : Promise.resolve())
            .then(function () { return p.push(c, push); })
            .then(function () { return { pulled: rows.length, pushed: push.length }; });
        })
        .then(function (r) {
          Store.setCloud({ lastSync: Date.now() });
          self.busy = false;
          self.setStatus('ok', '已同步 · 云端 ' + r.pulled + ' 条 · 上传 ' + r.pushed + ' 条');
          return true;
        })
        .catch(function (err) {
          self.busy = false;
          var m = (err && err.message) || '同步失败';
          if (m === 'UNAUTHORIZED') m = '登录已过期，请重新登录后再改数据';
          self.setStatus('err', m);
          throw new Error(m);
        });
    },

    /** 保存前测试连接 */
    test: function (cfg) {
      var p = PROVIDERS[cfg.provider || 'supabase'];
      if (!p) return Promise.reject(new Error('未知的云服务'));
      return p.test(cfg);
    }
  };

  Cloud.onStatus(function (st) {
    var dot = document.getElementById('cloudDot');
    if (!dot) return;
    dot.className = 'cloud-dot ' + (st.state === 'ok' ? 'on' : st.state === 'err' ? 'err' : st.state === 'syncing' ? 'busy' : '');
    dot.title = st.msg || '';
  });

  global.Cloud = Cloud;
})(window);
