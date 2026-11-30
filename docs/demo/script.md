# Demo video script and recording checklist (P11-05, P10-04)

Under 3 minutes, public on YouTube. Show the product working in the first 10 to 15 seconds. Start logged in. No typing on camera, no waiting.

Prerequisites: a real run with Kiro has worked (P5-08, P5-07) and the Workspace run screens exist (P9-04, P9-05, P9-06). The video is recorded locally (Workspace, Engine, Docker and Kiro on the trusted machine). The Vercel deployment is not needed for the video.

## Shot list

| Time | Shot | On-screen text |
|---|---|---|
| 0:00–0:12 | The red tenant-isolation card in the Workspace: "Org B can read Org A's tickets", label "injected by Lathe" | "Kiro built it. Lathe caught it." |
| 0:12–0:30 | One line on the problem, then the Knowledge Base spec | "Agents shouldn't grade their own work." |
| 0:30–0:50 | The Planner's plan in the Workspace; a human clicks Approve | "Human gate 1: plan" |
| 0:50–1:15 | Builder running in the sandbox (sped up), then the patch | "Kiro Builder, sandboxed: no MCP, no shell" |
| 1:15–1:45 | Fresh verifier runs the gates; tenant isolation fails; evidence shown | "Checks Kiro can't edit" |
| 1:45–2:15 | Repair gets only the failure; new patch; fresh verification turns green | "Kiro Repair, fresh verification" |
| 2:15–2:35 | A human approves delivery; the draft PR on GitHub with the evidence summary | "Human gate 2: delivery. Lathe never merges." |
| 2:35–2:55 | Quick cuts in the editor: `.kiro/specs`, a steering file, a hook, a runtime agent config | "Built with Kiro: specs, steering, hooks, custom agents" |
| 2:55–3:00 | The key principle and the repo URL | "Kiro builds and repairs. Lathe verifies. A human approves." |

## Recording checklist

- Footage is a real screen recording of a real run. No generated or mocked screens. AI may help with captions or a voiceover only if its license allows that use.
- Tools: OBS Studio or Windows Game Bar (Win+G) to record; Clipchamp, DaVinci Resolve or CapCut to edit.
- 1920×1080, browser zoom about 125%, notifications off, one clean browser profile, already logged in.
- Record one short clip per shot so a single shot can be redone. Speed up or cut builder and verifier waits (2–8×).
- Keep the "injected by Lathe" label visible in every shot of the bug.
- Never show `.env`, terminal environment variables, the GitHub token, or the Kiro login. Check every clip before publishing.
- Record one full uncut run as a backup and keep its run ID.
- No music or trademarks without rights.

## Timeline

| Date | What happens |
|---|---|
| Nov 30 | Real providers and first real run (A); run screens (B) |
| Dec 1 | Feature freeze; rehearsal run and fixes (A) |
| Dec 1–2 | Record clips from a real run and edit (C) |
| Dec 3 | YouTube (public) and Devpost submitted |