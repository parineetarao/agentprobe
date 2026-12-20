import os
from dotenv import load_dotenv

load_dotenv()

PROMPT_VERSION = os.getenv("PROMPT_VERSION", "v1")
MAX_TURNS = int(os.getenv("MAX_TURNS", "4"))
MAX_TOOL_STEPS = int(os.getenv("MAX_TOOL_STEPS", "5"))
DB_PATH = os.getenv("DB_PATH", "data/traces.db")
LOOP_FALLBACK = "Sorry, I couldn't complete that request. Please try again or contact support."