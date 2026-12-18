"""生成与历史接口:职位图片识别 / 发起生成 / 历史列表 / 详情 / 删除。"""
import io
import json

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from PIL import Image
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..services.llm_client import extract_job_from_image
from ..models import Generation, Resume, User
from ..schemas import (
    GenerationCreateIn,
    GenerationDetail,
    GenerationListOut,
    GenerationOut,
    JobExtractOut,
)
from ..services.generator import run_generation

router = APIRouter(prefix="/api", tags=["生成"])

ALLOWED_IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 与 GLM 视觉接口限制一致
MAX_IMAGE_DIMENSION = 6000


@router.post("/jobs/extract", response_model=JobExtractOut)
def extract_job(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    image: UploadFile = File(...),
):
    """职位截图 → 纯文本 JD(GLM 多模态识别)。

    识别结果返回给用户确认/修正后再发起生成,OCR 错误可人工兜底。
    """
    if not image.filename:
        raise HTTPException(status_code=400, detail="请选择要上传的职位截图")
    mime = (image.content_type or "").split(";")[0].strip()
    if mime not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="仅支持 JPG/JPEG 或 PNG 格式的图片")

    data = image.file.read()
    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="图片大小超过 5MB 上限,请压缩后上传")

    try:
        img = Image.open(io.BytesIO(data))
        width, height = img.size
    except Exception:
        raise HTTPException(status_code=400, detail="图片文件无法识别,可能已损坏")
    if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
        raise HTTPException(
            status_code=400,
            detail=f"图片尺寸过大({width}×{height}),请控制在 6000×6000 像素以内",
        )

    # LLMError 族由 main.py 全局异常处理器映射为 HTTP 状态码
    job_text = extract_job_from_image(data, mime=mime)
    return JobExtractOut(job_text=job_text)


@router.post("/generations", response_model=GenerationDetail, status_code=status.HTTP_201_CREATED)
def create_generation(
    data: GenerationCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """发起一次匹配分析 + 招呼语生成(同步等待 LLM,glm-5.3-flash 约 10~60 秒)。"""
    resume = (
        db.query(Resume)
        .filter(Resume.id == data.resume_id, Resume.user_id == user.id)
        .first()
    )
    if resume is None:
        raise HTTPException(status_code=404, detail="简历不存在,请先在「我的简历」中上传")

    generation = run_generation(
        db,
        user_id=user.id,
        resume=resume,
        job_text=data.job_text,
        job_title=data.job_title,
        job_source=data.job_source,
    )
    return _to_detail(generation)


@router.get("/generations", response_model=GenerationListOut)
def list_generations(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
):
    query = db.query(Generation).filter(Generation.user_id == user.id)
    total = query.count()
    items = (
        query.order_by(Generation.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return GenerationListOut(
        items=[GenerationOut.model_validate(g) for g in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/generations/{generation_id}", response_model=GenerationDetail)
def get_generation(
    generation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    generation = (
        db.query(Generation)
        .filter(Generation.id == generation_id, Generation.user_id == user.id)
        .first()
    )
    if generation is None:
        raise HTTPException(status_code=404, detail="记录不存在")
    return _to_detail(generation)


@router.delete("/generations/{generation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_generation(
    generation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    generation = (
        db.query(Generation)
        .filter(Generation.id == generation_id, Generation.user_id == user.id)
        .first()
    )
    if generation is None:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(generation)
    db.commit()


def _to_detail(generation: Generation) -> GenerationDetail:
    """ORM → 详情模型;result_json 解析失败时 result 置 None(不让历史页崩)。"""
    result = None
    if generation.result_json:
        try:
            result = json.loads(generation.result_json)
        except json.JSONDecodeError:
            result = None
    return GenerationDetail(
        id=generation.id,
        resume_name_snapshot=generation.resume_name_snapshot,
        job_title=generation.job_title,
        total_score=generation.total_score,
        status=generation.status,
        created_at=generation.created_at,
        job_text=generation.job_text,
        job_source=generation.job_source,
        model=generation.model,
        result=result,
        error_message=generation.error_message,
    )
