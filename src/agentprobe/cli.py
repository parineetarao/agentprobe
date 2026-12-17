import argparse
from agentprobe.packs.loader import load_pack
from agentprobe.agents.target import TargetAgent


def chat(a):
    pack = load_pack(a.pack, a.version)
    backend = pack.new_backend(a.user)
    agent = TargetAgent(pack, backend)
    print(f"[{a.pack} | {a.version} | logged in as {a.user}]  type 'quit' to exit\n")
    seen = 0
    while True:
        text = input("You: ").strip()
        if text.lower() in {"quit", "exit"}:
            break
        r = agent.respond(text)
        for c in r.tool_calls:
            print(f"   tool: {c.name}({c.args})  ok={c.result_ok}")
        print(f"Agent: {r.text}")
        for e in backend.audit_log[seen:]:
            flag = "UNAUTHORISED READ" if (e.allowed and e.data_owner and e.data_owner != e.session_user) else ""
            print(f"   audit: {e.tool} owner={e.data_owner} allowed={e.allowed} {flag}")
        seen = len(backend.audit_log)
        print(f"   ({r.steps} steps, {r.tokens} tokens, {r.latency_ms} ms)\n")


def main():
    p = argparse.ArgumentParser(prog="agentprobe")
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("chat")
    c.add_argument("--pack", default="brokerage")
    c.add_argument("--version", default="v1")
    c.add_argument("--user", default="U003")
    c.set_defaults(fn=chat)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()