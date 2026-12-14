# B6：最小容器。构建上下文是 examples/tutorials/course（需要同时带 mini_agent）。
#   docker build -f bridge/Dockerfile -t careerlens-bridge examples/tutorials/course
#   docker run --rm -p 127.0.0.1:8100:8100 -v bridge-data:/data careerlens-bridge
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    BRIDGE_DB=/data/bridge.db

WORKDIR /app
COPY bridge/requirements.txt /app/bridge/requirements.txt
RUN pip install --no-cache-dir -r /app/bridge/requirements.txt

COPY mini_agent /app/mini_agent
COPY bridge /app/bridge

VOLUME ["/data"]
EXPOSE 8100
WORKDIR /app/bridge
# 容器内需要监听 0.0.0.0 才能被端口映射访问；只允许发布到 127.0.0.1。
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8100"]
