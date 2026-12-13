# 从三个独立 .md 文件抽取 js 代码块，拼成可运行的 agent.js，保证文档与代码一致。
import re, os

base = r"D:\作业\EngineeringPsychology\EngPsyAgent\EngPsyAgentNew\files"
app = r"D:\作业\EngineeringPsychology\EngPsyAgent\EngPsyAgentNew"

def block(fname):
    s = open(os.path.join(base, fname), encoding="utf-8").read()
    m = re.search(r"```js\n([\s\S]*?)\n```", s)
    if not m:
        raise SystemExit("no js block in " + fname)
    return m.group(1).strip()

agent_md = block("DEFINE.md")
skill = block("SKILL.md")

# KNOWLEDGE：从 KNOWLEDGE.md 的 "## W01" 到 "---\n\n## 使用注意" 之前，转成 JS 模板字符串
ks = open(os.path.join(base, "KNOWLEDGE.md"), encoding="utf-8").read()
start = ks.index("## W01")
end = ks.index("\n---\n\n## 使用注意")
knowledge = ks[start:end].strip()
knowledge = knowledge.replace("`", "\\`")  # 防止反引号破坏模板字符串

out = []
out.append("// 作业三 · 工心复习助手 的「大脑」：人设 + 全课程知识卡 + 深挖技能")
out.append("// 本文件由 files/_build_agent.py 从 DEFINE.md / KNOWLEDGE.md / SKILL.md 自动生成，请勿手改。")
out.append("// 三段合计字数见构建输出；后台上限 40000 字。")
out.append("")
out.append("// ───────────── 1. 人设与工作流程（DEFINE） ─────────────")
out.append(agent_md)
out.append("")
out.append("// ───────────── 2. 课程知识卡（W01–W10） ─────────────")
out.append("const KNOWLEDGE = `\n" + knowledge + "\n`;")
out.append("")
out.append("// ───────────── 3. 深挖技能（SDT） ─────────────")
out.append(skill)
out.append("")
out.append("function buildSystem() {")
out.append("  return [AGENT_MD, '# 课程知识卡', KNOWLEDGE, '# 深挖技能', SKILL].join('\\n\\n');")
out.append("}")
out.append("window.buildSystem = buildSystem;")

content = "\n".join(out) + "\n"
dst = os.path.join(app, "agent.js")
open(dst, "w", encoding="utf-8").write(content)
print("WROTE", dst)
print("CHARS", len(content))
print("SYSTEM_CHARS(approx)", len(agent_md) + len(knowledge) + len(skill))
