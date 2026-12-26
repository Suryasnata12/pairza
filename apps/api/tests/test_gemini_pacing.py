from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.ai import gemini
from scripts import generate_mysteries as generator


async def test_wait_for_slot_then_stop_at_budget(monkeypatch):
    redis = AsyncMock()
    redis.eval.side_effect = [3200, 0, -1]
    monkeypatch.setattr(gemini, "get_redis", lambda: redis)
    monkeypatch.setattr(gemini, "get_settings", lambda: SimpleNamespace(GEMINI_MAX_RPM=12, GEMINI_MAX_RPD=400))
    sleep = AsyncMock()
    monkeypatch.setattr(gemini.asyncio, "sleep", sleep)
    await gemini._reserve()
    sleep.assert_awaited_once_with(3.2)
    assert redis.eval.await_args.args[-2:] == (5000, 400)
    with pytest.raises(gemini.GeminiUnavailable, match="daily"):
        await gemini._reserve()


@pytest.mark.parametrize("code", [429, 503])
async def test_retry_same_prompt_and_count_each_call(monkeypatch, code):
    factory = MagicMock()
    request = AsyncMock(side_effect=[
        gemini.genai_errors.APIError(code, {}),
        SimpleNamespace(text='{"ok":true}'),
    ])
    factory.return_value.aio.__aenter__.return_value.models.generate_content = request
    monkeypatch.setattr(gemini.genai, "Client", factory)
    monkeypatch.setattr(gemini, "_reserve", AsyncMock())
    monkeypatch.setattr(gemini, "get_settings", lambda: SimpleNamespace(GEMINI_MAX_RETRIES=1))
    monkeypatch.setattr(gemini.asyncio, "sleep", AsyncMock())
    assert await gemini.call_gemini("solve", "test", "model") == '{"ok":true}'
    assert gemini._reserve.await_count == 2
    assert request.await_args_list[0] == request.await_args_list[1]
    assert 10 <= gemini.asyncio.sleep.await_args.args[0] < 11
    assert factory.call_args.kwargs["http_options"].retry_options.attempts == 1


async def test_quota_failure_stops_planning_and_batch(monkeypatch):
    monkeypatch.setattr(generator.settings, "GEMINI_API_KEY", "test")
    request = AsyncMock(side_effect=gemini.GeminiUnavailable("quota"))
    monkeypatch.setattr(generator, "call_gemini", request)
    with pytest.raises(gemini.GeminiUnavailable, match="quota"):
        await generator.generate_for_category(AsyncMock(), "logic", 2, 1, True)
    request.assert_awaited_once()
