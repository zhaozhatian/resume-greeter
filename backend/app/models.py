"""ORM 模型:users / resumes / generations。

设计要点:
- generations.resume_id 使用 ondelete=SET NULL:简历被删除后,历史生成记录
  仍可通过 resume_text_snapshot 完整回看(记录自包含)
- updated_at 用 onupdate=func.now():任何字段更新时自动刷新
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    resumes = relationship("Resume", back_populates="user", cascade="all, delete-orphan")
    generations = relationship("Generation", back_populates="user", cascade="all, delete-orphan")


class Resume(Base):
    __tablename__ = "resumes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # 展示名,默认取上传文件名去扩展名
    name: Mapped[str] = mapped_column(String(100))
    # 原始文件名仅作展示;磁盘上统一用 UUID 命名,避免路径注入/编码问题
    original_filename: Mapped[str] = mapped_column(String(255))
    stored_filename: Mapped[str] = mapped_column(String(64), unique=True)
    file_type: Mapped[str] = mapped_column(String(10))  # "pdf" / "docx"
    # 解析出的可编辑文本
    content_text: Mapped[str] = mapped_column(Text)
    # AI 结构化后的区块 JSON(供模板化呈现与按区块编辑)
    structured_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    # 简历模板风格:classic / minimal / tech
    template_style: Mapped[str] = mapped_column(String(30), default="classic")
    char_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    user = relationship("User", back_populates="resumes")


class Generation(Base):
    __tablename__ = "generations"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    resume_id: Mapped[int | None] = mapped_column(
        ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True
    )
    # 快照:历史记录自包含,简历删除/编辑后不影响回看
    resume_name_snapshot: Mapped[str] = mapped_column(String(100))
    resume_text_snapshot: Mapped[str] = mapped_column(Text)

    job_title: Mapped[str | None] = mapped_column(String(100), nullable=True)
    job_text: Mapped[str] = mapped_column(Text)  # 最终用于生成的 JD 文本(图片识别后可被用户修正)
    job_source: Mapped[str] = mapped_column(String(10), default="text")  # "text" / "image"

    model: Mapped[str] = mapped_column(String(50))
    result_json: Mapped[str | None] = mapped_column(Text, nullable=True)  # LLM 完整 JSON 结果
    total_score: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 冗余,便于列表排序/着色
    status: Mapped[str] = mapped_column(String(10), default="success")  # 预留 "failed",为异步化留口
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), index=True)

    user = relationship("User", back_populates="generations")
