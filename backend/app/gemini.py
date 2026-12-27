"""Minimal Gemini REST client (server-side only).

Uses the ``generateContent`` endpoint with JSON response mode. The API key is
read from the environment and sent in the ``x-goog-api-key`` header so it never
appears in URLs or logs. Any network, HTTP, safety, or parsing failure raises
:class:`GeminiError`, which callers translate into the offline fallback.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx

from .config import get_settings

logger = logging.getLogger("neurolearn.gemini")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


class GeminiError(RuntimeError):
    """Raised whenever Gemini cannot produce usable, valid JSON."""


def extract_text(payload: dict[str, Any]) -> str:
    feedback = payload.get("promptFeedback") or {}
    if feedback.get("blockReason"):
        raise GeminiError(f"Gemini blocked the prompt ({feedback['blockReason']})")
    candidates = payload.get("candidates") or []
    if not candidates:
        raise GeminiError("Gemini returned no candidates")
    candidate = candidates[0] or {}
    finish_reason = str(candidate.get("finishReason") or "")
    if finish_reason in {"SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "RECITATION"}:
        raise GeminiError(f"Gemini stopped generation ({finish_reason})")
    content = candidate.get("content") or {}
    parts = content.get("parts") or []
    texts = [
        part.get("text", "")
        for part in parts
        if isinstance(part, dict) and not part.get("thought") and isinstance(part.get("text"), str)
    ]
    text = "".join(texts).strip()
    if not text:
        raise GeminiError("Gemini returned an empty response")
    return text


def parse_json_object(text: str) -> dict[str, Any]:
    cleaned = _CODE_FENCE_RE.sub("", text.strip()).strip()
    candidates = [cleaned]
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start != -1 and end > start:
        candidates.append(cleaned[start : end + 1])
    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
        except (ValueError, TypeError):
            continue
        if isinstance(parsed, dict):
            return parsed
    raise GeminiError("Gemini response was not a valid JSON object")


class GeminiClient:
    def __init__(
        self,
        api_key: str | None,
        model: str,
        timeout: float = 20.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.api_key = (api_key or "").strip()
        self.model = model
        self.timeout = timeout
        self._transport = transport  # injectable for tests

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.6,
        max_output_tokens: int = 2048,
    ) -> dict[str, Any]:
        if not self.configured:
            raise GeminiError("Gemini API key is not configured")
        url = f"{GEMINI_API_BASE}/models/{self.model}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_output_tokens,
                "responseMimeType": "application/json",
            },
        }
        headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
        try:
            with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
                response = client.post(url, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise GeminiError("Gemini request timed out") from exc
        except httpx.HTTPError as exc:
            raise GeminiError(f"Gemini request failed: {exc.__class__.__name__}") from exc

        if response.status_code != 200:
            logger.warning("Gemini API error status=%s", response.status_code)
            raise GeminiError(f"Gemini API returned HTTP {response.status_code}")
        try:
            payload = response.json()
        except ValueError as exc:
            raise GeminiError("Gemini returned a non-JSON envelope") from exc
        if not isinstance(payload, dict):
            raise GeminiError("Gemini returned an unexpected envelope")
        return parse_json_object(extract_text(payload))


def get_gemini_client() -> GeminiClient:
    settings = get_settings()
    return GeminiClient(
        api_key=settings.gemini_api_key,
        model=settings.gemini_model,
        timeout=settings.gemini_timeout_seconds,
    )
