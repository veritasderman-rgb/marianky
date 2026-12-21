#!/usr/bin/env bash
# Pushne commity běhu do větve $VETEV (výchozí main). Ostatní kroky ho volají
# místo holého `git push`.
#
# Mezitím mohl do větve přibýt commit: ruční merge pull requestu, schválení
# z redakce, týdenní běh. Holý push pak padá na „fetch first“, takhle padalo
# denní vydání 17. a 20. 12. 2026 a vydané zprávy se neuložily. Proto se před
# každým pokusem udělá rebase na aktuální stav větve, nejvýš pětkrát.
set -u
VETEV="${VETEV:-main}"
for i in 1 2 3 4 5; do
  if git pull --rebase --autostash origin "$VETEV" && git push origin "HEAD:$VETEV"; then
    exit 0
  fi
  git rebase --abort 2>/dev/null || true
  echo "Push do $VETEV se nepovedl (pokus $i/5), zkusím znovu."
  sleep $((i * 10))
done
echo "::error::Push do $VETEV se nepodařil ani po pěti pokusech."
exit 1
