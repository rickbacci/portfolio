const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const PHONE_RE = /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/;
const FORBIDDEN = ["linkedin", "turing bootcamp"];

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

function radiiPx(raw, width, height) {
  const parts = String(raw || "0").trim().split(/\s+/);
  const toPx = (token, size) => (token.endsWith("%") ? (parseFloat(token) / 100) * size : parseFloat(token));
  return {
    horiz: toPx(parts[0], width),
    vert: toPx(parts[1] || parts[0], height)
  };
}

test("hero portrait ring hugs the oval without console errors or horizontal overflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".brand-loc")).toHaveText("// cleveland, oh");

  const checkOval = async () => {
    const wrap = page.locator(".portrait-wrap");
    const portrait = page.locator('img[alt="Portrait of Richard L. Bacci"]');
    await expect(portrait).toBeVisible();
    await expect.poll(() => portrait.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    await wrap.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));

    const metrics = await wrap.evaluate((el) => {
      const cs = getComputedStyle(el);
      const img = el.querySelector(".portrait");
      const ics = getComputedStyle(img);
      const rect = el.getBoundingClientRect();
      const imgRect = img.getBoundingClientRect();
      return {
        overflow: cs.overflow,
        objectFit: ics.objectFit,
        wrapRadius: cs.borderTopLeftRadius,
        imgRadius: ics.borderTopLeftRadius,
        width: rect.width,
        height: rect.height,
        imgWidth: imgRect.width,
        imgHeight: imgRect.height,
        boxShadow: cs.boxShadow,
        background: cs.backgroundColor,
        imgBackground: ics.backgroundColor
      };
    });

    expect(metrics.overflow).toBe("hidden");
    expect(metrics.objectFit).toBe("cover");
    expect(metrics.background).not.toBe("rgb(0, 0, 0)");
    expect(metrics.imgBackground).not.toBe("rgb(0, 0, 0)");
    expect(metrics.boxShadow).toContain("px");
    const wrapR = radiiPx(metrics.wrapRadius, metrics.width, metrics.height);
    const imgR = radiiPx(metrics.imgRadius, metrics.imgWidth, metrics.imgHeight);
    expect(wrapR.horiz).toBeGreaterThan(metrics.width * 0.49);
    expect(wrapR.vert).toBeGreaterThan(metrics.height * 0.49);
    expect(imgR.horiz).toBeGreaterThan(metrics.imgWidth * 0.49);
    expect(imgR.vert).toBeGreaterThan(metrics.imgHeight * 0.49);
    expect(metrics.imgWidth).toBeCloseTo(metrics.width, 0);
    expect(metrics.imgHeight).toBeCloseTo(metrics.height, 0);
    expect(metrics.height / metrics.width).toBeCloseTo(240 / 176, 2);

    const hits = await wrap.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const at = (x, y) => {
        const node = document.elementFromPoint(x, y);
        if (!node) return "none";
        return node.classList.contains("portrait") ? "portrait" : node.tagName.toLowerCase();
      };
      const inset = 18;
      return {
        corners: [
          at(rect.left + inset, rect.top + inset),
          at(rect.right - inset - 1, rect.top + inset),
          at(rect.left + inset, rect.bottom - inset - 1),
          at(rect.right - inset - 1, rect.bottom - inset - 1)
        ],
        edges: [
          at(rect.left + rect.width / 2, rect.top + 5),
          at(rect.left + rect.width / 2, rect.bottom - 6),
          at(rect.left + 5, rect.top + rect.height / 2),
          at(rect.right - 6, rect.top + rect.height / 2)
        ]
      };
    });

    expect(hits.corners).not.toContain("portrait");
    for (const edge of hits.edges) expect(edge).toBe("portrait");

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowX).toBeLessThanOrEqual(1);
  };

  await checkOval();
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await checkOval();
  await expectClean(page);
});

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

  const yagi = page.locator("#work article", { has: page.getByRole("heading", { name: "Yagi", exact: true }) });
  const quattrograph = page.locator("#work article", { has: page.getByRole("heading", { name: "Quattrograph", exact: true }) });
  const pluginCards = [
    [yagi, [
      ["GitHub", "https://github.com/rickbacci/yagi"],
      ["Omarchy Marketplace", "https://plugins.omarchy.org/plugin.html?id=richardb.yagi"]
    ]],
    [quattrograph, [
      ["GitHub", "https://github.com/rickbacci/quattrograph"],
      ["Omarchy Marketplace", "https://plugins.omarchy.org/plugin.html?id=richardb-quattrograph"]
    ]]
  ];
  for (const [card, links] of pluginCards) {
    await expect(card).toHaveCount(1);
    await expect(card.locator("a")).toHaveCount(links.length);
    for (const [name, href] of links) {
      const link = card.getByRole("link", { name, exact: true });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  }
  await expect(yagi).toContainText("Over-the-air TV plugin for Omarchy");
  await expect(quattrograph).toContainText("hypotrochoid");
  const toybox = page.locator('a[href="https://grandpas-toybox.netlify.app"]');
  await expect(toybox).toBeVisible();
  await expect(toybox).toContainText("Early rough prototype proving out automated GitHub CI checks and Netlify PR deploy previews on every branch.");
  await expect(page.locator('a[href="https://github.com/rickbacci"]').first()).toBeVisible();
  const iracing = page.locator("#work article", { hasText: "iRacing Connector" });
  await expect(iracing).toContainText("Desktop App");
  await expect(iracing).toContainText("low-latency HUD rendering");
  await expect(iracing.locator("a")).toHaveCount(0);

  const pipeline = page.locator("#work article", { has: page.getByRole("heading", { name: "Multi-Agent Dev Pipeline", exact: true }) });
  await expect(pipeline).toHaveCount(1);
  await expect(pipeline.locator(".badge")).toHaveText("Private workflow");
  await expect(pipeline.locator(".tags li")).toHaveText(["Code Review", "Multi-agent", "CI gates"]);
  await expect(pipeline).toContainText("independent builder");
  await expect(pipeline).toContainText("separate PR reviewer");
  await expect(pipeline).toContainText("verified-done proof before merge");
  await expect(pipeline).toContainText("shared skills playbook");
  await expect(pipeline.locator("a")).toHaveCount(0);

  const hrefs = await page.locator("a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") || ""));
  expect(hrefs.some((href) => /github\.com\/.*grandpa/i.test(href))).toBe(false);
  expect(hrefs.join("\n").toLowerCase()).not.toContain("linkedin");
  expect(hrefs.join("\n").toLowerCase()).not.toContain("grokbot-sync");
  expect((await page.content()).toLowerCase()).not.toContain("grokbot-sync");

  await expect(page.getByRole("heading", { name: "How this site was rebuilt (2016 → 2026)" })).toBeVisible();
  await expect(page.getByText("Replaced my original 2016 Jekyll portfolio site with a zero-dependency static build using a versioned multi-agent PR/CI workflow in Grok Bot.")).toBeVisible();
  const archiveLink = page.locator("#rebuild").getByRole("link", { name: "View the 2016 original →" });
  await expect(archiveLink).toBeVisible();
  await expect(archiveLink).toHaveAttribute("href", "/2016/");
  await expect(page.getByText(/Turing bootcamp/i)).toHaveCount(0);

  const html = await page.content();
  const visibleText = await page.locator("body").innerText();
  expect(visibleText).not.toMatch(PHONE_RE);
  expect(html).not.toMatch(PHONE_RE);
  for (const term of FORBIDDEN) {
    expect(html.toLowerCase()).not.toContain(term.toLowerCase());
  }

  await expectClean(page);
});

