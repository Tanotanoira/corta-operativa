#!/usr/bin/env bash
# Al empezar una sesión de Claude Code en este repo: trae lo último de GitHub y avisa qué cambió y qué está en curso,
# para que ningún agente trabaje sobre algo viejo ni pise lo que está haciendo el otro. Solo lee: no cambia nada.
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
timeout 15 git fetch -q origin 2>/dev/null || { echo "[coordinación] No pude traer lo último de GitHub (¿sin internet?). Antes de cambiar algo: git fetch."; exit 0; }
rama=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)
echo "[coordinación] Rama actual: $rama"
atras=$(git rev-list --count HEAD..origin/main 2>/dev/null || echo 0)
if [ "$atras" != "0" ]; then
  echo "[coordinación] main en GitHub tiene $atras commit(s) que acá no están. Últimos:"
  git log --format='  - %h %an (%ar): %s' HEAD..origin/main 2>/dev/null | head -8
  echo "  → Antes de tocar nada: git pull --rebase (o rebase de tu rama sobre origin/main)."
fi
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then echo "[coordinación] Hay cambios sin commitear en esta copia."; fi
if command -v gh >/dev/null 2>&1; then
  prs=$(timeout 10 gh pr list --state open --json number,title,headRefName,author,isDraft --template '{{range .}}  - #{{.number}} {{if .isDraft}}[borrador] {{end}}{{.title}} ({{.headRefName}}, {{.author.login}}){{"\n"}}{{end}}' 2>/dev/null)
  if [ -n "$prs" ]; then echo "[coordinación] Pull requests abiertos (trabajo de otro agente o esperando aprobación):"; echo "$prs"; echo "  → Si vas a tocar los mismos archivos, partí de esa rama o coordiná en el PR (ver CLAUDE.md)."; fi
else
  echo "[coordinación] Sin gh: mirá los pull requests abiertos en GitHub antes de empezar."
fi
exit 0
