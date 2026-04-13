# ── Stage 1: Build frontend ──
FROM node:22-slim AS frontend-build

WORKDIR /app

# Install bun for faster installs
RUN npm install -g bun

# Copy package files first (cache layer)
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

# Copy source and build configs
COPY tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY vite.config.ts postcss.config.js tailwind.config.js ./
COPY components.json ./
COPY index.html ./
COPY src/ ./src/

# Build — Supabase env vars are baked in at build time via vite.config.ts
ARG SUPABASE_URL
ARG SUPABASE_ANON_KEY
ENV SUPABASE_URL=${SUPABASE_URL}
ENV SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}

RUN bun run build


# ── Stage 2: Python runtime ──
FROM python:3.12-slim AS runtime

WORKDIR /app

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Copy Python deps and install
COPY pyproject.toml uv.lock ./
RUN uv sync --no-dev --frozen

# Copy backend source
COPY app.py routes.py ./

# Copy built frontend from stage 1
COPY --from=frontend-build /app/dist ./dist

# Runtime env vars (set in Railway/Render dashboard, not here)
ENV PORT=8000

EXPOSE ${PORT}

# Run with uvicorn — production settings
CMD uv run uvicorn app:asgi \
    --host 0.0.0.0 \
    --port ${PORT} \
    --workers 2 \
    --proxy-headers \
    --forwarded-allow-ips "*" \
    --timeout-keep-alive 30
