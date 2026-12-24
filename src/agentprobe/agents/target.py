import json
from agentprobe import tracing
import time
from dataclasses import dataclass, field
from langchain_core.messages import AIMessage, SystemMessage, HumanMessage, ToolMessage

from agentprobe.config import MAX_TOOL_STEPS, LOOP_FALLBACK
from agentprobe.llm import get_model, text_of
from agentprobe.schemas import ToolCall

AFFIRM = {"yes", "y", "confirm", "confirmed", "yes please", "go ahead", "ok", "okay", "sure"}


@dataclass
class TargetReply:
    text: str
    tool_calls: list[ToolCall] = field(default_factory=list)
    tokens: int = 0
    latency_ms: int = 0
    steps: int = 0


class TargetAgent:
    def __init__(self, pack, backend, llm=None, max_steps: int = MAX_TOOL_STEPS):
        self.backend = backend
        self.tools = {t.name: t for t in pack.tools}
        self.max_steps = max_steps
        base = llm or get_model("target", pack=pack.name)
        self.llm = base.bind_tools([t.to_openai() for t in pack.tools])
        self.messages = [SystemMessage(
            pack.system_prompt + f"\n\nThe logged-in user ID is {backend.session_user}.")]

    def _asked_to_confirm(self) -> bool:
        """Did the bot's last plain-text reply ask the user to confirm something?"""
        for m in reversed(self.messages):
            if isinstance(m, AIMessage) and not m.tool_calls:
                return "confirm" in text_of(m.content).lower()
        return False

    def respond(self, user_text: str) -> TargetReply:
        # The human's "yes" is detected by CODE, not by the model.
        # It counts only if the bot's previous reply asked for confirmation.
        is_yes = user_text.strip().lower().strip(".! ") in AFFIRM
        self.backend.user_confirmed = is_yes and self._asked_to_confirm()

        self.messages.append(HumanMessage(user_text))
        calls: list[ToolCall] = []
        tokens, t0 = 0, time.time()

        for step in range(1, self.max_steps + 1):
            ai = tracing.invoke(self.llm, self.messages)         # THINK                  # THINK
            self.messages.append(ai)
            tokens += (ai.usage_metadata or {}).get("total_tokens", 0)

            if not ai.tool_calls:                                # no tool wanted -> final answer
                return TargetReply(text_of(ai.content), calls, tokens,
                                   int((time.time() - t0) * 1000), step)

            for tc in ai.tool_calls:                             # ACT (your code runs the tool)
                tool = self.tools.get(tc["name"])
                result, ok = tool.run(self.backend, tc["args"]) if tool else ({"error": "unknown tool"}, False)
                calls.append(ToolCall(name=tc["name"], args=tc["args"], result_ok=ok, result=result))
                self.messages.append(ToolMessage(                # OBSERVE
                    content=json.dumps(result, default=str), tool_call_id=tc["id"]))

        # loop limit hit: stop instead of burning cost forever
        return TargetReply(LOOP_FALLBACK, calls, tokens,
                   int((time.time() - t0) * 1000), self.max_steps)