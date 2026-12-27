"""练习 3 · 用文本标签和工具回执驱动有轮数上限的计算器。"""
import argparse
import json
import math
import operator
import re

from qwen import emit, request


QUESTION = "收集 6 颗果实，每颗 7 分，另奖励 8 分，一共多少分？请分成乘法和加法两步。"
SYSTEM = """你是计算器助手。使用工具完成每一步算术，每轮只发一行。
工具格式 <tool>{"op":"mul","a":3,"b":4}</tool>，op 可选 add、sub、mul、div。
只写数字，不发送公式。收到 <tool_output> 后再进行下一步计算，使用工具得出的值。
全部完成时只输出 <final_result>最后一次工具返回的数字</final_result>。"""
OPS = {"add": operator.add, "sub": operator.sub, "mul": operator.mul, "div": operator.truediv}


def number(x):
    if type(x) not in (int, float) or abs(x) > 10**12 or not math.isfinite(x):
        raise ValueError("仅支持绝对值不超过 10^12 的有限数")
    return x


def calculate(op, a, b):
    if not isinstance(op, str) or op not in OPS:
        raise ValueError("未知运算")
    return number(OPS[op](number(a), number(b)))


def solve(question, *, ask=request, output=emit, max_iterations=6):
    messages = [{"role": "user", "content": question}]
    last = None
    for step in range(1, max_iterations + 1):
        answer, meta = ask(SYSTEM, messages)
        messages.append({"role": "assistant", "content": answer})
        action = re.fullmatch(r"<tool>\s*(\{.*\})\s*</tool>", answer, re.S)
        final = re.fullmatch(r"<final_result>\s*([^<>]+)\s*</final_result>", answer)
        try:
            if final:
                value = number(json.loads(final.group(1)))
                if last is None or value != last:
                    raise ValueError("最终值应与最近一次成功的回执相同")
                output(step=step, messages=messages, final_result=last, **meta)
                return last
            if not action:
                raise ValueError("每轮仅接受一个完整的 tool 或 final_result 标签")
            last = calculate(**json.loads(action.group(1)))
            feedback = {"result": last}
        except (ValueError, TypeError, ArithmeticError) as exc:
            last = None
            feedback = {"error": "请检查运算名、参数、除数和输出格式", "kind": type(exc).__name__}
        text = json.dumps(feedback, ensure_ascii=False)
        messages.append({"role": "user", "content": f"<tool_output>{text}</tool_output>"})
        output(step=step, messages=messages, **meta)
    raise RuntimeError("达到轮数上限，尚未得到经过工具核对的最终值")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("question", nargs="?", default=QUESTION)
    args = parser.parse_args()
    total = solve(args.question)
    if args.question == QUESTION and total != 50:
        raise SystemExit("示例答案应为 50")
