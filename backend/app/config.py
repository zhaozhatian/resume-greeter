"""应用配置。

所有配置项均从环境变量(或 backend/.env 文件)读取,开发(Windows)与
生产(Linux 服务器)的唯一区别就是这些环境变量,代码零改动。

默认路径均基于 backend/ 目录的绝对路径计算(跨平台用 pathlib + posix 风格),
保证无论从哪个工作目录启动 uvicorn,行为一致。
"""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ 目录(config.py 位于 backend/app/ 下)
BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- 智谱 GLM ---
    GLM_API_KEY: str = ""
    GLM_BASE_URL: str = "https://open.bigmodel.cn/api/paas/v4"
    GLM_MODEL: str = "glm-5.3-flash"
    # glm-5.3-flash 带 thinking,一般 10~60 秒返回
    LLM_READ_TIMEOUT: int = 120

    # --- 认证 ---
    JWT_SECRET: str = "dev-secret-change-me"
    JWT_EXPIRE_MINUTES: int = 10080  # 7 天

    # --- 存储 ---
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'app' / 'data' / 'app.db').as_posix()}"
    UPLOAD_DIR: str = str(BASE_DIR / "app" / "data" / "uploads")

    # --- CORS(开发态走 vite 代理是同源,此项为兜底) ---
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- 前端构建产物目录(生产形态:FastAPI 托管 frontend/dist) ---
    FRONTEND_DIST_DIR: str = str(BASE_DIR.parent / "frontend" / "dist")

    @property
    def upload_dir_path(self) -> Path:
        return Path(self.UPLOAD_DIR)

    @property
    def database_file_path(self) -> Path:
        """从 sqlite:/// URL 解析出数据库文件路径。"""
        prefix = "sqlite:///"
        url = self.DATABASE_URL
        if not url.startswith(prefix):
            return Path(url)
        path = Path(url[len(prefix):])
        # Windows 下 URL 形如 sqlite:///D:/x/y.db,多一个前导斜杠
        if path.is_absolute() is False and str(path).startswith("/"):
            path = Path(str(path)[1:])
        return path

    @property
    def frontend_dist_path(self) -> Path:
        return Path(self.FRONTEND_DIST_DIR)

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
