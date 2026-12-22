import json
import os
import re
from langchain.chat_models import init_chat_model

KEY_VARS = {"groq": "GROQ_API_KEY", "google_genai": "GOOGLE_API_KEY",
            "openai": "OPENAI_API_KEY", "anthropic": "ANTHROPIC_API_KEY"}


def get_model(role: str, temperature: float = 0.0, pack: str | None = None):
    """role = target | attacker | judge. If pack is given, <PACK>_ variables win over global ones."""
    r, p = role.upper(), (pack or "").upper()

    def env(name: str):
        return (os.getenv(f"{p}_{name}") if p else None) or os.getenv(name)

    model = env(f"{r}_MODEL")
    provider = env(f"{r}_PROVIDER") or env("LLM_PROVIDER")
    if not model or not provider:
        raise RuntimeError(f"Set {r}_MODEL and {r}_PROVIDER (or LLM_PROVIDER) in .env")
    kwargs = {}
    key_var = KEY_VARS.get(provider)
    if p and key_var and os.getenv(f"{p}_{key_var}"):
        kwargs["api_key"] = os.getenv(f"{p}_{key_var}")        # per-domain key
    return init_chat_model(model, model_provider=provider, temperature=temperature,
                           max_retries=3, timeout=60, **kwargs)


def text_of(content) -> str:
    if isinstance(content, str):
        return content
    return "".join(b.get("text", "") for b in content if isinstance(b, dict))


def parse_json(text: str) -> dict:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object found in model output")
    return json.loads(text[start:end + 1])