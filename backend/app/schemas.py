"""Pydantic 请求/响应模型(前后端数据契约)。

校验错误信息全部为中文,直接透传给前端展示。
"""
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

USERNAME_PATTERN = r"^[\w一-龥]+$"  # 中英文、数字、下划线(\w 含 ASCII 字母数字下划线)


# ---------- Auth ----------

class RegisterIn(BaseModel):
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        v = v.strip()
        if not (3 <= len(v) <= 30):
            raise ValueError("用户名长度需在 3~30 个字符之间")
        import re
        if not re.match(USERNAME_PATTERN, v):
            raise ValueError("用户名只能包含中文、英文、数字或下划线")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if not (6 <= len(v) <= 64):
            raise ValueError("密码长度需在 6~64 个字符之间")
        return v


class LoginIn(BaseModel):
    username: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    created_at: datetime


# ---------- Resume ----------

class ResumeOut(BaseModel):
    """列表项:不含正文,保持列表轻量。"""
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    original_filename: str
    file_type: str
    char_count: int
    created_at: datetime
    updated_at: datetime


class ResumeDetail(ResumeOut):
    content_text: str


class ResumeUpdateIn(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    content_text: str | None = None


# ---------- Generation ----------

class GenerationCreateIn(BaseModel):
    resume_id: int
    job_text: str
    job_title: str | None = Field(default=None, max_length=100)
    job_source: Literal["text", "image"] = "text"

    @field_validator("job_text")
    @classmethod
    def validate_job_text(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 10:
            raise ValueError("职位描述太短了,请粘贴完整职位描述后再生成")
        return v


class JobExtractOut(BaseModel):
    job_text: str


class GenerationOut(BaseModel):
    """列表项。"""
    model_config = ConfigDict(from_attributes=True)
    id: int
    resume_name_snapshot: str
    job_title: str | None
    total_score: int | None
    status: str
    created_at: datetime


class GenerationDetail(GenerationOut):
    job_text: str
    job_source: str
    model: str
    result: dict[str, Any] | None = None
    error_message: str | None = None


class GenerationListOut(BaseModel):
    items: list[GenerationOut]
    total: int
    page: int
    page_size: int
