// Package workbench serves the embedded browser application with short-lived,
// HttpOnly login sessions. Coordinator credentials stay on the server.
package workbench

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"io/fs"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

//go:embed web/*
var assets embed.FS

type login struct {
	token   string
	expires time.Time
}
type Handler struct {
	api      http.Handler
	tokens   map[string]string
	mu       sync.Mutex
	sessions map[string]login
	files    http.Handler
}

func New(api http.Handler, tokens map[string]string) *Handler {
	root, _ := fs.Sub(assets, "web")
	return &Handler{api: api, tokens: tokens, sessions: map[string]login{}, files: http.FileServer(http.FS(root))}
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func deny(w http.ResponseWriter, status int, message string) {
	reply(w, status, map[string]any{"error": map[string]string{"message": message}})
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
	if r.Method != "GET" && r.Method != "HEAD" {
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			deny(w, 415, "操作需要 JSON 请求")
			return
		}
		origin := r.Header.Get("Origin")
		if origin != "" {
			u, err := url.Parse(origin)
			if err != nil || u.Host != r.Host || (u.Scheme != "http" && u.Scheme != "https") {
				deny(w, 403, "请从工作台页面提交操作")
				return
			}
		}
		if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			deny(w, 403, "请从工作台页面提交操作")
			return
		}
	}
	if r.URL.Path == "/auth/login" && r.Method == "POST" {
		var input struct {
			Token string `json:"token"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&input) != nil {
			deny(w, 400, "请输入访问口令")
			return
		}
		valid := false
		for token := range h.tokens {
			valid = subtle.ConstantTimeCompare([]byte(token), []byte(input.Token)) == 1 || valid
		}
		if !valid {
			deny(w, 401, "访问口令有误，请核对启动终端中的口令")
			return
		}
		var random [32]byte
		if _, err := rand.Read(random[:]); err != nil {
			deny(w, 500, "登录暂时不可用")
			return
		}
		id := hex.EncodeToString(random[:])
		h.mu.Lock()
		for key, entry := range h.sessions {
			if time.Now().After(entry.expires) {
				delete(h.sessions, key)
			}
		}
		if cookie, err := r.Cookie("agentcloud_session"); err == nil {
			delete(h.sessions, cookie.Value)
		}
		if len(h.sessions) >= 1024 {
			h.mu.Unlock()
			deny(w, 429, "登录会话已满")
			return
		}
		h.sessions[id] = login{token: input.Token, expires: time.Now().Add(12 * time.Hour)}
		h.mu.Unlock()
		http.SetCookie(w, &http.Cookie{Name: "agentcloud_session", Value: id, Path: "/", HttpOnly: true, Secure: r.TLS != nil, SameSite: http.SameSiteStrictMode, MaxAge: 43200})
		reply(w, 200, map[string]bool{"authenticated": true})
		return
	}
	if r.URL.Path == "/auth/logout" && r.Method == "POST" {
		if cookie, err := r.Cookie("agentcloud_session"); err == nil {
			h.mu.Lock()
			delete(h.sessions, cookie.Value)
			h.mu.Unlock()
		}
		http.SetCookie(w, &http.Cookie{Name: "agentcloud_session", Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: -1})
		reply(w, 200, map[string]bool{"authenticated": false})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/v1/") || r.URL.Path == "/readyz" || r.URL.Path == "/healthz" {
		if r.Header.Get("Authorization") == "" {
			if cookie, err := r.Cookie("agentcloud_session"); err == nil {
				h.mu.Lock()
				entry, ok := h.sessions[cookie.Value]
				h.mu.Unlock()
				if ok && time.Now().Before(entry.expires) {
					r = r.Clone(r.Context())
					r.Header.Set("Authorization", "Bearer "+entry.token)
				}
			}
		}
		h.api.ServeHTTP(w, r)
		return
	}
	if r.Method == "GET" || r.Method == "HEAD" {
		switch r.URL.Path {
		case "/", "/app.js", "/style.css", "/favicon.svg":
			h.files.ServeHTTP(w, r)
			return
		}
	}
	http.NotFound(w, r)
}
