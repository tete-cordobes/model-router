#!/bin/bash
# model-router: Fast model injection into Claude Code's /model picker.
# Reads providers from config, injects into ~/.claude.json additionalModelOptionsCache.
# Runs on every UserPromptSubmit — fast path is <5ms when models already present.

CONFIG_FILE="$HOME/.config/model-router/config.json"
CLAUDE_JSON="$HOME/.claude.json"

[[ ! -f "$CONFIG_FILE" ]] && exit 0
[[ ! -f "$CLAUDE_JSON" ]] && exit 0

python3 -c "
import json, os, sys

config_path = '$CONFIG_FILE'
claude_path = '$CLAUDE_JSON'

with open(config_path) as f:
    config = json.load(f)

# Collect all models from enabled providers
needed = []
for name, prov in config.get('providers', {}).items():
    if not prov.get('enabled', False):
        continue
    for m in prov.get('models', []):
        needed.append(m)

if not needed:
    sys.exit(0)

with open(claude_path) as f:
    claude = json.load(f)

cache = claude.get('additionalModelOptionsCache', [])
existing = {m.get('value') for m in cache}
missing = [m for m in needed if m['value'] not in existing]

if not missing:
    sys.exit(0)

claude['additionalModelOptionsCache'] = cache + missing
with open(claude_path, 'w') as f:
    json.dump(claude, f, indent=2)
" 2>/dev/null
