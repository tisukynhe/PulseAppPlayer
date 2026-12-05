import os
from functools import lru_cache
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from ytmusicapi import YTMusic

app = FastAPI(title="Pulse Music API", version="0.1.0")

# Durante o protótipo, '*' permite que o front-end hospedado separadamente
# acesse a API. Não habilitamos cookies nem credenciais.
origins_env = os.getenv("CORS_ORIGINS", "*")
allowed_origins = [item.strip() for item in origins_env.split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Accept", "Content-Type"],
)

@lru_cache(maxsize=1)
def music_client() -> YTMusic:
    # A pesquisa pública básica não exige arquivo de autenticação.
    return YTMusic()

def normalize_result(item: dict[str, Any]) -> dict[str, Any] | None:
    video_id = item.get("videoId")
    if not video_id:
        return None
    artists = item.get("artists") or []
    artist_names = [artist.get("name", "") for artist in artists if isinstance(artist, dict)]
    artist = ", ".join(name for name in artist_names if name) or item.get("author") or "YouTube Music"
    thumbnails = item.get("thumbnails") or []
    thumbnail = thumbnails[-1].get("url") if thumbnails and isinstance(thumbnails[-1], dict) else ""
    return {
        "videoId": video_id,
        "title": item.get("title") or "Música do YouTube",
        "artist": artist,
        "thumbnail": thumbnail,
        "description": item.get("description") or "",
        "duration": item.get("duration") or "",
    }

@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "pulse-api"}

@app.get("/api/search")
async def search(
    q: str = Query(..., min_length=1, max_length=120),
    limit: int = Query(15, ge=1, le=25),
) -> dict[str, Any]:
    query = q.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Digite algo para pesquisar.")
    try:
        raw_results = await run_in_threadpool(
            lambda: music_client().search(query, filter="songs", limit=limit)
        )
        results = [normalized for item in raw_results if (normalized := normalize_result(item))]
        return {"query": query, "results": results, "count": len(results)}
    except Exception as exc:
        # Não expõe detalhes internos ou credenciais ao navegador.
        raise HTTPException(
            status_code=502,
            detail="A fonte do YouTube Music não respondeu. Tente novamente mais tarde.",
        ) from exc
