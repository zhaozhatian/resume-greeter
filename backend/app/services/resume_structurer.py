"""简历结构化解析与纯文本同步服务。

职责:
1. 调用 LLM(glm-5.3-flash)将上传解析出的纯文本整理为标准区块化 JSON;
2. 对结构化数据做严格容错清洗(兼容 LLM 输出和用户手工编辑保存);
3. 将结构化数据反向渲染为整洁的纯文本(用户修改区块后同步回写 content_text,
   让下游「招呼语生成」无缝使用最新内容)。
"""
from typing import Any

from .llm_client import MAX_RESUME_CHARS, chat_json
from .prompts import (
    RESUME_STRUCTURE_SYSTEM_PROMPT,
    build_resume_structure_prompt,
)

# 结构化解析时适当放宽截断长度,避免长简历丢掉靠后的教育/荣誉信息
MAX_STRUCTURE_INPUT_CHARS = max(MAX_RESUME_CHARS, 15000)


def _clean_str(val: Any, max_len: int = 500) -> str:
    if val is None:
        return ""
    return str(val).strip()[:max_len]


def _clean_str_list(val: Any, *, max_items: int = 30, max_len: int = 500) -> list[str]:
    if not isinstance(val, list):
        return []
    out: list[str] = []
    for item in val:
        s = _clean_str(item, max_len=max_len)
        if s:
            out.append(s)
        if len(out) >= max_items:
            break
    return out


def normalize_structured_resume(data: dict[str, Any] | None) -> dict[str, Any]:
    """容错规范化结构化简历字典,确保前后端契约一致、无 None/脏类型。"""
    src = data if isinstance(data, dict) else {}

    basic_in = src.get("basic") if isinstance(src.get("basic"), dict) else {}
    basic = {
        "name": _clean_str(basic_in.get("name"), 80),
        "title": _clean_str(basic_in.get("title"), 120),
        "phone": _clean_str(basic_in.get("phone"), 60),
        "email": _clean_str(basic_in.get("email"), 120),
        "location": _clean_str(basic_in.get("location"), 80),
        "experience_years": _clean_str(basic_in.get("experience_years"), 60),
        "education_level": _clean_str(basic_in.get("education_level"), 60),
        "links": _clean_str_list(basic_in.get("links"), max_items=6, max_len=240),
    }

    summary = _clean_str_list(src.get("summary"), max_items=12, max_len=500)

    skills: list[dict[str, Any]] = []
    if isinstance(src.get("skills"), list):
        for g in src["skills"][:12]:
            if not isinstance(g, dict):
                continue
            items = _clean_str_list(g.get("items"), max_items=40, max_len=120)
            category = _clean_str(g.get("category"), 60)
            if not category and not items:
                continue
            skills.append({
                "category": category or "核心技能",
                "items": items,
            })

    work_experience: list[dict[str, Any]] = []
    if isinstance(src.get("work_experience"), list):
        for w in src["work_experience"][:15]:
            if not isinstance(w, dict):
                continue
            item = {
                "company": _clean_str(w.get("company"), 120),
                "role": _clean_str(w.get("role"), 120),
                "period": _clean_str(w.get("period"), 80),
                "location": _clean_str(w.get("location"), 80),
                "highlights": _clean_str_list(w.get("highlights"), max_items=20, max_len=600),
            }
            if any([item["company"], item["role"], item["highlights"]]):
                work_experience.append(item)

    projects: list[dict[str, Any]] = []
    if isinstance(src.get("projects"), list):
        for p in src["projects"][:15]:
            if not isinstance(p, dict):
                continue
            item = {
                "name": _clean_str(p.get("name"), 140),
                "role": _clean_str(p.get("role"), 100),
                "period": _clean_str(p.get("period"), 80),
                "tech_stack": _clean_str_list(p.get("tech_stack"), max_items=20, max_len=60),
                "summary": _clean_str(p.get("summary"), 500),
                "highlights": _clean_str_list(p.get("highlights"), max_items=20, max_len=600),
            }
            if any([item["name"], item["summary"], item["highlights"]]):
                projects.append(item)

    education: list[dict[str, Any]] = []
    if isinstance(src.get("education"), list):
        for e in src["education"][:8]:
            if not isinstance(e, dict):
                continue
            item = {
                "school": _clean_str(e.get("school"), 120),
                "major": _clean_str(e.get("major"), 120),
                "degree": _clean_str(e.get("degree"), 60),
                "period": _clean_str(e.get("period"), 80),
                "highlights": _clean_str_list(e.get("highlights"), max_items=10, max_len=300),
            }
            if any([item["school"], item["major"], item["degree"]]):
                education.append(item)

    extras: list[dict[str, Any]] = []
    if isinstance(src.get("extras"), list):
        for ex in src["extras"][:10]:
            if not isinstance(ex, dict):
                continue
            title = _clean_str(ex.get("title"), 80)
            items = _clean_str_list(ex.get("items"), max_items=20, max_len=400)
            if title or items:
                extras.append({
                    "title": title or "其他补充",
                    "items": items,
                })

    return {
        "basic": basic,
        "summary": summary,
        "skills": skills,
        "work_experience": work_experience,
        "projects": projects,
        "education": education,
        "extras": extras,
    }


