#!/usr/bin/env python3
# Is a Cloudflare top-level concern silently nested inside a wrangler [table]?
# — DEV-STANDARDS §15.
#
# Place at:  scripts/check-wrangler-toplevel.py   (in the ADOPTING repo)
# CI step:   - run: python3 scripts/check-wrangler-toplevel.py
#
#   python3 scripts/check-wrangler-toplevel.py                # wrangler.toml /
#                                                               #   wrangler.jsonc
#                                                               #   in cwd, if present
#   python3 scripts/check-wrangler-toplevel.py path/to/file... # specific files
#
# WHY THIS EXISTS. A TOML `[table]` has no closing delimiter — every key after
# a `[table]` or `[[array]]` header belongs to it until the next header. So a
# key that LOOKS top-level because it sits at column zero after a blank line
# and a comment can silently be absorbed into the preceding table.
#
# Hit twice in one evening: an agent inserted `[observability]` immediately
# before `routes = [...]`, making `routes` a field of `[observability]`.
# `wrangler deploy --dry-run` WARNED about it (`Unexpected fields found in
# observability field: "routes"`) and then printed a bindings table with
# `routes` simply missing. Separately, `resizewizard-api` has had `routes`
# nested inside `[[rules]]` on main for some time (issue #95, fixed elsewhere),
# and there `wrangler deploy --dry-run` passes with NO warning at all.
#
# So wrangler's own warning is inconsistent and cannot be the detector — a
# parser can. This script parses the config the same way TOML/JSONC does and
# asserts each known top-level concern is where it claims to be.
#
# WHY env.* IS SPECIAL, AND HANDLED EXPLICITLY. `[env.dev]` genuinely contains
# `name`, `routes`, `vars`, `d1_databases`, and so on — Wrangler's named
# environments are a real, intentional second home for these keys, one level
# under `env`. So a concern key found at path ['env', '<name>'] is correct, not
# a defect. Anywhere else nested — one level into `[observability]`, one level
# into `[[rules]]`, two levels into `[env.dev.observability]` — is the bug.
#
# WHY IT WALKS TABLE-ARRAY ELEMENTS TOO. `[[rules]]` and `[[migrations]]` are
# arrays of tables; TOML gives each element the same absorption hazard as an
# ordinary table, and the resizewizard-api case IS one — `routes` ended up
# inside the last element of the `[[rules]]` array. A checker that only walked
# dicts and skipped lists would report that repo clean.
#
# Exit codes:
#   0  every file checked, and every top-level concern found is at top level
#      (or under exactly one env name)
#   1  a top-level concern is nested somewhere it should not be
#   2  nothing could be checked — no file found, or a file failed to parse
import json
import sys
from pathlib import Path

# Cloudflare concerns that MUST live at the repo's top level (or repeated,
# correctly, one level under a named [env.<name>]). Not every wrangler key —
# just the ones a silent table-absorption would hide from a deploy.
TOPLEVEL_CONCERNS = {
    "routes", "route", "workers_dev", "main", "name", "account_id",
    "compatibility_date", "compatibility_flags", "custom_domain",
    "observability", "vars", "limits", "placement", "send_metrics",
    "preview_urls", "keep_vars", "logpush", "tail_consumers", "assets",
    "site", "minify", "node_compat", "no_bundle", "define", "alias",
    "build", "dispatch_namespaces", "migrations", "triggers",
}

# Some of the names above are ALSO the name of an ordinary field inside a
# legitimate Wrangler binding collection, by coincidence rather than by the
# absorption bug this script exists to catch. Measured against 15 real
# wrangler configs across the estate (2026-09-22):
#
#   - a `[[routes]]` entry ({ pattern, zone_name, custom_domain }) legitimately
#     carries its OWN `custom_domain` boolean — that is Cloudflare's route
#     schema, not the top-level `custom_domain` setting swallowed;
#   - a `[[ratelimits]]` entry, and a `durable_objects`/`unsafe` `bindings`
#     entry, legitimately carries `name` as the binding's own analytics/DO
#     name — not the Worker's top-level `name` swallowed.
#
# Flagging either would have reported 6 of the 15 real repos as broken with
# nothing wrong. This is a per-container allowlist, not a blanket exemption:
# `routes` swallowed inside `[[rules]]` (the actual resizewizard-api bug) is
# still flagged, because `rules` is not in this map at all.
ALLOWED_NESTED = {
    "routes": {"custom_domain"},
    "ratelimits": {"name"},
    "bindings": {"name"},
}


