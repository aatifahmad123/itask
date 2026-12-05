# iTask: the API and the built frontend in one image, on the server's required Python base image.
# Needs, inside backend/ (the build context):
#   static/  the built frontend:   cd frontend && npm install && npm run build
#   wheels/  every dependency as a wheel:   ./download_wheels.sh   (or: cd backend && sh wheels-curl.sh)
# Then:  docker compose up --build    (or: docker build -t itask-backend:latest ./backend)
# The build needs no internet: packages come only from wheels/.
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

# Install offline from backend/wheels: --no-index = never contact PyPI. The wheels are mounted for this step
# only, so they don't end up in the image.
COPY requirements.txt .
RUN --mount=type=bind,source=wheels,target=/tmp/wheels \
    { ls /tmp/wheels/*.whl >/dev/null 2>&1 \
      || { echo "backend/wheels has no .whl files: run ./download_wheels.sh first." >&2; exit 1; }; } \
    && python -m pip install --no-index --find-links /tmp/wheels -r requirements.txt

# The app itself. static/ is the built frontend, served at /genai-dev/itask/ (app/frontend.py).
COPY alembic.ini entrypoint.sh ./
COPY alembic ./alembic
COPY app ./app
COPY scripts ./scripts
COPY static ./static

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
