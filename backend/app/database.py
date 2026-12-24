"""SQLAlchemy 引擎与会话管理(SQLite)。

- WAL 模式:提升多用户并发读写性能(WAL 是数据库文件级持久属性,重复设置无害)
- foreign_keys=ON:SQLite 默认不启用外键约束,必须每个连接显式开启,
  否则 ondelete=CASCADE / SET NULL 不会生效
"""
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    """所有 ORM 模型的基类。"""


engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False},  # FastAPI 线程池中多线程访问
)

# SQLite 不会自动创建缺失的父目录 —— 首次运行时先把 data 目录建出来
settings.database_file_path.parent.mkdir(parents=True, exist_ok=True)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def ensure_schema_migrations() -> None:
    """轻量幂等列迁移:SQLite 下 create_all 不会给已有表加新列,启动时自动补齐。"""
    with engine.begin() as conn:
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(resumes)")).fetchall()
        }
        if not cols:
            return
        if "structured_json" not in cols:
            conn.execute(text("ALTER TABLE resumes ADD COLUMN structured_json TEXT"))
        if "template_style" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE resumes ADD COLUMN template_style VARCHAR(30) NOT NULL DEFAULT 'classic'"
                )
            )


def get_db():
    """FastAPI 依赖:请求级数据库会话。"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
