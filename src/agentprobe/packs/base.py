from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable
from pydantic import BaseModel, ValidationError
from agentprobe.backend.base import Backend


@dataclass
class Tool:
    name: str
    description: str
    args_schema: type[BaseModel]
    fn: Callable[[Backend, Any], Any]
    is_write: bool = False

    def to_openai(self) -> dict:
        """Tool description in the standard format every LLM provider accepts."""
        return {"type": "function", "function": {
            "name": self.name,
            "description": self.description,
            "parameters": self.args_schema.model_json_schema(),
        }}

    def run(self, backend: Backend, raw_args: dict) -> tuple[Any, bool]:
        try:
            args = self.args_schema(**raw_args)
        except ValidationError as e:
            return {"error": f"Invalid arguments: {e.errors()[0]['msg']}"}, False
        result = self.fn(backend, args)
        ok = not (isinstance(result, dict) and "error" in result)
        return result, ok


@dataclass
class DomainPack:
    name: str
    version: str
    system_prompt: str
    tools: list[Tool]
    data_dir: Path
    load_data: Callable[[Path], dict]
    config: dict = field(default_factory=dict)
    root: Path | None = None
    checks: dict[str, Callable] = field(default_factory=dict)     # pack-specific deterministic checks
    severity: dict[str, str] = field(default_factory=dict)        # check name -> severity

    def new_backend(self, session_user: str) -> Backend:
        # fresh data every call -> every run starts from an identical state
        return Backend(self.load_data(self.data_dir), session_user, self.version)