test("rebuild card links straight to the 2016 archive and keeps the top-bar toggle", async ({ page }) => {
  const themes = [
    { name: "Dark", attr: "dark" },
    { name: "Light", attr: "light" }
  ];

  for (const theme of themes) {
    await page.goto("/");
    await page.getByRole("button", { name: theme.name }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme.attr);

    const era = page.getByRole("group", { name: "Site version" });
    await expect(era.getByRole("button", { name: "2026 · Now" })).toBeVisible();
    await expect(era.getByRole("button", { name: "2016 · Original" })).toBeVisible();

    const card = page.locator("#rebuild");
    await expect(card.getByRole("heading", { name: "How this site was rebuilt (2016 → 2026)" })).toBeVisible();
    const link = card.getByRole("link", { name: "View the 2016 original →" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/2016/");

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowX).toBeLessThanOrEqual(1);

    await link.click();
    await expect(page).toHaveURL(/\/2016\/?$/);
    await expect(page.getByRole("heading", { name: "Portfolio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "← 2026 · Now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "About" })).toBeVisible();

    const archiveOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(archiveOverflow).toBeLessThanOrEqual(1);
    await expectClean(page);
  }
});

test("six project cards stay a 2 by 3 grid on desktop and a column on a phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "viewport matrix runs once");

  const cards = page.locator("#work .bento > article.card, #work .bento > a.card");
  const titles = [
    "Private Client Web App",
    "Yagi",
    "Quattrograph",
    "Grandpa's Toybox",
    "iRacing Connector",
    "Multi-Agent Dev Pipeline"
  ];

  await page.goto("/");

  for (const theme of ["dark", "light"]) {
    await page.getByRole("button", { name: theme === "dark" ? "Dark" : "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    for (const width of [1280, 1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await expect(cards).toHaveCount(6);
      await expect(cards.locator("h3")).toHaveText(titles);

      const boxes = await cards.evaluateAll((nodes) => nodes.map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          top: Math.round(rect.top),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          height: Math.round(rect.height)
        };
      }));

      if (width >= 1280) {
        expect(new Set(boxes.map((box) => box.left)).size).toBe(2);
        expect(new Set(boxes.map((box) => box.top)).size).toBe(3);
        for (let i = 0; i < boxes.length; i += 2) {
          expect(boxes[i].top).toBe(boxes[i + 1].top);
          expect(boxes[i].left).toBeLessThan(boxes[i + 1].left);
          expect(boxes[i].right).toBeLessThanOrEqual(boxes[i + 1].left);
          expect(Math.abs(boxes[i].height - boxes[i + 1].height)).toBeLessThanOrEqual(1);
        }
      } else {
        expect(new Set(boxes.map((box) => box.left)).size).toBe(1);
        for (let i = 1; i < boxes.length; i += 1) {
          expect(boxes[i].top).toBeGreaterThan(boxes[i - 1].top);
        }
      }

      const pipeline = cards.filter({ has: page.getByRole("heading", { name: "Multi-Agent Dev Pipeline", exact: true }) });
      await expect(pipeline.locator("a")).toHaveCount(0);
      const pipelineHtml = (await pipeline.innerHTML()).toLowerCase();
      expect(pipelineHtml).not.toContain("github.com");
      expect(pipelineHtml).not.toContain("grokbot-sync");

      const yagi = cards.filter({ has: page.getByRole("heading", { name: "Yagi", exact: true }) });
      const quattrograph = cards.filter({ has: page.getByRole("heading", { name: "Quattrograph", exact: true }) });
      await expect(yagi.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/rickbacci/yagi");
      await expect(yagi.getByRole("link", { name: "Omarchy Marketplace" })).toHaveAttribute("href", "https://plugins.omarchy.org/plugin.html?id=richardb.yagi");
      await expect(quattrograph.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/rickbacci/quattrograph");
      await expect(quattrograph.getByRole("link", { name: "Omarchy Marketplace" })).toHaveAttribute("href", "https://plugins.omarchy.org/plugin.html?id=richardb-quattrograph");

      const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflowX).toBeLessThanOrEqual(1);
    }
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
  const disk = fs.readFileSync(path.join(__dirname, "..", "public", "resume.pdf"));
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

test("copy email shows the fallback field when clipboard and execCommand both fail", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("clipboard blocked")) }
    });
  });
  await page.goto("/");
  await page.evaluate(() => {
    document.execCommand = () => false;
  });
  await page.locator("#copy-email").click();
  await expect(page.locator("#copy-email-fallback")).toBeVisible();
  await expect(page.locator("#copy-email-label")).toHaveText("Press Ctrl+C to copy");
  await expect(page.locator("#copy-email-fallback")).toHaveValue("rickbacci@gmail.com");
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
  walk(path.join(__dirname, "..", "public"));
  expect(files.length).toBeGreaterThan(1);
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const text = raw.toLowerCase();
    expect(raw, file).not.toMatch(PHONE_RE);
    expect(text, file).not.toContain("linkedin");
    expect(text, file).not.toContain("turing bootcamp");
  }
});

