import json
import secrets
import sqlite3
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "dienstplan.db"
TEAMLEAD_USERNAME = "teamleitung"
TEAMLEAD_PASSWORD = "password123"
TEAMLEAD_TOKENS = set()


def db_connect():
  connection = sqlite3.connect(DB_PATH)
  connection.row_factory = sqlite3.Row
  return connection


def init_db():
  with db_connect() as conn:
    conn.executescript(
      """
      CREATE TABLE IF NOT EXISTS employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE
      );

      CREATE TABLE IF NOT EXISTS contracts (
        employee_id INTEGER PRIMARY KEY,
        weekly_hours REAL NOT NULL CHECK(weekly_hours > 0),
        FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'EINGEREICHT',
        FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS mandatory_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        start TEXT NOT NULL,
        end TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sick_leaves (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        start TEXT NOT NULL,
        end TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'AKTIV',
        FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE
      );
      """
    )

    count = conn.execute("SELECT COUNT(*) AS c FROM employees").fetchone()["c"]
    if count == 0:
      seed_names = ["Anna", "Ben", "Can", "Dina", "Emil", "Fatma"]
      for name in seed_names:
        cursor = conn.execute("INSERT INTO employees(name) VALUES (?)", (name,))
        conn.execute(
          "INSERT INTO contracts(employee_id, weekly_hours) VALUES (?, ?)",
          (cursor.lastrowid, 40),
        )
    conn.commit()


def to_dicts(rows):
  return [dict(row) for row in rows]


def get_bootstrap_payload():
  with db_connect() as conn:
    employees = to_dicts(conn.execute("SELECT id, name FROM employees ORDER BY id").fetchall())
    contracts_rows = conn.execute("SELECT employee_id, weekly_hours FROM contracts").fetchall()
    contracts = {str(row["employee_id"]): row["weekly_hours"] for row in contracts_rows}
    requests = to_dicts(
      conn.execute("SELECT id, employee_id, type, date, status FROM requests ORDER BY id DESC").fetchall()
    )
    mandatory = to_dicts(
      conn.execute("SELECT id, title, start, end FROM mandatory_events ORDER BY start").fetchall()
    )
    sick = to_dicts(
      conn.execute(
        "SELECT id, employee_id, type, start, end, status FROM sick_leaves ORDER BY start DESC"
      ).fetchall()
    )

  return {
    "employees": employees,
    "contracts": contracts,
    "requests": requests,
    "mandatoryEvents": mandatory,
    "sickLeaves": sick,
  }


