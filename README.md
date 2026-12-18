# 招呼语助手(resume-greeter)

投递简历前,用 AI 生成**让 HR 一眼注意到**的定制招呼语。

上传职位描述(粘贴文字或截图识别)+ 选用自己的某份简历,系统基于智谱 GLM 多模态大模型(`glm-5.3-flash`)输出:

- **简历-职位匹配度分析**:总分 + 五个维度(技能/项目经验/教育背景/软性素质/求职动机)逐项打分评述
- **差距与风险提示**:HR 可能一票否决的点,投递前心里有数
- **3 版 200 字以内招呼语**:亮点直击型 / 成果导向型 / 真诚稳重型,一键复制即用
- **历史记录**:生成结果自动保存,简历删除后记录仍可完整回看

## 技术栈

- 后端:FastAPI + SQLAlchemy + SQLite,PDF 解析用 pdfplumber,Word 用 python-docx
- 前端:React 18 + Vite + TypeScript + Ant Design 5
- AI:智谱 BigModel 开放平台 `glm-5.3-flash`(原生多模态,支持职位截图识别)

## 目录结构

```
resume-greeter/
├── backend/          # FastAPI 服务(含 SQLite 与上传文件,均在 backend/app/data/)
├── frontend/         # React 前端(构建产物 dist/ 由后端托管)
├── Dockerfile        # 一键容器化部署
└── README.md
```

## 准备:获取智谱 API Key

1. 注册/登录 [智谱开放平台](https://open.bigmodel.cn)
2. 用户中心 → API Keys → 创建并复制
3. 填入 `backend/.env` 的 `GLM_API_KEY`(首次请先复制 `.env.example` 为 `.env`)

## 本地开发启动(Windows)

两个终端:

```powershell
# 终端 1:后端(端口 8000)
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\uvicorn app.main:app --reload --port 8000

# 终端 2:前端(端口 5173,vite 已配置 /api 代理到 8000)
cd frontend
npm install
npm run dev
```

浏览器访问 **http://localhost:5173**;API 文档在 http://127.0.0.1:8000/docs

## 生产形态(与部署)

生产形态由 **FastAPI 直接托管前端构建产物**,单服务运行:

```bash
cd frontend && npm ci && npm run build
cd ../backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
```

访问 http://服务器IP:8000 即为完整应用。开发态(无 dist)与生产态是同一份代码,唯一区别是是否执行过 `npm run build`。

### 方式一:systemd(Linux 裸机)

```ini
# /etc/systemd/system/resume-greeter.service
[Unit]
Description=Resume Greeter
After=network.target

[Service]
WorkingDirectory=/opt/resume-greeter/backend
EnvironmentFile=/opt/resume-greeter/backend/.env
ExecStart=/opt/resume-greeter/backend/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
Restart=always

[Install]
WantedBy=multi-user.target
```

建议前面再挂一层 nginx 做 80/443 与 gzip(可参考任意 FastAPI nginx 反代配置,`proxy_pass http://127.0.0.1:8000`)。

### 方式二:Docker

```bash
docker build -t resume-greeter .
docker run -d -p 8000:8000 \
  -e GLM_API_KEY=你的Key \
  -e JWT_SECRET=换成随机串 \
  -v resume-greeter-data:/app/backend/app/data \
  resume-greeter
```

### 迁移与备份

所有运行时数据(SQLite + 上传的简历原文件)都在 `backend/app/data/` 一个目录里:
- **迁移服务器**:拷贝该目录 + 拉取代码即可
- **备份**:备份该目录即可

### 已知注意事项

- 扫描件/图片型 PDF 无文本层,上传时会提示改用 Word 版;职位截图识别建议截图清晰、分辨率适中
- `glm-5.3-flash` 生成约需 10~60 秒(thinking 模式),前端已做加载提示
- v1 未做:限流、HTTPS(建议 nginx 层)、邮箱验证、第三方登录;简历定制化改写与面试准备建议为后续版本规划

## API 一览(均以 /api 为前缀,JWT Bearer 认证)

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | /api/auth/register | 注册 |
| POST | /api/auth/login | 登录,返回 token |
| GET | /api/auth/me | 当前用户 |
| GET/POST | /api/resumes | 简历列表 / 上传解析 |
| GET/PUT/DELETE | /api/resumes/{id} | 详情 / 编辑 / 删除 |
| POST | /api/jobs/extract | 职位截图识别(GLM 多模态) |
| POST | /api/generations | 发起匹配分析 + 招呼语生成 |
| GET | /api/generations | 历史记录(分页) |
| GET/DELETE | /api/generations/{id} | 记录详情 / 删除 |
