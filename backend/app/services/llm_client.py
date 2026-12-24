"""智谱 GLM 大模型调用封装(OpenAI 兼容模式)。

已查证的 glm-5.3-flash 事实(2026-12):
- endpoint: POST https://open.bigmodel.cn/api/paas/v4/chat/completions
  认证 Authorization: Bearer <API_KEY>,与 OpenAI SDK 兼容
- 原生多模态:图片用 content 数组中 {"type":"image_url","image_url":{"url":...}}
  传入,url 支持 http(s) 或 base64 data URL;单图 ≤5MB、≤6000×6000、jpg/png/jpeg
- response_format 仅支持 {"type":"text"} / {"type":"json_object"},不支持 json_schema
  → JSON 输出靠 prompt 约定 + 本模块的容错解析
- thinking 只能开启不能关闭(无需传参),temperature 官方推荐 1
"""
import base64
import json
import logging
import time

# 新版 openai SDK 内部迁移到了 httpx2;Timeout 类型必须与 SDK 所用 httpx 同源,
# 否则 create() 会抛 TypeError: Invalid timeout。旧环境无 httpx2 则回退 httpx。
try:
    import httpx2 as httpx  # type: ignore[import-not-found]
except ImportError:
    import httpx  # type: ignore[no-redef]

from openai import (
    APIConnectionError,
    APITimeoutError,
    APIStatusError,
    OpenAI,
    RateLimitError,
)

from ..config import settings
from .prompts import (
    ANALYZE_SYSTEM_PROMPT,
    JOB_IMAGE_EXTRACT_PROMPT,
    build_analyze_user_prompt,
)

logger = logging.getLogger(__name__)

# 简历文本超过此长度截断:1M 上下文完全够用,截断是为了控制 token 成本
MAX_RESUME_CHARS = 8000

_client: OpenAI | None = None


# ---------- 异常族:router 层映射为对应的 HTTP 状态码 ----------

class LLMError(Exception):
    """基类,message 为可直接展示给用户的中文提示。"""


class LLMAPIKeyError(LLMError):
    pass


class LLMTimeoutError(LLMError):
    pass


class LLMRateLimitError(LLMError):
    pass


class LLMAPIError(LLMError):
    pass


class LLMParseError(LLMError):
    pass


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        if not settings.GLM_API_KEY:
            raise LLMAPIKeyError(
                "AI 服务未配置:请在 backend/.env 中填写 GLM_API_KEY(智谱开放平台 API Key)"
            )
        _client = OpenAI(
            base_url=settings.GLM_BASE_URL,
            api_key=settings.GLM_API_KEY,
            timeout=httpx.Timeout(
                connect=10,
                read=settings.LLM_READ_TIMEOUT,
                write=30,
                pool=10,
            ),
            max_retries=1,  # SDK 对 429/5xx 自动重试一次
        )
    return _client


def _chat(messages: list[dict], *, json_mode: bool, max_tokens: int) -> str:
    """单次对话补全,返回文本 content;SDK/HTTP 异常统一转成 LLMError 族。"""
    client = _get_client()
    kwargs: dict = {
        "model": settings.GLM_MODEL,
        "messages": messages,
        "temperature": 1,  # 官方推荐值
        "max_tokens": max_tokens,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    start = time.monotonic()
    logger.info("LLM 调用开始 model=%s json_mode=%s prompt_chars=%d",
                settings.GLM_MODEL, json_mode,
                sum(len(str(m.get("content", ""))) for m in messages))
    try:
        resp = client.chat.completions.create(**kwargs)
    except APITimeoutError:
        raise LLMTimeoutError("AI 服务响应超时,请稍后重试")
    except APIConnectionError:
        raise LLMError("无法连接 AI 服务,请检查网络后重试")
    except RateLimitError:
        raise LLMRateLimitError("AI 服务请求过于频繁,请稍等片刻再试")
    except APIStatusError as e:
        logger.warning("LLM API 错误 status=%s body=%s", e.status_code, e.message)
        if e.status_code == 401:
            raise LLMAPIKeyError("AI 服务鉴权失败:请检查 GLM_API_KEY 是否正确")
        raise LLMAPIError("AI 服务返回错误,请稍后重试")

    duration = time.monotonic() - start
    content = resp.choices[0].message.content if resp.choices else ""
    logger.info("LLM 调用完成 耗时=%.1fs 输出字符数=%d", duration, len(content or ""))
    if not content or not content.strip():
        raise LLMAPIError("AI 返回了空内容,请重试")
    return content.strip()


# ---------- 图片识别职位描述 ----------

def extract_job_from_image(image_bytes: bytes, mime: str = "image/jpeg") -> str:
    """职位截图 → 纯文本 JD。图片校验(大小/尺寸/格式)由 router 层完成。"""
    data_url = f"data:{mime};base64,{base64.b64encode(image_bytes).decode('ascii')}"
    messages = [
        {
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": data_url}},
                {"type": "text", "text": JOB_IMAGE_EXTRACT_PROMPT},
            ],
        }
    ]
    return _chat(messages, json_mode=False, max_tokens=4096)


