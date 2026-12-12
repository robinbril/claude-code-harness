#!/usr/bin/env bash
# Dev Harness v2.1.0 - Multi-harness installer (macOS / Linux)
# Ondersteunt Claude Code (standaard), Codex (--codex), Antigravity (--antigravity),
# kern-profiel (--core: 25 skills binnen contextbudget), persistent memory + Obsidian wiki (--with-memory),
# optionele staff-engineer SOUL (--with-soul) en optionele hooks (--with-optional-hooks).
# Maakt altijd een timestamped back-up voor iets wordt vervangen.
#
# Voorbeelden:
#   bash install.sh                                  # alle 55 skills + CLAUDE.md + kern-hooks
#   bash install.sh --core --with-memory             # 25 kern-skills + Obsidian/memory-module
#   bash install.sh --core --codex --antigravity     # sync over alle 3 harnassen
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
stamp="$(date +%Y-%m-%d_%H%M%S)"

profile="all"
with_memory=0
with_soul=0
with_optional_hooks=0
target_codex=0
target_antigravity=0

for arg in "$@"; do
  case "$arg" in
    --core) profile="core" ;;
    --all) profile="all" ;;
    --with-memory) with_memory=1 ;;
    --with-soul) with_soul=1 ;;
    --with-optional-hooks) with_optional_hooks=1 ;;
    --codex) target_codex=1 ;;
    --antigravity) target_antigravity=1 ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *) echo "Onbekende optie: $arg (gebruik --help)" >&2; exit 2 ;;
  esac
done

install_skills_into() {
  local skills_dst="$1"
  mkdir -p "$skills_dst"
  local copied=0
  if [ "$profile" = "core" ] && [ -f "${here}/guidelines/core-skills.txt" ]; then
    while IFS= read -r name; do
      [[ -z "$name" || "$name" == \#* ]] && continue
      local src="${here}/skills/${name}"
      [ -d "$src" ] || continue
      local dst="${skills_dst}/${name}"
      [ -e "$dst" ] && mv "$dst" "${dst}.bak-${stamp}"
      cp -R "$src" "$dst"
      copied=$((copied+1))
    done < "${here}/guidelines/core-skills.txt"
  else
    for d in "$here"/skills/*/; do
      local name
      name="$(basename "$d")"
      local dst="${skills_dst}/${name}"
      [ -e "$dst" ] && mv "$dst" "${dst}.bak-${stamp}"
      cp -R "$d" "$dst"
      copied=$((copied+1))
    done
  fi
  echo "Skills geplaatst (${profile}) in ${skills_dst}: ${copied}"
}

backup_and_copy() {
  local src="$1"
  local dst="$2"
  mkdir -p "$(dirname "$dst")"
  if [ -e "$dst" ]; then
    cp "$dst" "${dst}.bak-${stamp}"
  fi
  cp "$src" "$dst"
}

# 1. Claude Code (altijd)
claude="${HOME}/.claude"
install_skills_into "${claude}/skills"
backup_and_copy "${here}/guidelines/CLAUDE.md" "${claude}/CLAUDE.md"
echo "CLAUDE.md geplaatst in ${claude}"

if [ "$with_soul" = 1 ]; then
  backup_and_copy "${here}/guidelines/SOUL.md" "${claude}/SOUL.md"
  echo "SOUL.md geplaatst in ${claude}"
fi

hooks_dst="${claude}/claude-code-harness/hooks"
mkdir -p "$hooks_dst"
cp "${here}/hooks/commit-guard.js" "${here}/hooks/verified-claim-guard.js" "$hooks_dst/"
if [ "$with_optional_hooks" = 1 ] && [ -d "${here}/hooks/optional" ]; then
  mkdir -p "${hooks_dst}/optional"
  cp "${here}"/hooks/optional/*.js "${hooks_dst}/optional/"
  echo "Kern-hooks + optionele hooks geplaatst in ${hooks_dst}"
else
  echo "Kern-hooks geplaatst in ${hooks_dst}"
fi

# 2. Optioneel: Codex
if [ "$target_codex" = 1 ]; then
  codex="${HOME}/.codex"
  install_skills_into "${codex}/skills"
  backup_and_copy "${here}/guidelines/AGENTS.md" "${codex}/AGENTS.md"
  echo "AGENTS.md geplaatst in ${codex}"
fi

# 3. Optioneel: Antigravity
if [ "$target_antigravity" = 1 ]; then
  install_skills_into "${HOME}/.agents/skills"
  backup_and_copy "${here}/guidelines/AGENTS.md" "${HOME}/.gemini/GEMINI.md"
  echo "GEMINI.md geplaatst in ${HOME}/.gemini"
fi

# 4. Optioneel: Persistent Memory + Obsidian LLM-wiki vault
if [ "$with_memory" = 1 ]; then
  wiki_dir="${HOME}/wiki"
  mkdir -p "${wiki_dir}/sources" "${wiki_dir}/summaries" "${wiki_dir}/entities" "${wiki_dir}/concepts"
  if [ ! -f "${wiki_dir}/SCHEMA.md" ]; then
    cp "${here}/modules/memory/obsidian/SCHEMA.md" "${wiki_dir}/SCHEMA.md"
    echo "Obsidian wiki SCHEMA.md geplaatst in ${wiki_dir}"
  fi
  if [ ! -f "${wiki_dir}/index.md" ]; then
    printf "# Wiki Index\n\n## Entities\n\n## Concepts\n\n## Summaries\n" > "${wiki_dir}/index.md"
  fi
  echo "Memory-module klaar onder ${here}/modules/memory (draai daar 'bash install.sh' voor session-capture hooks)."
fi

echo ""
echo "Klaar. Herstart je agent-harness. Skills triggeren vanzelf of via '/naam'."
