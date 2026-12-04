const { test, expect } = require("./fixtures");
const { openPage, preparePage, dismissBooking } = require("./helpers");

async function fillContact(page) {
  await page.getByLabel(/^Subject/).fill("Regression test - intercepted");
  await page.getByLabel(/^Full Name/).fill("Regression Test");
  await page.getByLabel(/^Email Address/).fill("regression@example.invalid");
  await page.getByLabel(/^Phone Number/).fill("2025550100");
  await page.getByLabel(/^Your message/).fill("Synthetic browser test. No real submission.");
  const clinic = page.locator('select[name="clinic"]');
  let value;
  if (await clinic.count()) {
    value = await clinic.locator("option:not([disabled])").first().getAttribute("value");
    await clinic.selectOption(value);
  } else {
    value = await page.locator('input[type="hidden"][name="clinic"]').inputValue();
  }
  await page.getByLabel("I am a new patient").check();
  await page.getByLabel(/I confirm that the above message/).check();
  return value;
}

test("contact required fields prevent submission", async ({ page, baseURL }) => {
  await preparePage(page, new URL("/contact/", baseURL).href);
  await page.getByRole("button", { name: "Send Message" }).click();
  expect(await page.locator("form").evaluate(form => form.checkValidity())).toBe(false);
  await expect(page.getByLabel(/^Subject/)).toBeFocused();
});

for (const path of ["/contact/", "/", "/clinics/crest-hill/"]) {
test(`${path} contact sends the expected payload and displays success without sending email`, async ({ page, baseURL }) => {
  const submissions = [];
  await page.route("**/contact/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    submissions.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await preparePage(page, new URL(path, baseURL).href);
  const clinic = await fillContact(page);
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Message successfully sent!", { exact: false })).toBeVisible();
  expect(submissions).toEqual([{
    subject: "Regression test - intercepted", full_name: "Regression Test",
    email_address: "regression@example.invalid", phone_number: "2025550100",
    clinic, message: "Synthetic browser test. No real submission.",
    newPatient: true, disclaimer: true, source_url: new URL(path, baseURL).href,
  }]);
});
}

test("contact field errors preserve input and allow a successful retry", async ({ page, baseURL }) => {
  let attempts = 0;
  await page.route("**/contact/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    attempts++;
    await route.fulfill({
      status: attempts === 1 ? 400 : 200,
      contentType: "application/json",
      body: attempts === 1 ? JSON.stringify({ detail: { field_errors: { phone_number: ["Test phone validation error"] } } }) : "{}",
    });
  });
  await preparePage(page, new URL("/contact/", baseURL).href);
  await fillContact(page);
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Test phone validation error")).toBeVisible();
  await expect(page.getByLabel(/^Full Name/)).toHaveValue("Regression Test");
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Message successfully sent!", { exact: false })).toBeVisible();
  expect(attempts).toBe(2);
});

test("contact server failure displays an error, never a success notice", async ({ page, baseURL }) => {
  await page.route("**/contact/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
  await preparePage(page, new URL("/contact/", baseURL).href);
  await fillContact(page);
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("An unexpected error occurred.", { exact: false })).toBeVisible();
  await expect(page.getByText("Message successfully sent!", { exact: false })).toHaveCount(0);
});

test("booking bubble is desktop-only and the booking CTA hands off to Zocdoc", async ({ page, context, baseURL }, testInfo) => {
  let scriptRequested = false;
  let bookingURL;
  await context.route("https://offsiteschedule.zocdoc.com/plugin/embed", async route => {
    scriptRequested = true;
    await route.fulfill({ contentType: "application/javascript", body: "/* isolated booking handoff smoke */" });
  });
  await context.route("https://www.zocdoc.com/practice/**", async route => {
    bookingURL = route.request().url();
    await route.fulfill({ contentType: "text/html", body: "<h1>Booking handoff intercepted</h1>" });
  });
  await openPage(page, baseURL);
  await expect.poll(() => scriptRequested).toBe(true);
  if (testInfo.project.name === "mobile") {
    await expect(page.getByText(/See available appointment times/)).toBeHidden();
    await expect(page.getByRole("button", { name: "Dismiss", exact: true })).toHaveCount(0);
  } else {
    await dismissBooking(page);
  }
  await page.getByRole("link", { name: "Book online", exact: true }).click();
  await expect.poll(() => bookingURL).toMatch(/^https:\/\/www\.zocdoc\.com\/practice\/allergy-asthma-and-sinus-centers-3233\?/);
  expect(new URL(bookingURL).searchParams.get("lock")).toBe("true");
});

