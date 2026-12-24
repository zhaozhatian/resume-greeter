"""简历接口:上传解析 / AI 结构化排版 / 列表 / 详情 / 编辑 / 删除。"""
import json
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Resume, User
from ..schemas import ResumeDetail, ResumeOut, ResumeUpdateIn, StructuredResume
from ..services.file_parser import ResumeParseError, parse_resume
from ..services.resume_structurer import (
    normalize_structured_resume,
    structure_resume_text,
    structured_to_text,
)

router = APIRouter(prefix="/api/resumes", tags=["简历"])

VALID_TEMPLATES = {"classic", "minimal", "tech"}


def _parse_structured_json(raw: str | None) -> StructuredResume | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            return None
        return StructuredResume.model_validate(normalize_structured_resume(data))
    except (json.JSONDecodeError, ValueError):
        return None


def _to_resume_out(resume: Resume) -> ResumeOut:
    style = resume.template_style if resume.template_style in VALID_TEMPLATES else "classic"
    return ResumeOut(
        id=resume.id,
        name=resume.name,
        original_filename=resume.original_filename,
        file_type=resume.file_type,
        char_count=resume.char_count,
        has_structured=bool(resume.structured_json),
        template_style=style,
        created_at=resume.created_at,
        updated_at=resume.updated_at,
    )


def _to_resume_detail(resume: Resume) -> ResumeDetail:
    out = _to_resume_out(resume)
    return ResumeDetail(
        **out.model_dump(),
        content_text=resume.content_text,
        structured=_parse_structured_json(resume.structured_json),
    )


def _get_owned_resume(db: Session, resume_id: int, user: User) -> Resume:
    """取属于当前用户的简历;非本人资源一律 404,不泄露存在性。"""
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == user.id)
        .first()
    )
    if resume is None:
        raise HTTPException(status_code=404, detail="简历不存在")
    return resume


@router.get("", response_model=list[ResumeOut])
def list_resumes(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = (
        db.query(Resume)
        .filter(Resume.user_id == user.id)
        .order_by(Resume.created_at.desc())
        .all()
    )
    return [_to_resume_out(r) for r in rows]


@router.post("", response_model=ResumeDetail, status_code=status.HTTP_201_CREATED)
def upload_resume(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    file: UploadFile = File(...),
    name: str | None = Form(None),
):
    """上传 PDF/DOCX 简历,解析出文本入库;原始文件以 UUID 名存盘。"""
    if not file.filename:
        raise HTTPException(status_code=400, detail="请选择要上传的简历文件")
    data = file.file.read()
    try:
        text, file_type = parse_resume(data, file.filename)
    except ResumeParseError as e:
        raise HTTPException(status_code=400, detail=str(e))

    display_name = (name or Path(file.filename).stem or "我的简历").strip()[:100]
    stored_filename = f"{uuid.uuid4().hex}{Path(file.filename).suffix.lower()}"

    upload_dir = settings.upload_dir_path
    upload_dir.mkdir(parents=True, exist_ok=True)
    (upload_dir / stored_filename).write_bytes(data)

    resume = Resume(
        user_id=user.id,
        name=display_name,
        original_filename=file.filename[:255],
        stored_filename=stored_filename,
        file_type=file_type,
        content_text=text,
        char_count=len(text),
        template_style="classic",
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return _to_resume_detail(resume)


@router.post("/{resume_id}/structure", response_model=ResumeDetail)
def structure_resume(
    resume_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """调用大模型将简历纯文本解析为标准区块化结构,存入 structured_json。

    不覆盖原始 content_text,防止偶发漏字破坏原文;用户在模板视图中手工修改保存时再同步。
    """
    resume = _get_owned_resume(db, resume_id, user)
    if not (resume.content_text or "").strip():
        raise HTTPException(status_code=400, detail="简历正文为空,无法进行结构化排版")

    structured = structure_resume_text(resume.content_text)
    resume.structured_json = json.dumps(structured, ensure_ascii=False)
    db.commit()
    db.refresh(resume)
    return _to_resume_detail(resume)


@router.get("/{resume_id}", response_model=ResumeDetail)
def get_resume(
    resume_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return _to_resume_detail(_get_owned_resume(db, resume_id, user))


@router.put("/{resume_id}", response_model=ResumeDetail)
def update_resume(
    resume_id: int,
    data: ResumeUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    resume = _get_owned_resume(db, resume_id, user)
    if data.name is not None:
        resume.name = data.name.strip()[:100] or resume.name
    if data.template_style is not None:
        resume.template_style = data.template_style
    if data.structured is not None:
        normalized = normalize_structured_resume(data.structured.model_dump())
        resume.structured_json = json.dumps(normalized, ensure_ascii=False)
        # 用户编辑结构化区块保存时,自动同步渲染规范纯文本回 content_text,供下游招呼语生成使用
        if data.content_text is None:
            rendered = structured_to_text(normalized)
            if rendered:
                resume.content_text = rendered
                resume.char_count = len(rendered)
    if data.content_text is not None:
        resume.content_text = data.content_text
        resume.char_count = len(data.content_text)
    db.commit()
    db.refresh(resume)
    return _to_resume_detail(resume)


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(
    resume_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    resume = _get_owned_resume(db, resume_id, user)
    # 同步删除磁盘文件(历史记录里有文本快照,不受影响)
    try:
        (settings.upload_dir_path / resume.stored_filename).unlink(missing_ok=True)
    except OSError:
        pass  # 磁盘文件删除失败不阻塞记录删除
    db.delete(resume)
    db.commit()
