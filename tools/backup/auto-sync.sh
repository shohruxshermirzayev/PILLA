#!/usr/bin/env bash
# PILLA avtomatik GitHub zaxirasi (docs/development-workflow.md §3).
#
# Har bir ishchi papka (worktree) holati — commit qilinmagan va yangi fayllar bilan birga — alohida zaxira branch'iga
# yoziladi va GitHub'ga yuboriladi. Joriy branch, staging (index) va fayllarga TEGMAYDI: snapshot vaqtinchalik index
# va `git commit-tree` bilan yasaladi. Zaxira commit'ining ikkinchi ota-onasi — papkaning HEAD'i: push qilinmagan
# lokal commit'lar ham GitHub'ga tushadi.
#
#   auto-sync.sh            — barcha papkalar (sozlama: $CONFIG), sokinlik kutiladi
#   auto-sync.sh --now      — sokinlik kutilmaydi (qo'lda yoki Claude vazifasi oxirida)
#   auto-sync.sh --status   — har papka uchun oxirgi natija
#
# Xavfsizlik: .gitignore + qo'shimcha taqiqlangan yo'llar ($DENY_PATHS) hech qachon snapshot'ga kirmaydi; o'zgargan
# fayllarda maxfiy kalitga o'xshash matn topilsa snapshot TO'XTATILADI va xabar beriladi. Faqat fast-forward push
# (hech qachon --force). main/develop/preview'ga hech narsa yozilmaydi — faqat backup/auto-sync* branch'lari.
set -uo pipefail
umask 077

STATE_DIR="${PILLA_SYNC_STATE:-$HOME/Library/Application Support/PILLA/auto-sync}"
CONFIG="${PILLA_SYNC_CONFIG:-$STATE_DIR/worktrees.conf}"
LOG="${PILLA_SYNC_LOG:-$HOME/Library/Logs/pilla-auto-sync.log}"
QUIET_SECONDS="${PILLA_SYNC_QUIET:-120}"      # oxirgi o'zgarishdan keyin shuncha soniya sokinlik bo'lsin
MAX_FILE_BYTES="${PILLA_SYNC_MAX_BYTES:-20000000}" # kattaroq fayl zaxiraga kirmaydi (GitHub cheklovi 100 MB)
REMOTE="${PILLA_SYNC_REMOTE:-origin}"
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export GIT_TERMINAL_PROMPT=0
export GIT_OPTIONAL_LOCKS=0   # git status haqiqiy index'ni qulflamasin (dasturchining commit'i bilan to'qnashmaslik uchun)

# .gitignore'dan tashqari: yo'l nomi bo'yicha hech qachon zaxiralanmaydigan fayllar (kengaytirilgan regex).
DENY_PATHS='(^|/)\.env($|\.)|(^|/)\.env[^/]*$|\.pem$|\.key$|\.p12$|\.pfx$|(^|/)id_(rsa|ed25519|ecdsa)|(^|/)secrets?/|-secret\.txt$|(^|/)iso-test-env\.sh$|(^|/)main-accounts\.txt$|\.dump$|\.sql\.gz$|\.sqlite3?$|\.tar\.gpg$|(^|/)backups/|(^|/)content-inbox/|(^|/)node_modules/|(^|/)\.next/'
ALLOW_PATHS='(^|/)\.env\.example$'
# O'zgargan fayllar ichida izlanadigan maxfiy kalit ko'rinishlari.
SECRET_RE='sb_secret_[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{20,}'
SECRET_ALLOW='sb_secret_namuna'

mkdir -p "$STATE_DIR" "$(dirname "$LOG")"
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }
notify() { # macOS bildirishnomasi (ovozsiz); terminalda ham chiqadi
  /usr/bin/osascript -e "display notification \"${2//\"/\'}\" with title \"PILLA zaxira\" subtitle \"${1//\"/\'}\"" >/dev/null 2>&1 || true
  [ -t 1 ] && echo "[$1] $2"
}

