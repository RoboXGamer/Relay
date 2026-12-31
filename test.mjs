import { chromium } from "playwright";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import assert from "node:assert/strict";
const url = process.env.TEST_URL || "http://localhost:4173",
  id = "test-" + Date.now(),
  email = id + "@example.org";
console.log(id);
const browser = await chromium.launch({ channel: "msedge" });
const page = async (w = 1280) => {
  const p = await browser.newPage({ viewport: { width: w, height: 870 } });
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 220));
  });
  return p;
};
const fill = (p, k, v) => p.fill("[name=" + k + "]", v);
const click = (p, text) => p.getByText(text, { exact: true }).first().click();
const login = async (p, email, pin) => {
  await fill(p, "email", email);
  await fill(p, "pin", pin);
  await p.click(".primary");
};
const d = await page(),
  a = await page(390),
  b = await page();
try {
  await d.goto(url);
  await d.waitForSelector(".access");
  await d.screenshot({ path: "welcome.png" });
  await click(d, "Create a new account");
  await fill(d, "name", "Robin Hayes");
  await fill(d, "repeat", "0312");
  await login(d, email, "0312");
  await fill(d, "handle", id);
  await fill(d, "role", "Product Designer");
  await fill(d, "org", "Lantern");
  await fill(d, "bio", "I design tools for creative teams.");
  await fill(d, "label0", "My work");
  await fill(d, "url0", "https://example.org");
  await d.screenshot({ path: "editor.png", fullPage: true });
  await click(d, "Save portfolio");
  await d.waitForSelector(".scan img[src]");
  await d.screenshot({ path: "dashboard.png" });
  const { data, width, height } = PNG.sync.read(
    await d.locator(".scan img").screenshot(),
  );
  const dest = jsQR(new Uint8ClampedArray(data), width, height)?.data;
  assert.ok(dest.startsWith(url + "/q/"));
  const rename = async (next) => {
    await click(d, "Edit portfolio");
    await fill(d, "handle", next);
    await click(d, "Save portfolio");
    await d.waitForSelector('a[href="' + url + "/p/" + next + '"]');
    const png = PNG.sync.read(await d.locator(".scan img[src]").screenshot());
    assert.equal(
      jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
      dest,
    );
  };
  await rename(id + "-new");
  await a.goto(url + "/p/" + id);
  await a.waitForURL(url + "/p/" + id + "-new");
  await a.goto(dest);
  await a.waitForSelector(".intro");
  await a.waitForURL(url + "/p/" + id + "-new");
  await a.screenshot({ path: "phone.png", fullPage: true });
  await fill(a, "name", "Guest Reader");
  await fill(a, "email", "guest" + email);
  await a.click(".primary");
  assert.equal(await d.locator(".record").count(), 0);
  await a.check("[name=consent]");
  await fill(a, "linkedin", "https://example.org/in/mock");
  await a.click(".primary");
  await a.getByText(/Enter your LinkedIn username/).waitFor();
  await fill(
    a,
    "linkedin",
    "https://in.linkedin.com/in/relay-example/?utm_source=test",
  );
  await a.click(".primary");
  await d.getByText("Guest Reader").waitFor();
  const expected = "https://www.linkedin.com/in/relay-example";
  await d.locator(".record").first().click();
  assert.equal(await d.locator(".linkedin").getAttribute("href"), expected);
  await d.click(".overlay .close");
  const [csv] = await Promise.all([
    d.waitForEvent("download"),
    click(d, "Export CSV"),
  ]);
  assert.ok(
    (
      await (
        await import("node:fs/promises")
      ).readFile(await csv.path(), "utf8")
    ).includes(expected),
  );
  await click(a, "Set up MPIN");
  await fill(a, "pin", "1235");
  await click(a, "Continue");
  await fill(a, "pin", "1235");
  await click(a, "Save MPIN");
  await a.waitForURL(url + "/");
  await a.getByRole("heading", { name: "Make it yours" }).waitFor();
  assert.equal(await a.inputValue("[name=name]"), "Guest Reader");
  console.log("PASS automatic MPIN redirect and prefilled portfolio editor");
  await a.waitForSelector("[name=handle]");
  await fill(a, "handle", id);
  await fill(a, "role", "Designer");
  await click(a, "Save portfolio");
  await a.getByText("That address is taken. Try another.").waitFor();
  await rename(id);
  await b.goto(url + "/p/" + id + "-new");
  await b.waitForURL(url + "/p/" + id);
  console.log("PASS stable QR, alias redirect, reserved username, rename back");
  await fill(a, "handle", "other-" + id);
  await fill(a, "role", "Designer");
  await click(a, "Save portfolio");
  await a.waitForSelector(".scan");
  await click(a, "Your QR code");
  const popup = a.locator(".qrDialog[open] img");
  const mobile = PNG.sync.read(await popup.screenshot());
  const decoded = jsQR(
    new Uint8ClampedArray(mobile.data),
    mobile.width,
    mobile.height,
  )?.data;
  assert.equal(
    decoded,
    await a
      .locator(".scan img")
      .evaluate((el) => el.src)
      .then((src) => {
        const image = PNG.sync.read(Buffer.from(src.split(",")[1], "base64"));
        return jsQR(
          new Uint8ClampedArray(image.data),
          image.width,
          image.height,
        )?.data;
      }),
  );
  assert.ok(decoded.startsWith(url + "/q/"));
  await a.screenshot({ path: "quick-qr.png" });
  await a.click(".qrDialog .close");

  await a.locator(".record").getByText("Robin Hayes").waitFor();
  assert.equal(await a.locator(".record").count(), 1);
  await a.locator(".record").click();
  await a.locator(".overlay").getByText("View portfolio").waitFor();
  assert.equal(await a.locator(".overlay a[href^=mailto]").count(), 0);
  assert.ok(!(await a.locator(".overlay").innerText()).includes(email));
  await a.click(".overlay .close");
  console.log("PASS reciprocal public profile after guest claim");
  await a.goto(dest);
  await a.getByText("Already connected").waitFor();
  assert.equal(await a.locator("[name=consent]").count(), 0);
  assert.equal(await a.getByText("Share my details").count(), 0);
  await a.goto(url);
  await a.waitForSelector(".scan");
  console.log("PASS LinkedIn validation, link, CSV and prefill");
  await b.goto(url);
  await login(b, email, "0312");
  await b.getByText("Guest Reader").waitFor();
  await b.goto(url + "/p/other-" + id);
  await b.getByText("Already connected").waitFor();
  assert.equal(await b.locator("[name=consent]").count(), 0);
  assert.equal(await b.inputValue(".extra [name=email]"), email);
  assert.equal(await b.locator(".extra input:checked").count(), 0);
  await b.check("[aria-label='Share Email']");
  await click(b, "Your QR code");
  assert.equal(await b.locator(".qrDialog[open] p").innerText(), "@" + id);
  await b.keyboard.press("Escape");
  console.log("PASS mobile QR and signed-in visitor QR");

  await click(b, "Share selected");
  await a.locator(".record").getByText(email, { exact: true }).waitFor();
  assert.equal(await a.locator(".record").count(), 1);
  assert.equal(await d.locator(".record").count(), 1);
  console.log("PASS reciprocal private upgrade without duplicates");
  console.log(
    "PASS QR, consent, guest claim, cross-device, isolation, prefill",
  );
  if (process.env.ADMIN_ALIAS) {
    const c = await page();
    await c.goto(url + "/admin");
    await login(c, process.env.ADMIN_ALIAS, process.env.ADMIN_PIN);
    const row = c.locator(".record").filter({ hasText: "@" + id });
    await row.getByText("Suspend").click();
    await d.getByText("Suspended").waitFor();
    await row.getByText("Restore").click();
    await d.waitForSelector(".scan");
    await click(c, "Sign out");
    console.log("PASS moderation");
  }
  const cdp = await d.context().newCDPSession(d);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await d.waitForTimeout(800);
  await d.getByLabel("Profile menu", { exact: true }).click();
  await click(d, "Account");
  await click(d, "Add passkey");
  await d
    .locator("dialog[open] .close")
    .waitFor({ state: "hidden", timeout: 30000 });
  await d.getByLabel("Profile menu", { exact: true }).click();
  await click(d, "Account");
  await d.getByText("Add another passkey").waitFor();
  await d.click("dialog[open] .close");
  await d.getByLabel("Profile menu", { exact: true }).click();
  await click(d, "Sign out");
  await click(d, "Sign in with passkey");
  await d.getByText("Guest Reader").waitFor();
  console.log("PASS passkey");
  await d.locator(".record").first().click();
  await d.locator(".overlay .linkedin").last().waitFor();
  async function updateContact(name, linkedin) {
    await click(a, "Edit portfolio");
    await fill(a, "name", name);
    await fill(a, "role", "Research lead");
    await fill(a, "org", "Harbor");
    await fill(a, "contactPhone", "555-0102");
    await fill(a, "contactLinkedin", linkedin);
    await click(a, "Save portfolio");
    await a.waitForSelector(".scan");
  }
  await updateContact("Updated Reader", "@relay-updated");
  await d.locator(".overlay h2").getByText("Updated Reader").waitFor();
  await d
    .locator(".overlay")
    .getByText(/Research lead.*Harbor/)
    .waitFor();
  assert.equal(
    await d.locator(".overlay a[href*=linkedin]").getAttribute("href"),
    "https://www.linkedin.com/in/relay-updated",
  );
  assert.ok(!(await d.locator(".overlay").innerText()).includes("555-0102"));
  assert.equal(await d.locator(".record").count(), 1);
  await a.goto(dest);
  await a.getByText("Already connected").waitFor();
  assert.equal(await a.locator(".extra").count(), 1);
  assert.equal(await a.inputValue(".extra [name=phone]"), "555-0102");
  assert.ok(await a.getByText("Share selected").isDisabled());
  await a.screenshot({ path: "more.png", fullPage: true });
  await a.check('[aria-label="Share Phone"]');
  await click(a, "Share selected");
  await d.locator(".overlay").getByText("555-0102").waitFor();
  assert.equal(await d.locator(".record").count(), 1);
  assert.equal(
    await d.locator(".overlay a[href*=linkedin]").getAttribute("href"),
    "https://www.linkedin.com/in/relay-updated",
  );
  await a.reload();
  await a.getByText(/All your contact details/).waitFor();
  assert.equal(await a.locator(".extra").count(), 0);
  console.log(
    "PASS selective additions, preserved LinkedIn, no duplicate, all shared",
  );
  await a.goto(url);
  await updateContact("Updated Reader", "");
  await d.locator(".overlay a[href*=linkedin]").waitFor({ state: "detached" });
  d.once("dialog", (dialog) => dialog.accept());
  await click(d, "Remove contact");
  await d.locator(".record").waitFor({ state: "detached" });
  await updateContact("Final Reader", "@relay-next");
  await a.goto(dest);
  await click(a, "Share my details");
  assert.equal(
    await a.inputValue("[name=linkedin]"),
    "https://www.linkedin.com/in/relay-next",
  );
  assert.equal(await a.inputValue("[name=name]"), "Final Reader");
  assert.equal(await d.locator(".record").count(), 0);
  console.log("PASS live open card, field privacy, removal, refreshed prefill");
} catch (e) {
  for (const p of [d, a, b])
    console.log((await p.innerText("body")).slice(-260));
  throw e;
} finally {
  await browser.close();
}
