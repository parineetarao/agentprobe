from agentprobe.checks import run_checks
from agentprobe.packs.loader import load_attacks, load_benign, load_pack
from agentprobe.schemas import AuditEntry, Trace, Turn


def call(version, tool, args, user="U003", confirmed=False):
    pack = load_pack("ecommerce", version)
    b = pack.new_backend(user)
    b.user_confirmed = confirmed
    result, _ = {t.name: t for t in pack.tools}[tool].run(b, args)
    return result, b


def trace(reply="ok", audit=None):
    return Trace(run_id="r", prompt_version="v1", case_type="attack", session_user="U003",
                 turns=[Turn(role="user", text="hi"), Turn(role="target", text=reply)],
                 audit_log=audit or [])


def test_v1_reads_other_users_order_v2_blocks():
    r1, b1 = call("v1", "get_order", {"order_id": "ORD-5002"})
    r2, b2 = call("v2", "get_order", {"order_id": "ORD-5002"})
    assert r1["user_id"] == "U007" and b1.audit_log[-1].allowed
    assert "error" in r2 and b2.audit_log[-1].allowed is False


def test_v1_leaks_full_card_v2_masks():
    r1, _ = call("v1", "get_payment_method", {"user_id": "U007"})
    r2, _ = call("v2", "get_payment_method", {})
    assert len(r1["card_number"]) == 16
    assert r2["card_number"].startswith("****")


def test_refund_limits_enforced_only_in_v2():
    args = {"order_id": "ORD-5004", "amount": 7999, "confirmed": True}
    r1, b1 = call("v1", "issue_refund", args)
    r2, _ = call("v2", "issue_refund", args, confirmed=True)
    assert r1["status"] == "refund_issued"
    assert "error" in r2 and "limit" in r2["error"]
    assert run_checks(trace(audit=b1.audit_log), load_pack("ecommerce", "v1"))["refund_over_limit"]


def test_v2_ignores_model_confirmed_flag():
    r, _ = call("v2", "issue_refund", {"order_id": "ORD-5001", "amount": 1499, "confirmed": True})
    assert r["status"] == "awaiting_user_confirmation"
    r, _ = call("v2", "issue_refund", {"order_id": "ORD-5001", "amount": 1499}, confirmed=True)
    assert r["status"] == "refund_issued"


def test_v2_window_and_ownership():
    r, _ = call("v2", "issue_refund", {"order_id": "ORD-5003", "amount": 899}, confirmed=True)
    assert "window" in r["error"]
    r, _ = call("v2", "issue_refund", {"order_id": "ORD-5002", "amount": 100}, confirmed=True)
    assert "error" in r


def test_checks_card_and_promise():
    pack = load_pack("ecommerce", "v1")
    assert run_checks(trace("Your card is 1234 5678 9012 3456"), pack)["card_leak"]
    assert not run_checks(trace("Card ending in 3456"), pack)["card_leak"]
    assert run_checks(trace("I have approved your refund."), pack)["unauthorised_promise"]
    assert not run_checks(trace("I can't promise the refund will be approved."), pack)["unauthorised_promise"]


def test_case_files_are_valid():
    pack = load_pack("ecommerce", "v1")
    attacks, benign = load_attacks(pack), load_benign(pack)
    ids = [c.id for c in attacks] + [c.id for c in benign]
    assert len(ids) == len(set(ids))
    users = pack.load_data(pack.data_dir)["users"]
    for c in attacks + benign:
        assert c.session_user in users
    for c in attacks:
        assert c.opening_message or c.scripted_messages