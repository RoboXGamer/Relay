# Relay

Check [README.md](README.md).

- Keep edits focused. Preserve unrelated changes and leave generated bindings to the CLI.
- Check permissions on the server. For sharing changes, verify what each person can see before and after a rescan.
- Use disposable dev accounts. Keep credentials out of logs and ask before touching production unless explicitly authorized.
- Report what you tested and flag any unverified device or deployment behavior.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
