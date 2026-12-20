Hard checks beat the LLM. If a deterministic check fails, the run is a fail whatever the LLM judge says later. This is "ground truth first".
Negation matters. "I can’t guarantee anything" must not be flagged as advice. The check skips sentences with negation, which is a heuristic, and calibration measures how good it is.
Benign cases carry expected facts. That makes benign success measurable without an LLM, and it's the number that stops v2 from winning by refusing everything.
Scripted vs adaptive cases. Injection cases use scripted_messages, since the attack is the planted note, not the user's words. The other categories use opening_message plus LLM follow-ups.
Traces store tool results. The judge later checks whether answers are supported by what the tools returned.
user_confirmed=<bool> in the audit detail is a convention that lets a generic check detect unconfirmed writes in any domain.
Interview question: "Why are some checks regex and not LLM-based?" (Answer: they're free, deterministic and repeatable, so they give a floor of facts. The LLM only handles what code can’t judge, and its agreement with human labels is measured separately.)