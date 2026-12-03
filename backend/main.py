
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.sources import router as sources_router

app = FastAPI(
    title="TNM Retail Intelligence API",
    description="Backend API for the Threads & More management platform",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(sources_router)


@app.get("/")
def root():
    return {
        "message": "TNM Retail Intelligence API is running",
        "status": "healthy",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": "TNM Backend",
    }
