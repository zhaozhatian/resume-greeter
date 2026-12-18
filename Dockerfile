# 多阶段构建:node 编译前端 → python 运行后端(同时托管前端产物)
# 用法:
#   docker build -t resume-greeter .
#   docker run -d -p 8000:8000 -e GLM_API_KEY=你的Key \
#     -v resume-greeter-data:/app/backend/app/data resume-greeter
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit || npm install --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist

ENV DATABASE_URL=sqlite:////app/backend/app/data/app.db
ENV UPLOAD_DIR=/app/backend/app/data/uploads
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
