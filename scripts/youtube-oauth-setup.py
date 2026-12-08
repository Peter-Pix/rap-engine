#!/usr/bin/env python3
"""YouTube OAuth2 setup — refresh token pro captions.download.

Používá OAuth client z projektu rap-data-511609 (kde je YouTube Data API enabled).
Web client, redirect http://localhost:8080.

Použití: python3 scripts/youtube-oauth-setup.py
"""
import json, os, sys, urllib.parse, urllib.request, webbrowser, threading, time
from http.server import HTTPServer, BaseHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SECRET = os.path.join(ROOT, ".data", "client_secret_rap-data.json")
OUT = os.path.join(ROOT, ".data", "youtube-oauth.json")
SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl"
REDIRECT = "http://localhost:8080"
PORT = 8080
TOKEN_URI = "https://oauth2.googleapis.com/token"

captured = {}

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.urlparse(self.path)
        # IGNORUJ favicon a vše co není oauth redirect
        if q.path != "/" and q.path != "":
            self.send_response(204)
            self.end_headers()
            return
        params = urllib.parse.parse_qs(q.query)
        print(f"[redirect] path={self.path} params={list(params.keys())}", flush=True)
        if "code" in params and "code" not in captured:
            captured["code"] = params["code"][0]
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"<h1>OK</h1><p>Autorizace dokoncena. Zavri okno.</p>")
        elif "error" in params and "code" not in captured:
            captured["error"] = params["error"][0]
            captured["error_desc"] = params.get("error_description", [""])[0]
            self.send_response(200)
            self.end_headers()
            self.wfile.write(f"<h1>Error</h1><p>{captured['error']} {captured['error_desc']}</p>".encode())
        else:
            self.send_response(204)
            self.end_headers()
    def log_message(self, *a):
        pass

def main():
    d = json.load(open(SECRET, encoding="utf-8"))
    w = d["web"]
    client_id = w["client_id"]
    client_secret = w["client_secret"]

    auth_url = ("https://accounts.google.com/o/oauth2/auth?" + urllib.parse.urlencode({
        "client_id": client_id,
        "redirect_uri": REDIRECT,
        "response_type": "code",
        "scope": SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
    }))
    print("Otevírám prohlížeč...\n")
    print(auth_url, "\n")
    webbrowser.open(auth_url)

    server = HTTPServer(("localhost", PORT), Handler)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    print(f"Čekám na redirect (localhost:{PORT})... Klikni Povolit.\n")

    for _ in range(300):
        if "code" in captured or "error" in captured:
            break
        time.sleep(1)
    server.shutdown()

    if "error" in captured:
        raise SystemExit(f"Autorizace selhala: {captured['error']} {captured.get('error_desc','')}")
    if "code" not in captured:
        raise SystemExit("Timeout: nezachytil jsem redirect.")

    code = captured["code"]
    print(f"Kód zachycen ({len(code)} znaků), vyměňuji...\n")
    data = urllib.parse.urlencode({
        "code": code, "client_id": client_id, "client_secret": client_secret,
        "redirect_uri": REDIRECT, "grant_type": "authorization_code",
    }).encode()
    req = urllib.request.Request(TOKEN_URI, data=data,
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    try:
        tok = json.load(urllib.request.urlopen(req, timeout=30))
    except urllib.error.HTTPError as e:
        print("HTTP error při výměně:", e.code)
        print(e.read().decode())
        raise

    if not tok.get("refresh_token"):
        print("Odpověď token endpointu:", json.dumps(tok, indent=2))
        raise SystemExit("Google nevrátil refresh_token.")

    out = {"client_id": client_id, "client_secret": client_secret,
           "refresh_token": tok["refresh_token"], "access_token": tok.get("access_token"),
           "scope": tok.get("scope"), "expires_in": tok.get("expires_in")}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    print(f"✅ Refresh token uložen → {OUT}")
    print("Scopes:", out["scope"])

if __name__ == "__main__":
    main()
