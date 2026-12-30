# Working on MM.js

The goal is a faithful port of the supplied Pascal game. Read [FIDELITY.md](FIDELITY.md) before changing game behaviour.

- Treat original-source/ as read-only reference material. Trace the relevant Pascal routine, callers, data files and assets. Check indexing, numeric conversions, input handling and the order of state changes.
- Fix confirmed translation errors and add regression tests based on the source. Preserve wording, spelling, timings and gameplay quirks even when they seem odd.
- Discuss suspected original bugs with the user before changing behaviour in either direction. Record the evidence, player impact and decision in FIDELITY.md. Leave pending cases unchanged.
- For ambiguous compiler behaviour or hardware-dependent effects, compare against the original executable when available. Document any remaining uncertainty or browser approximation.
- Follow the existing plain JavaScript and CreateJS conventions. Keep script loading order consistent across the game and affected test pages.
- Run `node --test` and `git diff --check`. For visual or input changes, serve the repository locally and check the affected screens in a browser. Report what was actually verified.
