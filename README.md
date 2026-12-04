# vindaris

A strategy check that runs inside your AI assistant. Ask Claude:

> Run `npx vindaris` in your sandbox and show me where our strategy is at risk.

Your assistant finds your goals in the tools and files it can already read (Notion, Confluence, Drive, SharePoint, `.md` files, its memory of your company), reads the tasks and issues in Jira, Linear, Asana, GitHub or monday.com, and links each piece of work to the goal it serves. `vindaris` then checks the result and returns a briefing:

- goals with no work, or whose work has gone quiet
- current work that traces to no goal, and where it sits
- goals with no number, KPIs nobody updates, KPIs behind pace
- one person owning too many goals, and goals nobody owns

No account and no API key. The data stays in `vindaris-graph.json` in your assistant's workspace.

## Strategy Wrapped

Ask Claude:

> Run `npx my-strategy-wrapped 2026`

`my-strategy-wrapped` (and `my-strategy-wrapped-2026`, the same with the year built in) is a small entry package for `vindaris wrapped`: same check, different output: four cards for one LinkedIn post (1080 x 1350 PNG each), in the spirit of a year-in-review.

1. How much work your assistant read, and against how many goals
2. The share of current work that moved a goal forward
3. Your goal of the year: the share of linked work it took
4. Your strategy type, from The Sharpshooter to The Side-Quest Collector

The cards show numbers only. Goal titles, board names and your company name appear only with `--named`. `npx vindaris wrapped --demo` shows the cards on a fictional company.

## Commands

```
npx vindaris guide            How to run the check (for the agent; read first)
npx vindaris scan [dir]       List local files that may hold goals or work
npx vindaris add <file|->     Add goals, KPIs, projects, tasks and links from JSON
npx vindaris status           What the graph holds so far
npx vindaris check [--json]   Run the check and print the briefing
npx vindaris export           Rewrite open-in-vindaris.html and print its link
npx vindaris wrapped          Four Strategy Wrapped cards for LinkedIn (--named, --demo)
npx vindaris demo             Run the check on a fictional company
```

## The rules

The check uses fixed, published values, so you can see why each finding fired (`src/check.js`, `RULES`):

| Rule | Fires when |
|---|---|
| Goal without work | No task or project traces to the goal, or none of its tasks changed in 30 days |
| Work without goal | Current tasks (open, or done in the last 90 days) trace to no goal; high above 30% |
| KPI untracked or behind pace | A goal has no KPI, a KPI has no current value, or the share of time used exceeds progress by 20 points |
| Owner overload | One person owns 3 or more goals, or more than half of them |

Links the agent guessed with a confidence below 0.6 do not count until a person confirms them.

The [Vindaris app](https://vindaris.com) runs a fuller engine on the same model: it grades every signal from your tools, Slack, Teams and meeting transcripts, and flags risk to the people who own it every day.

## Data model

The graph follows the public [Vindaris Work Graph schema](https://github.com/Vindaris/work-graph-schema) (copied into `schema/`, CC BY 4.0). `vindaris add` also takes a shorthand with `goals`, `kpis`, `projects`, `tasks` and `links` collections; see `vindaris guide`.

## Keep it live

`vindaris check` also writes `open-in-vindaris.html`, a page with one button that opens the plan on the Vindaris strategy map (goals, KPIs and projects, titles only). Writing it sends nothing; the titles leave the workspace only when you click the button.

## Development

`npm test` runs the tests. `schema/` and `examples/sample-graph.json` are copies from [work-graph-schema](https://github.com/Vindaris/work-graph-schema): change them there, then run `node scripts/sync-schema.mjs`. CI fails when the copies differ.
