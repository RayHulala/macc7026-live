#!/bin/zsh
cd "${0:A:h}"
export PATH="/Library/Frameworks/Python.framework/Versions/Current/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
app_dir=.
[[ -d App/host ]] && app_dir=App
python3 -B "$app_dir/host/coach.py"
result=$?
printf '\nPress Return to close. '
read -r
exit "$result"
