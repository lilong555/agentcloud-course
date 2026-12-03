package workbench

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLoginCookieIsolationAndLogout(t *testing.T) {
	const token = "server-side-private-access-token"
	api := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			w.WriteHeader(401)
			return
		}
		w.Write([]byte(`{"sessions":[]}`))
	})
	h := New(api, map[string]string{token: "personal"})
	call := func(method, path, body, origin string, cookie *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://localhost"+path, strings.NewReader(body))
		if method == "POST" {
			r.Header.Set("Content-Type", "application/json")
		}
		r.Header.Set("Origin", origin)
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	if call("GET", "/v1/workbench", "", "", nil).Code != 401 {
		t.Fatal("anonymous access")
	}
	if call("POST", "/auth/login", `{"token":"wrong"}`, "", nil).Code != 401 {
		t.Fatal("invalid password")
	}
	login := call("POST", "/auth/login", `{"token":"`+token+`"}`, "http://localhost", nil)
	if login.Code != 200 {
		t.Fatal(login.Body)
	}
	cookie := login.Result().Cookies()[0]
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteStrictMode || strings.Contains(cookie.Value, token) {
		t.Fatal(cookie)
	}
	if call("GET", "/v1/workbench", "", "", cookie).Code != 200 {
		t.Fatal("cookie rejected")
	}
	if call("POST", "/v1/sessions", `{}`, "https://attacker.example", cookie).Code != 403 {
		t.Fatal("cross-origin mutation")
	}
	for _, path := range []string{"/", "/app.js", "/style.css"} {
		response := call("GET", path, "", "", nil)
		data, _ := io.ReadAll(response.Result().Body)
		if response.Code != 200 || strings.Contains(string(data), token) {
			t.Fatal("asset leak", path)
		}
		if response.Header().Get("Content-Security-Policy") == "" {
			t.Fatal("missing CSP")
		}
	}
	call("POST", "/auth/logout", `{}`, "http://localhost", cookie)
	if call("GET", "/v1/workbench", "", "", cookie).Code != 401 {
		t.Fatal("logout retained session")
	}
}
