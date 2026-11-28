# 分批提交与真实变更文件

基线 `1e5dead27a032c8daafebaee20605a08b20f157f`。分支 `feat/connected-experience`。对照命令为 `git diff --name-status 1e5dead27a032c8daafebaee20605a08b20f157f HEAD`，分批记录以 `git log --reverse --oneline 1e5dead27a032c8daafebaee20605a08b20f157f..HEAD` 为准。当前清单自身作为最后一个文档提交。

## 分批记录

| 提交 | 内容 |
|---|---|
| `9363d0a` | Scope V0.7 repositories per member and whitelist cloud recipe snapshots |
| `6b4af70` | Journal consented guest merges and incremental multi-device changes |
| `96a722d` | Add owner-scoped club API, signed device sessions and versioned SQLite/D1 sync |
| `5a33e0b` | Add private membership card, consent previews and privacy room controls |
| `0fbad91` | Bind Isack memory to explicit device permissions and a fresh V0.8 model budget |
| `975daec` | Connect membership and account-scoped repositories to the four-act game |
| `25966c1` | Preserve private local copies and recover consented guest merges |
| `127e8ec` | Bound per-member data footprint and format platform implementation |
| `b10c69d` | Document identity decision, private deployment and recovery procedure |
| `217e6db` | Restore verified offline tab scope and expose per-record story withdrawal |
| `e908e99` | Record local workerd/D1 migration and authenticated sync probes |
| `c9c517d` | Verify private recovery, idempotent retries and field-level conflicts |
| `883f4f1` | Place a direct route back to traveler originals on the membership card |
| `5490129` | Verify signed Access callbacks and preserve erasure at quota |
| `320526b` | Protect device-only stories from remote deletions and document archive acceptance |
| `af5f283` | Resume merge preview on identity-provider return and identify input-only legacy rows |
| `1710103` | Bound sync batches and isolate oversize records during retry |
| `30b6cad` | Revoke prior model context and clear transient archive state on identity change |
| `f5568e0` | Retain isolated session-only collections when storage is unavailable |
| `aeec50d` | Lock local member scope offline and replay device-bound session revocation |
| `dc6d5a2` | Exercise offline identity recovery, revocation replay and cookie succession in Chromium |
| `f0cc06f` | Exercise cross-device play, guest consent, erasure and model memory through real browser contexts |
| `de14902` | Record responsive membership and privacy room evidence across six viewports |
| `4101e0e` | Complete queued device revocation after reauthentication and document the local entry point |
| `4d5272c` | Fence revoked cross-tab sync writes and bound stalled network requests |
| `14f68d2` | Wait for consent cancellation before confirming a paused sync |
| `15faddf` | Record local checkpoint, security, visual and two-device acceptance evidence |

## 变更路径

共 76 个受版本控制的路径。构建产物在本机 dist 下，可从锁定依赖重建；指纹见[构建记录](evidence/verification/sizes.json)。

```text
M	.env.example
M	README.md
M	app/index.html
A	app/src/connected/backup.ts
A	app/src/connected/member-auth.ts
A	app/src/connected/member-fields.ts
A	app/src/connected/member-memory.ts
A	app/src/connected/member.css
A	app/src/connected/member.ts
A	app/src/connected/memory.ts
A	app/src/connected/projection.ts
A	app/src/connected/records.ts
A	app/src/connected/scope.ts
A	app/src/connected/sync.test.ts
A	app/src/connected/sync.ts
M	app/src/features/archive/shelf.ts
M	app/src/features/bartender/conversation.ts
M	app/src/features/private-pantry/profile.ts
M	app/src/main.ts
A	app/src/services/ai/memory-context.ts
M	app/src/services/ai/protocol.ts
M	app/src/services/storage/archive.ts
A	docs/v08/ACCEPTANCE.md
A	docs/v08/CHANGES.md
A	docs/v08/PERFORMANCE.md
A	docs/v08/PLATFORM.md
A	docs/v08/RC-PLAN.md
A	docs/v08/SECURITY.md
A	docs/v08/archive-sync.md
A	docs/v08/evidence/art/REVIEW.md
A	docs/v08/evidence/art/desktop-guest.png
A	docs/v08/evidence/art/desktop-member.png
A	docs/v08/evidence/art/desktop-merge.png
A	docs/v08/evidence/art/desktop-privacy.png
A	docs/v08/evidence/art/layout.json
A	docs/v08/evidence/art/narrow-merge.png
A	docs/v08/evidence/art/narrow-privacy.png
A	docs/v08/evidence/art/offline-tab.json
A	docs/v08/evidence/art/phone-guest.png
A	docs/v08/evidence/art/phone-member.png
A	docs/v08/evidence/art/phone-memory.png
A	docs/v08/evidence/art/tablet-privacy.png
A	docs/v08/evidence/media.json
A	docs/v08/evidence/platform-local.json
A	docs/v08/evidence/scenarios/device-a.webm
A	docs/v08/evidence/scenarios/device-b-pantry-recipe.png
A	docs/v08/evidence/scenarios/device-b.webm
A	docs/v08/evidence/scenarios/memory-transport.json
A	docs/v08/evidence/scenarios/merge-preview.png
A	docs/v08/evidence/scenarios/offline-recovery-conflict.png
A	docs/v08/evidence/scenarios/two-devices.json
A	docs/v08/evidence/scenarios/two-devices.mp4
A	docs/v08/evidence/verification/performance.json
A	docs/v08/evidence/verification/results.json
A	docs/v08/evidence/verification/sizes.json
A	docs/v08/evidence/verification/visual-gate.txt
M	package-lock.json
M	package.json
A	platform/connected/migrations/0001_club.sql
A	platform/connected/wrangler.template.toml
A	playwright.connected.config.ts
A	server/connected/api.test.ts
A	server/connected/api.ts
A	server/connected/db.ts
A	server/connected/local.ts
A	server/connected/sync.ts
A	server/connected/vite.ts
A	server/connected/worker.ts
A	server/memory.test.ts
M	server/prompt.ts
M	server/qwen.ts
M	server/vite.ts
A	tests/connected/experience.spec.ts
A	tests/connected/member-offline.spec.ts
M	tests/editions/test-host.ts
M	vite.config.ts
```
