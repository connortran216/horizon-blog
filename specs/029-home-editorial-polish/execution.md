# Scope correction - preserve content

The owner clarified that this request is UI/UX and optional effects only. Restored the original hero headline, emphasis, supporting paragraph, sign-off and Series retry label. Existing layout and interaction improvements remain. Prior screenshot/timing evidence below describes the superseded copy and does not certify the restored longer hero; Fresh checks: 127 tests passed, TypeScript/lint/diff checks passed. Browser at 320x640 confirms original headline, lede and sign-off; horizontal overflow = 0 and primary CTA bottom = 639px. This instruction supersedes earlier copy proposals in all ticket plans.

# Local execution evidence - 2026-11-20

## Scope and integration
User approved implementation and authorized the agent to start preview ("tu lam het di"). No Git or Dolt commits, push, merge, PR or deployment.

Base: origin/main at `06983f90aad17e0463f0cf6a8e25426fd376553b`, verified against the original v2 evidence checkout before implementation. Existing unrelated changes were preserved.

B1: `.codex/worktrees/home-polish-B1`, B2: `.codex/worktrees/home-polish-B2`, final cumulative B3: `.codex/worktrees/home-polish-B3`. Bundle changes were carried forward as local patches without creating commits. B3 is the reviewable integrated working copy.

## HOME-01
Replaced generic hero copy with software, systems and collaboration; removed repeated sign-off; tightened spacing for narrow screens. Titles in article content are unchanged. 320px screenshot shows the main action within the first 640px screen.

## HOME-02
CTA Reveal mounts independently with no headline delay. Lede and reading anchor retain the existing sequence. Render tests assert route destinations and independent timing props; motion-policy tests pass. A fresh browser navigation measured CTA ancestor opacity >= 0.9 at 287ms; this single local measurement is not a cross-device performance guarantee.

## HOME-03
Home opts into a smaller Signature title recipe and top alignment. Cover is a named real link using the existing transition handler; Read the story uses standalone touch sizing. Long English title verified with real public content. Render tests assert cover/title destination parity and no nested anchor.

## HOME-04
Home cards show the title before one topic chip. Other PostCard consumers keep their default tags. Existing contain-fit images and motion are retained. Render tests prove the compact/default split. Real Vietnamese titles inspected at narrow widths.

## HOME-05
Home Series controls use existing RailControl primitives above the rail; archive retains overlays. Named controls and single next/previous pair verified by render test. Retry text shortened to Try again, retaining its contextual accessible label. Error state fits mobile.

## HOME-06
Integrated tests: 26 files / 386 tests passed. ESLint and TypeScript passed. Design-system coverage: 126 legacy files, 126 ledger rows, 121/121 exports. Production build passed with existing >500 kB chunk warnings; no new dependencies. Date-only generated coverage report change removed.

Screenshot evidence in /tmp/home-polish-final-{320,390,768,1024,1440}.png. Reduced-motion light mode. Initial mobile captures include unavailable cover resolution; later desktop captures include real covers. Normal-motion 1440 initial capture preceded working proxy and only proves hero/error state.

## Preview
http://localhost:5173 serves B3. The LAN backend timed out; public API responds but allows only the production CORS origin. A temporary local proxy at localhost:8080 forwards GET/HEAD and the read-only POST /media/resolve operation without auth credentials. Other writes are denied. No product env/config file was changed. Therefore this preview supports guest browsing, not signing in or publishing.

## Browser acceptance evidence
Actual theme buttons set `data-theme` and body Chakra class. Captured 20 viewport frames: light/dark x reduce/no-preference x 320x640,390x844,768x1024,1024x768,1440x900. All measured document overflow = 0. CTA is 44px high; its bottom is 513/570/679/587/653px respectively, within each viewport.

Frames and geometry JSON: `/Users/trantuancanh/Personal/work/horizon-blog/artifacts/home-polish/`. Dark desktop full-page inspection confirmed all 11 main images loaded; long English/Vietnamese titles wrap and Signature aligns at the top. Full-page screenshots can relocate fixed header/canvas layers; viewport screenshots are the geometry authority.

Series next moved scrollLeft 0 -> 251, previous returned 0. Both controls measured 44x44. Escape closes mobile menu and restores focus. First Tab focuses Skip to content with a visible 2px outline. Modified cover click was not prevented and opened a second tab. Plain click with document.startViewTransition unavailable reached /blog/pJKxK1R5up and the matching article heading. Injected fetch failure for Series showed Try again; restoring fetch and retrying recovered the rail. Test injections existed only in an isolated browser context, now closed.

The taste screenshot script completed 320/390/768/1024; its final 1440 run stalled and was stopped by its exact PID. Browser automation completed the approved interaction/theme checks and replacement viewport captures; kit files were not changed.

## Remaining acceptance limits
Implementation and local guest verification are ready to review. Full authenticated writer/non-writer sessions, 200% browser zoom, physical-device swipe/drag and a dedicated hover/focus visual matrix were not exercised. Existing handlers/defaults were preserved and regression tests passed; those tests are not claimed as equivalent to those unrun browser checks. HOME-06 and full Epic acceptance remain open. No production readiness or deployment is implied.
