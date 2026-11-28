> Scope correction: UI/UX and optional effects only. Preserve all existing copy verbatim. Original hero and retry text restored; prior copy proposals are superseded. See execution.md.

# Home editorial polish - local implementation

Endpoint: validated local changes. Plan: 2026-11-18; execution: 2026-11-20.

User approved implementation and explicitly authorized starting the preview. No commit, push, merge or deploy is included. The cumulative implementation is in `.codex/worktrees/home-polish-B3`; see [execution.md](execution.md) for current evidence and gaps. Historical planning statements below are superseded by this execution record.

## Direction
Keep the current serif typography, blue actions, crayon artwork and SynapseField. Improve reading/discovery without redesigning the application.

Alternatives considered: A preserve and polish (recommended, smallest blast radius); B magazine rearrangement (larger layout/design change); C discovery-first compact landing (changes front-door identity). This plan develops A; wording and visual results remain reviewable proposals.

## Repository and source
Control/artifacts: this frontend repository. Canonical repository: /Users/trantuancanh/Personal/work/horizon-blog/horizon-blog. No backend work.
Evidence checkout: /Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion at 3de68ee1b3038279932e33d588bd00463878b193, branch codex/profile-compact-masthead.
Local main is 34dba9130b72624557d59bb1261ff71dab13bedf and still has legacy Home. Current main checkout is on codex/analytics-insight-redesign at 1cb50a7b31448187a634061f34958080bc296aac. Do not create implementation branches from this legacy Home by accident.
Provider: GitHub, git@github.com:connortran216/horizon-blog.git. Remote state/auth/CI/deployed SHA not refreshed because remote operations are outside this plan.

G1 must resolve a current v2 integration base using Git/remote evidence before branches are created. The code planning baseline above is frozen; the delivery target is unresolved, not silently assumed main. Existing dirty Beads, SEO test, .omc, CLAUDE.md and specs are unrelated and preserved.

## Bundles, waves and ownership
| Wave | Bundle | Tickets | Scope | Size |
| --- | --- | --- | --- | --- |
| 1 | B1 | HOME-01, HOME-02 | Hero hierarchy, mobile fit and independent CTA timing | Small-medium |
| 2 | B2 | HOME-03, HOME-04 | Signature navigation/layout and Home-only card hierarchy | Medium |
| 3 | B3 | HOME-05, HOME-06 | Series controls and integrated visual/motion evidence | Medium |

Critical path: G1 base verification -> HOME-01 -> HOME-02 -> HOME-03 -> HOME-04 -> HOME-05 -> HOME-06. B1/B2/B3 ordering is an inferred integration/review choice, not an API dependency. B1 owns Home hero timing; B2 owns post presentation and cover navigation; B3 owns rail controls and final documentation/evidence. No same-wave shared-file collisions; no parallel implementation requested.

## Scope decisions
- Preserve complete article titles. A short-title field or manual split is deferred because it expands content governance/API scope. First improve typography and alignment.
- CTA timing is Home-local; do not retime global SynapseField or theme tokens.
- PostCard compact tags and SeriesRail above controls are opt-in; defaults stay stable elsewhere.
- Ambient settling/density redesign and additional shader/3D effects are deferred. Reuse existing motion.
- No new dependency, migration, backend endpoint, authentication behavior or analytics instrumentation.

## G0 / G1
G0 documentation readiness: all six specs/plans mapped, source files verified, DAG checked. Human approval: not recorded. G1 execution readiness: not passed; verify v2 base and owner-running preview first. No branch/worktree created in this run.
Suggested later Epic branch: codex/epic-horizon-home-polish. Bundle branches: codex/horizon-home-polish-B1-hero, B2-discovery, B3-series-validation. One worktree per bundle under .codex/worktrees/home-polish-B1/B2/B3 after checking ignore rules. Start each from the validated integrated predecessor.

## Verification matrix
320x640, 390x844, 768x1024, 1024x768, 1440x900; actual light/dark mode, normal/reduced motion; guest/non-writer/writer; long English/Vietnamese titles; loading/empty/error/retry; missing/broken image; keyboard/touch; modified-click/new-tab and missing View Transition API.
Use owner-running preview: repo forbids starting dev/backend. Existing tests + lint + types per bundle; design-system coverage for shared patterns; final build at B3. Use browser screenshots and short recordings for geometry/timing. Do not require arbitrary taste template compliance or call prior test results current.

## Prior audit evidence
2026-11-17 live desktop/mobile screenshots and quick checker support investigation, not today's release certification. Checker 78 FAIL/32 WARN includes template mismatches and unconfirmed overlap findings. Dark preference emulation did not switch actual theme; performance and full interaction coverage remain unverified.

## Workflow and tracking
Beads is the single authoritative operational store; no second Epic JSON database. This directory holds requirements/plans; plan checklists are per-ticket execution records. Common guidance: AGENTS.md, docs/agent-guides/workflow.md, design-system guide, DESIGN.md, Home docs and frontend constitution. Planning uses the compatible spec-first/self-review discipline; no implementation, commits or remote publication authorized.
GitNexus index describes the legacy analytics checkout, not the v2 source; targeted source inspection was used and no cross-repo graph claim made. Existing migration/motion epics are historical context, not proof that current G1 passes.

## Ticket links
- [HOME-01: Hero copy and small-screen hierarchy](tickets/HOME-01/spec.md) - [plan](tickets/HOME-01/plan.md)
- [HOME-02: Early CTA without waiting for headline](tickets/HOME-02/spec.md) - [plan](tickets/HOME-02/plan.md)
- [HOME-03: Signature layout and cover navigation](tickets/HOME-03/spec.md) - [plan](tickets/HOME-03/plan.md)
- [HOME-04: Scannable Home cards and quiet interaction](tickets/HOME-04/spec.md) - [plan](tickets/HOME-04/plan.md)
- [HOME-05: Series controls outside card text](tickets/HOME-05/spec.md) - [plan](tickets/HOME-05/plan.md)
- [HOME-06: Motion and visual integration evidence](tickets/HOME-06/spec.md) - [plan](tickets/HOME-06/plan.md)
