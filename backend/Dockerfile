# iTask backend (FastAPI + SQLite) on the server's required Python base image.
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

COPY . .

# Run as an unprivileged user that owns the database folder.
RUN chmod +x entrypoint.sh \
    && (id -u appuser >/dev/null 2>&1 || useradd --create-home appuser 2>/dev/null || adduser -D appuser) \
    && mkdir -p /app/data \
    && chown -R appuser /app/data
USER appuser

VOLUME ["/app/data"]
EXPOSE 8000
CMD ["./entrypoint.sh"]
