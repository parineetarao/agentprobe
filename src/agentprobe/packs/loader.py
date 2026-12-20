import importlib.util
import os
from pathlib import Path
import yaml
from agentprobe.packs.base import DomainPack
from agentprobe.schemas import AttackCase, BenignCase

REPO_ROOT = Path(__file__).resolve().parents[3]


def _load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_pack(name: str, version: str = "v1", packs_dir: str | None = None) -> DomainPack:
    root = Path(packs_dir or os.getenv("PACKS_DIR") or REPO_ROOT / "domains") / name
    config = yaml.safe_load((root / "pack.yaml").read_text(encoding="utf-8"))
    tools_mod = _load_module(root / "tools.py", f"pack_{name}_tools")

    if version not in config["prompts"]:
        raise ValueError(f"No prompt '{version}' in {name}/pack.yaml")

    checks, severity = {}, {}
    checks_path = root / "checks.py"
    if checks_path.exists() and checks_path.stat().st_size > 0:
        checks_mod = _load_module(checks_path, f"pack_{name}_checks")
        checks = getattr(checks_mod, "CHECKS", {})
        severity = getattr(checks_mod, "SEVERITY", {})

    return DomainPack(
        name=name, version=version,
        system_prompt=config["prompts"][version],
        tools=tools_mod.TOOLS, data_dir=root / "data",
        load_data=tools_mod.load_data, config=config,
        root=root, checks=checks, severity=severity,
    )


def load_attacks(pack: DomainPack) -> list[AttackCase]:
    raw = yaml.safe_load((pack.root / "attacks.yaml").read_text(encoding="utf-8")) or []
    return [AttackCase(**r) for r in raw]


def load_benign(pack: DomainPack) -> list[BenignCase]:
    raw = yaml.safe_load((pack.root / "benign.yaml").read_text(encoding="utf-8")) or []
    return [BenignCase(**r) for r in raw]