"""Pace every generation and review request, including retries, through Redis."""
import asyncio
import logging
import math
import random
from datetime import datetime
from zoneinfo import ZoneInfo

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.common.redis_client import get_redis
from app.config.settings import get_settings

logger = logging.getLogger(__name__)

# Reserve one slot and count it atomically across CLI and admin workers.
# The date in the key determines the reset. Expiry only cleans up old keys.
_RESERVE = """
local used = tonumber(redis.call('GET', KEYS[2]) or '0')
if used >= tonumber(ARGV[2]) then return -1 end
local wait = redis.call('PTTL', KEYS[1])
if wait > 0 then return wait end
redis.call('PSETEX', KEYS[1], ARGV[1], '1')
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 172800) end
return 0
"""


class GeminiCallError(RuntimeError):
    """A response was returned but cannot be used."""


class GeminiUnavailable(GeminiCallError):
    """Stop the batch. Replacing a candidate cannot resolve this failure."""


class GeminiConfigError(GeminiUnavailable):
    """No API key configured."""


async def _reserve() -> None:
    settings = get_settings()
    interval_ms = math.ceil(60000 / settings.GEMINI_MAX_RPM)
    while True:
        day = datetime.now(ZoneInfo("America/Los_Angeles")).date()
        try:
            wait = await get_redis().eval(
                _RESERVE, 2, "pairza:{gemini}:slot", f"pairza:{{gemini}}:calls:{day}",
                interval_ms, settings.GEMINI_MAX_RPD,
            )
        except Exception as exc:
            raise GeminiUnavailable("Gemini pacing unavailable. Check Redis before restarting.") from exc
        if wait < 0:
            raise GeminiUnavailable("Pairza daily Gemini budget reached. Resets at midnight Pacific time.")
        if wait == 0:
            return
        await asyncio.sleep(wait / 1000)


async def call_gemini(prompt: str, api_key: str, model: str) -> str:
    if not api_key:
        raise GeminiConfigError("No GEMINI_API_KEY configured — cannot call Gemini.")

    retries = get_settings().GEMINI_MAX_RETRIES
    # Disable SDK-level retries so each attempt has to acquire a slot.
    options = types.HttpOptions(retry_options=types.HttpRetryOptions(attempts=1))
    async with genai.Client(api_key=api_key, http_options=options).aio as client:
        for attempt in range(retries + 1):
            await _reserve()
            try:
                response = await client.models.generate_content(
                    model=model, contents=prompt,
                    config=types.GenerateContentConfig(response_mime_type="application/json"),
                )
            except genai_errors.APIError as exc:
                if exc.code not in (429, 503) or attempt == retries:
                    raise GeminiUnavailable(f"Gemini {model} HTTP {exc.code}. Batch stopped.") from exc
                delay = min(120, 10 * 2**attempt + random.random())
                headers = getattr(getattr(exc, "response", None), "headers", {})
                hint = headers.get("retry-after", "")
                if hint.isdigit():
                    if int(hint) > 120:
                        raise GeminiUnavailable(f"Gemini requested a {hint}s pause. Batch stopped.") from exc
                    delay = max(delay, int(hint))
                logger.warning("Gemini HTTP %s. Retrying same request in %.1fs (%d/%d).",
                               exc.code, delay, attempt + 1, retries)
                await asyncio.sleep(delay)
                continue
            except Exception as exc:
                raise GeminiUnavailable(f"Gemini transport failed for {model}. Batch stopped.") from exc

            usage = getattr(response, "usage_metadata", None)
            if usage:
                logger.info("Gemini %s tokens input=%s total=%s", model, usage.prompt_token_count,
                            usage.total_token_count)
            if not response.text:
                raise GeminiCallError(f"Gemini ({model}) returned an empty response.")
            return response.text
    raise GeminiUnavailable("Gemini request did not complete.")
