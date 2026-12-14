# Outer Picks: secret link and key rotation

## Treat the secret link like a password
- The Outer Picks link (a secret folder on Galaxy Gridiron's here.now site) is the only gate. Anyone who has it can read
  every family pick and post picks as anyone, because the production build carries the derived leaderboard key.
- Share it only in 1:1 messages with family. Never post it in a group, a doc, a ticket, a screenshot, a public listing or
  a repo. Never put the real link, its folder name, the password or the derived collection names in this repo; use
  placeholders like `<siteSlug>`, `<opSecretPath>` and `<newPassword>`.
- If it leaks (forwarded text, shared screenshot, lost phone with browser history), rotate right away.

## Rotation playbook (3 steps)
1. **New password:** pick a new high-entropy leaderboard password (e.g. `python3 -c 'import secrets;print(secrets.token_urlsafe(24))'`), keep it only in `$GG_LEADERBOARD_PASSWORD` / the password manager, and run Galaxy Gridiron's `tools/leaderboard.py manifest` so the new derived collections exist (old picks: `migrate --dry-run`, then `migrate`).
2. **Rebuild GG and OP:** rebuild Galaxy Gridiron's private family web app and Outer Picks with the new derived key (`OP_LEADERBOARD_KEY` / `config.local.json` via `tools/gen-config.sh`), then re-run each app's leak check. Release both through Review & Release's normal gate.
3. **New path:** stage Outer Picks under a brand-new random secret folder (`<opSecretPath>` = `secrets.token_hex(16)`), drop the old folder from the staged site so it goes offline on publish, and send the new link 1:1 only. Close the old collections to new writes (owner read, insert none), as the v0.0.12 manifest did.

Nothing in this file is a real value. Releases and publishing are Review & Release's job and need the owner's go.
