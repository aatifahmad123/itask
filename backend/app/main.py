"""iTask entry point: the API and the built frontend, all under settings.BASE_PATH (/genai-dev/itask).

/genai-dev/itask/api/... = API, /genai-dev/itask/docs = Swagger UI, everything else under /genai-dev/itask/ = the React app
(static files from backend/static, built with `npm run build` in frontend/; see app/frontend.py).
"""
from fastapi import APIRouter, FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.frontend import mount_frontend
from app.routers import auth, me, tasks, teams, users

BASE = settings.BASE_PATH.rstrip("/")

app = FastAPI(
    title="iTask API",
    description="Team task management API with role-based access control.",
    version="1.0.0",
    docs_url=f"{BASE}/docs",
    redoc_url=f"{BASE}/redoc",
    openapi_url=f"{BASE}/openapi.json",
    swagger_ui_oauth2_redirect_url=f"{BASE}/docs/oauth2-redirect",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- Consistent error format: {"detail": "<message>", "errors": [...]?} ----
@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_: Request, exc: StarletteHTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        field = ".".join(str(p) for p in err["loc"] if p not in ("body", "query", "path"))
        msg = err["msg"].removeprefix("Value error, ")
        errors.append({"field": field, "message": msg})
    first = errors[0] if errors else {"field": "", "message": "Invalid request"}
    detail = f"{first['field']}: {first['message']}" if first["field"] else first["message"]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": detail, "errors": errors},
    )


# All routers keep their own "/api/..." prefix and are mounted under BASE: /genai-dev/itask/api/...
root = APIRouter(prefix=BASE)
for module in (auth, users, teams, tasks, me):
    root.include_router(module.router)


@root.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok"}


app.include_router(root)

# Last: the app's catch-all only gets paths no API or docs route matched.
mount_frontend(app, BASE)
