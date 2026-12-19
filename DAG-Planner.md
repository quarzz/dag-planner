# DAG Planner

DAG Planner is a local-first tool for planning long projects you work on by yourself. You define milestones, estimate how many working days each needs, and connect the ones that depend on each other. The planner shows what you can start, what comes next, and when you’re likely to finish.

The dates are **soft forecasts**. You can spend a week studying a difficult proof, revise your estimate, and immediately see what that means for the rest of the project. You never need to assign work to individual calendar days.

## How to read a plan

The **Graph** shows what depends on what. The **Execution Order** shows how you intend to spend your time. This distinction matters when several tasks are ready at once.

Imagine you want to write a short research note. First you need to review a theorem and work through some examples. You can do those two things in either order. Writing depends on both.

```text
Review the theorem       Work through examples
      3 days                    4 days
         │                         │
         └────────────┬────────────┘
                      ↓
             Write the note
                 2 days
```

The two upper cards share a layer because neither requires the other. You still work through them one at a time. The project takes **nine working days** in either order.

- **Arrows** point from a prerequisite to the task it unlocks. Hover over a blocked card to see its unfinished prerequisites.
- **Layers** group tasks by dependency depth and your preferred placement. The date at the left is the latest finish in that layer.
- **Colors** group related topics, such as algebra or paper preparation. They have no effect on dates.
- **Next** marks the first unfinished task in the queue. The summary above the graph shows completed tasks, working days left, the projected project finish, and your working week.

### Task states

| State | Appearance | Meaning |
| --- | --- | --- |
| Available | Full category color, stronger border and subtle shadow | All prerequisites are completed. Any available task can be finished. |
| Blocked | Faint category color, dashed border and lock icon | One or more prerequisites are still unfinished. You can edit the milestone and its notes. |
| Completed | Original category color, accent stripe, strikethrough, green checkmark and Done badge | The task has an actual finish date. |

### Moving tasks between layers

Hover over a card to reveal **↑**, **↓**, and **↻** controls. Moving up is limited by the task’s prerequisites. Moving down pushes dependent tasks down when necessary. Reset removes the task’s manual constraint.

The **Layer (minimum)** field in the task editor and the optional YAML property `layer` represent the same setting. A task without prerequisites defaults to Layer 1. Every other task starts at least one layer below its deepest prerequisite. An explicit minimum can place it further down.

For example, if the theorem review is in Layer 1 and the note has `layer: 4`, the note appears in Layer 4. Moving the review to Layer 5 pushes the note to at least Layer 6. Moving the review back allows the note to return to Layer 4, provided its other prerequisites permit it.

The original columns are preserved where space permits. Empty layers add no working days. With the default execution order, moving a task can change its projected dates by changing its position in the queue. A custom execution order stays independent of visual placement.

## How dates move

Suppose you start on Monday, January 4, 2027, and work Monday through Friday. The first working day counts as day one. A one-day task started on Monday finishes on Monday.

| What changes | Theorem review finishes | Examples finish | Note and project finish |
| --- | --- | --- | --- |
| Original plan | Jan 6 | Jan 12 | **Jan 14** |
| Do the examples first instead | Jan 12 | Jan 7 | **Jan 14** |
| Keep the original order and finish the review early on Jan 5 | Jan 5 actual | Jan 11 | **Jan 13** |
| Reopen the review after that early finish | Jan 8 | Jan 14 | **Jan 18** |

The last row illustrates what **unchecking** means. Three days of review are needed again. The unfinished queue still begins on January 6, so those three working days push the finish from Wednesday, January 13 to Monday, January 18. If you checked the box by mistake, use **Undo** to restore the previous plan.

The planner follows four rules.

1. With no completed tasks, begin on the first working day on or after the planned start. Once tasks are complete, work must also begin strictly after the most recent actual finish.
2. Count each unfinished task’s remaining days if specified, otherwise its full estimate. Skip unselected weekdays. Begin the next task on the next working day.
3. Keep actual finishes fixed. The project finish is the latest actual or projected finish across all tasks.
4. Opening the app leaves the schedule in place. If a projected finish passes, the date is marked overdue. To move unfinished work forward explicitly, open **Project settings** and set **Planned start date** to **Today** or another date.

