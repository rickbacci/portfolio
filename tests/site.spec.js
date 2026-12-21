const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const PHONE = "216-571-1397";
const FORBIDDEN = [PHONE, "2165711397", "linkedin", "turing bootcamp"];

test.beforeEach(async ({ page }) => {
  page.__errors = [];
  page.__broken = [];
  page.on("pageerror", (err) => page.__errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") page.__errors.push(msg.text());
  });
  page.on("response", (res) => {
    const url = res.url();
    if (url.startsWith("http://127.0.0.1:4173") && res.status() >= 400) {
      page.__broken.push(`${res.status()} ${url}`);
    }
  });
});

async function expectClean(page) {
  expect(page.__errors, page.__errors.join("\n")).toEqual([]);
  expect(page.__broken, page.__broken.join("\n")).toEqual([]);
}

test("2026 hero, theme, copy email, projects, portrait, and skyline", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /Full-stack developer/ })).toBeVisible();
  await expect(page.getByText("Open to full-time & contract · Local (Cleveland) or Remote")).toBeVisible();
  await expect(page.getByText(/calm under pressure, tested before it ships/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const portrait = page.locator('img[alt="Portrait of Richard L. Bacci"]');
  await expect(portrait).toBeVisible();
  await expect.poll(() => portrait.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  const skylineLoaded = await page.evaluate(() => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
    img.src = "/img/header-bg.jpg";
  }));
  expect(skylineLoaded).toBe(true);
  const heroBg = await page.locator(".hero-bg").evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(heroBg).toContain("header-bg.jpg");

  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(lightBg).not.toBe("rgb(11, 15, 23)");
  await expect.poll(() => portrait.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(darkBg).toBe("rgb(11, 15, 23)");

  await page.locator("#copy-email").click();
  await expect(page.locator("#copy-email-label")).toHaveText("Copied");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("rickbacci@gmail.com");

  const privateCard = page.locator("article", { hasText: "Private Client Web App" });
  await expect(privateCard).toContainText("Private production");
  await expect(privateCard).toContainText("Hostinger");
  await expect(privateCard.locator("a")).toHaveCount(0);

  await expect(page.locator('a[href="https://github.com/rickbacci/yagi"]')).toBeVisible();
  await expect(page.locator('a[href="https://github.com/rickbacci/quattrograph"]')).toBeVisible();
  await expect(page.locator('a[href="https://grandpas-toybox.netlify.app"]')).toBeVisible();
  await expect(page.locator('a[href="https://github.com/rickbacci/iracing-connector"]')).toBeVisible();
  await expect(page.locator('a[href="https://github.com/rickbacci"]').first()).toBeVisible();

  const hrefs = await page.locator("a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") || ""));
  expect(hrefs.some((href) => /github\.com\/.*grandpa/i.test(href))).toBe(false);
  expect(hrefs.join("\n").toLowerCase()).not.toContain("linkedin");

  await expect(page.getByRole("heading", { name: "How this site was rebuilt (2016 → 2026)" })).toBeVisible();
  await expect(page.getByText("Replaced my original 2016 Jekyll portfolio site with a zero-dependency static build using a versioned multi-agent PR/CI workflow in Grok Bot.")).toBeVisible();
  await expect(page.getByText(/2016 · Original toggle above/)).toBeVisible();
  await expect(page.getByText(/Turing bootcamp/i)).toHaveCount(0);

  const html = await page.content();
  for (const term of FORBIDDEN) {
    expect(html.toLowerCase()).not.toContain(term.toLowerCase());
  }

  await expectClean(page);
});

test("2016 toggle loads the preserved snapshot and returns", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "2016 · Original" }).click();
  const frame = page.frameLocator("#era-frame");
  await expect(frame.getByRole("heading", { name: "About" })).toBeVisible();
  await expect(frame.getByText("Hello! My name is Ricky Bacci")).toBeVisible();
  await expect(frame.getByRole("heading", { name: "IdeaBox" })).toBeVisible();
  await expect(frame.getByRole("heading", { name: "Tron" })).toBeVisible();
  await expect(frame.getByRole("heading", { name: "Ontarget" })).toBeVisible();
  const archivedPortrait = frame.locator('img[alt="Picture of Ricky Bacci"]');
  await expect(archivedPortrait).toBeVisible();
  await expect.poll(() => archivedPortrait.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "2026 · Now" }).click();
  await expect(page.getByRole("heading", { name: /Full-stack developer/ })).toBeVisible();
  await expect(page.locator("#era-frame")).toBeHidden();
  await expectClean(page);
});

