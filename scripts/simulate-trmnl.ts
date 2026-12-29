/**
 * Quick local smoke test against a running `wrangler dev` server.
 *
 * Usage:
 *   npm run dev        # in terminal 1
 *   npm run simulate   # in terminal 2 (optional base URL as arg)
 */
export {};

const base = (process.argv[2] || "http://localhost:8787").replace(/\/+$/, "");
const token = process.env.DEV_ACCESS_TOKEN || "dev-local-token";

async function main() {
  console.log(`Simulating TRMNL requests against ${base}...\n`);

  const healthRes = await fetch(`${base}/health`);
  console.log(`GET /health -> ${healthRes.status}`, await healthRes.json());

  const docsRes = await fetch(`${base}/docs`);
  console.log(`GET /docs    -> ${docsRes.status} (${(await docsRes.text()).length} bytes HTML)`);

  const supportRes = await fetch(`${base}/support`);
  console.log(`GET /support -> ${supportRes.status} (${(await supportRes.text()).length} bytes HTML)`);

  const formBody = new URLSearchParams({
    user_uuid: "00000000-0000-4000-8000-000000000000",
    "trmnl[user][first_name]": "Developer",
    "trmnl[user][utc_offset]": "-18000",
    "trmnl[device][width]": "800",
    "trmnl[device][height]": "480",
    "trmnl[device][orientation]": "landscape",
    "trmnl[plugin_settings][instance_name]": "Simulated Instance",
  }).toString();

  const started = performance.now();
  const markupRes = await fetch(`${base}/markup`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formBody,
  });
  const elapsedMs = Math.round(performance.now() - started);

  if (!markupRes.ok) {
    console.error(`POST /markup failed (${markupRes.status}):`, await markupRes.text());
    process.exit(1);
  }

  const json = (await markupRes.json()) as Record<string, unknown>;
  const requiredKeys = [
    "markup",
    "markup_half_horizontal",
    "markup_half_vertical",
    "markup_quadrant",
    "merge_variables",
  ];
  const missing = requiredKeys.filter((k) => !(k in json));
  if (missing.length > 0) {
    console.error("Missing required keys in /markup response:", missing);
    process.exit(1);
  }

  console.log(`POST /markup -> ${markupRes.status} in ${elapsedMs}ms (TRMNL budget: 10,000ms)`);
  console.log("Returned layouts:", requiredKeys.slice(0, 4).join(", "));
  console.log("merge_variables:", JSON.stringify(json.merge_variables, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