def strip_jsonc(text):
    """Remove // and /* */ comments from JSONC, respecting string literals.

    A regex comment-stripper is unsafe here (DEV-STANDARDS §15 already learned
    this the hard way on a different file: a glob string containing `/*`
    swallows real content up to the next `*/`). This walks characters instead.
    """
    out = []
    i, n = 0, len(text)
    in_string = False
    escape = False
    while i < n:
        c = text[i]
        if in_string:
            out.append(c)
            if escape:
                escape = False
            elif c == "\\":
                escape = True
            elif c == '"':
                in_string = False
            i += 1
            continue
        if c == '"':
            in_string = True
            out.append(c)
            i += 1
            continue
        if c == "/" and i + 1 < n and text[i + 1] == "/":
            while i < n and text[i] != "\n":
                i += 1
            continue
        if c == "/" and i + 1 < n and text[i + 1] == "*":
            i += 2
            while i + 1 < n and not (text[i] == "*" and text[i + 1] == "/"):
                i += 1
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def strip_trailing_commas(text):
    """JSONC permits a trailing comma before `}` or `]`; json.loads does not."""
    out = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == ",":
            j = i + 1
            while j < n and text[j] in " \t\r\n":
                j += 1
            if j < n and text[j] in "}]":
                i += 1
                continue
        out.append(c)
        i += 1
    return "".join(out)


def parse_file(path):
    text = path.read_text()
    if path.suffix == ".jsonc" or path.name.endswith(".jsonc"):
        return json.loads(strip_trailing_commas(strip_jsonc(text)))
    if path.suffix == ".json":
        return json.loads(text)
    try:
        import tomllib
    except ModuleNotFoundError:
        print(f"{path}: needs Python >= 3.11 for tomllib", file=sys.stderr)
        raise
    return tomllib.loads(text)


def walk(table, path, violations):
    if not isinstance(table, dict):
        return
    for key, value in table.items():
        if key in TOPLEVEL_CONCERNS:
            legit = (path == []) or (len(path) == 2 and path[0] == "env")
            if not legit and path and key in ALLOWED_NESTED.get(path[-1], ()):
                legit = True
            if not legit:
                table_name = ".".join(path) if path else "(root)"
                violations.append((key, table_name))
        child_path = path + [key]
        if isinstance(value, dict):
            walk(value, child_path, violations)
        elif isinstance(value, list):
            for item in value:
                if isinstance(item, dict):
                    walk(item, child_path, violations)


def check_file(path):
    try:
        data = parse_file(path)
    except Exception as e:
        print(f"{path}: could not parse — {e}", file=sys.stderr)
        return None
    violations = []
    walk(data, [], violations)
    return violations


def default_targets():
    targets = []
    for name in ("wrangler.toml", "wrangler.jsonc"):
        p = Path(name)
        if p.is_file():
            targets.append(p)
    return targets


def main(argv):
    if len(argv) > 1:
        targets = [Path(a) for a in argv[1:]]
    else:
        targets = default_targets()

    if not targets:
        print("no wrangler.toml or wrangler.jsonc found", file=sys.stderr)
        return 2

    exit_code = 0
    for path in targets:
        if not path.is_file():
            print(f"{path}: not found", file=sys.stderr)
            exit_code = max(exit_code, 2)
            continue
        violations = check_file(path)
        if violations is None:
            exit_code = max(exit_code, 2)
            continue
        for key, table_name in violations:
            print(
                f"{path}: '{key}' MUST be top-level (or under [env.<name>]), "
                f"but it is nested inside [{table_name}] — a deploy will treat "
                f"it as a field of that table, not as the Cloudflare setting "
                f"named '{key}'.",
                file=sys.stderr,
            )
            exit_code = max(exit_code, 1)
    return exit_code


if __name__ == "__main__":
    sys.exit(main(sys.argv))
