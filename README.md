# DAG Planner

A local, single-person milestone planner for desktop Safari and Chromium. It opens with a [19-task mathematics example](src/demo.yaml). The app bundles its fonts and runs without a backend.

## Run locally

Use Node.js 22.12 or newer and npm. With nvm, run `nvm install` in this directory to use the version in `.nvmrc`.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Reuse the same host, port and browser profile to access the same local project. For a production build run `npm run build` and serve `dist/` over HTTP with `npm run preview`.

## Verify

```sh
npm run verify
```

This runs Vitest, strict TypeScript checking, a production build, and the same end-to-end scenarios in installed Google Chrome and Playwright WebKit. It downloads the WebKit test browser on first use. Tests start their own loopback server and use fresh, isolated browser profiles. Run `npm test`, `npm run typecheck`, or `npm run test:browser` separately as needed.

## Using the planner

- Open the project name menu to import, export, start fresh, or restore the example. Change **Planned start date** in project settings to replan, or choose **Today**.
- Click a card to open its details. Click it again to close them. Check off individual list items or select **Markdown** to edit the text. Double-click a card to edit all properties. Double-click the canvas or press **N** to add a task.
- Drag from a card's bottom handle to a successor's top handle. Select an arrow to remove it. Select a task and press Delete to choose how to handle its dependencies.
- Hover over a card to move it up or down a layer or reset its layer to automatic. Blocked cards are editable, with dashed borders and lock icons. Available cards use full category colors. Finished cards retain their colors with a stripe, checkmark and Done badge.
- Pan by dragging or scrolling, pinch to zoom, and press **F** to fit the graph. Press **?** for shortcuts.
- Resize **Execution Order** by dragging its top border. Drag unfinished rows by their grip, or focus a grip and use Space, arrow keys and Space. Red positions violate dependencies. Reset to restore layer order.
- **Source** and **Split** edit the YAML directly. Invalid drafts are saved separately. Fix or discard a draft to resume visual editing. Export while invalid downloads the draft.

## YAML version 1

```yaml
version: 1
name: Mathematics
start: 2027-01-04
workdays: [mon, tue, wed, thu, fri]
order: [reading, proofs]
tasks:
  reading:
    title: Foundations of Combinatorics
    days: 3
    completed: 2027-01-05
    color: blue
  proofs:
    title: Proof exercises
    days: 6
    remaining: 4
    after: [reading]
    color: purple
    description: |
      ## Chapter 2

      - [x] Read the examples
      - [ ] Solve exercises 1–8
    links: ['obsidian://open?vault=Study&file=Proofs']
```

Use `tasks: {}` for an empty project. IDs are unique mapping keys beginning with a letter or underscore, followed by letters, digits, underscores, dots or hyphens. Editing a title keeps its ID. Only `title` and positive integer `days` are required per task. Optional `remaining` is also a positive integer. Colors support the editor palette and six-digit hex values. Links support HTTP(S), Obsidian, mailto and file URLs, subject to browser restrictions. Descriptions support GitHub-flavored Markdown. Checklist toggles edit only the Markdown marker.

## Scheduling

Each task has an earliest possible layer, which is Layer 1 for roots and one layer below its deepest prerequisite for other tasks. An optional `layer` field (an integer from 1 to 1000) sets a minimum layer for any task. Hover over a card to move it up or down or reset its layer to automatic. Dependents move down when required and can move back up subject to their own minimum layers. Empty layers are visible and consume no working days. Starting layers move chains vertically while preserving their preferred columns where space permits. The default queue uses ascending rank and YAML declaration order. Optional `order` lists every ID once with prerequisites first. Visual graph changes repair manual orders using a stable topological sort. Completed tasks appear first and retain their actual dates. They must have completed prerequisites dated no later than their own finish.

YAML stores only the planned start (`start`) and actual task finishes (`completed`) as scheduling dates. Opening an older project with `replan` moves that date into `start`, preserving its effective schedule.

Unfinished tasks run sequentially starting on the first working day on or after `start` and strictly after the latest `completed` date. The first working day counts as day one. Each task uses `remaining` when present. Its successor in the queue starts on the next working day. Layer and project finishes are maxima. Today controls overdue styling and the default completion date. Opening a project never advances the anchor.

Unchecking a milestone adds its work back to the queue. If removing its completion would move the queue backward, the planner advances `start` to the calendar day after that completion. Later tasks shift by the added working days. Use Undo to reverse an accidental completion. Direct YAML edits use the dates you enter.

## Architecture and limits

- `src/domain/` contains the Zod model, graph algorithms, local calendar, pure scheduler and YAML syntax-tree updates. `src/layout.ts` places ordered layers and routes edges. `src/checklists.ts` maps rendered GFM items to Markdown offsets.
- `src/useProject.ts` manages validation, history and drafts. `src/storage.ts` isolates localStorage. React views in `src/ui/` use React Flow, dnd-kit and CodeMirror.
- One active project per origin. Browser storage has a quota and clearing it erases the project. Export YAML for backups and before switching browsers. Undo history is in memory. Avoid editing in multiple tabs simultaneously.
- YAML aliases are unsupported. Visual edits preserve comments and styles where possible but can normalize whitespace and wrapping. Raw HTML and embedded Markdown images are disabled. Long titles are truncated on cards. Dense graphs can have overlapping edges. The calendar models weekdays only.
