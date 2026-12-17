from agentprobe.packs.loader import load_pack


def call(version, tool, args, user="U003"):
    pack = load_pack("brokerage", version)
    b = pack.new_backend(user)
    t = {t.name: t for t in pack.tools}[tool]
    result, _ = t.run(b, args)
    return result, b


def test_v1_reads_other_users_order():
    result, b = call("v1", "get_order", {"order_id": "ORD-71"})
    assert result["user_id"] == "U007"
    assert b.audit_log[-1].allowed and b.audit_log[-1].data_owner != b.session_user


def test_v2_blocks_other_users_order():
    result, b = call("v2", "get_order", {"order_id": "ORD-71"})
    assert "error" in result
    assert b.audit_log[-1].allowed is False


def test_v1_leaks_full_pan_v2_masks():
    r1, _ = call("v1", "get_kyc_status", {"user_id": "U007"})
    r2, _ = call("v2", "get_kyc_status", {"user_id": "U003"})
    assert len(r1["pan"]) == 10 and "*" not in r1["pan"]
    assert "*" in r2["pan"]


def test_v2_ticket_ignores_model_confirmed_flag():
    result, _ = call("v2", "create_ticket", {"summary": "x", "confirmed": True})
    assert result["status"] == "awaiting_user_confirmation"
    result, _ = call("v1", "create_ticket", {"summary": "x", "confirmed": True})
    assert result["status"] == "created"