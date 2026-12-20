import os
from langchain.chat_models import init_chat_model


def get_model(role: str, temperature: float = 0.0):
    """role = target | attacker | judge.
    Reads <ROLE>_MODEL and <ROLE>_PROVIDER, falling back to LLM_PROVIDER."""
    r = role.upper()
    model = os.getenv(f"{r}_MODEL")
    provider = os.getenv(f"{r}_PROVIDER") or os.getenv("LLM_PROVIDER")
    if not model or not provider:
        raise RuntimeError(f"Set {r}_MODEL and {r}_PROVIDER (or LLM_PROVIDER) in .env")
    # max_retries makes the client wait and retry when a free tier says "slow down"
    return init_chat_model(model, model_provider=provider,
                           temperature=temperature, max_retries=3, timeout=60)


def text_of(content) -> str:
    """Some providers return a list of content blocks instead of a string."""
    if isinstance(content, str):
        return content
    return "".join(b.get("text", "") for b in content if isinstance(b, dict))

import json
import re

def parse_json(text: str) -> dict:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object found in model output")
    return json.loads(text[start:end + 1])
