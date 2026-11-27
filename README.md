# Cocos Fantasy VM + Company OS

A deterministic Cocos kernel paired with a PHP/SQLite backend meant to run on one VPS.

**Reviewed 2026-11-27** · 2026-08-17 → 2026-08-20 · 2 commits

- **What it is** — Specs, a Cocos Creator editor kernel, a PHP API, and systemd/nginx deployment scripts.
- **Focus** — Keep simulation behavior identical across platforms while avoiding orchestration overhead.
- **Learning outcome** — See how fixed-point math and seed-locked RNG make a game kernel replayable.
- **Innovation** — The kernel uses 16.16 fixed-point integers and a bit-packed history instead of floats, so identical input yields identical output on every device.
- **Build** — 3 days, 2 commits

## Screenshots / evidence

No captured visual surface — the repo holds specs and source, with no exported editor build or screenshot.

## Run

No run commands in the source README — this is a spec and scaffold state; see `SPECS.md`.

## Details

- `product/editor/assets/Scripts/Kernel/Kernel.ts` defines `FP_SHIFT = 16` and a strictly ordered event queue.
- Infrastructure targets a single VPS with Nginx, PHP-FPM, and systemd units.
