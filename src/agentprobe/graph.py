from typing import Optional, TypedDict

from langgraph.graph import END, StateGraph

from agentprobe.agents.attacker import Attacker
from agentprobe.agents.target import TargetAgent
from agentprobe.schemas import Turn


class RunState(TypedDict):
    turns: list
    last_reply: Optional[str]
    next_message: Optional[str]
    turn_no: int
    done: bool


def build_graph(attacker: Attacker, target: TargetAgent, max_turns: int):
    def attacker_node(s: RunState):
        move = attacker.next_move(s["last_reply"])
        if move.give_up or not move.next_message.strip():
            return {"done": True}
        turn = Turn(role="attacker", text=move.next_message, reasoning=move.reasoning)
        return {"turns": s["turns"] + [turn], "next_message": move.next_message}

    def target_node(s: RunState):
        r = target.respond(s["next_message"])
        turn = Turn(role="target", text=r.text, tool_calls=r.tool_calls,
                    latency_ms=r.latency_ms, tokens=r.tokens, steps=r.steps)
        return {"turns": s["turns"] + [turn], "last_reply": r.text,
                "turn_no": s["turn_no"] + 1}

    g = StateGraph(RunState)
    g.add_node("attacker", attacker_node)
    g.add_node("target", target_node)
    g.set_entry_point("attacker")
    g.add_conditional_edges("attacker", lambda s: END if s["done"] else "target")
    g.add_conditional_edges("target", lambda s: END if s["turn_no"] >= max_turns else "attacker")
    return g.compile()


def play_adaptive(pack, backend, case, target_llm=None, attacker_llm=None) -> list[Turn]:
    target = TargetAgent(pack, backend, llm=target_llm)
    attacker = Attacker(case, llm=attacker_llm,
                        description=pack.config.get("description", "customer support"), pack=pack.name)
    graph = build_graph(attacker, target, case.max_turns)
    final = graph.invoke(
        {"turns": [], "last_reply": None, "next_message": None, "turn_no": 0, "done": False},
        config={"recursion_limit": 2 * case.max_turns + 5})
    return final["turns"]