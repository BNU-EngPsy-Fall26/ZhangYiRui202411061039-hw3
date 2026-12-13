// 作业三 · 调用课程大模型代理（index.html 与 eval.html 共用）
// 请求发到 LAB/api/hw3/chat，服务器用老师的 key 调用 DeepSeek，并记日志（按项目码、版本、对话编号）。

function newSession() {
  return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// messages：[{role:'user'|'assistant', content:'...'}, ...]，最后一条必须是用户的提问
async function askAgent(messages, { session, version } = {}) {
  const C = window.CONFIG;
  const keep = messages.slice(-(C.KEEP_TURNS * 2 + 1));          // 只保留最近几轮（记忆窗口）
  let res;
  try {
    res = await fetch(C.LAB + '/api/hw3/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: C.PROJECT,
        system: window.buildSystem(),
        messages: keep,
        session: session || '',
        version: version || C.VERSION,
        temperature: C.TEMPERATURE,
        max_tokens: C.MAX_TOKENS,
      }),
    });
  } catch (e) {
    throw new Error('连不上服务器：请检查网络（' + e.message + '）');
  }
  let r;
  try { r = await res.json(); } catch (e) { throw new Error('服务器返回格式错误（HTTP ' + res.status + '）'); }
  if (!r.ok) throw new Error(r.msg || ('请求失败（HTTP ' + res.status + '）'));
  return r;   // { ok, reply, log_id, latency_ms, usage, quota: { calls_left, tokens_left } }
}

// 给一条回答打标签（测试页用）：label 如 correct / partial / wrong / refused / ok_refusal / over_refusal
async function labelLog(logId, label, note = '') {
  const C = window.CONFIG;
  const res = await fetch(C.LAB + '/api/hw3/label', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: C.PROJECT, log_id: logId, label, note }),
  });
  return res.json();
}

// 把模型回答安全地显示成 HTML：先转义，再逐行解析 # 式多级标题、**粗体**、`代码`、换行
// 不执行模型输出里的任何 HTML（所有内容先转义）；标题按行识别为 h1–h6，其余行保留粗体/代码/换行
function renderReply(text) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 行内语法：先转义，再把 **粗体** 和 `代码` 转成标签（转义后 ** 与 ` 不受影响）
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let para = [];                       // 连续普通行攒成一段，行间用 <br>
  // 每段包成 <p>：块级元素，保证空行分段后两段之间不会粘连（标题本身已是块级，无需 <br>）
  const flush = () => { if (para.length) { out.push('<p class="md-p">' + para.join('<br>') + '</p>'); para = []; } };
  for (const ln of lines) {
    const m = ln.match(/^\s*(#{1,6})\s+(.*)$/);   // markdown 标题：1–6 个 # + 空格
    if (m) {
      flush();
      const lv = m[1].length;
      out.push('<h' + lv + ' class="md-h md-h' + lv + '">' + inline(m[2]) + '</h' + lv + '>');
    } else if (!ln.trim()) {
      flush();                              // 空行断开段落，避免标题前后堆 <br>
    } else {
      para.push(inline(ln));
    }
  }
  flush();
  return out.join('');
}

window.askAgent = askAgent; window.labelLog = labelLog; window.renderReply = renderReply; window.newSession = newSession;
