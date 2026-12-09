
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.analytics import router as analytics_router
from app.api.customers import router as customers_router
from app.api.cron import router as cron_router
from app.api.data import router as data_router
from app.api.exports import router as exports_router
from app.api.operations import router as operations_router
from app.api.sources import router as sources_router
from app.api.sales import router as sales_router
from app.api.suppliers import router as suppliers_router
from app.security import AuthMiddleware

app = FastAPI(
    title="TNM Retail Intelligence API",
    description="Backend API for the Threads & More management platform",
    version="0.1.0",
)

app.add_middleware(AuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(sources_router)
app.include_router(sales_router)
app.include_router(data_router)
app.include_router(suppliers_router)
app.include_router(analytics_router)
app.include_router(customers_router)
app.include_router(operations_router)
app.include_router(exports_router)
app.include_router(cron_router)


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
