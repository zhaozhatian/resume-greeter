"""应用入口。

- lifespan:启动时自动建表(SQLite 无需迁移工具)+ 确保上传目录存在
- 全局异常处理器:llm_client.LLMError 族 → 中文 HTTP 错误
- 生产形态:frontend/dist 存在时由本服务托管(静态资源 + SPA fallback),
  开发态(无 dist)自动跳过 —— Windows 开发与 Linux 服务器部署是同一份代码
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, engine, ensure_schema_migrations
from .services.llm_client import (
    LLMAPIError,
    LLMAPIKeyError,
    LLMParseError,
    LLMRateLimitError,
    LLMError,
    LLMTimeoutError,
)
from .routers import auth, generations, resumes

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 数据库目录与上传目录随启动创建(首次运行即完成初始化)
    settings.upload_dir_path.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations()
    logger.info("数据库就绪 %s", settings.DATABASE_URL)
    yield


# LLMError 子类 → HTTP 状态码映射(504 超时 / 429 限流 / 502 其余)
_LLM_ERROR_STATUS = [
    (LLMTimeoutError, 504),
    (LLMRateLimitError, 429),
    (LLMAPIKeyError, 502),
    (LLMParseError, 502),
    (LLMAPIError, 502),
]


def _register_exception_handlers(app: FastAPI) -> None:
    def make_handler(status_code: int):
        async def handler(_request: Request, exc: Exception) -> JSONResponse:
            return JSONResponse(status_code=status_code, content={"detail": str(exc)})
        return handler

    for exc_class, status_code in _LLM_ERROR_STATUS:
        app.add_exception_handler(exc_class, make_handler(status_code))
    # 兜底:LLMError 基类
    app.add_exception_handler(LLMError, make_handler(502))


app = FastAPI(title="招呼语助手 API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_register_exception_handlers(app)

app.include_router(auth.router)
app.include_router(resumes.router)
app.include_router(generations.router)


@app.get("/api/health", tags=["系统"])
def health():
    return {"status": "ok"}


# ---------- 生产形态:托管前端构建产物 ----------

dist_path = settings.frontend_dist_path
if (dist_path / "index.html").is_file():
    # 静态资源(assets 目录)直接挂载
    app.mount("/assets", StaticFiles(directory=dist_path / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        """SPA fallback:非 /api 路径且有对应静态文件则返回文件,否则回 index.html。

        保证 react-router history 模式下刷新 /history 等深链不 404。
        注意:此路由在所有 API 路由之后注册,不会拦截 /api、/docs、/openapi.json。
        """
        candidate = (dist_path / full_path).resolve()
        # 防目录穿越:解析后必须仍在 dist 目录内
        if (
            full_path
            and str(candidate).startswith(str(dist_path.resolve()))
            and candidate.is_file()
        ):
            return FileResponse(candidate)
        return FileResponse(dist_path / "index.html")

    logger.info("生产形态:已托管前端构建产物 %s", dist_path)
else:
    @app.get("/", include_in_schema=False)
    def root_hint():
        return {
            "message": "API 服务运行中。开发态请访问 vite 前端 http://localhost:5173,"
                        "或先执行 frontend 目录下 npm run build 启用生产形态",
            "docs": "/docs",
        }