When reopening a milestone would move the queue backward, the app advances the planned start to the calendar day after the removed finish. This preserves the added work across reloads without storing projected dates.

A milestone can only be completed once all its prerequisites are complete. Reopening a milestone that already has completed dependents requires reopening those dependents first. Actual finish dates can be edited in task properties.

## Working with milestones

| To do this | Use this control |
| --- | --- |
| Create a milestone | Click **Add task**, press **N**, or double-click empty canvas space. |
| Read notes or work through a checklist | Click the card to open or close its details. Switch between **Preview** and **Markdown** in the details panel. |
| Change an estimate, prerequisites, links, or actual finish | Double-click the card or choose **Edit task**. |
| Connect two tasks | Drag from the prerequisite’s bottom handle to the next task’s top handle. Select an arrow to remove it. |
| Change a task’s graph layer | Hover over its card and use the up and down arrows or reset button. You can also edit its minimum layer. |
| Change priorities | Drag an unfinished row in **Execution Order**. Red positions would violate a dependency. |
| Record a finish | Check the milestone on its card or in the table. The app records today’s local date. |
| Delete a milestone | Select it and press **Delete**. Choose whether to remove its connections or connect its prerequisites directly to its successors. |
| Navigate the graph | Scroll or drag to pan within the graph’s bounds. Pinch to zoom. Press **F** to fit the graph or **?** for shortcuts. |

The default queue follows layers from top to bottom and YAML declaration order within each layer. Dragging a row in **Execution Order** can move it ahead of another independent task, including one in a different graph layer. Prerequisites must still precede their dependents. **Reset to default order** restores layer-based ordering. The graph layout stays in place during table reordering.

Resize the execution panel by dragging its top border, or collapse it to see more of the graph. Use **⌘Z** and **⇧⌘Z** to undo and redo visual edits.

### When to use a checklist

Give work its own card when it needs a duration or another milestone depends on it. Keep smaller steps inside the description. For example, a theorem review might include reading a chapter, reconstructing a proof, and finding a counterexample.

Checking off a step updates the progress count on the card. Even a full checklist leaves the milestone open until you check its main box. If the work now looks shorter, edit **Remaining (days)** to update the forecast while keeping the original estimate.

## Your project file

The entire plan fits in one YAML document. Choose **Source** to edit it directly or **Split** to keep the graph alongside it. Here is the original nine-day plan, ready to import.

```yaml
version: 1
name: Research note
start: 2027-01-04
workdays: [mon, tue, wed, thu, fri]

tasks:
  review:
    title: Review the theorem
    days: 3
    color: blue
    description: |
      ## Reading and proof
      - [x] Read the statement
      - [ ] Reconstruct the proof
      - [ ] Find a counterexample when a hypothesis fails

  examples:
    title: Work through examples
    days: 4
    color: purple

  note:
    title: Write the note
    days: 2
    color: green
    after: [review, examples]
```

The keys `review`, `examples`, and `note` are stable task IDs. You can rename titles freely. A manual queue adds an `order` list of every task ID, with each prerequisite before its dependents.

Each milestone requires a title and positive integer `days`. Optional properties include `after` (prerequisite IDs), `remaining` (positive working days), `layer` (a minimum from 1 to 1000), `description` (Markdown), `color`, `links` (including Obsidian URIs), and `completed` (actual finish). The only scheduling dates in the file are the planned `start` and each finished task’s `completed` date. The app calculates the rest.

Valid source edits update the plan immediately. If the YAML is invalid, the app keeps your draft and the last valid plan separately. Fix or discard the draft to resume visual editing. While a draft is invalid, exporting saves the draft.

**Back up your work with Export YAML** in the project name menu. The browser saves one active project locally for the current site address and profile. Clearing site data removes that copy. Import your exported file to restore the plan in another browser or on another computer.

For installation and testing, see the [README](README.md). For a larger example, open the [mathematics self-study project](src/demo.yaml).