def structured_to_text(structured: dict[str, Any]) -> str:
    """将结构化简历渲染为干净可读的纯文本,供下游招呼语匹配分析与字数统计使用。"""
    s = normalize_structured_resume(structured)
    blocks: list[str] = []

    basic = s["basic"]
    header_parts = [p for p in [basic["name"], basic["title"]] if p]
    meta_parts = [
        p
        for p in [
            basic["experience_years"],
            basic["education_level"],
            basic["location"],
            basic["phone"],
            basic["email"],
            *basic["links"],
        ]
        if p
    ]
    if header_parts or meta_parts:
        lines: list[str] = []
        if header_parts:
            lines.append(" | ".join(header_parts))
        if meta_parts:
            lines.append(" · ".join(meta_parts))
        blocks.append("\n".join(lines))

    if s["summary"]:
        lines = ["【个人优势】"] + [f"- {line}" for line in s["summary"]]
        blocks.append("\n".join(lines))

    if s["skills"]:
        lines = ["【专业技能】"]
        for g in s["skills"]:
            joined = "、".join(g["items"])
            lines.append(f"- {g['category']}: {joined}" if joined else f"- {g['category']}")
        blocks.append("\n".join(lines))

    if s["work_experience"]:
        lines = ["【工作经历】"]
        for w in s["work_experience"]:
            head = " | ".join(p for p in [w["company"], w["role"], w["period"], w["location"]] if p)
            if head:
                lines.append(head)
            for h in w["highlights"]:
                lines.append(f"- {h}")
        blocks.append("\n".join(lines))

    if s["projects"]:
        lines = ["【项目经历】"]
        for p in s["projects"]:
            head = " | ".join(x for x in [p["name"], p["role"], p["period"]] if x)
            if head:
                lines.append(head)
            if p["tech_stack"]:
                lines.append(f"技术栈: {', '.join(p['tech_stack'])}")
            if p["summary"]:
                lines.append(p["summary"])
            for h in p["highlights"]:
                lines.append(f"- {h}")
        blocks.append("\n".join(lines))

    if s["education"]:
        lines = ["【教育背景】"]
        for e in s["education"]:
            head = " | ".join(x for x in [e["school"], e["major"], e["degree"], e["period"]] if x)
            if head:
                lines.append(head)
            for h in e["highlights"]:
                lines.append(f"- {h}")
        blocks.append("\n".join(lines))

    for ex in s["extras"]:
        lines = [f"【{ex['title']}】"] + [f"- {item}" for item in ex["items"]]
        blocks.append("\n".join(lines))

    return "\n\n".join(blocks).strip()


def structure_resume_text(resume_text: str) -> dict[str, Any]:
    """调用大模型将简历纯文本解析为标准区块化字典。"""
    trimmed = resume_text[:MAX_STRUCTURE_INPUT_CHARS]
    messages = [
        {"role": "system", "content": RESUME_STRUCTURE_SYSTEM_PROMPT},
        {"role": "user", "content": build_resume_structure_prompt(trimmed)},
    ]
    raw = chat_json(messages, max_tokens=8192)
    return normalize_structured_resume(raw)