test("direct 2016 page links back to 2026", async ({ page }) => {
  await page.goto("/2016/");
  await expect(page.getByRole("link", { name: "← 2026 · Now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Portfolio" })).toBeVisible();
  const css = await page.request.get("/2016/style.css");
  expect(css.status()).toBe(200);
  const skyline = await page.request.get("/2016/img/header-bg.jpg");
  expect(skyline.status()).toBe(200);
  const headshot = await page.request.get("/2016/img/about/oval_me.jpg");
  expect(headshot.status()).toBe(200);
  await page.getByRole("link", { name: "← 2026 · Now" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: /Full-stack developer/ })).toBeVisible();
  await expectClean(page);
});

test("resume pdf matches the committed file and sections mirror it", async ({ page, request }) => {
  const response = await request.get("/resume.pdf");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"] || "").toContain("pdf");
  const body = Buffer.from(await response.body());
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  const disk = fs.readFileSync(path.join(__dirname, "..", "resume.pdf"));
  expect(Buffer.compare(body, disk)).toBe(0);

  await page.goto("/");
  const skills = page.locator("#skills");
  await expect(skills).toContainText("Languages & Frameworks: Ruby on Rails (Rails 4–8), JavaScript, Python, C#, QML, React, React Native, Node.js, HTML, CSS");
  await expect(skills).toContainText("Infrastructure & Data: Docker, Kamal, PostgreSQL, Firebase, AWS, Netlify, Linux, Git, GitHub CI");
  await expect(skills).toContainText("Practices & Tooling: Test-Driven Development (RSpec, Capybara), AI-assisted development (Grok Bot, OpenCode, Gemini), multi-agent PR/CI review workflows");

  const experience = page.locator("#experience");
  await expect(experience).toContainText("Independent Software Development");
  await expect(experience).toContainText("2025 – Present");
  await expect(experience).toContainText("Wander, Inc. — Full-Stack Web Developer");
  await expect(experience).toContainText("May 2019 – Sep 2019");
  await expect(experience).toContainText("Tradery Labs, Inc. — Full-Stack Web Developer");
  await expect(experience).toContainText("Jan 2018 – Jan 2019");
  await expect(experience).toContainText("Wastebits, Inc. — Full-Stack Web Developer");
  await expect(experience).toContainText("Oct 2016 – Jan 2018");
  await expect(experience).toContainText("Freelance Software Development");
  await expect(experience).toContainText("2014 – 2019");
  await expect(experience).toContainText("Village of Cuyahoga Heights Fire Department — Firefighter / Paramedic & IT Administrator");
  await expect(experience).toContainText("Aug 1991 – Dec 2014");
  await expect(experience).toContainText("Union President (Local #702)");
  await expect(experience).toContainText("closed-caption stream processing");

  const education = page.locator("#education");
  await expect(education).toContainText("Turing School of Software & Design — Full-Stack Web Engineering");
  await expect(education).toContainText("2015 – 2016");
  await expect(education).toContainText("Intensive 7-month program in Ruby, Rails, JavaScript, OOP, TDD/BDD, APIs, security, and Agile workflows.");

  const script = await request.get("/site.js");
  const scriptText = (await script.text()).toLowerCase();
  for (const term of FORBIDDEN) {
    expect(scriptText).not.toContain(term.toLowerCase());
  }
  await expectClean(page);
});

test("copy email falls back when the clipboard API rejects", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("clipboard blocked")) }
    });
  });
  await page.goto("/");
  await page.locator("#copy-email").click();
  const label = page.locator("#copy-email-label");
  await expect(label).toHaveText(/Copied|Press Ctrl\+C to copy/);
  if ((await label.textContent()) === "Press Ctrl+C to copy") {
    await expect(page.locator("#copy-email-fallback")).toBeVisible();
  }
  await expectClean(page);
});

test("public html has no phone number, LinkedIn link, or bootcamp wording", async () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "test-results" || entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html") || full.endsWith(`${path.sep}site.js`) || full.endsWith(`${path.sep}site.css`)) files.push(full);
    }
  };
  walk(path.join(__dirname, ".."));
  expect(files.length).toBeGreaterThan(1);
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8").toLowerCase();
    expect(text, file).not.toContain("216-571-1397");
    expect(text, file).not.toContain("2165711397");
    expect(text, file).not.toContain("linkedin");
    expect(text, file).not.toContain("turing bootcamp");
  }
});

test("netlify config publishes static files with security headers", async () => {
  const root = path.join(__dirname, "..");
  const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
  const headers = fs.readFileSync(path.join(root, "_headers"), "utf8");
  expect(toml).toMatch(/publish\s*=\s*"\."/);
  expect(toml).not.toMatch(/command\s*=\s*".*jekyll/i);
  expect(toml).toContain("[context.deploy-preview]");
  expect(headers).toContain("X-Frame-Options: SAMEORIGIN");
  expect(headers).not.toContain("X-Frame-Options: DENY");
  expect(headers).toContain("Content-Security-Policy:");
  expect(headers).toContain("X-Content-Type-Options: nosniff");
  expect(headers).toContain("Strict-Transport-Security:");
  expect(headers).toContain("unsafe-inline");
});
