"""cannlab 上的 Responses 客户端，只接受文本与公开的函数调用。"""
import http.client
import json
import time


MODEL = "Qwen4-35B-A3B"


def request(instructions, messages, *, tools=(), limit=512):
    payload = {
        "model": MODEL, "instructions": instructions, "input": messages,
        "temperature": 0, "max_output_tokens": limit, "store": False,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    if tools:
        payload.update(tools=list(tools), tool_choice="required", parallel_tool_calls=False)
    conn = http.client.HTTPConnection("127.0.0.1", 18440, timeout=150)
    start = time.monotonic()
    try:
        conn.request("POST", "/v1/responses", json.dumps(payload).encode(),
                     {"Content-Type": "application/json"})
        res = conn.getresponse()
        if res.status != 200:
            raise RuntimeError(f"cannlab 返回 HTTP {res.status}")
        data = json.load(res)
    finally:
        conn.close()
    if data.get("status") != "completed" or data.get("model") != MODEL:
        raise ValueError("需由指定模型完整响应，当前轮次停止")
    meta = {"model": MODEL, "ms": round((time.monotonic() - start) * 1000),
            "tokens": (data.get("usage") or {}).get("total_tokens")}
    public = [item for item in data["output"] if item["type"] in ("function_call", "message")]
    if tools:
        if len(public) != 1 or public[0]["type"] != "function_call":
            raise ValueError("本轮需要一次工具调用")
        call = {k: public[0][k] for k in ("type", "call_id", "name", "arguments")}
        if call["name"] not in {tool["name"] for tool in tools}:
            raise ValueError("本轮未开放该工具")
        return call, meta
    answer = "".join(part["text"] for item in public if item["type"] == "message"
                     for part in item["content"] if part["type"] == "output_text").strip()
    if not answer:
        raise ValueError("缺少最终文本")
    return answer, meta


def tool(name, description, properties):
    return {
        "type": "function", "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties,
                       "required": list(properties), "additionalProperties": False},
    }


def receipt(call, value):
    return {"type": "function_call_output", "call_id": call["call_id"],
            "output": json.dumps(value, ensure_ascii=False)}


def emit(**values):
    print(json.dumps(values, ensure_ascii=False), flush=True)
