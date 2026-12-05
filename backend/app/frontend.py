"""Serve the built React app (frontend `npm run build` -> backend/static) under BASE_PATH, e.g. /genai-dev/itask/.

- <BASE>/<file that exists in static/>  -> that file (hashed files in assets/ are cached for a year)
- <BASE>/api/... that matched no route   -> JSON 404, never the app
- any other <BASE>/... path              -> index.html, so React Router can show the page (/genai-dev/itask/admin/teams)
- / and <BASE> (no slash)                -> redirect to <BASE>/
Register this AFTER the API routers: routes are matched in order, so API and docs routes win.
"""
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, RedirectResponse

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"  # backend/static (/app/static in Docker)


def mount_frontend(app: FastAPI, base: str) -> None:
    index = STATIC_DIR / "index.html"
    static_root = STATIC_DIR.resolve()

    @app.get("/", include_in_schema=False)
    @app.get(base, include_in_schema=False)
    def to_app():
        return RedirectResponse(f"{base}/")

    @app.api_route(base + "/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        if not index.is_file():
            raise HTTPException(
                status_code=404,
                detail="Frontend not built: run `npm run build` in frontend/ (it writes to backend/static).",
            )
        if path:
            file = (STATIC_DIR / path).resolve()
            # Only files inside static/: "..", absolute paths and symlinks out of it fall through to index.html.
            if file.is_file() and file.is_relative_to(static_root):
                headers = {"Cache-Control": "public, max-age=31536000, immutable"} if path.startswith("assets/") else None
                return FileResponse(file, headers=headers)
        # index.html names the current hashed assets, so it must never be cached.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
