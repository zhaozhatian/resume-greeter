"""GLM 连通性手动验证脚本(不依赖 FastAPI 服务)。

用法(在 backend 目录下):
    .venv\\Scripts\\python scripts\\test_llm.py            # 文本链路:匹配分析 + 招呼语生成
    .venv\\Scripts\\python scripts\\test_llm.py <图片路径>   # 额外验证图片识别链路
"""
import sys
import time
from pathlib import Path

# 让脚本能 import app 包(脚本不在包内)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.llm_client import analyze_and_generate, extract_job_from_image  # noqa: E402
from app.config import settings  # noqa: E402


FAKE_RESUME = """张三,本科,计算机科学与技术专业,2022 年毕业。
工作经历:
- 某电商公司 前端开发工程师(2022.07 至今):负责商家后台 SaaS 系统开发,基于 React + TypeScript + Vite 技术栈;
  主导首屏性能优化专项,首屏加载时间从 4.2s 降至 1.5s;封装通用表格/表单组件库,团队 5 人复用。
技能:React、TypeScript、Vite、Webpack、Node.js、Git。
"""

FAKE_JOB = """岗位:前端开发工程师(商家中台方向)
职责:负责 SaaS 商家后台的 Web 端开发与性能优化,参与组件库建设。
要求:3 年以上前端经验,精通 React 与 TypeScript,熟悉 Vite/Webpack 构建优化,了解 Node.js,有性能优化实战经验者优先。
"""


def main() -> None:
    if not settings.GLM_API_KEY:
        print("!! 尚未配置 GLM_API_KEY,请先在 backend/.env 中填写智谱 API Key")
        sys.exit(1)

    print(f"模型: {settings.GLM_MODEL}")
    print(f"端点: {settings.GLM_BASE_URL}")
    print("-" * 60)

    print("[1/2] 文本链路:匹配分析 + 招呼语生成 ...")
    t0 = time.monotonic()
    result = analyze_and_generate(FAKE_RESUME, FAKE_JOB)
    cost = time.monotonic() - t0
    print(f"    耗时 {cost:.1f}s,总分 {result['total_score']}")
    print(f"    summary: {result['summary']}")
    print(f"    维度数: {len(result['dimensions'])},差距: {len(result['gaps'])},风险: {len(result['risks'])}")
    for g in result["greetings"]:
        print(f"    [{g['style']}]({len(g['text'])} 字) {g['text'][:50]}...")

    if len(sys.argv) > 1:
        image_path = Path(sys.argv[1])
        print("-" * 60)
        print(f"[2/2] 图片链路:识别职位截图 {image_path.name} ...")
        t0 = time.monotonic()
        mime = "image/png" if image_path.suffix.lower() == ".png" else "image/jpeg"
        text = extract_job_from_image(image_path.read_bytes(), mime=mime)
        cost = time.monotonic() - t0
        print(f"    耗时 {cost:.1f}s,识别结果前 200 字:\n{text[:200]}")
    else:
        print("-" * 60)
        print("[2/2] 图片链路跳过(如需验证:python scripts/test_llm.py <截图路径>)")

    print("-" * 60)
    print("OK:GLM 链路全部通过")


if __name__ == "__main__":
    main()
