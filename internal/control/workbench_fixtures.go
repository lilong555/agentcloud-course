package control

// Task fixtures give every work item its own source and independent tests.
// The empty template preserves tasks created before template selection existed.
type workbenchFixture struct {
	ID                   string `json:"id"`
	Title                string `json:"title"`
	Prompt               string `json:"prompt"`
	broken, fixed, tests string
}

func workbenchTemplates() []workbenchFixture {
	return []workbenchFixture{
		{ID: "billing", Title: "修复计费边界", Prompt: "修复按分钟计费逻辑：不足一分钟向上取整，零时长免费；运行测试确认。",
			broken: "def charge(seconds, rate):\n    return (seconds // 60) * rate\n",
			fixed:  "def charge(seconds, rate):\n    return ((seconds + 59) // 60) * rate\n",
			tests:  "import unittest\nfrom solution import charge\n\nclass BillingTests(unittest.TestCase):\n    def test_partial(self):\n        self.assertEqual(charge(61, 2), 4)\n    def test_zero(self):\n        self.assertEqual(charge(0, 2), 0)\n    def test_exact(self):\n        self.assertEqual(charge(120, 2), 4)\n"},
		{ID: "pagination", Title: "修复接口分页", Prompt: "修复分页偏移：页码从 1 开始，尾页和越界页返回正确列表；运行测试确认。",
			broken: "def page(items, number, size):\n    start = number * size\n    return items[start:start + size]\n",
			fixed:  "def page(items, number, size):\n    start = (number - 1) * size\n    return items[start:start + size]\n",
			tests:  "import unittest\nfrom solution import page\n\nclass PaginationTests(unittest.TestCase):\n    def test_first(self):\n        self.assertEqual(page([1, 2, 3, 4, 5], 1, 2), [1, 2])\n    def test_tail(self):\n        self.assertEqual(page([1, 2, 3, 4, 5], 3, 2), [5])\n    def test_beyond(self):\n        self.assertEqual(page([1, 2], 3, 2), [])\n"},
		{ID: "logs", Title: "修复日志清洗", Prompt: "修复日志清洗：去掉首尾空白、过滤空行，并保留有效行顺序；运行测试确认。",
			broken: "def clean_lines(lines):\n    return [line for line in lines if line]\n",
			fixed:  "def clean_lines(lines):\n    return [line.strip() for line in lines if line.strip()]\n",
			tests:  "import unittest\nfrom solution import clean_lines\n\nclass LogTests(unittest.TestCase):\n    def test_whitespace(self):\n        self.assertEqual(clean_lines(['  ok  ', '  ', '\\n']), ['ok'])\n    def test_order(self):\n        self.assertEqual(clean_lines([' first ', 'second']), ['first', 'second'])\n    def test_empty(self):\n        self.assertEqual(clean_lines([]), [])\n"},
		{ID: "average", Title: "修复平均值计算", Prompt: "修复 Python 示例项目中的平均值计算，并运行测试确认结果。", broken: demoBroken, fixed: demoFixed, tests: demoTests},
	}
}

func taskFixture(id string) (workbenchFixture, bool) {
	if id == "" {
		id = "average"
	}
	for _, fixture := range workbenchTemplates() {
		if fixture.ID == id {
			return fixture, true
		}
	}
	return workbenchFixture{}, false
}

func workbenchEvent(kind string) bool {
	switch kind {
	case "session.queued", "session.admitted", "task.started", "model.dispatching", "model.completed", "lifecycle.suspend.completed", "lifecycle.resume.completed", "tool.queued", "tool.started", "tool.completed", "tool.canceled", "tool.outcome_unknown":
		return true
	}
	return false
}
