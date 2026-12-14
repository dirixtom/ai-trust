#!/bin/sh
# Fails when a commit in the range names Claude as author, committer or co-author.
# A squash merge turns any such commit into a "Co-authored-by: Claude" line on main,
# which lists Claude as a contributor. Usage: .github/check-authors.sh <base>..<head>
set -eu
range=$1
pattern='noreply@anthropic\.com'
bad=$(
  git log --format='%h author: %an <%ae>%n%h committer: %cn <%ce>' "$range" | grep -i "$pattern" || true
  for c in $(git rev-list "$range"); do
    git log -1 --format=%B "$c" | grep -i "^co-authored-by:.*$pattern" | sed "s/^/$(git rev-parse --short "$c") /" || true
  done
)
if [ -n "$bad" ]; then
  echo "These commits name Claude, so a squash merge would list Claude as a contributor:"
  echo "$bad"
  echo "Commit as yourself (git config user.name and user.email), drop the Co-authored-by line, and push again."
  exit 1
fi
echo "No commit in $range names Claude."
