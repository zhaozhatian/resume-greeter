"""生成编排:调用 LLM → 结果落库。

LLM 异常(llm_client.LLMError 族)由 main.py 中注册的全局异常处理器
统一映射为 HTTP 状态码,这里不捕获。
"""
import json
import logging

from sqlalchemy.orm import Session

from ..config import settings
from .llm_client import analyze_and_generate
from ..models import Generation, Resume

logger = logging.getLogger(__name__)


def run_generation(
    db: Session,
    user_id: int,
    resume: Resume,
    job_text: str,
    job_title: str | None,
    job_source: str,
) -> Generation:
    """执行一次匹配分析 + 招呼语生成,并写入 generations 表。"""
    result = analyze_and_generate(resume.content_text, job_text)
    generation = Generation(
        user_id=user_id,
        resume_id=resume.id,
        resume_name_snapshot=resume.name,
        resume_text_snapshot=resume.content_text,
        job_title=job_title,
        job_text=job_text,
        job_source=job_source,
        model=settings.GLM_MODEL,
        result_json=json.dumps(result, ensure_ascii=False),
        total_score=result.get("total_score"),
        status="success",
    )
    db.add(generation)
    db.commit()
    db.refresh(generation)
    logger.info("生成记录落库 id=%d user=%d total_score=%s",
                generation.id, user_id, generation.total_score)
    return generation
