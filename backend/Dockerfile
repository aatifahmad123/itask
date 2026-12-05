# iTask: the API and the built frontend in one image, on the server's required Python base image.
# Build the frontend FIRST (it writes backend/static, which this image serves):
#   cd frontend && npm install && npm run build
# then:  docker compose up --build    (or: docker build -t itask-backend:latest ./backend)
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

COPY requirements.txt .
RUN python -m pip install -r requirements.txt

# Includes static/: the built frontend, served at /genai-dev/itask/ (app/frontend.py).
COPY . .

# Stop here if the frontend wasn't built, instead of shipping an image without the app.
RUN test -f static/index.html \
    || { echo "backend/static is missing: run 'npm run build' in frontend/ first." >&2; exit 1; }

# Run as an unprivileged user that owns the database folder.
RUN chmod +x entrypoint.sh \
    && (id -u appuser >/dev/null 2>&1 || useradd --create-home appuser 2>/dev/null || adduser -D appuser) \
    && mkdir -p /app/data \
    && chown -R appuser /app/data
USER appuser

VOLUME ["/app/data"]
EXPOSE 8000
CMD ["./entrypoint.sh"]
