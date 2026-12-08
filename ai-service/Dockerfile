# =====================================================================
# LogiTrack Python FastAPI AI Microservice – Production Dockerfile
# Optimized for Vercel Containers (port 80/$PORT), Render & Docker
# =====================================================================
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Pre-build Scikit-learn joblib artifacts inside the container image so cold starts
# load in <1s with exact library version parity (no runtime retraining delay).
RUN python -c "from app.services.eta_predictor import EtaPredictionService; from app.services.risk_predictor import RiskPredictionService; eta = EtaPredictionService(); eta.train_and_evaluate([]); risk = RiskPredictionService(eta); risk.train_and_evaluate([])"

EXPOSE 8000

HEALTHCHECK --interval=20s --timeout=5s --retries=5 \
  CMD python -c "import os, urllib.request; default_port = '80' if os.getenv('VERCEL') == '1' else '8000'; urllib.request.urlopen(f'http://localhost:{os.getenv(\"PORT\", default_port)}/health')" || exit 1

CMD ["sh", "-c", "TARGET_PORT=${PORT:-$([ \"$VERCEL\" = \"1\" ] && echo 80 || echo 8000)}; exec uvicorn main:app --host 0.0.0.0 --port $TARGET_PORT"]

