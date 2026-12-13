// 作业三 · 配置（公开信息，可以提交到 GitHub）
// ⚠ 这里只能放「项目码」。下载密钥、任何 API key 都不能写进前端代码。
window.CONFIG = {
  LAB: 'https://attention-lab-production.up.railway.app',  // 课程大模型代理所在的服务器
  PROJECT: 'J5AHRQ',      // ← 改成你在 /hw3 页面得到的 6 位项目码（旧码 U5ADWR 额度已用完，2026-12-13 更换）
  VERSION: 'v3',          // ← 版本标签：v2 复核发现 K04 仍自相矛盾，细化知识卡+新增判断正误流程后升 v3
  TEMPERATURE: 0.3,       // 0–1.5：越低越稳定，答知识题建议 0.2–0.5
  MAX_TOKENS: 1800,       // 单次回答上限（≤ 2000）：v2 要讲透讲够，从 1200 提到 1800
  KEEP_TURNS: 6,          // 多轮对话只把最近 6 轮发给模型（记忆窗口）
  AI_SUGGEST: true,       // 新建对话时由大模型现场生成 3 个备选问题（每次额外消耗 1 次调用并写入日志；正式评估测试可改 false）
};
