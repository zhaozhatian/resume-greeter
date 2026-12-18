"""简历接口:上传解析 / 列表 / 详情 / 编辑 / 删除。"""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Resume, User
from ..schemas import ResumeDetail, ResumeOut, ResumeUpdateIn
from ..services.file_parser import ResumeParseError, parse_resume

router = APIRouter(prefix="/api/resumes", tags=["简历"])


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
    return (
        db.query(Resume)
        .filter(Resume.user_id == user.id)
        .order_by(Resume.created_at.desc())
        .all()
    )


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
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


@router.get("/{resume_id}", response_model=ResumeDetail)
def get_resume(
    resume_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return _get_owned_resume(db, resume_id, user)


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
    if data.content_text is not None:
        resume.content_text = data.content_text
        resume.char_count = len(data.content_text)
    db.commit()
    db.refresh(resume)
    return resume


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