class Handler(BaseHTTPRequestHandler):
  def do_GET(self):
    parsed = urlparse(self.path)
    path = parsed.path
    if path.startswith("/api/"):
      self.handle_api_get(path)
      return
    self.serve_static(path)

  def do_POST(self):
    parsed = urlparse(self.path)
    path = parsed.path
    if not path.startswith("/api/"):
      self.respond_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)
      return
    self.handle_api_post(path)

  def log_message(self, format_, *args):
    return

  def handle_api_get(self, path):
    if path == "/api/bootstrap":
      self.respond_json(get_bootstrap_payload())
      return
    self.respond_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

  def handle_api_post(self, path):
    body = self.read_json_body()
    if body is None:
      return

    if path == "/api/login":
      self.login(body)
      return
    if path == "/api/logout":
      self.logout()
      return
    if path == "/api/requests":
      self.create_request(body)
      return
    if path == "/api/employees":
      if not self.is_teamlead():
        return
      self.create_employee(body)
      return
    if path == "/api/contracts":
      if not self.is_teamlead():
        return
      self.upsert_contract(body)
      return
    if path == "/api/mandatory-events":
      if not self.is_teamlead():
        return
      self.create_mandatory_event(body)
      return
    if path == "/api/sick-leaves":
      if not self.is_teamlead():
        return
      self.create_sick_leave(body)
      return

    self.respond_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

  def read_json_body(self):
    content_length = int(self.headers.get("Content-Length", "0"))
    raw = self.rfile.read(content_length) if content_length > 0 else b"{}"
    try:
      return json.loads(raw.decode("utf-8") or "{}")
    except json.JSONDecodeError:
      self.respond_json({"error": "Invalid JSON"}, HTTPStatus.BAD_REQUEST)
      return None

  def is_teamlead(self):
    auth = self.headers.get("Authorization", "")
    token = auth.replace("Bearer ", "", 1).strip()
    if token in TEAMLEAD_TOKENS:
      return True
    self.respond_json({"error": "Unauthorized"}, HTTPStatus.UNAUTHORIZED)
    return False

  def login(self, body):
    username = (body.get("username") or "").strip()
    password = body.get("password") or ""
    if username == TEAMLEAD_USERNAME and password == TEAMLEAD_PASSWORD:
      token = secrets.token_urlsafe(32)
      TEAMLEAD_TOKENS.add(token)
      self.respond_json({"token": token})
      return
    self.respond_json({"error": "Invalid credentials"}, HTTPStatus.UNAUTHORIZED)

  def logout(self):
    auth = self.headers.get("Authorization", "")
    token = auth.replace("Bearer ", "", 1).strip()
    TEAMLEAD_TOKENS.discard(token)
    self.respond_json({"ok": True})

  def create_employee(self, body):
    name = (body.get("name") or "").strip()
    if not name:
      self.respond_json({"error": "Name is required"}, HTTPStatus.BAD_REQUEST)
      return

    with db_connect() as conn:
      try:
        cursor = conn.execute("INSERT INTO employees(name) VALUES (?)", (name,))
      except sqlite3.IntegrityError:
        self.respond_json({"error": "Employee already exists"}, HTTPStatus.CONFLICT)
        return
      conn.execute(
        "INSERT INTO contracts(employee_id, weekly_hours) VALUES (?, ?)",
        (cursor.lastrowid, 40),
      )
      conn.commit()
      employee = conn.execute(
        "SELECT id, name FROM employees WHERE id = ?", (cursor.lastrowid,)
      ).fetchone()

    self.respond_json({"employee": dict(employee)}, HTTPStatus.CREATED)

  def upsert_contract(self, body):
    employee_id = body.get("employeeId")
    weekly_hours = body.get("hours")
    try:
      employee_id = int(employee_id)
      weekly_hours = float(weekly_hours)
    except (TypeError, ValueError):
      self.respond_json({"error": "Invalid employeeId or hours"}, HTTPStatus.BAD_REQUEST)
      return
    if weekly_hours <= 0:
      self.respond_json({"error": "hours must be > 0"}, HTTPStatus.BAD_REQUEST)
      return

    with db_connect() as conn:
      exists = conn.execute("SELECT id FROM employees WHERE id = ?", (employee_id,)).fetchone()
      if not exists:
        self.respond_json({"error": "Employee not found"}, HTTPStatus.NOT_FOUND)
        return
      conn.execute(
        """
        INSERT INTO contracts(employee_id, weekly_hours)
        VALUES (?, ?)
        ON CONFLICT(employee_id) DO UPDATE SET weekly_hours = excluded.weekly_hours
        """,
        (employee_id, weekly_hours),
      )
      conn.commit()

    self.respond_json({"ok": True})

  def create_request(self, body):
    employee_id = body.get("employeeId")
    request_type = (body.get("type") or "").strip()
    date = (body.get("date") or "").strip()
    if not employee_id or not request_type or not date:
      self.respond_json({"error": "employeeId, type and date are required"}, HTTPStatus.BAD_REQUEST)
      return

    try:
      employee_id = int(employee_id)
      datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
      self.respond_json({"error": "Invalid date or employeeId"}, HTTPStatus.BAD_REQUEST)
      return

    with db_connect() as conn:
      exists = conn.execute("SELECT id FROM employees WHERE id = ?", (employee_id,)).fetchone()
      if not exists:
        self.respond_json({"error": "Employee not found"}, HTTPStatus.NOT_FOUND)
        return
      conn.execute(
        "INSERT INTO requests(employee_id, type, date, status) VALUES (?, ?, ?, 'EINGEREICHT')",
        (employee_id, request_type, date),
      )
      conn.commit()
    self.respond_json({"ok": True}, HTTPStatus.CREATED)

  def create_mandatory_event(self, body):
    title = (body.get("title") or "").strip()
    start = (body.get("start") or "").strip()
    end = (body.get("end") or "").strip()
    if not title or not start or not end:
      self.respond_json({"error": "title, start and end are required"}, HTTPStatus.BAD_REQUEST)
      return
    with db_connect() as conn:
      conn.execute(
        "INSERT INTO mandatory_events(title, start, end) VALUES (?, ?, ?)",
        (title, start, end),
      )
      conn.commit()
    self.respond_json({"ok": True}, HTTPStatus.CREATED)

  def create_sick_leave(self, body):
    employee_id = body.get("employeeId")
    leave_type = (body.get("type") or "").strip()
    start = (body.get("start") or "").strip()
    end = (body.get("end") or "").strip()
    if not employee_id or not leave_type or not start or not end:
      self.respond_json(
        {"error": "employeeId, type, start and end are required"},
        HTTPStatus.BAD_REQUEST,
      )
      return

    try:
      employee_id = int(employee_id)
      datetime.strptime(start, "%Y-%m-%d")
      datetime.strptime(end, "%Y-%m-%d")
    except ValueError:
      self.respond_json({"error": "Invalid values"}, HTTPStatus.BAD_REQUEST)
      return

    with db_connect() as conn:
      exists = conn.execute("SELECT id FROM employees WHERE id = ?", (employee_id,)).fetchone()
      if not exists:
        self.respond_json({"error": "Employee not found"}, HTTPStatus.NOT_FOUND)
        return
      conn.execute(
        """
        INSERT INTO sick_leaves(employee_id, type, start, end, status)
        VALUES (?, ?, ?, ?, 'AKTIV')
        """,
        (employee_id, leave_type, start, end),
      )
      conn.commit()
    self.respond_json({"ok": True}, HTTPStatus.CREATED)

  def serve_static(self, path):
    if path in ("/", "/index.html"):
      return self.serve_file("index.html", "text/html; charset=utf-8")
    if path == "/style.css":
      return self.serve_file("style.css", "text/css; charset=utf-8")
    if path == "/app.js":
      return self.serve_file("app.js", "application/javascript; charset=utf-8")
    self.respond_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

  def serve_file(self, filename, content_type):
    file_path = BASE_DIR / filename
    if not file_path.exists():
      self.respond_json({"error": "File not found"}, HTTPStatus.NOT_FOUND)
      return
    content = file_path.read_bytes()
    self.send_response(HTTPStatus.OK)
    self.send_header("Content-Type", content_type)
    self.send_header("Content-Length", str(len(content)))
    self.end_headers()
    self.wfile.write(content)

  def respond_json(self, payload, status=HTTPStatus.OK):
    body = json.dumps(payload).encode("utf-8")
    self.send_response(status)
    self.send_header("Content-Type", "application/json; charset=utf-8")
    self.send_header("Content-Length", str(len(body)))
    self.end_headers()
    self.wfile.write(body)


def run():
  init_db()
  server = ThreadingHTTPServer(("127.0.0.1", 8000), Handler)
  print("Server gestartet: http://127.0.0.1:8000")
  server.serve_forever()


if __name__ == "__main__":
  run()
