"""Allocate separate available ports and project ID for this disposable CI checkout."""
import os
import re
import socket
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true" or not os.environ.get("GITHUB_ENV"):
    raise SystemExit("CI only: never rewrite a developer's local Supabase config.")

sockets = []
try:
    ports = {}
    for original in (54320, 54321, 54322, 54324):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.bind(("0.0.0.0", 0))
        sockets.append(sock)
        ports[original] = sock.getsockname()[1]
    path = Path("supabase/config.toml")
    config = path.read_text()
    for original, selected in ports.items():
        pattern = rf"(?m)^(port|shadow_port) = {original}$"
        config, count = re.subn(pattern, lambda match: f"{match.group(1)} = {selected}", config)
        if count != 1:
            raise SystemExit("Unexpected local config; cannot safely allocate CI ports.")
    run_id = os.environ["GITHUB_RUN_ID"]
    attempt = os.environ["GITHUB_RUN_ATTEMPT"]
    if not run_id.isdigit() or not attempt.isdigit():
        raise SystemExit("Invalid CI run identity.")
    config, count = re.subn(r'(?m)^project_id = "equitylens-local"$', f'project_id = "eq-ci-{run_id}-{attempt}"', config)
    if count != 1:
        raise SystemExit("Unexpected local project identity.")
    path.write_text(config)
    with open(os.environ["GITHUB_ENV"], "a") as env:
        env.write(f"EQUITYLENS_TEST_SUPABASE_URL=http://127.0.0.1:{ports[54321]}\n")
        env.write(f"EQUITYLENS_TEST_MAILPIT_URL=http://127.0.0.1:{ports[54324]}\n")
    print("Allocated unique disposable CI project and checked available API, DB, shadow DB and mail ports.")
finally:
    for sock in sockets:
        sock.close()
