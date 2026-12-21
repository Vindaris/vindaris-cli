# my-strategy-wrapped-2026

Your strategy year in four cards, made by your AI assistant. Ask Claude:

> Run `npx my-strategy-wrapped-2026`

Claude finds your goals in the tools and files it can already read, links the work in Jira, Linear, Asana, GitHub or monday.com to them, and [vindaris](https://www.npmjs.com/package/vindaris) checks the result. You get `strategy-wrapped.html`: four 1080 x 1350 cards for one LinkedIn post, a PNG download for each, and a post text to start from.

1. How much work was analyzed, and against how many goals
2. The share of current work that moved a goal forward
3. Your goal of the year: the share of linked work it took
4. Your strategy type

The cards show numbers only. Goal titles and your company name appear only when you ask (`--named`). No account, no API key; the data stays in `vindaris-graph.json` in your assistant's workspace.

```
npx my-strategy-wrapped 2026            Make the cards (prints the guide first if there is no data yet)
npx my-strategy-wrapped 2026 --named    The same, with goal titles and the company name
npx my-strategy-wrapped --demo          The cards for a fictional company
npx my-strategy-wrapped add <file>      Any vindaris command passes through
```

`npx my-strategy-wrapped-2026` does the same as `npx my-strategy-wrapped 2026`. Made by [Vindaris](https://vindaris.com/ai-agents).
