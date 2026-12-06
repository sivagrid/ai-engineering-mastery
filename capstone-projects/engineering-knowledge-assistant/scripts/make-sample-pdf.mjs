/** Generates data/docs/postmortem-2025-11-checkout.pdf (2 pages) with headless Chrome. Run once; the PDF is committed. */
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const chrome = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
const html = `<html><body style="font-family:Arial;font-size:13px;line-height:1.5">
<h1>Postmortem: Checkout outage, 18 November 2025</h1>
<p>Severity: SEV1. Duration: 47 minutes. Impact: 31% of checkout attempts failed with HTTP 502.</p>
<h2>Timeline</h2>
<p>14:02 deploy v2025.11.18-2 of the checkout service started. 14:09 error rate alert fired. 14:15 incident commander assigned.
14:31 rollback started using the pipeline rollback job. 14:49 error rate returned to baseline.</p>
<h2>Root cause</h2>
<p>The new release reduced the database connection pool from 20 to 5 connections per instance. Under peak traffic, requests waited for connections and the load balancer timed out after 10 seconds.</p>
<div style="page-break-before:always"></div>
<h2>Contributing factors</h2>
<p>The canary ran for only 10 minutes at 2% traffic, which was below peak load, so the pool exhaustion did not appear. Connection pool size was not covered by configuration review.</p>
<h2>Action items</h2>
<p>1. Add a load test at peak traffic to the release pipeline (owner: platform-team, due 2025-12-05).
2. Alert on connection pool wait time above 200 ms (owner: sre-team, due 2025-11-28).
3. Require configuration review for pool size changes (owner: data-platform, due 2025-12-01).</p>
</body></html>`;
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
await page.setContent(html);
await page.pdf({ path: "data/docs/postmortem-2025-11-checkout.pdf", format: "A4", margin: { top: "20mm", bottom: "20mm", left: "18mm", right: "18mm" } });
await browser.close();
console.log("written data/docs/postmortem-2025-11-checkout.pdf");
