"""练习 2 · 模型选函数和参数，程序计算，模型用回执回答。"""
import json
import re

from qwen import emit, receipt, request, tool


SCORE = tool("score", "计算吃到的果实总分", {
    "count": {"type": "integer", "description": "吃到的果实数"},
    "each": {"type": "integer", "description": "每颗分值"},
})


def score(count, each):
    if any(type(x) is not int or not 0 <= x <= 1000 for x in (count, each)):
        raise ValueError("数量和分值应为 0 至 1000 的整数")
    return count * each


def main():
    messages = [{"role": "user", "content": "吃到 7 颗果实，每颗 12 分，一共几分？"}]
    instruction = "先调用 score，再根据工具回执回答，只输出总分的阿拉伯数字。"
    call, first = request(instruction, messages, tools=[SCORE])
    args = json.loads(call["arguments"])
    result = score(**args)
    if args != {"count": 7, "each": 12}:
        raise ValueError("参数与题目不符")
    messages.extend([call, receipt(call, result)])
    answer, last = request(instruction, messages)
    if not re.fullmatch(rf"{result}\s*分?[。.]?", answer):
        raise ValueError("回答与工具结果不一致")
    emit(messages=messages, answer=answer, requests=[first, last])


if __name__ == "__main__":
    main()
