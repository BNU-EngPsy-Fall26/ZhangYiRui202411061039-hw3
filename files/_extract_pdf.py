import sys, os
from pypdf import PdfReader

base = r"D:\作业\EngineeringPsychology\EngPsyAgent\EngPsyAgentNew\files"
names = [
    "北师大_工程心理学_W1-04.pdf",
    "北师大_工程心理学_W05-08.pdf",
    "北师大_工程心理学_W09.pdf",
    "北师大_工程心理学_W10.pdf",
]
out = []
for n in names:
    p = os.path.join(base, n)
    try:
        r = PdfReader(p)
        out.append("\n\n========== %s : %d pages ==========\n" % (n, len(r.pages)))
        for i, page in enumerate(r.pages):
            try:
                t = page.extract_text() or ""
            except Exception as e:
                t = "[提取失败 %s]" % e
            out.append("\n----- p%d -----\n%s" % (i + 1, t))
    except Exception as e:
        out.append("\n\n========== %s 打开失败: %s ==========\n" % (n, e))

txt = "".join(out)
dst = os.path.join(base, "_course_text.txt")
with open(dst, "w", encoding="utf-8") as f:
    f.write(txt)
print("WROTE", dst, "chars", len(txt))
