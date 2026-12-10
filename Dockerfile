# syntax=docker/dockerfile:1
#
# Production image for the SchoolMove Intelligence FastAPI backend.
# Build from the repository root:
#   docker build -t schoolmove-api .
# Run:
#   docker run -p 8000:8000 -v schoolmove-data:/data \
#     -e SECRET_KEY=... -e DATABASE_URL=sqlite:////data/schoolmove.db schoolmove-api

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

# Install dependencies first so the layer is cached across code changes.
COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt

# Application code, Alembic config and migrations.
COPY backend/ ./

EXPOSE 8000

# Apply pending migrations, then serve. Platforms inject PORT.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]
