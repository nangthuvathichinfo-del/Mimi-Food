# Mimi document index: which file to update when changing the app

> Pre-existing Mimi 1.5 (PayPal competition era). The #BuildHybridAI demo is described in the repository README.

Date: 31/10/2026 17:15, updated 01/11/2026 05:15. Project memory was turned off at the time, so **the files below were the project's memory**. When changing the app, Mimi updated exactly the files in **Table 1**. Files in Table 2 were kept for history only and no longer edited.

Files that live in this repository folder (`docs/mimi15/`) are linked by their current English names. The other paths refer to the original project folder, which is not part of this repository.

## Table 1 · Living files (update them when the app changes)

| File | Contents | When to update |
|---|---|---|
| [`mimi-1-5-overview.md`](mimi-1-5-overview.md) | **Spec 1.5:** the app exactly as it runs, screen by screen. Section 11 is the timed feedback table | Every screen change: update that screen's description and add a row to section 11 |
| [`frontend-map.md`](frontend-map.md) | Which screen lives in which code file, files that change for Spec 1.5 (section 2b), milestone list, change process | New screen or new milestone |
| [`data-model-1-5.md`](data-model-1-5.md) | Data stored on the server, 13 changes to make | Data changes or new fields |
| [`spec-1-5-new-work.md`](spec-1-5-new-work.md) | **Spec 1.5 new work:** how the app will behave after the 4 P1 tasks and the 7 question rules, with test checks | Rules of the new work change. When a part is done, move its description into `mimi-1-5-overview.md` |
| [`step-6-proposal.md`](step-6-proposal.md) | Feature list, P1–P3 priorities, the 4 tasks and 7 questions approved (01/11 05:03), explanations with examples | Adding or removing features, approving questions |
| `pham-vi-luong.md` (project folder) | What is IN scope and what is ON HOLD | Scope changes |
| [`assets/checklist-mimi.html`](assets/checklist-mimi.html) (+ `.png`) | Progress of the 13 steps | A task is done |
| `assets/mimi15-man-*/` (project folder) | Test-run screenshots per screen | That screen's UI changes |
| `prototype/mimi-prototype.html` + prototype link (project folder) | Clickable prototype | Every UI change |
| `exports/frontend/mimi-frontend-1-5.zip` (project folder) | Zipped frontend code | After every PR merge |
| [`deployment-issues.md`](deployment-issues.md) | **Deployment issue log:** gaps found against the 100-issue table, which PR fixed them, what is still open | A deployment issue is fixed or found |
| [`../../CHANGELOG.md`](../../CHANGELOG.md) | History by batch, one entry per PR | Every PR |
| [`demo-script.md`](demo-script.md) | The approved demo script | Script changes |
| [`price-rules.md`](price-rules.md) | **Price rules:** two price types, choosing the displayed price, per country, source register, nightly job, Update prices button, change history | Any price rule changes |
| [`run-demo-guide.md`](run-demo-guide.md) | How to run the app with sample data | How to run changes |
| GitHub repo `qlinh142/Mimi-Test` | Code, commit history, `backend/api/openapi.yaml` (API) | Every code change |

## Table 2 · History files (kept, not edited; project folder only)

| File | Why it is kept |
|---|---|
| `man-hinh-0-4-cong-1.md`, `man-hinh-5-cong-1.md`, `man-hinh-6-cong-1.md`, `gio-mua-sam-cong-1.md` | Written descriptions before coding, with the owner's questions and answers. Content merged into `mimi-1-5-overview.md` |
| `danh-sach-tinh-nang.md` | The old 46-row list based on spec 2.0. Replaced by `step-6-proposal.md` |
| `tien-do-mimi.md` | Old progress table. Replaced by the HTML checklist |
| `kiem-tra-spec-v2-cho-prototype.md` | The 12 original gaps in spec 2.0 |
| `khung-co-dinh.md`, `quy-trinh-tinh-chinh-mimi.md`, `huong-dan-hoan-thien-mimi2-theo-quy-trinh.md`, `buoc-1-y-tuong-va-yeu-cau.md` | Early steps: framework, process, idea |
| `ra-soat-mimi1-buoc0.md`, `doi-chieu-spec-mimi1.md`, `mimi1-tong-hop-vs-code.md`, `mimi2-spec-vs-code.md`, `so-sanh-mimi2-spec-v1-v2.md` | Code reviews and spec comparisons. Bug codes N1–N4, V1–V5 come from here |
| `merged-md/mimi-tong-hop.md`, `mimi2/` | Original specs 1.0 and 2.0 |
| `uploads/hearth/` (files uploaded by the owner): 0.1 Products & stock, 0.2 Taxonomy of 300 categories, 1.1 Name normalization & multilingual, 7.1 How to write product names, 8.1 Price history… | Source rules for product names and categories. The code follows them (`backend/internal/taxonomy`). Changing a rule means changing both the file and the code |
| `assets/mau-thiet-ke/` | Design reference images sent by the owner. New: `4c-4d-lich-su-chi-tiet-hoa-don.png`, `viec-3-di-mua-ho-chot.png` (final; `viec-3-di-mua-ho.png`, `-v2.png` are drafts), `5c-chon-thanh-vien-hien-tai.png` |

## Still missing (to be done at that step)

- **Backend map** (which Go package handles which feature): to be written when backend work starts at step 10b.