test("responsive menu opens, closes and supports keyboard navigation", async ({ page, baseURL }) => {
  await preparePage(page, baseURL);
  const menu = page.locator(".mobile-menu > summary");
  const nativeMenu = page.locator(".mobile-menu");
  if (await menu.isVisible()) {
    await menu.click();
    await expect(nativeMenu).toHaveAttribute("open", "");
    await nativeMenu.locator('summary, button[aria-label="Close menu"]:visible').last().click();
    await expect(nativeMenu).not.toHaveAttribute("open");
    await menu.click();
    await expect(nativeMenu).toHaveAttribute("open", "");
  }
  const contact = page.locator('nav a[href="/contact/"]:visible').first();
  await contact.focus();
  await contact.press("Enter");
  await expect(page).toHaveURL(new URL("/contact/", baseURL).href);
  await expect(page.getByRole("button", { name: "Send Message" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(baseURL);
});

test("navigation marks the current page accessibly and keeps external links separate", async ({ page, baseURL }) => {
  await preparePage(page, new URL("/blog/", baseURL).href);
  const blogLink = page.locator('nav a[href="/blog/"]').first();
  await expect(blogLink).toHaveClass(/\bactive\b/);
  await expect(blogLink).toHaveAttribute("aria-current", "page");

  const patientPortal = page.locator('nav a[href="https://login.patientfusion.com"]').first();
  await expect(patientPortal).toHaveAttribute("target", "_BLANK");
  await expect(patientPortal).toHaveAttribute("rel", "noreferrer");
});

for (const family of ["blog", "conditions", "providers", "clinics", "service-updates"]) {
  test(`${family} archive opens a detail page and preserves browser back navigation`, async ({ page, baseURL }) => {
    const archive = new URL(`/${family}/`, baseURL).href;
    await preparePage(page, archive);
    const card = page.locator(`#main a[href^="/${family}/"]:not([href="/${family}/"])`).first();
    const href = await card.getAttribute("href");
    expect(href).not.toBe(`/${family}/`);
    await card.click();
    await expect(page).toHaveURL(new URL(href, baseURL).href);
    await expect(page.locator("#main")).not.toHaveText("");
    await page.goBack();
    await expect(page).toHaveURL(archive);
  });
}

test("article contents links point to real headings and navigate to them", async ({ page, baseURL }) => {
  await preparePage(page, new URL("/conditions/food-allergy/", baseURL).href);
  const contents = page.locator("section").filter({ has: page.getByRole("heading", { name: "Contents", exact: true }) });
  const links = contents.locator('a[href*="#"]');
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    const href = await link.getAttribute("href");
    await expect(page.locator(`[id="${new URL(href, baseURL).hash.slice(1)}"]`)).toHaveCount(1);
  }
  const href = await links.first().getAttribute("href");
  await links.first().click();
  await expect(page).toHaveURL(new URL(href, page.url()).href);
});

test("review carousel next and back change the active review", async ({ page, baseURL }) => {
  await preparePage(page, baseURL);
  const next = page.getByRole("button", { name: "Next", exact: true });
  await next.scrollIntoViewIfNeeded();
  const active = page.locator(".carousel__slide--visible article");
  const before = await active.textContent();
  await next.click();
  await expect(active).not.toHaveText(before);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(active).toHaveText(before);
});

/** Send a touch swipe through Chromium so the browser handles native scrolling.
 * @param page - The mobile Playwright page.
 * @param point - The swipe start in viewport coordinates.
 */
async function swipeUp(page, { x, y }) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let offset = 20; offset <= 120; offset += 20) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - offset }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test("clinic map does not steal focus or scroll the page on load", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    window.mapboxPopupReceivedFocus = false;
    document.addEventListener("focusin", event => {
      if (event.target.closest(".mapboxgl-popup")) window.mapboxPopupReceivedFocus = true;
    });
  });
  await openPage(page, new URL("/clinics/crest-hill/", baseURL).href);
  await expect(page.locator(".mapboxgl-marker")).toBeAttached();
  expect(await page.evaluate(() => window.mapboxPopupReceivedFocus)).toBe(false);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("clinic map allows page scrolling on mobile until two taps activate it", async ({ page, baseURL, hasTouch }) => {
  await preparePage(page, new URL("/clinics/crest-hill/", baseURL).href);
  const map = page.locator(".mapboxgl-map");
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator(".mapboxgl-canvas")).toBeVisible();
  const box = await map.boundingBox();
  expect(box.width).toBeGreaterThan(200);
  expect(box.height).toBeGreaterThan(200);
  const marker = map.locator(".mapboxgl-marker");
  await expect(marker).toBeVisible();
  const activate = page.getByRole("button", { name: "Interact with map", exact: true });
  const confirm = page.getByRole("button", { name: "Tap again to interact", exact: true });
  if (hasTouch) {
    await expect(activate).toBeVisible();
    await expect(activate).toHaveCSS("background-image", "none");
    /** Read the displayed pin position to distinguish panning from page scrolling. */
    const markerPosition = () => marker.evaluate(element => element.style.transform);
    const initialPosition = await markerPosition();
    const initialScroll = await page.evaluate(() => scrollY);
    await swipeUp(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(initialScroll);
    expect(await markerPosition()).toBe(initialPosition);
    await expect(confirm).toHaveCount(0);

    await activate.tap();
    await expect(confirm.getByText("Tap again to interact")).toBeVisible();
    await expect(confirm).toHaveCSS("background-image", /^linear-gradient/);
    expect(await markerPosition()).toBe(initialPosition);
    await confirm.tap();
    await expect(confirm).toHaveCount(0);

    const activeBox = await map.boundingBox();
    const activeScroll = await page.evaluate(() => scrollY);
    await swipeUp(page, { x: activeBox.x + activeBox.width / 2, y: activeBox.y + activeBox.height / 2 });
    await expect.poll(markerPosition).not.toBe(initialPosition);
    expect(await page.evaluate(() => scrollY)).toBe(activeScroll);
  } else {
    await expect(activate).toHaveCount(0);
  }
  await marker.click();
  await expect(map.locator(".mapboxgl-popup")).toContainText(/Crest Hill/i);
  if (hasTouch) {
    await page.getByRole("heading", { name: "Crest Hill Clinic" }).tap();
    await expect(activate).toBeVisible();
    await activate.focus();
    await activate.press("Enter");
    await expect(map.locator(".mapboxgl-canvas")).toBeFocused();
  }
});

test("unknown routes return 404 with a usable home link", async ({ page, baseURL }) => {
  const response = await page.goto(new URL("/__regression_missing_page__/", baseURL).href);
  expect(response.status()).toBe(404);
  await expect(page.locator("#main")).not.toHaveText("");
  await page.locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(baseURL);
  await expect(page.locator("#main")).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("core content and fallback navigation remain usable", async ({ page, baseURL }) => {
    const response = await page.goto(new URL("/conditions/", baseURL).href);
    expect(response.status()).toBe(200);
    await expect(page.locator("#main")).not.toHaveText("");
    const nativeMenu = page.locator('.mobile-menu');
    if (await nativeMenu.isVisible()) await nativeMenu.locator('summary').click();
    const team = page.locator('nav a[href="/providers/"]:visible').first();
    await expect(team).toBeVisible();
    await team.click();
    await expect(page).toHaveURL(new URL("/providers/", baseURL).href);
    await expect(page.locator('#main a[href^="/providers/"]').first()).toBeVisible();
  });
});
