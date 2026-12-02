import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import eta_service, router as ai_router

app = FastAPI(
    title="LogiTrack AI & Optimization Microservice",
    description="Smart Route Optimization (OSRM + 2-Opt), Scikit-learn ETA Prediction, Delay Detection, and Driver Recommendation",
    version="1.0.0",
)

allowed_origins = [
    o.strip()
    for o in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:8080,http://localhost:5173,http://localhost:3000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https://.*\.vercel\.app$|^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)


@app.get("/health", tags=["Health"])
def health_check() -> dict:
    metrics = eta_service.get_metrics()
    return {
        "status": "UP",
        "service": "logitrack-ai-service",
        "championModel": metrics.get("champion_model"),
        "modelVersion": metrics.get("champion_version"),
        "maeMinutes": metrics.get("champion_mae_minutes"),
        "rmseMinutes": metrics.get("champion_rmse_minutes"),
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", os.getenv("AI_PORT", "8000")))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)

