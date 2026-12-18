"""简历文件解析:PDF(pdfplumber)/ DOCX(python-docx)→ 纯文本。

全部基于内存 io.BytesIO 处理,不落临时文件,规避 Windows 路径/编码问题;
原始文件由 router 层另行以 UUID 名存盘。
"""
import io
import re
from pathlib import Path

import pdfplumber

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB
MIN_TEXT_LENGTH = 50  # 少于 50 字视为未解析出有效文本(扫描件等)

RESUME_EXTENSIONS = {".pdf", ".docx"}


class ResumeParseError(Exception):
    """解析失败,message 为可直接展示给用户的中文提示。"""


def sniff_and_validate(file_bytes: bytes, filename: str) -> str:
    """扩展名白名单 + 魔数嗅探双重校验,返回文件类型 "pdf" / "docx"。"""
    ext = Path(filename).suffix.lower()
    if ext not in RESUME_EXTENSIONS:
        raise ResumeParseError("仅支持 PDF 或 Word(.docx)格式的简历文件")
    if len(file_bytes) > MAX_FILE_SIZE:
        raise ResumeParseError("文件大小超过 10MB 上限")
    if len(file_bytes) < 8:
        raise ResumeParseError("文件内容为空或已损坏")

    head = file_bytes[:8]
    if ext == ".pdf":
        if not head.startswith(b"%PDF-"):
            raise ResumeParseError("文件内容与扩展名不符,可能已损坏,请重新导出 PDF 后上传")
        return "pdf"
    # .docx 本质是 zip 包,魔数 PK\x03\x04
    if ext == ".docx":
        if not head.startswith(b"PK\x03\x04"):
            raise ResumeParseError("文件内容与扩展名不符,可能已损坏或为旧版 .doc 格式,请另存为 .docx 后上传")
        return "docx"
    raise ResumeParseError("仅支持 PDF 或 Word(.docx)格式的简历文件")  # 理论不可达,兜底


def _clean_text(text: str) -> str:
    """去除控制字符、合并 3 个以上连续换行、去除行尾空白。"""
    # 保留 \n \r \t,去除其余 C0 控制字符与 Unicode 私有区杂符
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    # pdfplumber 有时产生大量行尾空格
    text = re.sub(r"[ \t]+\n", "\n", text)
    # 3+ 连续换行合并为两个(段落间一个空行)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _parse_pdf(file_bytes: bytes) -> str:
    try:
        parts: list[str] = []
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            for page in pdf.pages:
                parts.append(page.extract_text() or "")
        text = "\n".join(parts)
    except pdfplumber.exceptions.PDFEncryptionError:
        raise ResumeParseError("该 PDF 已加密,无法解析,请解除密码保护后重新上传")
    except Exception:
        raise ResumeParseError("PDF 文件解析失败,文件可能已损坏,请重新导出后上传")
    if len(text.strip()) < MIN_TEXT_LENGTH:
        raise ResumeParseError(
            "该 PDF 未包含文本内容(可能是扫描件/图片型 PDF),请改用 Word 版简历,或直接粘贴简历文本"
        )
    return text


def _parse_docx(file_bytes: bytes) -> str:
    from docx import Document

    try:
        doc = Document(io.BytesIO(file_bytes))
    except Exception:
        raise ResumeParseError("Word 文档解析失败,文件可能已损坏,请重新另存为 .docx 后上传")
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    # 很多简历模板用表格排版,正文在 cell 里,必须补抽
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                t = cell.text.strip()
                if t:
                    parts.append(t)
    text = "\n".join(parts)
    if len(text.strip()) < MIN_TEXT_LENGTH:
        raise ResumeParseError(
            "未能从该 Word 文档中解析出有效文本,请确认文件内容,或直接粘贴简历文本"
        )
    return text


def parse_resume(file_bytes: bytes, filename: str) -> tuple[str, str]:
    """解析简历文件,返回 (纯文本, 文件类型)。失败抛 ResumeParseError。"""
    file_type = sniff_and_validate(file_bytes, filename)
    if file_type == "pdf":
        text = _parse_pdf(file_bytes)
    else:
        text = _parse_docx(file_bytes)
    return _clean_text(text), file_type
