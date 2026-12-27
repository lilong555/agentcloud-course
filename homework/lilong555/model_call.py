"""练习 1 · 验证模型、请求和文本响应。"""
from qwen import emit, request


def main():
    question = "用一句话说明怎样测试一款小游戏的重新开局功能。"
    answer, meta = request("你是网页游戏测试员，请用中文简短回答。",
                           [{"role": "user", "content": question}])
    emit(question=question, answer=answer, **meta)


if __name__ == "__main__":
    main()
