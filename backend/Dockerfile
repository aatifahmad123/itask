# iTask: one image with the API and the built frontend, on the server's required Python base image.
# Build from the PROJECT ROOT (it needs frontend/ and backend/):
#   docker build -f backend/Dockerfile -t itask-backend:latest .
# (docker compose does this for you: docker compose up --build)

# ---- Stage 1: build the React frontend into static files (Node is only needed here) ----
FROM node:22-alpine AS frontend
WORKDIR /build/frontend
# Dependencies first, so this layer is cached until package.json / package-lock.json change.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Type-checks, then writes the app to ../backend/static (vite.config.ts), i.e. /build/backend/static.
RUN npm run build

# ---- Stage 2: the server ----
FROM codescan-v2-base:latest

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    # SQLite database file; /app/data is a volume so the data survives container rebuilds.
    DATABASE_URL=sqlite:////app/data/itask.db

# The base image may switch to a non-root user; installing packages needs root.
USER root
WORKDIR /app

COPY backend/requirements.txt .
RUN python -m pip install -r requirements.txt

COPY backend/ .
# The freshly built frontend, served by the backend at /genai-dev/itask/ (app/frontend.py).
COPY --from=frontend /build/backend/static ./static

# Run as an unprivileged user that owns the database folder.
RUN chmod +x entrypoint.sh \
    && (id -u appuser >/dev/null 2>&1 || useradd --create-home appuser 2>/dev/null || adduser -D appuser) \
    && mkdir -p /app/data \
    && chown -R appuser /app/data
USER appuser

VOLUME ["/app/data"]
EXPOSE 8000
CMD ["./entrypoint.sh"]
