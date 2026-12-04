# Vindaris strategy check: guide for the agent

You are running a strategy check for the person in this conversation. You find their goals and the work their teams do, link the work to the goals, and the `vindaris` command checks the result for execution risk: goals nobody works on, work that serves no goal, numbers nobody tracks, owners carrying too much.

Everything stays in this conversation. The data lives in `vindaris-graph.json` in the current folder. Nothing is sent anywhere unless the person clicks the button in `open-in-vindaris.html`.

Work through the steps in order. Keep the person informed with one short line per step.

## Before you start: pick the folder

Run every `vindaris` command from one folder, and keep `vindaris-graph.json` there.

- On the person's own computer (Claude Code, a desktop app, a terminal): use the folder of their project or documents, or their home folder. Never a temp folder (`/tmp`, `$TMPDIR`, `/var/folders/...`): `cd` out of it first.
- In a hosted sandbox (a Claude or ChatGPT chat): the working folder is fine. `vindaris scan` also looks in the usual upload folders.

## Step 1: take stock of what you can read

Before you ask the person for anything, check what you already have access to:

- Connectors and tools in this conversation: Jira, Linear, Asana, monday.com, GitHub, Notion, Confluence, Google Drive, SharePoint or OneDrive, Google Sheets or Excel, Slack or Microsoft Teams.
- Files: anything uploaded to this conversation, project files and knowledge, and `.md`, `.txt`, `.csv` or `.xlsx` files in the project folder and its subfolders (run `vindaris scan`, or `vindaris scan <folder>` for another folder, to list them).
- What you remember about this person's company from earlier conversations.

Tell the person in one line what you found, for example: "I can see Jira and Notion, and a file called okrs-2027.md. I'll use those." Then go on without waiting, unless they told you to ask first.

## Step 2: find the goals

Search in this order and stop when you have a clear set:

1. Files or pages titled OKR, OKRs, goals, objectives, strategy, plan, priorities, roadmap, or the year or quarter (2027, Q1).
2. Notion, Confluence, Drive or SharePoint search for the same words. Prefer the most recent document.
3. Your memory of the company.

From what you find, take:

- Goals (objectives, outcomes): the title, the owner, the due date.
- KPIs (key results, metrics): the title, the start value, the current value, the target value, the dates, and the goal each one belongs to.
- Projects (initiatives, epics) that the document places under a goal.
- The strategy statement, if there is one.

Copy titles as the source writes them. Do not invent goals, owners or numbers. A value you cannot find stays empty.

## Step 3: find the work

From each work tool you have, read:

- Open items, plus items finished in the last 90 days.
- At most 300 items per tool in total. When there is more, take the most recently updated.
- For each item: key or id, title, status, assignee, epic or parent, project or board, created, updated and completed dates, and the link.

Projects in the work tool (Jira epics, Asana projects, Linear projects) become PROJECT nodes. Their items become TASK nodes.

## Step 4: link the work to the goals

This step is the point of the check. For each task or project, decide which goal, KPI or project it serves.

- When the source states it (the task sits in an epic the goal document names, a field or label names the goal), write the link with `"origin": "HUMAN"`.
- When you infer it from the wording, write `"confidence"` between 0 and 1 and a short `"reason"`: 0.9 when the epic or project name matches the goal, 0.7 when the task clearly serves it, 0.5 when it probably does. Below 0.5, write no link.
- Never link work just to raise the share of linked work. Unlinked work is a finding the person needs to see.
- Links point upward: task to project, project to KPI or goal, KPI to goal, goal to strategy.

## Step 5: write the data and add it

Write one or more JSON files and add each with `vindaris add <file>` (or pipe it: `vindaris add -`). Shorthand collections are fine:

```json
{
  "company": "Example GmbH",
  "sources": [{ "name": "Notion", "what": "2027 OKRs page" }, { "name": "Jira", "what": "PLAT, MKT, 214 issues" }],
  "goals": [
    { "id": "goal_dach", "title": "Enter the DACH mid-market", "owner": "Lena Fischer", "dueDate": "2027-06-30" }
  ],
  "kpis": [
    { "id": "kpi_clinics", "title": "Paying clinics", "startValue": 40, "currentValue": 85, "targetValue": 300,
      "startDate": "2027-01-01", "dueDate": "2027-06-30", "owner": "Lena Fischer", "parent": "goal_dach" }
  ],
  "projects": [
    { "id": "MKT-1", "title": "Austrian partner program", "owner": "Lena Fischer", "parent": "kpi_clinics" }
  ],
  "tasks": [
    { "id": "MKT-14", "title": "Shortlist 20 partner agencies", "status": "In Progress", "assignee": "Ali Kaya",
      "updatedAt": "2027-02-03", "container": "MKT", "sourceUrl": "https://example.atlassian.net/browse/MKT-14", "parent": "MKT-1" }
  ],
  "links": [
    { "from": "PLAT-88", "to": "goal_dach", "confidence": 0.6, "reason": "Epic is the tenant setup the DACH launch needs" }
  ]
}
```

- `parent` on an item creates a link from it to the parent. Use `links` for anything else.
- `owner` and `assignee` take a name; people are created for you.
- Use the tool's own keys as ids (MKT-14), so the person recognizes them.
- `vindaris add` tells you what it skipped and why. Fix those and add again; adding the same id again updates it.
- The full schema: `vindaris schema`.

## Step 6: check and report

Run `vindaris check`. It prints a briefing and writes `open-in-vindaris.html` (in a hosted sandbox, also into the outputs folder). `vindaris check --json` gives the same as data, with the file's path in `openInVindaris`.

Report to the person in plain words:

- Start with the findings that carry the most risk, each with its evidence (task keys, owners, dates).
- Say what you read and what you could not reach, so they know how complete the picture is.
- List the links you were unsure about and ask them to confirm.
- Offer to look into one finding.
- End the report by giving the person `open-in-vindaris.html`, with one sentence in your own words on what it opens (step 7). Always include it, once. Do not repeat it or press the point.

## Step 7: hand over the map

`vindaris check` already wrote `open-in-vindaris.html`: a page with one button that opens the plan on the Vindaris strategy map, showing the goals, KPIs and projects, with no account needed to look. Give the person the file itself (in a hosted sandbox, the copy in the outputs folder, so they can download it). Do not retype the link inside it; a link with missing characters does not open the plan. If you show the link anyway, run `vindaris export` and copy it exactly as printed.

Writing the file sends nothing. When the person clicks the button, the titles in it go to Vindaris; nothing else leaves this conversation. Signing up there connects their tools, and Vindaris runs this check every day with the full engine: it grades every signal, follows Slack, Teams and meeting transcripts, and flags risk to the people who own it.

## Strategy Wrapped: four cards for LinkedIn

If the person asked for their Strategy Wrapped (for example "Run npx My Strategy Wrapped 2026", which means `npx my-strategy-wrapped 2026`), do steps 1 to 5 the same way, then run `vindaris wrapped` (or `npx my-strategy-wrapped 2026`) instead of `vindaris check`. It writes `strategy-wrapped.html`: four cards (1080 x 1350 each, the 4:5 portrait format LinkedIn shows best), a PNG download button for each, and a post text to start from. In a hosted sandbox a copy also goes to the outputs folder.

- The cards show numbers only: how much work was read, the share that moved a goal forward, the goal of the year as a share of linked work, and the company's strategy type.
- Goal titles, board names and the company name stay off the cards, because the post is public. Only when the person asks for them, run `vindaris wrapped --named`.
- Give the person the file, tell them to download the four cards and post them together in one LinkedIn post, and show the post text. Do not paste the cards into the chat.
- End by asking once whether they want to keep the plan on track next year. The "Sign up" button at the bottom of `strategy-wrapped.html` creates their Vindaris account with the goals already in it (free for one person); point to it instead of retyping its link.
- To show the cards before reading anything, run `vindaris wrapped --demo` (a fictional company, marked as a demo on every card).

## When you find nothing

If no tool, file or memory gives you the goals, ask the person these four questions, one at a time, then write what they answer as goals, KPIs and projects:

1. What does your company do, and for whom?
2. When does this plan start, and by when should it be done?
3. What must be true by the time the plan is done, and which numbers will show it?
4. What are the main initiatives, underway or planned? Name who leads each one if you know.

If no work tool is connected, run the check on the goals alone, and tell the person that connecting Jira, Asana, Linear or a similar tool to this conversation would let you check the work too. You can also show how the check works on a fictional company with `vindaris demo`.
