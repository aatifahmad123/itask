"""Application settings, loaded from environment variables (or a .env file)."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # URL prefix of every backend route: <BASE_PATH>/api/..., <BASE_PATH>/docs, <BASE_PATH>/openapi.json.
    # The frontend is built for the same prefix (frontend/vite.config.ts `base`): change both together.
    BASE_PATH: str = "/genai-dev/itask"

    # Database
    DATABASE_URL: str = "sqlite:///./data/itask.db"

    # JWT
    JWT_SECRET_KEY: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # CORS: comma-separated list of allowed origins
    CORS_ORIGINS: str = "http://localhost:5173"

    # Super Admin bootstrap: used by app.seed ONLY while the database has no Super Admin yet (first start).
    # Afterwards these are ignored and can be removed.
    SUPER_ADMIN_NAME: str = "Administrator"
    SUPER_ADMIN_EMAIL: str | None = None
    SUPER_ADMIN_PASSWORD: str | None = None

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
