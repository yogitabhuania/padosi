"""Help chat: questions from visitors and owners, answered by the Pinecone Assistant from the files uploaded to it.

The API key is read from PINECONE_API_KEY (set in Vercel), never stored in code. The assistant
answers only from its uploaded files, such as the PADOSI owner guide.
"""
import os

ASSISTANT_NAME = os.environ.get("PINECONE_ASSISTANT", "prats")
MAX_TURNS = 12          # earlier messages sent with each question, so follow-ups make sense
MAX_CHARS = 2000        # longest message accepted from the page


class HelpError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


def _key():
    return os.environ.get("PINECONE_API_KEY", "").strip()


def configured():
    return bool(_key())


def ask(messages):
    """messages: [{role: "user"|"assistant", content: str}], oldest first. Returns {answer, sources}."""
    if not configured():
        raise HelpError("The help chat is not connected yet.", 503)
    clean = []
    for m in messages[-MAX_TURNS:]:
        role = m.get("role")
        content = str(m.get("content", "")).strip()[:MAX_CHARS]
        if role in ("user", "assistant") and content:
            clean.append({"role": role, "content": content})
    if not clean or clean[-1]["role"] != "user":
        raise HelpError("Type a question first.", 400)

    from pinecone import Pinecone  # imported here so the rest of the app starts without it

    try:
        pc = Pinecone(api_key=_key())
        resp = pc.assistants.chat(assistant_name=ASSISTANT_NAME, messages=clean, timeout=45)
    except Exception as e:  # network, auth, or an assistant with no files yet
        raise HelpError(f"The help chat could not answer right now ({type(e).__name__}).") from e

    sources = []
    for citation in getattr(resp, "citations", None) or []:
        for ref in citation.references or []:
            name = getattr(ref.file, "name", "") or ""
            pages = list(ref.pages or [])
            label = name + (f", p. {', '.join(map(str, pages))}" if pages else "")
            if label and label not in sources:
                sources.append(label)
    return {"answer": resp.message.content, "sources": sources[:4]}