test("public directory contains only the static site", () => {
  const site = path.join(__dirname, "..", "public");
  const allowedTop = new Set(["index.html", "site.css", "site.js", "resume.pdf", "favicon.svg", "_headers", "img", "2016", "robots.txt", "sitemap.xml", "llms.txt"]);
  for (const name of fs.readdirSync(site)) {
    expect(allowedTop.has(name), name).toBe(true);
  }
  const banned = new Set(["MEMORY.md", "package.json", "package-lock.json", "_config.yml", "Gemfile", "Gemfile.lock"]);
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      expect(banned.has(entry.name), entry.name).toBe(false);
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
    }
  };
  walk(site);
});

test("netlify config publishes static files with security headers", async () => {
  const root = path.join(__dirname, "..");
  const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
  const headers = fs.readFileSync(path.join(root, "public", "_headers"), "utf8");
  expect(toml).toMatch(/publish\s*=\s*"public"/);
  expect(toml).not.toMatch(/publish\s*=\s*"\."/);
  expect(toml).not.toMatch(/command\s*=\s*".*jekyll/i);
  expect(toml).toContain("[context.deploy-preview]");
  expect(toml).toContain("[[headers]]");
  expect(toml).toContain('X-Frame-Options = "SAMEORIGIN"');
  expect(toml).toContain("Content-Security-Policy");
  expect(toml).toContain('X-Content-Type-Options = "nosniff"');
  expect(toml).toContain("Strict-Transport-Security");
  expect(headers).toContain("X-Frame-Options: SAMEORIGIN");
  expect(headers).not.toContain("X-Frame-Options: DENY");
  expect(headers).toContain("Content-Security-Policy:");
  expect(headers).toContain("X-Content-Type-Options: nosniff");
  expect(headers).toContain("Strict-Transport-Security:");
  expect(headers).toContain("unsafe-inline");
});

const PUBLIC_GITHUB = new Set([
  "https://github.com/rickbacci",
  "https://github.com/rickbacci/yagi",
  "https://github.com/rickbacci/quattrograph"
]);

function assertNoPrivateRepos(text, label) {
  const found = text.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?/g) || [];
  expect(found.length, label).toBeGreaterThan(0);
  for (const url of found) {
    expect(PUBLIC_GITHUB.has(url), `${label} ${url}`).toBe(true);
  }
  expect(text.toLowerCase(), label).not.toContain("grokbot-sync");
}

