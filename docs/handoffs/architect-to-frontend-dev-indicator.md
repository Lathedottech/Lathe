# Handoff: architect to frontend, hide Next dev indicator

Needed: add `devIndicators: false,` to the `config` object in `apps/workspace/next.config.ts` on main (Next 16.4.6). Why: the dev-mode badge overlaps the UI during local demos and screenshots; it never appears in production builds. Interface: one config line, no behavior change. Deadline: before the demo recording. Blocked task: none. Applied locally on branch `local/demo` only.

Acknowledgment (frontend): _pending_