mode="${1:-}"
if [ "$mode" = "--status" ]; then
  for f in "$STATE_DIR"/*.state; do [ -f "$f" ] && { echo "== $(basename "$f" .state)"; cat "$f"; }; done
  exit 0
fi
[ -f "$CONFIG" ] || { echo "Sozlama yo'q: $CONFIG" >&2; exit 2; }

# Bir vaqtda faqat bitta nusxa ishlaydi.
LOCK="$STATE_DIR/lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rmdir "$LOCK"; mkdir "$LOCK"; else exit 0; fi
fi
trap 'rmdir "$LOCK" 2>/dev/null' EXIT

sync_one() {
  local dir="$1" branch="$2" name state
  name=$(basename "$dir"); state="$STATE_DIR/$name.state"
  case "$branch" in backup/auto-sync*) ;; *) log "[$name] RAD: '$branch' zaxira branch'i emas"; return 1 ;; esac
  cd "$dir" 2>/dev/null || { log "[$name] papka yo'q: $dir"; return 1; }
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { log "[$name] git papkasi emas"; return 1; }
  local gitdir; gitdir=$(git rev-parse --git-dir)

  # Rebase/merge davomida snapshot olinmaydi (yarim holat).
  if [ -d "$gitdir/rebase-merge" ] || [ -d "$gitdir/rebase-apply" ] || [ -f "$gitdir/MERGE_HEAD" ] || [ -f "$gitdir/CHERRY_PICK_HEAD" ]; then
    log "[$name] git amali davom etmoqda — keyingi safar"; return 0
  fi

  # Sokinlik: o'zgargan/yangi fayllardan eng yangisi QUIET_SECONDS dan eski bo'lsin.
  local now newest=0 m f
  now=$(date +%s)
  if [ "$mode" != "--now" ]; then
    while IFS= read -r -d '' f; do
      f="${f:3}"; [ -e "$f" ] || continue
      m=$(stat -f %m "$f" 2>/dev/null || echo 0); [ "$m" -gt "$newest" ] && newest=$m
    done < <(git status --porcelain=v1 -z --untracked-files=all 2>/dev/null)
    if [ $((now - newest)) -lt "$QUIET_SECONDS" ]; then log "[$name] fayllar hali o'zgarmoqda — kutiladi"; return 0; fi
  fi

  # Snapshot: vaqtinchalik index (haqiqiy index'ga tegmaydi).
  local idx head tree prev prev_tree parent_args msg changed denied big leaked
  idx=$(mktemp "$STATE_DIR/index.XXXXXX")
  head=$(git rev-parse -q --verify HEAD) || { rm -f "$idx"; log "[$name] HEAD yo'q"; return 1; }
  GIT_INDEX_FILE="$idx" git read-tree HEAD
  GIT_INDEX_FILE="$idx" git add -A . 2>>"$LOG"
  # Taqiqlangan yo'llar va katta fayllar chiqariladi (HEAD'da bo'lsa ham — masalan, eski commit'dagi tasodif).
  denied=$(GIT_INDEX_FILE="$idx" git ls-files | grep -E "$DENY_PATHS" | grep -vE "$ALLOW_PATHS" || true)
  big=$(GIT_INDEX_FILE="$idx" git ls-files -s | sed -E 's/^[0-9]+ ([0-9a-f]+) [0-9]+	/\1 /' \
    | git cat-file --batch-check='%(objectsize) %(rest)' | awk -v max="$MAX_FILE_BYTES" '$1 > max { sub(/^[0-9]+ /, ""); print }')
  if [ -n "$denied$big" ]; then
    printf '%s\n' $denied $big | sed '/^$/d' | GIT_INDEX_FILE="$idx" git update-index --force-remove --stdin
    [ -n "$big" ] && log "[$name] katta fayl(lar) zaxiraga kirmadi: $(echo $big | tr '\n' ' ')"
  fi
  tree=$(GIT_INDEX_FILE="$idx" git write-tree)

  prev=$(git rev-parse -q --verify "refs/heads/$branch" || true)
  if [ -z "$prev" ]; then
    git fetch -q "$REMOTE" "refs/heads/$branch:refs/heads/$branch" 2>/dev/null && prev=$(git rev-parse -q --verify "refs/heads/$branch" || true)
  fi
  prev_tree=""; [ -n "$prev" ] && prev_tree=$(git rev-parse "$prev^{tree}")

  if [ -n "$prev" ] && [ "$tree" = "$prev_tree" ] && git merge-base --is-ancestor "$head" "$prev"; then
    rm -f "$idx"
    push_pending "$name" "$branch" "$state"   # oldingi push muvaffaqiyatsiz bo'lgan bo'lsa — qayta urinish
    return $?
  fi

  # Maxfiy matn tekshiruvi: oldingi zaxiradan (yoki HEAD'dan) beri o'zgargan fayllar.
  changed=$(git diff --name-only --diff-filter=AM "${prev_tree:-$head}" "$tree" 2>/dev/null)
  leaked=""
  if [ -n "$changed" ]; then
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      if git cat-file -p "$(GIT_INDEX_FILE="$idx" git rev-parse ":$f")" 2>/dev/null | grep -aE "$SECRET_RE" | grep -qvE "$SECRET_ALLOW"; then leaked+="$f "; fi
    done <<< "$changed"
  fi
  rm -f "$idx"
  if [ -n "$leaked" ]; then
    log "[$name] TO'XTATILDI: maxfiy kalitga o'xshash matn: $leaked"
    printf 'status=blocked\nwhen=%s\nfiles=%s\n' "$(date '+%F %T')" "$leaked" > "$state"
    notify "$name" "Zaxira to'xtatildi: maxfiy kalitga o'xshash matn ($leaked)"
    return 1
  fi

  local count; count=$(echo "$changed" | sed '/^$/d' | wc -l | tr -d ' ')
  msg="auto-sync($name): $(git rev-parse --abbrev-ref HEAD)@$(git rev-parse --short HEAD) — $count fayl o'zgargan"
  parent_args=(); [ -n "$prev" ] && parent_args+=(-p "$prev")
  # HEAD zaxiraga ota-ona sifatida (agar u allaqachon zaxira tarixida bo'lmasa).
  if [ -z "$prev" ] || ! git merge-base --is-ancestor "$head" "$prev"; then parent_args+=(-p "$head"); fi
  local commit
  commit=$(git -c user.name="PILLA auto-sync" -c user.email="auto-sync@pilla.local" commit-tree "$tree" "${parent_args[@]}" -m "$msg") || { log "[$name] commit-tree xato"; return 1; }
  git update-ref "refs/heads/$branch" "$commit" ${prev:+"$prev"} || { log "[$name] update-ref xato"; return 1; }
  log "[$name] snapshot $commit ($count fayl) → $branch"
  push_pending "$name" "$branch" "$state"
}

push_pending() {
  local name="$1" branch="$2" state="$3" local_sha remote_sha out fails
  local_sha=$(git rev-parse "refs/heads/$branch")
  remote_sha=$(git rev-parse -q --verify "refs/remotes/$REMOTE/$branch" || true)
  if [ "$local_sha" = "$remote_sha" ] && grep -q '^status=ok' "$state" 2>/dev/null; then return 0; fi
  if out=$(git push -q "$REMOTE" "refs/heads/$branch:refs/heads/$branch" 2>&1); then
    git update-ref "refs/remotes/$REMOTE/$branch" "$local_sha"
    local was_failing=""; grep -q '^status=failed' "$state" 2>/dev/null && was_failing=1
    printf 'status=ok\nwhen=%s\ncommit=%s\nbranch=%s\n' "$(date '+%F %T')" "$local_sha" "$branch" > "$state"
    log "[$name] push OK $local_sha → $REMOTE/$branch"
    [ -n "$was_failing" ] && notify "$name" "Zaxira yana ishlayapti: $branch GitHub'ga yuborildi"
    return 0
  fi
  # Uzoqdagi branch oldinga ketgan bo'lsa (boshqa mashina): ikkalasini birlashtiruvchi commit, keyin yana fast-forward.
  if echo "$out" | grep -qiE 'non-fast-forward|fetch first|rejected'; then
    if git fetch -q "$REMOTE" "refs/heads/$branch" 2>/dev/null; then
      local theirs merged; theirs=$(git rev-parse FETCH_HEAD)
      merged=$(git -c user.name="PILLA auto-sync" -c user.email="auto-sync@pilla.local" commit-tree "$local_sha^{tree}" -p "$theirs" -p "$local_sha" -m "auto-sync($name): uzoqdagi zaxira bilan birlashtirildi")
      git update-ref "refs/heads/$branch" "$merged" "$local_sha" && push_pending "$name" "$branch" "$state"; return $?
    fi
  fi
  fails=$(sed -n 's/^fails=//p' "$state" 2>/dev/null); fails=$(( ${fails:-0} + 1 ))
  printf 'status=failed\nwhen=%s\ncommit=%s\nbranch=%s\nfails=%s\nerror=%s\n' "$(date '+%F %T')" "$local_sha" "$branch" "$fails" "$(echo "$out" | tail -1)" > "$state"
  log "[$name] push MUVAFFAQIYATSIZ ($fails-marta): $(echo "$out" | tail -1)"
  # Birinchi xato va keyin har 6-urinishda (≈30 daqiqa) xabar beriladi; keyingi ishga tushishda qayta uriniladi.
  if [ "$fails" -eq 1 ] || [ $((fails % 6)) -eq 0 ]; then notify "$name" "GitHub'ga yuborib bo'lmadi ($fails-marta), keyinroq qayta uriniladi"; fi
  return 1
}

rc=0
while IFS='|' read -r dir branch; do
  case "$dir" in ''|\#*) continue ;; esac
  ( sync_one "$dir" "$branch" ) || rc=1
done < "$CONFIG"
exit $rc