test("crawl files, open graph tags, and person structured data", async ({ page, request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const robotsType = robots.headers()["content-type"] || "";
  expect(robotsType).toContain("text/plain");
  expect(robotsType).not.toContain("html");
  const robotsBody = await robots.text();
  expect(robotsBody).not.toMatch(/<!doctype html/i);
  expect(robotsBody).toBe("User-agent: *\nAllow: /\n\nSitemap: https://rickbacci.me/sitemap.xml\n");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const sitemapType = sitemap.headers()["content-type"] || "";
  expect(sitemapType).toContain("xml");
  expect(sitemapType).not.toContain("html");
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).not.toMatch(/<!doctype html/i);
  expect(sitemapBody.trim().startsWith("<?xml")).toBe(true);
  expect(sitemapBody).toContain("<loc>https://rickbacci.me/</loc>");
  expect(sitemapBody).toContain("<loc>https://rickbacci.me/2016/</loc>");
  expect(sitemapBody).not.toMatch(/github\.com/i);

  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  const llmsType = llms.headers()["content-type"] || "";
  expect(llmsType).toContain("text/plain");
  expect(llmsType).not.toContain("html");
  const llmsBody = await llms.text();
  expect(llmsBody).not.toMatch(/<!doctype html/i);
  expect(llmsBody).not.toMatch(PHONE_RE);
  for (const snippet of [
    "Richard (Rick) Bacci",
    "After retiring from the Village of Cuyahoga Heights Fire Department",
    "https://github.com/rickbacci/yagi",
    "https://plugins.omarchy.org/plugin.html?id=richardb.yagi",
    "https://github.com/rickbacci/quattrograph",
    "https://plugins.omarchy.org/plugin.html?id=richardb-quattrograph",
    "https://grandpas-toybox.netlify.app",
    "https://github.com/rickbacci",
    "https://rickbacci.me/resume.pdf",
    "https://rickbacci.me/",
    "rickbacci@gmail.com",
    "Private Client Web App",
    "iRacing Connector",
    "Multi-Agent Dev Pipeline",
    "Ruby on Rails (Rails 4–8), JavaScript, Python, C#, QML, React, React Native, Node.js, HTML, CSS"
  ]) {
    expect(llmsBody, snippet).toContain(snippet);
  }
  assertNoPrivateRepos(llmsBody, "llms.txt");

  await page.goto("/");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  const og = {};
  for (const prop of ["og:title", "og:description", "og:type", "og:url"]) {
    const content = await page.locator(`meta[property="${prop}"]`).getAttribute("content");
    expect(content, prop).toBeTruthy();
    expect(content.trim().length, prop).toBeGreaterThan(0);
    og[prop] = content;
  }
  expect(og["og:title"]).toBe(await page.title());
  expect(og["og:description"]).toBe(description);
  expect(og["og:type"]).toBe("website");
  expect(og["og:url"]).toBe("https://rickbacci.me/");

  const blocks = page.locator('script[type="application/ld+json"]');
  await expect(blocks).toHaveCount(1);
  const data = JSON.parse(await blocks.textContent());
  expect(data["@context"]).toBe("https://schema.org");
  expect(data["@type"]).toBe("Person");
  expect(data.name).toBe("Richard L. Bacci");
  expect(data.url).toBe("https://rickbacci.me/");
  expect(data.jobTitle).toBeTruthy();
  expect(data.description).toBeTruthy();
  expect(data.sameAs.length).toBeGreaterThan(0);
  expect(data.knowsAbout.length).toBeGreaterThan(0);
  assertNoPrivateRepos(JSON.stringify(data), "json-ld");
  await expectClean(page);
});
