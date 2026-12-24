from dotenv import load_dotenv

load_dotenv()

from langfuse import get_client
from langfuse.langchain import CallbackHandler

from agentprobe.llm import get_model

lf = get_client()
print("auth ok:", lf.auth_check())

handler = CallbackHandler()
model = get_model("target", 0.0)
reply = model.invoke("Say hello in five words.", config={"callbacks": [handler]})
print(reply.content)

lf.flush()
print("done - check the Langfuse dashboard, Tracing tab")