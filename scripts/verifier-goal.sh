#!/usr/bin/env bash
# Vérificateur du /goal Cockpit Namib. Contrat fixé par Tibxla : aucun agent ne modifie ce fichier.
# Affiche un verdict OK/KO par critère, puis « GOAL ATTEINT » si tout est OK.
set -u
cd "$(dirname "$0")/.."
REPO="Tibxla/cockpit-namib"
URL="https://tibxla.github.io/cockpit-namib/"
ko=0
verdict() { if [ "$2" = 0 ]; then echo "OK  $1"; else echo "KO  $1 :: $3"; ko=1; fi; }
mkdir -p data/tmp

# C1 : installation, types, tests unitaires et build
( [ -f package.json ] && npm ci --silent && npx tsc --noEmit && npm run build --silent ) >data/tmp/verif-build.log 2>&1
verdict "C1 npm ci, tsc --noEmit et build passent" $? "voir data/tmp/verif-build.log"

# C2 : au moins 40 tests unitaires Vitest, tous verts
npx vitest run --reporter=json --outputFile=data/tmp/vitest.json >/dev/null 2>&1
r=$?; n=$(jq '.numPassedTests // 0' data/tmp/vitest.json 2>/dev/null || echo 0); f=$(jq '.numFailedTests // 0' data/tmp/vitest.json 2>/dev/null || echo 0)
[ "$r" = 0 ] && [ "$n" -ge 40 ] && [ "$f" = 0 ]
verdict "C2 ≥ 40 tests Vitest verts" $? "$n verts, $f en échec"

# C3 : tests de bout en bout Playwright verts (parcours des trois volets)
( grep -q '"e2e"' package.json && npm run e2e --silent ) >data/tmp/verif-e2e.log 2>&1
verdict "C3 npm run e2e passe" $? "voir data/tmp/verif-e2e.log"

# C4 : poids total du build ≤ 500 Kio (éco-conception)
k=$(du -sk dist 2>/dev/null | cut -f1); k=${k:-99999}
[ "$k" -le 500 ]
verdict "C4 dist ≤ 500 Kio" $? "$k Kio"

# C5 : démo en ligne à jour (dernier déploiement Pages réussi sur le HEAD de main)
sha=$(git rev-parse origin/main 2>/dev/null)
dep=$(gh run list -R "$REPO" --workflow pages.yml --branch main --limit 1 --json headSha,conclusion --jq '.[0] | "\(.headSha) \(.conclusion)"' 2>/dev/null)
code=$(curl -s -o data/tmp/page.html -w '%{http_code}' "$URL")
[ "$dep" = "$sha success" ] && [ "$code" = 200 ] && grep -q 'manifest' data/tmp/page.html
verdict "C5 démo en ligne, PWA, déployée sur le HEAD" $? "déploiement='$dep', http=$code"

# C6 : README avec correspondance aux trois volets et au moins 3 captures
r=0; msg=""
for h in "## Correspondance avec le sujet" "## Lancer en local"; do grep -q "^$h" README.md || { r=1; msg="$msg '$h'"; }; done
for v in "Check-list" "Cockpit" "Télé-assistance"; do grep -qi "$v" README.md || { r=1; msg="$msg volet:$v"; }; done
c=$(grep -oE 'docs/captures/[^) ]+\.png' README.md | sort -u | while read -r p; do [ -f "$p" ] && echo "$p"; done | wc -l)
[ "$c" -ge 3 ] || { r=1; msg="$msg captures=$c"; }
grep -qi "en cours pendant la nuit" README.md && { r=1; msg="$msg bandeau-travail-en-cours"; }
verdict "C6 README complet avec ≥ 3 captures" $r "manque :$msg"

# C7 : tag v1-sans-greenskill poussé et au moins une PR greenskill/* fusionnée
tag=$(git ls-remote --tags origin v1-sans-greenskill 2>/dev/null | wc -l)
prs=$(gh pr list -R "$REPO" --state merged --json headRefName --jq '[.[] | select(.headRefName | startswith("greenskill/"))] | length' 2>/dev/null || echo 0)
[ "$tag" -ge 1 ] && [ "${prs:-0}" -ge 1 ]
verdict "C7 tag v1-sans-greenskill et ≥ 1 PR greenskill/* fusionnée" $? "tag=$tag, PR=$prs"

# C8 : dépôt propre, poussé, sans PR ouverte, sans fuite
git fetch -q origin 2>/dev/null
fuite=$(git grep -nE '/home/|@gmail\.com|Claude-Session' -- . ':!scripts/verifier-goal.sh' ':!AGENTS.md' 2>/dev/null | wc -l)
ouvertes=$(gh pr list -R "$REPO" --state open --json number --jq length 2>/dev/null || echo 99)
[ -z "$(git status --porcelain)" ] && [ "$(git rev-parse HEAD)" = "$sha" ] && [ "$(git branch --show-current)" = main ] && [ "$ouvertes" -eq 0 ] && [ "$fuite" -eq 0 ]
verdict "C8 main propre et poussé, 0 PR ouverte, 0 fuite" $? "modifs=$(git status --porcelain | wc -l), PR ouvertes=$ouvertes, fuites=$fuite"

# C9 : journal tenu
n=$(grep -c '^| [0-9]' JOURNAL.md 2>/dev/null || echo 0)
[ "$n" -ge 15 ]
verdict "C9 JOURNAL.md ≥ 15 entrées" $? "$n entrées"

echo "Heure : $(TZ=Europe/Paris date '+%d/%m %H:%M')"
if [ "$ko" = 0 ]; then echo "GOAL ATTEINT"; else echo "GOAL NON ATTEINT"; fi
exit "$ko"
