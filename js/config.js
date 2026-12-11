/* config.js — 部署配置：改这里一次，所有扫码的人自动生效（不用每人手填）
 *
 * 当前：Supabase 免费版（新加坡）+ Supabase Auth
 *   数据库只读公开，写入必须登录（RLS 策略见 supabase-auth.sql）
 */
window.LAB_CONFIG = {
  /* 云服务：supabase | cloudbase */
  provider: 'supabase',

  /* Supabase 项目 */
  url: 'https://huqyhgglhxmsdafahspp.supabase.co',
  key: 'sb_publishable_9fXt5Qsngk7QaZdgV-nfOA_wA8FM5Q1',   // Publishable key（可公开）
  authDomain: 'lab.local',   // 登录时 admin → admin@lab.local

  /* 管理员名单：只有这里的账号能看到云配置/导入/删柜位等管理功能 */
  admins: ['admin'],

  /* 显示姓名：key 是登录账号，改了之后所有设备统一生效 */
  names: {
    admin: '顺风风',
    liuzizhuo: '刘师姐'
  },

  /* 腾讯云开发（备用，不填即可） */
  env: '',
  region: 'ap-shanghai',

  writeMode: 'direct',   // Supabase 走 RLS，不需要云函数
  fn: 'sync',

  /* 二维码里写的地址（静态托管域名） */
  baseUrl: 'https://shunff7.github.io/reagent',

  /* 页面标题旁的实验室名称（留空用默认） */
  org: ''
};