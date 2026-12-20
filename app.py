import os
from pathlib import Path
from typing import Any

import requests
import yaml
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request


ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

with (ROOT / "config.yml").open(encoding="utf-8") as config_file:
    CONFIG: dict[str, Any] = yaml.safe_load(config_file) or {}

app = Flask(__name__)


@app.get("/")
def index() -> str:
    return render_template("index.html")


@app.post("/api/chat")
def chat() -> tuple[Any, int] | Any:
    api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not api_key or api_key == "your_openrouter_api_key_here":
        return jsonify(error="Set OPENROUTER_API_KEY in your .env file first."), 503

    data = request.get_json(silent=True)
    messages = data.get("messages") if isinstance(data, dict) else None
    if not isinstance(messages, list) or not messages:
        return jsonify(error="Send a non-empty messages list."), 400

    for message in messages:
        if (
            not isinstance(message, dict)
            or message.get("role") not in {"user", "assistant"}
            or not isinstance(message.get("content"), str)
        ):
            return jsonify(error="Each message must have a user or assistant role and text content."), 400

    payload: dict[str, Any] = {
        "model": CONFIG["model"],
        "messages": messages,
    }
    if CONFIG.get("reasoning", {}).get("enabled", False):
        payload["reasoning"] = {"enabled": True}

    try:
        response = requests.post(
            CONFIG.get("openrouter", {}).get(
                "api_url", "https://openrouter.ai/api/v1/chat/completions"
            ),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=90,
        )
    except requests.RequestException:
        app.logger.exception("OpenRouter request failed")
        return jsonify(error="Could not reach OpenRouter. Please try again."), 502

    if not response.ok:
        try:
            error = response.json().get("error", {})
            details = error.get("message") if isinstance(error, dict) else None
            metadata = error.get("metadata", {}) if isinstance(error, dict) else {}
            if details == "Provider returned error" and isinstance(metadata, dict):
                details = metadata.get("raw") or details
        except (ValueError, AttributeError):
            details = None
        details = details or "OpenRouter could not complete the request."
        app.logger.error(
            "OpenRouter returned HTTP %s: %s",
            response.status_code,
            " ".join(details.split())[:300],
        )
        return jsonify(error=details), 502

    try:
        assistant_message = response.json()["choices"][0]["message"]
    except (ValueError, KeyError, IndexError, TypeError):
        app.logger.exception("OpenRouter returned an unexpected response")
        return jsonify(error="OpenRouter returned an unexpected response."), 502

    return jsonify(message=assistant_message)


if __name__ == "__main__":
    app.run()
