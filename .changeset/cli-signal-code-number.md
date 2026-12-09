---
"@junejs/cli": patch
---

Handle numeric `Subprocess.signalCode` values returned under Bun 1.4.5 when computing the `128 + signal` exit status for external commands.
