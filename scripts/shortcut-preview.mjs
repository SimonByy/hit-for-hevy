// Renders public/shortcut-preview.png: an illustration of the finished "HIT Health" Shortcut,
// drawn in the style of the Shortcuts editor so people can rebuild it from the picture.
// It's a drawing, not a screenshot: no Apple icons or logos, line icons from lucide.
// Run: node scripts/shortcut-preview.mjs   (needs `npx playwright install chromium` once)

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Activity, Bell, Calculator, CalendarClock, Globe, HeartPulse, Moon, Repeat, Type, Variable, Hash, FileText,
} from "lucide-react";
import { chromium } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";

const icon = (Icon) => renderToStaticMarkup(createElement(Icon, { size: 17, strokeWidth: 2.2, color: "white" }));

// Action colours roughly follow the Shortcuts categories (Health, Scripting, Text, Web...).
const KIND = {
  health: { bg: "#FF2D55", icon: HeartPulse },
  sleep: { bg: "#5E5CE6", icon: Moon },
  text: { bg: "#FFB800", icon: Type },
  variable: { bg: "#FF9500", icon: Variable },
  repeat: { bg: "#8E8E93", icon: Repeat },
  date: { bg: "#FF3B30", icon: CalendarClock },
  calc: { bg: "#8E8E93", icon: Calculator },
  number: { bg: "#8E8E93", icon: Hash },
  details: { bg: "#FF2D55", icon: Activity },
  url: { bg: "#007AFF", icon: Globe },
  notify: { bg: "#FF3B30", icon: Bell },
  combine: { bg: "#FFB800", icon: FileText },
};

const v = (name) => `<span class="var">${name}</span>`; // a variable token
const p = (text) => `<span class="param">${text}</span>`; // a tappable parameter
const lit = (text) => `<span class="lit">${text}</span>`; // typed text

let n = 0;
function action(kind, html, opts = {}) {
  n += 1;
  const k = KIND[kind];
  return `<div class="action${opts.indent ? " indent" : ""}">
    <div class="num">${n}</div>
    <div class="card">
      <div class="row"><span class="ic" style="background:${k.bg}">${icon(k.icon)}</span><div class="body">${html}</div></div>
      ${opts.extra ?? ""}
    </div>
  </div>`;
}
const marker = (text, indent = false) => `<div class="action marker${indent ? " indent" : ""}"><div class="num"></div><div class="card ghost">${text}</div></div>`;
const section = (text) => `<div class="section">${text}</div>`;

