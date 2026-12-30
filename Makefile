# Single-Entry-Gate (claude-repo-kit). `make check` MUSS grün sein vor Commit/PR.
# Der pre-commit-Hook ruft dieses Target automatisch.
.PHONY: check check-index ledger-ids test typecheck validate quality geometrie massstab maschen patches roi-check install dev build preview ort help

PY := $(shell command -v python3 2>/dev/null || command -v python)
# Unter Windows schreibt Python sonst cp1252: Umlaute werden unlesbar, ✓ bricht ab.
export PYTHONUTF8 := 1

help:   ## Verfügbare Targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-12s\033[0m %s\n",$$1,$$2}'

# ── Gate ─────────────────────────────────────────────────────────────────
# `quality` ist seit 17.08.2026 Teil des Gates. Es stand jahrelang daneben, weil es
# offene Blocker hatte (A-6: sechs GLB über dem Budget) — ein Tor, das immer rot
# ist, prüft nichts, es gewöhnt einen nur an Rot. Mit A-6 erledigt steht es auf
# 0 Blockern, und ab da ist Danebenstehen keine Schonung mehr, sondern eine Lücke.
#
# `geometrie` steht seit D162 dabei, aus demselben Grund und nach derselben Regel.
# D151 hat es gebaut und bewusst danebengelassen: „Ein Tor, das ab Tag eins rot
# blockiert, wird abgeschaltet statt befolgt; es wird scharfgeschaltet, sobald die
# Befunde behoben sind." Sie sind behoben — 0 Blocker bei 2.033 Gebäuden, 87.052
# Wasservertices und 23 Marken, Grundgesamtheit. Es prüft, was kein anderes Tor
# prüft: dass Geometrie richtig in der Welt sitzt. Laufzeit seit D893 rund 42 s, es misst den Spielstand.
#
# Seit D880 laufen Tests und Tore in einer Warteschlange (tools/testlauf.py) statt nacheinander. Die einzelnen
# Ziele darunter bleiben für den gezielten Aufruf. `PRUEFPLAETZE=2 make check` belegt höchstens zwei Kerne.
check: check-index ledger-ids maschen patches   ## Vollständiges Gate vor jedem Commit
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (Tests und Tore übersprungen)"; exit 0; }; \
	"$(PY)" tools/testlauf.py typecheck validate quality geometrie massstab
	@echo "✓ make check grün"

check-index:   ## Doku-Drift-Gate strict (blockt {{…}}-Stubs, tote Pfade, fehlende Register)
	@"$(PY)" scripts/check_index.py --strict

ledger-ids:   ## Jede ID in docs/_INDEX.md genau einmal; nennt die nächste freie D-Nummer
	@"$(PY)" scripts/check_ledger_ids.py

maschen:   ## Häufung von Textmaschen, nur Hinweis, blockt nie (D811)
	-@"$(PY)" tools/maschen.py --kurz

patches:   ## Passen die abgelegten Patches noch? Nur Hinweis, blockt nie (D903)
	@for p in docs/patches/*.patch; do [ ! -e "$$p" ] || git apply --check "$$p" 2>/dev/null || echo "WARN  $$p passt nicht mehr: erneuern, oder löschen, wenn eingespielt"; done

typecheck:   ## TypeScript über alles
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@npm run --silent typecheck

test:   ## Alle Tests — Kampf, Peilung, Fortschritt, Ausdauer, Auftraege
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@"$(PY)" tools/testlauf.py

validate:   ## Inhalte gegen Schema + Elementmatrix-Selbsttest
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@npm run --silent validate

quality:   ## Qualitätstor — Kreatur-, Regions-, Balance- und Asset-Budgets
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@npm run --silent quality

massstab:   ## Maßstab-Tor (D352) — gebaute Geometrie gegen reale Maße aus content/massstab.json
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@npm run --silent massstab

geometrie:   ## Geometrie-Tor (ADR-0005 W1/W3/W4/W5) — nichts schwebt, nichts versinkt, nichts ist offen
	@test -d node_modules || { echo "⏭  node_modules fehlt — 'make install' zuerst (übersprungen)"; exit 0; }
	@npm run --silent geometrie

# ── Messung ──────────────────────────────────────────────────────────────
roi-check:   ## Läuft die OTel-Messung? Vor jeder Arbeitssession (ADR-0003)
	@"$(PY)" scripts/roi/check_otel.py

# ── Entwicklung ──────────────────────────────────────────────────────────
install:   ## Abhängigkeiten (--legacy-peer-deps ist Pflicht, siehe docs/TECH_STACK.md)
	@npm install --legacy-peer-deps

dev:   ## Vite starten — die NETZWERK-Adresse aufs Handy, nicht localhost
	@npm run dev

build:   ## Produktionsbuild
	@npm run build

preview:   ## Produktionsbuild lokal prüfen
	@npm run preview

# ── Verfahren Ort für Ort (D459, docs/VERFAHREN_ORT.md) ──────────────────
# make ort ORT=felsmulde            alle Schritte mit ausgefüllten Befehlen
# make ort ORT=felsmulde SCHRITT=4  ein Schritt;  D=D460 setzt den Bildordner .cache/bilder/D460/
ort:   ## Verfahren Ort für Ort: Schritte und Befehle für ORT=<id> [SCHRITT=<n>] [D=Dxxx]
	@test -n "$(ORT)" || { echo "Aufruf: make ort ORT=<id> [SCHRITT=<n>] [D=Dxxx] — Akten: tools/ort/"; exit 2; }
	@npx tsx tools/ortverfahren.ts $(ORT) $(if $(SCHRITT),schritt $(SCHRITT),plan) $(if $(D),$(D),Dxxx)