# ---------- JSON 容错解析 ----------

def extract_json(text: str) -> dict:
    """尽力从模型输出中解析 JSON 对象。

    依次尝试:直接解析 → 剥 markdown 围栏 → 取首个 { 到末个 } 子串。
    """
    candidates = [text]
    stripped = text.strip()
    if stripped.startswith("```"):
        # 剥 ```json ... ``` 围栏
        stripped = stripped.strip("`")
        if stripped.startswith("json"):
            stripped = stripped[4:]
        candidates.append(stripped.strip())
    first, last = text.find("{"), text.rfind("}")
    if first != -1 and last > first:
        candidates.append(text[first:last + 1])
    for c in candidates:
        try:
            data = json.loads(c)
            if isinstance(data, dict):
                return data
        except (json.JSONDecodeError, ValueError):
            continue
    raise LLMParseError("JSON_PARSE_FAILED")  # 内部哨兵,由 analyze_and_generate 触发重试


def _clamp_score(value, default: int = 60) -> int:
    try:
        return max(0, min(100, int(value)))
    except (TypeError, ValueError):
        return default


def _normalize_result(data: dict) -> dict:
    """结构校验与兜底:字段缺失/类型错误时给安全默认值,而不是让请求 500。"""
    dims_in = data.get("dimensions")
    dimensions = []
    if isinstance(dims_in, list):
        for d in dims_in[:5]:
            if not isinstance(d, dict):
                continue
            name = str(d.get("name", "")).strip()
            if not name:
                continue
            dimensions.append({
                "name": name[:20],
                "score": _clamp_score(d.get("score")),
                "comment": str(d.get("comment", "")).strip()[:200],
            })

    greetings_in = data.get("greetings")
    greetings = []
    if isinstance(greetings_in, list):
        for g in greetings_in[:3]:
            if not isinstance(g, dict):
                continue
            text = str(g.get("text", "")).strip()
            if not text:
                continue
            greetings.append({
                "style": str(g.get("style", "定制招呼语")).strip()[:20],
                # 兜底截断到 200 字(prompt 已硬性要求,这里防模型偶尔超)
                "text": text[:200],
            })

    return {
        "total_score": _clamp_score(data.get("total_score")),
        "summary": str(data.get("summary", "")).strip()[:100],
        "dimensions": dimensions,
        "gaps": [str(x).strip()[:200] for x in data.get("gaps", []) if str(x).strip()][:4],
        "risks": [str(x).strip()[:200] for x in data.get("risks", []) if str(x).strip()][:3],
        "greetings": greetings,
    }


# ---------- 通用 JSON 模式调用(带一次容错重试) ----------

def chat_json(messages: list[dict], *, max_tokens: int = 8192) -> dict:
    """调用 LLM JSON 模式并解析为 dict;首次解析失败自动带纠错提示重试一次。"""
    content = _chat(messages, json_mode=True, max_tokens=max_tokens)
    try:
        return extract_json(content)
    except LLMParseError:
        logger.warning("JSON 首次解析失败,触发重试")
        retry_messages = messages + [
            {"role": "assistant", "content": content[:4000]},
            {
                "role": "user",
                "content": (
                    "你上次的输出不是合法 JSON 对象。请重新输出,"
                    "严格只输出一个合法 JSON 对象,以 { 开头、以 } 结束,不要任何其他文字。"
                ),
            },
        ]
        content2 = _chat(retry_messages, json_mode=True, max_tokens=max_tokens)
        return extract_json(content2)  # 再失败则抛 LLMParseError


# ---------- 匹配分析 + 招呼语生成 ----------

def analyze_and_generate(resume_text: str, job_text: str) -> dict:
    """输入简历文本与 JD 文本,返回校验后的结构化结果(见项目计划中的 JSON 契约)。"""
    resume_text = resume_text[:MAX_RESUME_CHARS]
    messages = [
        {"role": "system", "content": ANALYZE_SYSTEM_PROMPT},
        {"role": "user", "content": build_analyze_user_prompt(resume_text, job_text)},
    ]
    data = chat_json(messages, max_tokens=8192)
    return _normalize_result(data)