const rows = [
  section("Your token"),
  action("text", `${lit("paste your token here")}`, { extra: `<div class="hint">Import question: “Paste your HIT token”</div>` }),
  action("variable", `Set variable ${p("Token")} to ${v("Text")}`),

  section("Last night's sleep"),
  action("sleep", `Find ${p("Health Samples")} where`, {
    extra: `<div class="filters"><div>${p("Type")} is ${p("Sleep Analysis")}</div><div>${p("End Date")} is ${p("today")}</div></div><div class="hint">No other filters</div>`,
  }),
  action("repeat", `Repeat with each item in ${v("Health Samples")}`),
  action("details", `Get ${p("Start Date")} from ${v("Repeat Item")}`, { indent: true }),
  action("date", `Format ${v("Start Date")} ${p("ISO 8601")}`, { indent: true, extra: `<div class="hint">Include ISO 8601 Time: on</div>` }),
  action("details", `Get ${p("End Date")} from ${v("Repeat Item")}`, { indent: true }),
  action("date", `Format ${v("End Date")} ${p("ISO 8601")}`, { indent: true, extra: `<div class="hint">Include ISO 8601 Time: on</div>` }),
  action("details", `Get ${p("Value")} from ${v("Repeat Item")}`, { indent: true }),
  action("text", `${lit('{"start":"')}${v("Formatted Date")}${lit('","end":"')}${v("Formatted Date")}${lit('","value":"')}${v("Value")}${lit('"}')}`, { indent: true }),
  marker("End Repeat"),
  action("combine", `Combine ${v("Repeat Results")} with ${p("Custom")} ${lit(",")}`),
  action("text", `${lit("[")}${v("Combined Text")}${lit("]")}`),
  action("variable", `Set variable ${p("Sleep")} to ${v("Text")}`),

  section("Heart rate variability"),
  action("date", `${p("Current Date")}`),
  action("date", `${p("Subtract")} ${lit("12")} ${p("hours")} from ${v("Date")}`, { extra: `<div class="hint">Then set variable NightStart</div>` }),
  action("health", `Find ${p("Health Samples")} where`, {
    extra: `<div class="filters"><div>${p("Type")} is ${p("Heart Rate Variability")}</div><div>${p("Start Date")} is between ${v("NightStart")} and ${v("Current Date")}</div></div>`,
  }),
  action("calc", `${p("Average")} of ${v("Health Samples")}`),
  action("number", `Round ${v("Statistics Result")} to ${p("Ones Place")}`),
  action("variable", `Set variable ${p("HRV")} to ${v("Rounded Number")}`),

  section("Resting heart rate"),
  action("health", `Find ${p("Health Samples")} where`, {
    extra: `<div class="filters"><div>${p("Type")} is ${p("Resting Heart Rate")}</div><div>${p("Start Date")} is in the last ${lit("1")} ${p("day")}</div><div>Sort by ${p("Start Date")} · ${p("Latest First")} · Limit ${lit("1")}</div></div>`,
  }),
  action("details", `Get ${p("Value")} from ${v("Health Samples")}`),
  action("number", `Round ${v("Value")} to ${p("Ones Place")}`),
  action("variable", `Set variable ${p("RestingHR")} to ${v("Rounded Number")}`),

  section("Send it"),
  action("date", `Format ${v("Current Date")} ${p("Custom")} ${lit("yyyy-MM-dd")}`),
  action("url", `Get contents of ${lit("https://hit-for-hevy.vercel.app/api/health")}`, {
    extra: `<div class="filters">
      <div>Method ${p("POST")}</div>
      <div>Headers: ${lit("Authorization")} = ${lit("Bearer ")}${v("Token")}</div>
      <div>Request Body ${p("JSON")}</div>
      <div class="kv">${lit("date")} ${v("Formatted Date")}</div>
      <div class="kv">${lit("source")} ${lit("apple_shortcut")}</div>
      <div class="kv">${lit("sleep_segments")} ${v("Sleep")}</div>
      <div class="kv">${lit("hrv_ms")} ${v("HRV")}</div>
      <div class="kv">${lit("resting_hr")} ${v("RestingHR")}</div>
    </div>`,
  }),
  action("notify", `Show notification ${lit("HIT: health data sent")}`),
];

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #F2F2F7; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #000; width: 390px; }
  header { padding: 18px 16px 6px; }
  header .title { font-size: 28px; font-weight: 700; }
  header .sub { font-size: 13px; color: rgba(60,60,67,.6); margin-top: 2px; }
  .section { font-size: 13px; text-transform: uppercase; color: rgba(60,60,67,.6); padding: 14px 16px 6px 40px; }
  .action { display: flex; align-items: flex-start; padding: 4px 12px 4px 6px; }
  .action.indent { padding-left: 26px; }
  .num { width: 22px; flex: none; text-align: right; padding: 13px 6px 0 0; font-size: 11px; color: rgba(60,60,67,.45); font-variant-numeric: tabular-nums; }
  .card { flex: 1; background: #fff; border-radius: 12px; padding: 10px 12px; box-shadow: 0 0.5px 0 rgba(0,0,0,.06); }
  .card.ghost { background: transparent; box-shadow: none; color: rgba(60,60,67,.6); font-size: 15px; padding: 6px 4px; }
  .row { display: flex; gap: 10px; align-items: flex-start; }
  .ic { width: 28px; height: 28px; border-radius: 7px; display: flex; align-items: center; justify-content: center; flex: none; }
  .body { font-size: 15px; line-height: 26px; }
  .param { color: #007AFF; }
  .var { display: inline-block; background: rgba(0,122,255,.12); color: #007AFF; border-radius: 6px; padding: 0 6px; line-height: 22px; margin: 0 1px; font-size: 14px; }
  .lit { color: #000; background: rgba(118,118,128,.12); border-radius: 5px; padding: 0 4px; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; }
  .filters { margin: 6px 0 0 38px; display: grid; gap: 4px; font-size: 14px; line-height: 22px; }
  .filters .kv { padding-left: 12px; }
  .hint { margin: 4px 0 0 38px; font-size: 12px; color: rgba(60,60,67,.6); }
  footer { font-size: 12px; color: rgba(60,60,67,.6); padding: 14px 16px 22px; text-align: center; }
</style></head><body>
  <header><div class="title">HIT Health</div><div class="sub">What the finished Shortcut looks like. Drawing, not a screenshot.</div></header>
  ${rows.join("\n")}
  <footer>Names may differ a little in other languages.</footer>
</body></html>`;

mkdirSync("public", { recursive: true });
writeFileSync("scripts/shortcut-preview.html", html);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: "public/shortcut-preview.png", fullPage: true });
await browser.close();
console.log("wrote public/shortcut-preview.png");
