// 工心复习助手 · 前端会话管理：多会话、历史侧栏、localStorage 持久化
// 人因设计：系统状态可见（思考中/用时/额度）、出错提示、出处显示、减少记忆负担（自动标题+历史可回溯）
// 备选问题：新建对话时由大模型现场生成 3 个，失败则降级为固定问题；每条会话各自缓存

(function () {
  const KEY = 'engpsy_helper_conversations_v1';
  const log = document.getElementById('log');
  const wrap = log.querySelector('.wrap');
  const q = document.getElementById('q');
  const send = document.getElementById('send');
  const list = document.getElementById('convList');
  const sidebar = document.getElementById('sidebar');
  const examplesBox = document.getElementById('examples');
  const exampleStatus = document.getElementById('exampleStatus');
  const regenBtn = document.getElementById('regenExamples');

  // 正式评估测试时可把 config.js 的 AI_SUGGEST 设为 false：不额外调用模型、不写日志，用固定问题
  const AI_SUGGEST = !!(window.CONFIG && window.CONFIG.AI_SUGGEST !== false);
  const DEFAULT_EXAMPLES = [
    '用三分钟讲清楚 d′ 和 c 的区别',
    '我算的 H=0.80、FA=0.30，d′≈1.36 对吗？',
    '变化盲和"用户肯定会注意到"差在哪？'
  ];
  const SUGGEST_PROMPT = [
    '你现在是“问题推荐器”，不是工心复习助手本身。请为第一次使用本助手的学生生成 3 个备选提问。',
    '三个问题分别落在：(1) 讲透一个工程心理学概念；(2) 核对自己算的数据或结果；(3) 要一个生活例子、把概念讲成人话。',
    '内容限于 W01–W10：注意与信号检测论(d′/c/ROC)、视觉搜索与 SEEV/FIT、显示编码、态势感知、工作记忆与认知负荷。',
    '严格只输出 3 行，每行一个问题（中文、20 字左右、以问号结尾），不要编号、不要引号、不要解释、不要开场白。'
  ].join('\n');
  // 每轮随机指定一个课件里真实存在的主题，避免每次生成的问题都挤在同一个章节
  const TOPICS = [
    '早期/晚期选择与注意资源理论（W01）', '变化盲与非注意盲（W01）',
    '信号检测论 d′/c/ROC（W03–W04）', '视觉搜索与 Itti 显著性（W05）',
    'SEEV 驾驶采样与 FORT 地图旋转（W05–W06）', 'Cleveland–McGill 显示编码（W07）',
    'SAGAT 态势感知与 Kegworth 事故（W08）', 'Baddeley 工作记忆与组块（W09）',
    '认知负荷与 NASA-TLX（W10）'
  ];

  // 结构：{ id, title, updated, session, messages:[{role,content}], examples? }
  let convs = load();
  let currentId = convs.length ? convs[0].id : null;
  let suggesting = false;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(convs)); } catch (e) {}
  }
  function cur() { return convs.find(c => c.id === currentId); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function fmtTime(ts) {
    const d = new Date(ts), now = new Date();
    const hm = d.toTimeString().slice(0, 5);
    return d.toDateString() === now.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate();
  }
  function titleOf(text) { return text.replace(/\s+/g, ' ').slice(0, 18) || '新对话'; }

  // ── 会话列表 ──
  function renderList() {
    list.innerHTML = '';
    convs.slice().sort((a, b) => b.updated - a.updated).forEach(c => {
      const d = document.createElement('div');
      d.className = 'conv' + (c.id === currentId ? ' active' : '');
      d.innerHTML = '<span class="title">' + esc(c.title) + '</span>' +
        '<span class="meta">' + fmtTime(c.updated) + '</span>' +
        '<button class="ren" title="重命名">✎</button>' +
        '<button class="del" title="删除">×</button>';
      d.onclick = (e) => {
        if (e.target.classList.contains('del')) { e.stopPropagation(); remove(c.id); return; }
        if (e.target.classList.contains('ren')) { e.stopPropagation(); rename(c.id); return; }
        switchTo(c.id);
      };
      list.appendChild(d);
    });
  }

  function renderLog() {
    wrap.innerHTML = '';
    const c = cur();
    if (!c || !c.messages.length) {
      const w = document.createElement('div');
      w.className = 'welcome';
      w.innerHTML = '<h2>你好，我是工心复习助手</h2>' +
        '<p>我熟读 W01–W10 课件，擅长把概念讲清楚、帮你核对自己的理解。我不押题、不代写作业——但会把问题拆到你能自己答出来。</p>' +
        '<p>从下面挑一个问题开始，或直接在输入框里提问。</p>';
      wrap.appendChild(w);
      return;
    }
    c.messages.forEach(m => {
      const d = document.createElement('div');
      d.className = 'msg ' + (m.role === 'user' ? 'user' : 'bot');
      let html = window.renderReply ? window.renderReply(m.content) : esc(m.content);
      if (m.meta) html += '<div class="meta">' + esc(m.meta) + '</div>';
      d.innerHTML = html;
      wrap.appendChild(d);
    });
    log.scrollTop = log.scrollHeight;
  }

  // ── AI 生成的备选问题 ──
  function parseExamples(text) {
    const lines = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const clean = s => s
      .replace(/^(?:问题\s*)?[（(]?\d+[）)]?\s*[\.、\)）:：]?\s*/, '')
      .replace(/^[-*·•—]\s*/, '')
      .replace(/^["'`*_【\[]+|["'`*_】\]]+$/g, '')
      .trim();
    const out = [];
    const BAD = /^(以下|下面是|三个|推荐|希望|这些|当然|好的|问题|例如)/;
    // 先收以问号结尾的；不足 3 条再用其他短行补齐，并排除说明性文字
    for (const pass of [true, false]) {
      for (const ln of lines) {
        const s = clean(ln);
        if (/[？?]$/.test(s) !== pass) continue;
        if (pass === false && BAD.test(s)) continue;
        if (s.length >= 5 && s.length <= 60 && !out.includes(s)) out.push(s);
        if (out.length === 3) break;
      }
      if (out.length === 3) break;
    }
    return out.length === 3 ? out : null;
  }

  function renderExamples() {
    if (!examplesBox) return;
    const c = cur();
    // 已经开始对话就不再显示备选问题，避免干扰阅读
    if (!c || c.messages.length > 0) { examplesBox.classList.add('empty'); return; }
    examplesBox.classList.remove('empty');
    Array.from(examplesBox.querySelectorAll('button:not(.regen)')).forEach(b => b.remove());

    const arr = (!AI_SUGGEST ? DEFAULT_EXAMPLES : c.examples) || [];
    arr.forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.onclick = () => ask(t);
      examplesBox.insertBefore(b, regenBtn);
    });
    exampleStatus.textContent = '';
    if (regenBtn) regenBtn.style.display = AI_SUGGEST ? '' : 'none';
  }

  async function genExamples(force) {
    if (!AI_SUGGEST || suggesting) return;
    const c = cur();
    if (!c || c.messages.length > 0) return;
    if (c.examples && c.examples.length && !force) return;
    suggesting = true;
    renderExamples();
    if (regenBtn) regenBtn.disabled = true;
    try {
      const topic = TOPICS[Math.floor(Math.random() * TOPICS.length)];
      const r = await window.askAgent(
        [{ role: 'user', content: SUGGEST_PROMPT + '\n本次请优先围绕这个主题出题：' + topic + '（三类任务仍要保持）' }],
        { session: 'suggest_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }
      );
      const arr = parseExamples(r.reply);
      if (!arr) throw new Error('返回格式不符');
      c.examples = arr;
    } catch (e) {
      c.examples = DEFAULT_EXAMPLES.slice();
    } finally {
      suggesting = false;
      if (regenBtn) regenBtn.disabled = false;
      c.updated = Date.now(); save(); renderExamples();
    }
  }

  function switchTo(id) { currentId = id; renderList(); renderLog(); renderExamples(); genExamples(false); q.focus(); }

  function newChat() {
    const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      title: '新对话', updated: Date.now(), session: window.newSession(), messages: [] };
    convs.push(c); currentId = c.id; save(); renderList(); renderLog(); renderExamples(); q.focus();
    genExamples(false);
  }
  function remove(id) {
    convs = convs.filter(c => c.id !== id);
    if (currentId === id) currentId = convs.length ? convs[0].id : null;
    save(); renderList(); renderLog(); renderExamples();
  }
  function rename(id) {
    const c = convs.find(c => c.id === id); if (!c) return;
    const t = window.prompt('给这段对话起个名字：', c.title);
    if (t && t.trim()) { c.title = t.trim().slice(0, 30); c.updated = Date.now(); save(); renderList(); }
  }

  // ── 发送提问 ──
  async function ask(text) {
    text = (text || '').trim();
    if (!text) return;
    if (!cur()) newChat();
    const c = cur();
    if (c.title === '新对话' && c.messages.length === 0) c.title = titleOf(text);

    // 追加用户消息并重绘
    c.messages.push({ role: 'user', content: text });
    c.updated = Date.now(); save(); renderList(); renderLog(); renderExamples();

    // 系统状态可见：思考中
    const wait = document.createElement('div');
    wait.className = 'msg bot';
    wait.textContent = '思考中…（正在检索 W01–W10 知识卡）';
    wrap.appendChild(wait); log.scrollTop = log.scrollHeight;
    send.disabled = true;

    try {
      const r = await window.askAgent(c.messages.slice(), { session: c.session });
      const meta = '用时 ' + (r.latency_ms / 1000).toFixed(1) + ' 秒' +
        (r.quota && r.quota.calls_left != null ? ' · 今天还可提问 ' + r.quota.calls_left + ' 次' : '');
      c.messages.push({ role: 'assistant', content: r.reply, meta: meta });
      c.updated = Date.now();
      wait.remove(); save(); renderList(); renderLog();
    } catch (e) {
      c.messages.pop(); // 失败提问不留在记忆里，方便重试
      wait.className = 'msg err';
      wait.textContent = '出错了：' + e.message + '（可重试，这条提问未计入记忆）';
      save();
    } finally {
      send.disabled = false; q.focus();
    }
  }

  // ── 事件绑定 ──
  document.getElementById('f').onsubmit = (e) => { e.preventDefault(); const t = q.value; q.value = ''; ask(t); };
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById('f').requestSubmit(); } });
  document.getElementById('newChat').onclick = newChat;
  document.getElementById('toggle').onclick = () => sidebar.classList.toggle('collapsed');
  if (regenBtn) regenBtn.onclick = () => {
    const c = cur(); if (!c) return;
    c.examples = null; save(); renderExamples(); genExamples(true);
  };

  // ── 初始化 ──
  if (!convs.length) newChat(); else { renderList(); renderLog(); renderExamples(); genExamples(false); }
  if (window.CONFIG && window.CONFIG.PROJECT === 'ABC234') {
    const err = document.createElement('div');
    err.className = 'msg err wrap';
    err.textContent = '请先在 config.js 里把 PROJECT 改成你在 /hw3 页面得到的项目码。';
    wrap.prepend(err);
  }
})();
