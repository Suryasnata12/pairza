"""
Central application configuration.

Every value here is overridable via environment variable (see .env.example
at the repo root). Nothing sensitive is hardcoded — secrets always come
from the environment so the same image can run in dev/staging/prod with
different .env files.
"""
from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
from datetime import datetime
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[2] / ".env",extra="ignore",)

    # --- Core ---
    APP_NAME: str = "Pairza API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # --- Database ---
    DATABASE_URL: str = (
        "postgresql+asyncpg://postgres:pairza_dev_password@localhost:5432/pairza"
    )

    # --- Redis ---
    REDIS_URL: str = "redis://localhost:6379/0"

    # --- Auth / JWT ---
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # --- OAuth (Google) ---
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "https://pairza.in/auth/google/callback"

    # --- CORS ---
    CORS_ORIGINS: List[str] = ["https://pairza.in", "https://pairza-inky.vercel.app",]

    # Comma-separated IPs/CIDRs of a reverse proxy or tunnel client (e.g. cloudflared, ngrok,
    # nginx) that Pairza should trust to set X-Forwarded-For. Empty (the default) means: trust
    # nothing, and request.client.host is whatever actually opened the TCP connection — correct
    # for a bare `docker compose up` with nothing in front of it, and safe by default, since an
    # untrusted X-Forwarded-For can be forged by anyone to fake a different IP on every request
    # (defeating the login rate limiter). Set this to the proxy's own IP — e.g. "127.0.0.1" for a
    # tunnel client running on the same host — ONLY when such a proxy genuinely sits in front of
    # this API and strips/re-adds that header itself; see app/main.py's ProxyHeadersMiddleware.
    TRUSTED_PROXY_IPS: str = ""

    # --- Session / game rules ---
    # A session's LENGTH is not configured here — it's derived from the
    # mystery's difficulty (see app/mysteries/difficulty.py). Old
    # SESSION_DURATION_HOURS / SESSION_EXPIRING_WARNING_MINUTES values left in
    # an existing .env are simply ignored.
    #
    # How often the background sweeper looks for sessions that just ran out of
    # time (or are about to). Sessions now last 5-30 minutes, so this needs to
    # be seconds, not the 30s it was when a session lasted a day.
    SESSION_SWEEP_INTERVAL_SECONDS: int = 5
    MATCH_COOLDOWN_DAYS: int = 21  # don't re-pair the same two strangers within this window
    MYSTERY_COOLDOWN_DAYS: int = 30  # don't re-serve the same mystery to a user within this window

    # --- Rate limiting ---
    RATE_LIMIT_MESSAGES_PER_MINUTE: int = 60
    RATE_LIMIT_AUTH_ATTEMPTS_PER_MINUTE: int = 10

    # --- Outbound email (app/common/email.py) — password reset / account recovery only ---
    # SMTP_HOST empty (the default) means "log the email instead of sending it": local dev and
    # this project's sandboxed build both work with zero setup. Set these for real delivery.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@pairza.app"
    SMTP_USE_TLS: bool = True
    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = "onboarding@resend.dev"
    EMAIL_VERIFICATION_REQUIRED: bool = True # will remove this after domain verification is done
    PASSWORD_RESET_TOKEN_EXPIRE_MINUTES: int = 30
    EMAIL_VERIFICATION_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours — less time-sensitive than a password reset

    # --- Web Push notifications ---
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "https://pairza.in"

    # --- Engagement / promotional notifications ---
    ENGAGEMENT_NOTIFICATIONS_MODE: str = "off"

    # Comma-separated UUIDs of users participating in the test.
    ENGAGEMENT_NOTIFICATIONS_ALLOWLIST: str = ""

    # UTC expiry timestamp for the 7-day test.
    ENGAGEMENT_NOTIFICATIONS_TEST_END_AT: datetime | None = None

    # --- Frontend URLs (for links in emails etc.) ---
    FRONTEND_URL: str = "https://pairza.in"

    # --- Demo data credentials (scripts/seed_demo.py ONLY — never used at runtime, and
    # seed_demo.py itself refuses to run unless ENVIRONMENT=development) ---
    # These are intentionally predictable: they only ever populate a disposable local/demo
    # database. A REAL production admin account is never created from these defaults — see
    # scripts/create_admin.py, which reads ADMIN_EMAIL / ADMIN_PASSWORD from the environment
    # with no default at all.
    DEMO_USER_EMAIL: str = "demo@pairza.app"
    DEMO_USER_PASSWORD: str = "PairzaDemo123!"
    ADMIN_USER_EMAIL: str = "admin@pairza.app"
    ADMIN_USER_PASSWORD: str = "PairzaAdmin123!"
    SEED_USER_PASSWORD: str = "SeedPassword123!"

    # --- AI mystery generation (scripts/generate_mysteries.py, scripts/validate_mystery.py) ---
    # Never used at request-serving time — only by the offline CLI script and the admin
    # panel's "Generate more" button (which runs the same script as a background task).
    # Leaving GEMINI_API_KEY blank makes both fail fast with a clear message (see
    # app/ai/gemini.py's GeminiConfigError) rather than a confusing HTTP error.
    GEMINI_API_KEY: str = ""
    GEMINI_MAX_RPM: int = Field(default=12, ge=1, le=60000)
    GEMINI_MAX_RPD: int = Field(default=400, ge=1)
    GEMINI_MAX_RETRIES: int = Field(default=3, ge=0, le=6)
    MYSTERY_GENERATOR_MODEL: str = "gemini-3.5-flash-lite"
    MYSTERY_VALIDATOR_MODEL: str = ""

    @property
    def mystery_review_model(self) -> str:
        return self.MYSTERY_VALIDATOR_MODEL.strip() or self.MYSTERY_GENERATOR_MODEL

    # If True, mysteries that pass every validation stage go straight to
    # PUBLISHED (playable immediately). If False, they stop at VALIDATED
    # and an admin must explicitly publish each one — see section 10 of
    # the spec for why a team might want either policy.
    MYSTERY_AUTO_PUBLISH: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
