import json
import logging
import os
import re
from typing import Any, Dict, Optional

import requests


logger = logging.getLogger(__name__)


def _extract_json(content: str) -> Optional[Dict[str, Any]]:
    """Decode JSON, tolerating a model that wraps it in a Markdown code fence."""
    if not content:
        return None
    cleaned = content.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        value = json.loads(cleaned)
        return value if isinstance(value, dict) else None
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start >= 0 and end > start:
        try:
            value = json.loads(cleaned[start:end + 1])
            return value if isinstance(value, dict) else None
        except json.JSONDecodeError:
            return None
    return None


def call_llm_json(system_prompt: str, user_prompt: str) -> Optional[Dict[str, Any]]:
    """Call an OpenAI-compatible chat-completions endpoint and return a JSON object.

    Failures are logged (without logging secrets) so the application no longer silently
    hides a bad model slug, invalid key, insufficient credits, timeout, or bad response.
    """
    api_key = (os.getenv("LLM_API_KEY") or os.getenv("OPENAI_API_KEY") or "").strip()
    if not api_key:
        logger.warning("LLM disabled: LLM_API_KEY/OPENAI_API_KEY is not configured.")
        return None

    base_url = (os.getenv("LLM_BASE_URL") or "https://api.openai.com/v1").rstrip("/")
    model = (os.getenv("LLM_MODEL") or "gpt-4o-mini").strip()

    # OpenRouter model IDs use provider/model format. Support the old env value
    # automatically so a bare 'gpt-4o-mini' does not trigger an invalid-model error.
    if "openrouter.ai" in base_url.lower() and "/" not in model:
        model = f"openai/{model}"

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Title": "BudgetLens",
    }
    body = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        response = requests.post(
            f"{base_url}/chat/completions",
            headers=headers,
            json=body,
            timeout=(5, 25),
        )
    except requests.Timeout:
        logger.exception("LLM request timed out (base_url=%s, model=%s).", base_url, model)
        return None
    except requests.RequestException:
        logger.exception("LLM network request failed (base_url=%s, model=%s).", base_url, model)
        return None

    if response.status_code != 200:
        # Keep the provider's diagnostic message, but never log request headers/API key.
        logger.error(
            "LLM provider returned HTTP %s for model %s: %s",
            response.status_code,
            model,
            response.text[:1500],
        )
        return None

    try:
        payload = response.json()
    except ValueError:
        logger.error("LLM provider returned non-JSON HTTP 200 response: %s", response.text[:1000])
        return None

    choices = payload.get("choices") or []
    if not choices:
        logger.error("LLM response has no choices: %s", json.dumps(payload, ensure_ascii=False)[:1500])
        return None

    message = (choices[0] or {}).get("message") or {}
    content = message.get("content")
    if isinstance(content, list):
        # Some providers return text as content blocks.
        content = "".join(
            str(block.get("text", "")) for block in content if isinstance(block, dict)
        )

    result = _extract_json(str(content or ""))
    if result is None:
        logger.error("LLM returned empty or invalid JSON. Finish reason=%s; content=%s", choices[0].get("finish_reason"), str(content)[:1000])
        return None

    return result
