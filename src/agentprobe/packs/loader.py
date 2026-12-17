import importlib.util
import os
from pathlib import Path
import yaml
from agentprobe.packs.base import DomainPack

REPO_ROOT = Path(__file__).resolve().parents[3]


def load_pack(name: str, version: str = "v1", packs_dir: str | None = None) -> DomainPack:
    root = Path(packs_dir or os.getenv("PACKS_DIR") or REPO_ROOT / "domains") / name
    config = yaml.safe_load((root / "pack.yaml").read_text(encoding="utf-8"))

    spec = importlib.util.spec_from_file_location(f"pack_{name}_tools", root / "tools.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    if version not in config["prompts"]:
        raise ValueError(f"No prompt '{version}' in {name}/pack.yaml")

    return DomainPack(
        name=name, version=version,
        system_prompt=config["prompts"][version],
        tools=module.TOOLS, data_dir=root / "data",
        load_data=module.load_data, config=config,
    )