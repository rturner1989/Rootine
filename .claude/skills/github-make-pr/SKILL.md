---
name: github-make-pr
description: Push the current branch and create a GitHub pull request
disable-model-invocation: true
---

Push the current branch and create a pull request on GitHub.

Steps:

1. Verify you're not on `main` — if on main, stop and ask the user to create a branch first
2. Run `git status` to confirm no uncommitted changes
3. Run `git push -u origin HEAD` to push the current branch
4. Check the commits on the branch vs main:
   - `git log main..HEAD --oneline`
   - `git diff main...HEAD --stat`
5. **Visual changes need screenshots.** Run `git diff main...HEAD --name-only`. If any changed file is
   something users see (`client/src/components/`, `client/src/pages/`, `client/src/layouts/`,
   `client/src/globals.css`, or user-facing copy), the PR body REQUIRES a `## Screenshots` section:
   - Create the PR first (step 8), then follow the `pr-screenshots` skill to capture, publish to the
     `pr-assets` branch and add the images with `gh pr edit`.
   - A change to an existing screen gets one before/after image from the `visual-compare` skill.
   - If the diff touches those paths but nothing renders differently (a pure refactor, a test-only
     helper), write `## Screenshots` followed by `No visual change: <why>` instead.
6. Draft a PR title and body based on the commit messages and diff
7. Show the draft to the user and ask for confirmation
8. Create the PR using `gh pr create` with a HEREDOC body:

```
gh pr create --title "..." --body "$(cat <<'EOF'
## Summary
- bullet points

## Screenshots
<!-- required when the diff changes what users see; filled in by the pr-screenshots skill -->

## Test plan
- [ ] Tests pass locally
- [ ] CI pipeline passes
EOF
)"
```

9. For a visual change, add the screenshots now (step 5), then return the PR URL to the user

Do NOT merge the PR — the user will review and merge manually.
