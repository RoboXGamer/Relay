import { linkedinProfile } from "./linkedin.js";
import { ConvexClient } from "convex/browser";
import { api } from "./convex/_generated/api";
const client = new ConvexClient(import.meta.env.VITE_CONVEX_URL);
import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
import { onCleanup } from "solid-js";
import { render } from "@solidjs/web";
import { createSignal as signal } from "solid-js";
import QR from "qrcode";
import {
  createElement,
  Users,
  ArrowUpRight,
  QrCode,
  Download,
  Search,
  Check,
  Copy,
  X,
  ArrowRight,
  ChevronDown,
  Radio,
  ScanLine,
  Mail,
  LogOut,
  LockKeyhole,
  UserRound,
  Link2,
  Building2,
  Phone,
  ChevronLeft,
  Plus,
  ShieldCheck,
  BookOpen,
} from "lucide";
import "@fontsource-variable/inter/index.css";
import "./style.css";

const icon = (node, size = 16) => (
  <i
    innerHTML={
      createElement(node, { width: size, height: size, "stroke-width": 1.75 })
        .outerHTML
    }
  />
);
const logo = (
  <a class="logo" href="/">
    <b>
      <em />
      <em />
      <em />
    </b>
    Relay
  </a>
);
const handle = location.pathname.split("/")[2];
const admin = location.pathname === "/admin";
const read = () => {
  const u = JSON.parse(localStorage.getItem("relay.user") || "{}");
  return u.expires > Date.now() ? u : {};
};
const channel = new BroadcastChannel("relay");
const save = (v) => {
  localStorage.setItem(
    "relay.user",
    JSON.stringify({ ...v, expires: v.expires || Date.now() + 29 * 86400000 }),
  );
  channel.postMessage("session");
};
channel.onmessage = () => {
  location.reload();
};
async function post(path, data) {
  let args = data;
  if (path === "share") {
    const { token, owner, consent, ...card } = data;
    args = { token, owner, consent, card };
  }
  const result = await client.mutation(api.relay[path], args);
  if (result.error === 401 && path !== "login")
    throw Error("Session expired. Switch account to sign in again.");
  if (result.error === 429)
    throw Error("Too many attempts. Try in 15 minutes.");
  if (result.error === 403)
    throw Error("This is your own page. Share the link with someone else.");
  if (result.error === 409)
    throw Error("This email already has an MPIN. Sign in to use it.");
  if (result.error)
    throw Error(
      path === "login"
        ? "Check your email and MPIN and try again."
        : "Check your details and try again.",
    );
  return result;
}
function Wave({ n }) {
  const paths = Array.from({ length: 82 }, (_, i) => {
    const t = i / 81;
    return (
      '<path d="M-10 ' +
      (210 - 65 * t) +
      " C130 " +
      (250 - 80 * t) +
      " 163 " +
      (25 + 190 * t) +
      " 295 " +
      (111 + 47 * t) +
      " S430 " +
      (-110 + 260 * t) +
      " 610 " +
      (35 + 160 * t) +
      '" opacity="' +
      (0.28 + 0.48 * Math.sin(t * 3.14)) +
      '"/>'
    );
  }).join("");
  return (
    <svg
      class="wave"
      viewBox="0 0 560 206"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      stroke-width=".68"
      innerHTML={paths}
    />
  );
}
const face = (p) =>
  p.photo ? (
    <img class="face" alt="" src={p.photo} />
  ) : (
    <b class="face monogram">{initials(p.name)}</b>
  );
const initials = (name) =>
  name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
function age(time) {
  const m = Math.floor((Date.now() - time) / 60000);
  return m < 1
    ? "Just now"
    : m < 60
      ? m + " min ago"
      : m < 1440
        ? Math.floor(m / 60) + " hr ago"
        : new Date(time).toLocaleDateString("en", {
            month: "short",
            day: "numeric",
          });
}
function MoreDetails({ state, first, handle, token, notify, notice }) {
  const [selected, set] = signal([]),
    [error, fail] = signal(""),
    [busy, wait] = signal(false);
  const labels = {
    email: "Email",
    phone: "Phone",
    linkedin: "LinkedIn",
    company: "Company",
  };
  async function submit(e) {
    e.preventDefault();
    if (busy() || !selected().length) return;
    const data = new FormData(e.currentTarget);
    const details = {};
    for (const k of selected()) {
      const raw = data.get(k).trim();
      const value = k === "linkedin" ? linkedinProfile(raw) : raw;
      if (!value)
        return fail(
          k === "linkedin"
            ? "Enter a LinkedIn profile URL or username."
            : "Enter a value for " + labels[k] + ".",
        );
      details[k] = value;
    }
    wait(true);
    fail("");
    notify("");
    try {
      const result = await client.mutation(api.relay.shareMore, {
        token,
        handle,
        details,
        consent: true,
      });
      if (!result.ok) fail("Check the selected details and try again.");
      else
        notify(
          "Shared " +
            Object.keys(details)
              .map((k) => labels[k])
              .join(", ") +
            " with " +
            first +
            ".",
        );
    } catch {
      fail("Could not save. Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div class="moreDetails">
      <div class="sentNote" role="status">
        {notice()}
      </div>
      {state.missing.length ? (
        <form onSubmit={submit}>
          <h3>Share more details</h3>
          <small>
            Choose what to share with {first}. Only selected details will be
            sent.
          </small>
          <div class="extras">
            {state.missing.map((k) => (
              <div class="extra">
                <label>
                  <input
                    type="checkbox"
                    aria-label={"Share " + labels[k]}
                    onChange={(e) => {
                      notify("");
                      fail("");
                      set(
                        e.target.checked
                          ? [...selected(), k]
                          : selected().filter((x) => x !== k),
                      );
                    }}
                  />
                  {labels[k]}
                </label>
                <input
                  aria-label={labels[k]}
                  name={k}
                  type={k === "phone" ? "tel" : "text"}
                  readOnly={k === "email"}
                  value={state.defaults[k] || ""}
                  maxLength={k === "linkedin" ? 2048 : 120}
                  placeholder={
                    k === "linkedin"
                      ? "URL or @username"
                      : "Add " + labels[k].toLowerCase()
                  }
                />
              </div>
            ))}
          </div>
          <div class="notice" role="alert">
            {error()}
          </div>
          <button class="primary" disabled={busy() || !selected().length}>
            {busy() ? "Sharing…" : "Share selected"}
          </button>
        </form>
      ) : (
        !notice() && (
          <p>All your contact details are already shared with {first}.</p>
        )
      )}
    </div>
  );
}
function Portfolio({ active, initialCard }) {
  const [viewer, setViewer] = signal(null);
  if (token && read().claimed)
    onCleanup(client.onUpdate(api.relay.me, auth, setViewer));
  const p = active,
    v = { ...read(), ...initialCard },
    first = p.name.split(" ")[0];
  const [stage, set] = signal("form"),
    [error, fail] = signal(""),
    [busy, wait] = signal(false);
  const [status, changeStatus] = signal(v.token ? "loading" : "new");
  const [notice, notify] = signal("");
  const [sharing, chooseShare] = signal(false);
  if (v.token)
    onCleanup(
      client.onUpdate(
        api.relay.connectionStatus,
        { handle: p.handle, token: v.token, detailed: true },
        changeStatus,
        () => changeStatus("unknown"),
      ),
    );
  let firstPin = "",
    draft = { ...v };
  function go(next) {
    fail("");
    set(next);
    window.scrollTo(0, 0);
  }
  async function run(fn) {
    if (busy()) return;
    fail("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function share(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const linkedin = linkedinProfile(data.linkedin);
      if (linkedin === null)
        throw Error(
          "Enter your LinkedIn username or a linkedin.com/in/ profile link.",
        );
      const saved = await post("share", {
        ...data,
        linkedin,
        name: data.name.trim(),
        token: v.token,
        owner: p.handle,
        consent: data.consent === "on",
      });
      if (saved.alreadyShared) {
        changeStatus("shared");
        return;
      }
      save(saved);
      go(saved.claimed ? "done" : "offer");
    });
  }
  function field(k, label, node, type = "text", required = false) {
    return (
      <label class="field">
        {icon(node, 18)}
        <input
          name={k}
          type={type}
          required={required}
          aria-label={label}
          placeholder={
            k === "linkedin" ? "LinkedIn URL or @name (optional)" : label
          }
          autocomplete={
            k === "linkedin" ? "off" : k === "company" ? "organization" : k
          }
          maxLength={k === "linkedin" ? 2048 : 120}
          value={draft[k] || ""}
          readOnly={k === "email" && v.claimed}
          onInput={(e) => (draft[k] = e.target.value)}
        />
      </label>
    );
  }
  function profile() {
    return (
      <div class="intro">
        <div class="landscape">
          <div />
          <div />
          <div />
        </div>
        {face(p)}
        <h1>{p.name}</h1>
        <div class="role">
          {p.role}
          {p.org && " at " + p.org}
        </div>
        <p>{p.bio}</p>
        <div class="work">
          {p.links.map((l) => (
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label}
              {icon(ArrowUpRight, 14)}
            </a>
          ))}
        </div>
        {() => {
          const state = status();
          if (state === "new" || (state === "received" && sharing()))
            return shareForm();
          if (state === "loading")
            return (
              <div class="connected" role="status">
                Checking connection…
              </div>
            );
          if (state === "unknown")
            return (
              <div class="connected">
                <p>Couldn’t check your connection.</p>
                <button class="quiet" onClick={() => location.reload()}>
                  Try again
                </button>
              </div>
            );
          if (state === "self")
            return (
              <div class="connected">
                <a class="button" href="/">
                  Back to dashboard
                </a>
              </div>
            );
          return (
            <div class="connected">
              <h2>{icon(Check, 19)}Already connected</h2>
              {state.missing ? (
                <MoreDetails
                  state={state}
                  first={first}
                  handle={p.handle}
                  token={v.token}
                  notify={notify}
                  notice={notice}
                />
              ) : state === "received" ? (
                <>
                  <p>You can also share your contact details with {first}.</p>
                  <button class="primary" onClick={() => chooseShare(true)}>
                    Share my details
                  </button>
                </>
              ) : (
                <p>You’ve already shared your details with {first}.</p>
              )}
              {v.claimed ? (
                <a class="button" href="/">
                  View connections
                </a>
              ) : (
                <button class="quiet" onClick={() => go("setup")}>
                  Set up MPIN
                </button>
              )}
            </div>
          );
        }}
      </div>
    );
  }
  function shareForm() {
    return (
      <form onSubmit={share}>
        <h2>
          {v.token
            ? "Welcome back, " + v.name.split(" ")[0]
            : "Connect with " + first}
        </h2>
        <div class="fields">
          {field("name", "Full name", UserRound, "text", true)}
          {field("email", "Email address", Mail, "email", true)}
          {field("linkedin", "LinkedIn (optional)", Link2)}
        </div>
        <details open={!!(draft.company || draft.phone)}>
          <summary>
            {icon(Plus)}Company and phone <small>Optional</small>
          </summary>
          <div class="fields">
            {field("company", "Company", Building2)}
            {field("phone", "Phone", Phone, "tel")}
          </div>
        </details>
        <label class="agree">
          <input type="checkbox" required name="consent" />
          Share my details with {first} and save their public profile to my
          connections. Shared details stay in sync.
        </label>
        {alertText()}
        <button class="primary" disabled={busy()}>
          {busy() ? "Sharing…" : v.token ? "Confirm sharing" : "Share contact"}
          {icon(ArrowRight, 18)}
        </button>
        {status() === "received" && (
          <button
            type="button"
            class="quiet"
            onClick={() => chooseShare(false)}
          >
            Cancel
          </button>
        )}
      </form>
    );
  }
  function alertText() {
    return (
      <div class="notice" role="alert">
        {error()}
      </div>
    );
  }
  function pinPage(mode) {
    const login = mode === "login",
      confirm = mode === "confirm";
    const [digits, update] = signal("");
    let input;
    function clear() {
      input.value = "";
      update("");
      input.focus();
    }
    function submit(e) {
      e.preventDefault();
      const pin = input.value;
      if (!/^\d{4}$/.test(pin)) return;
      if (mode === "setup") {
        firstPin = pin;
        go("confirm");
        return;
      }
      if (confirm && firstPin !== pin) {
        clear();
        fail("MPINs don’t match. Try again.");
        return;
      }
      const email = login
        ? e.currentTarget.elements.email.value.trim()
        : read().email;
      run(async () => {
        try {
          if (login) {
            save(await post("login", { email, pin }));
            location.reload();
            return;
          }
          await post("claim", { token: read().token, pin });
          firstPin = "";
          save({ ...read(), claimed: true });
          location.replace("/");
        } catch (e) {
          clear();
          throw e;
        }
      });
    }
    return (
      <form class="step" onSubmit={submit}>
        <div class="orb">{icon(LockKeyhole, 29)}</div>
        <h1>
          {login
            ? "Welcome back"
            : confirm
              ? "Confirm your MPIN"
              : "Create your MPIN"}
        </h1>
        <p>
          {login
            ? "Enter your email and 4-digit MPIN to load your contact card."
            : confirm
              ? "Enter the same four digits again."
              : "Choose four digits to sign in on another device."}
        </p>
        {login ? (
          <div class="fields">
            {field("email", "Email address", Mail, "email", true)}
          </div>
        ) : (
          <small>{read().email}</small>
        )}
        <label class="digits">
          {[0, 1, 2, 3].map((i) => (
            <span class={digits().length === i ? "next" : ""}>
              {digits().length > i ? "●" : ""}
            </span>
          ))}
          <input
            ref={(el) => {
              input = el;
              if (!login) setTimeout(() => el.focus(), 80);
            }}
            aria-label="4-digit MPIN"
            name="pin"
            type="password"
            inputMode="numeric"
            autocomplete={login ? "current-password" : "new-password"}
            required
            pattern="[0-9]{4}"
            maxLength="4"
            onInput={(e) => {
              input.value = e.target.value.replace(/\D/g, "").slice(0, 4);
              update(input.value);
              fail("");
            }}
          />
        </label>
        {alertText()}
        <button disabled={digits().length !== 4 || busy()} class="primary">
          {busy()
            ? "Please wait…"
            : login
              ? "Sign in"
              : confirm
                ? "Save MPIN"
                : "Continue"}
        </button>
      </form>
    );
  }
  function finish(mode) {
    return (
      <div class="step">
        <div class="orb success">{icon(Check, 34)}</div>
        <h1>You’re connected</h1>
        <p>
          {first} received your contact card. We’ll fill it in next time you
          scan.
        </p>
        {mode === "offer" ? (
          <div class="offer">
            {icon(LockKeyhole, 22)}
            <h2>Create your own portfolio</h2>
            <p>
              Set a 4-digit MPIN to save your details and start building your
              portfolio.
            </p>
            <button class="primary" onClick={() => go("setup")}>
              Set up MPIN
            </button>
            <button class="quiet" onClick={() => go("done")}>
              Maybe later
            </button>
          </div>
        ) : (
          <button class="primary" onClick={() => location.reload()}>
            Done
          </button>
        )}
      </div>
    );
  }
  return (
    <div class={"visit " + p.theme}>
      <div class="bar">
        {logo}
        {() =>
          viewer() ? (
            <MemberTools user={viewer()} qr={makeQr(viewer().page)} visiting />
          ) : stage() === "form" ? (
            <button
              class="ghost"
              onClick={async () => {
                if (v.token) {
                  await client.mutation(api.relay.logout, { token: v.token });
                  save({});
                  location.reload();
                } else go("login");
              }}
            >
              {v.token ? "Switch account" : "Sign in"}
            </button>
          ) : (
            ["setup", "confirm", "login"].includes(stage()) && (
              <button
                disabled={busy()}
                class="ghost"
                onClick={() =>
                  go(
                    { setup: "offer", confirm: "setup", login: "form" }[
                      stage()
                    ],
                  )
                }
              >
                {icon(ChevronLeft)}Back
              </button>
            )
          )
        }
      </div>
      <section class="sheet">
        {() => {
          const mode = stage();
          return mode === "form"
            ? profile()
            : ["login", "setup", "confirm"].includes(mode)
              ? pinPage(mode)
              : finish(mode);
        }}
      </section>
      <div class="footnote">
        <a href="/">Create your own Relay portfolio →</a>
      </div>
    </div>
  );
}

const token = admin ? sessionStorage.relayAdmin : read().token;
const auth = { token },
  link = (h) => location.origin + "/p/" + h;
function remember(user) {
  if (admin) sessionStorage.relayAdmin = user.token;
  else save(user);
  location.reload();
}
async function logout() {
  try {
    await client.mutation(api.relay.logout, auth);
  } finally {
    if (admin) delete sessionStorage.relayAdmin;
    else save({});
    location.reload();
  }
}
async function passkey(add = false) {
  const input = add ? auth : {};
  const optionsJSON = await client.action(api.passkeys.begin, input);
  const response = await (add ? startRegistration : startAuthentication)({
    optionsJSON,
  });
  const result = await client.action(api.passkeys.finish, {
    ...input,
    response: JSON.parse(JSON.stringify(response)),
    challenge: optionsJSON.challenge,
  });
  if (!add) remember(result);
}
function pin(label, name = "pin") {
  return (
    <label>
      {label}
      <input
        type="password"
        inputMode="numeric"
        name={name}
        required
        pattern="[0-9]{4}"
        minLength="4"
        maxLength="4"
        placeholder="4 digits"
        autocomplete="off"
      />
    </label>
  );
}
function Access() {
  const [signup, toggle] = signal(false),
    [err, fail] = signal(""),
    [busy, wait] = signal(false);
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (signup() && data.pin !== data.repeat) return fail("MPINs don’t match.");
    delete data.repeat;
    wait(true);
    fail("");
    try {
      remember(
        await post(
          signup() ? "register" : "login",
          admin ? { ...data, admin: true } : data,
        ),
      );
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div class="entry iris">
      <section class="pitch">
        <Wave />
        {logo}
        <div>
          <h1>
            {admin ? (
              "Administration"
            ) : (
              <>
                One introduction.
                <br />A lasting connection.
              </>
            )}
          </h1>
          <p>
            {admin
              ? "Restricted to the platform administrator."
              : "Build a personal portfolio, share it with a QR code and keep your connections in one place."}
          </p>
        </div>
      </section>
      <div class="access">
        {() => (
          <form class="editor" onSubmit={submit}>
            <h2>
              {signup()
                ? "Create your account"
                : admin
                  ? "Admin sign in"
                  : "Welcome back"}
            </h2>
            <p>
              {signup()
                ? "Your portfolio and contact card share one login."
                : "Sign in with your email and MPIN."}
            </p>
            {signup() && (
              <label>
                Full name
                <input
                  required
                  name="name"
                  maxLength="80"
                  autocomplete="name"
                  placeholder="Your name"
                />
              </label>
            )}
            <label>
              Email
              <input
                required
                name="email"
                type="email"
                autocomplete="username"
                placeholder="you@example.com"
              />
            </label>
            <div class="pair">
              {pin("MPIN")}
              {signup() && pin("Confirm MPIN", "repeat")}
            </div>
            <div class="notice" role="alert">
              {err()}
            </div>
            <button class="primary" disabled={busy()}>
              {signup() ? "Create account" : "Sign in"}
              {icon(ArrowRight)}
            </button>
            {!admin && (
              <>
                {!signup() && (
                  <button
                    class="wide"
                    type="button"
                    onClick={() =>
                      passkey().catch(() =>
                        fail("Couldn’t use a passkey. Try your MPIN."),
                      )
                    }
                  >
                    {icon(ShieldCheck)}Sign in with passkey
                  </button>
                )}
                <button
                  class="quiet"
                  type="button"
                  onClick={() => {
                    fail("");
                    toggle(!signup());
                  }}
                >
                  {signup()
                    ? "Already a member? Sign in"
                    : "Create a new account"}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
function bar(extra) {
  return (
    <header>
      <nav>
        {logo}
        <span class="grow" />
        {extra}
        {admin && (
          <button class="quiet" title="Sign out" onClick={logout}>
            {icon(LogOut)}Sign out
          </button>
        )}
      </nav>
    </header>
  );
}
function Admin() {
  const [list, set] = signal({ rows: [] });
  let off;
  function load(cursor = null) {
    off?.();
    off = client.onUpdate(api.relay.directory, { ...auth, cursor }, set);
  }
  load();
  onCleanup(() => off?.());
  return (
    <>
      {bar("Administration")}
      <main>
        <h1>Public portfolios</h1>
        <p>Suspending a page disables its QR code and new shares.</p>
        <div class="table">
          {() =>
            list().rows.map((p) => (
              <div class="spread record">
                <a target="_blank" href={link(p.handle)}>
                  {p.name} · @{p.handle}
                </a>
                <button
                  onClick={() =>
                    client.mutation(api.relay.moderate, {
                      ...auth,
                      handle: p.handle,
                      suspended: !p.suspended,
                    })
                  }
                >
                  {p.suspended ? "Restore" : "Suspend"}
                </button>
              </div>
            ))
          }
        </div>
        <button onClick={() => load(list().next)}>
          {list().next ? "Next" : "Back to first page"}
        </button>
      </main>
    </>
  );
}
function Editor({ user, close }) {
  const p = user.page || {
    name: user.card.name,
    role: "",
    org: user.card.company,
    bio: "",
    theme: "iris",
    links: [],
    photo: "",
    published: true,
  };
  const [draft, set] = signal(p),
    [err, fail] = signal(""),
    [busy, wait] = signal(false);
  function update(key, value) {
    set({ ...draft(), [key]: value });
  }
  async function photo(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      wait(true);
      fail("");
      if (file.size > 10000000) throw Error();
      const bitmap = await createImageBitmap(file),
        size = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      canvas
        .getContext("2d")
        .drawImage(
          bitmap,
          (bitmap.width - size) / 2,
          (bitmap.height - size) / 2,
          size,
          size,
          0,
          0,
          256,
          256,
        );
      bitmap.close();
      update("photo", canvas.toDataURL("image/jpeg", 0.8));
    } catch {
      fail("Choose an image smaller than 10 MB.");
    } finally {
      wait(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      links = [];
    for (let i = 0; i < 4; i++) {
      const label = data.get("label" + i).trim(),
        url = data.get("url" + i).trim();
      if (label || url) links.push({ label, url });
    }
    const { name, role, org, bio, theme, photo } = draft();
    wait(true);
    try {
      const result = await client.mutation(api.relay.publish, {
        ...auth,
        handle: data.get("handle").toLowerCase(),
        contact: {
          phone: data.get("contactPhone"),
          linkedin: data.get("contactLinkedin"),
        },
        profile: {
          name: name.trim(),
          role: role.trim(),
          org: org.trim(),
          bio: bio.trim(),
          theme,
          photo,
          links,
          published: data.has("published"),
        },
      });
      if (result.error) fail(result.error);
      else close();
    } catch {
      fail("Couldn’t save your portfolio. Try again.");
    } finally {
      wait(false);
    }
  }
  const field = (k, label, required = false) => (
    <label>
      {label}
      <input
        name={k}
        maxLength="80"
        required={required}
        value={p[k]}
        onInput={(e) => update(k, e.target.value)}
      />
    </label>
  );
  return (
    <main class="studio">
      <form class="editor" onSubmit={submit}>
        <h1>{p.handle ? "Edit portfolio" : "Make it yours"}</h1>
        <p>
          Change your username anytime. Your QR code and previous links will
          still work.
        </p>
        <label>
          Public address
          <div class="prefix">
            /p/
            <input
              required
              name="handle"
              minLength="3"
              maxLength="30"
              placeholder="your-name"
              value={p.handle || ""}

              onInput={(e) => (e.target.value = e.target.value.toLowerCase())}
            />
          </div>
        </label>
        {field("name", "Display name", true)}
        <div class="pair">
          {field("role", "What you do", true)}
          {field("org", "Company")}
        </div>
        <label>
          About
          <textarea
            name="bio"
            rows="3"
            maxLength="400"
            value={p.bio}
            onInput={(e) => update("bio", e.target.value)}
          />
        </label>
        <div class="pair">
          <label class="button">
            Choose photo
            <input
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={photo}
            />
          </label>
          <button
            type="button"
            class="quiet"
            onClick={() => update("photo", "")}
          >
            Use initials
          </button>
        </div>
        <div class="pair">
          {["iris", "mint", "rose"].map((t) => (
            <button
              type="button"
              class={t + " swatch"}
              aria-pressed={draft().theme === t}
              onClick={() => update("theme", t)}
            >
              {t}
            </button>
          ))}
        </div>
        <h3>Contact updates</h3>
        <small>
          Published profile changes update your connections automatically. These
          two fields stay off your public page. Changes go only to people you
          shared that field with. Clear a field to remove it from their cards.
        </small>
        <label>
          Phone
          <input
            name="contactPhone"
            type="tel"
            maxLength="120"
            value={user.card.phone || ""}
            placeholder="Optional"
          />
        </label>
        <label>
          LinkedIn
          <input
            name="contactLinkedin"
            maxLength="2048"
            value={user.card.linkedin || ""}
            placeholder="Profile URL or @username"
          />
        </label>{" "}
        <h3>Selected work & links</h3>
        {[0, 1, 2, 3].map((i) => (
          <div class="pair">
            <input
              placeholder="Link title"
              aria-label={"Title " + i}
              maxLength="48"
              name={"label" + i}
              value={p.links[i]?.label || ""}
            />
            <input
              aria-label={"URL " + i}
              type="url"
              placeholder="https://"
              name={"url" + i}
              value={p.links[i]?.url || ""}
            />
          </div>
        ))}
        <label class="agree">
          <input type="checkbox" name="published" checked={p.published} />
          Make this page public
        </label>
        <div class="notice" role="alert">
          {err()}
        </div>
        <button class="primary" disabled={busy()}>
          Save portfolio
        </button>
        {p.handle && (
          <button type="button" class="quiet" onClick={close}>
            Cancel
          </button>
        )}
      </form>
      <aside>
        {() => (
          <div class={"sheet intro " + draft().theme}>
            <div class="landscape">
              <div />
              <div />
              <div />
            </div>
            {face(draft())}
            <h1>{draft().name}</h1>
            <div class="role">
              {draft().role}
              {draft().org && " at " + draft().org}
            </div>
            <p>{draft().bio}</p>
          </div>
        )}
        <small>Live preview</small>
      </aside>
    </main>
  );
}
function Settings({ user }) {
  const [msg, note] = signal("");
  async function change(e) {
    e.preventDefault();
    const { pin, repeat } = Object.fromEntries(new FormData(e.currentTarget));
    if (pin !== repeat) return note("MPINs don’t match.");
    const next = await client.mutation(api.relay.change, { ...auth, pin });
    remember({ ...read(), token: next });
  }
  return (
    <form class="editor" onSubmit={change}>
      <h2>Account</h2>
      <p>{user.card.email}</p>
      <button
        class="wide"
        type="button"
        onClick={() =>
          passkey(true)
            .then(() => note("Passkey saved"))
            .catch(() => note("Passkey setup was cancelled or unavailable."))
        }
      >
        {icon(ShieldCheck)}
        {user.passkey ? "Add another passkey" : "Add passkey"}
      </button>
      <small>Save a passkey for sign-in if you forget your MPIN.</small>
      <div class="pair">
        {pin("New MPIN")}
        {pin("Confirm", "repeat")}
      </div>
      <button class="primary">Update MPIN</button>
      <small>This signs out your other devices.</small>
      <p role="status">{msg()}</p>
    </form>
  );
}
function makeQr(p) {
  const [src, set] = signal(undefined);
  const live = p?.published && !p.suspended;
  if (live)
    QR.toDataURL(location.origin + "/q/" + p.qrId, {
      width: 768,
      margin: 4,
    }).then(set);
  let dialog;
  return {
    src,
    live,
    bind: (el) => (dialog = el),
    open: () => dialog.showModal(),
  };
}
function MemberTools({ user, qr, visiting }) {
  let menu, settings;
  const p = user.page;
  function outside(e) {
    if (menu && !menu.contains(e.target)) menu.open = false;
  }
  function escape(e) {
    if (e.key === "Escape" && menu?.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  }
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", escape);
  onCleanup(() => {
    document.removeEventListener("pointerdown", outside);
    document.removeEventListener("keydown", escape);
  });
  function close(e) {
    if (e.target === e.currentTarget) e.currentTarget.close();
  }
  function dismiss(e) {
    e.currentTarget.closest("dialog").close();
  }
  return (
    <div class="memberTools">
      {qr.live && (
        <button
          class="quickQr"
          onClick={() => {
            menu.open = false;
            qr.open();
          }}
        >
          {icon(QrCode, 18)}Your QR code
        </button>
      )}
      <details class="profileMenu" ref={(el) => (menu = el)}>
        <summary aria-label="Profile menu" title="Profile menu">
          {face(p || user.card)}
        </summary>
        <div class="profileItems">
          <strong>{user.card.name}</strong>
          {visiting && <a href="/">{icon(Users)}Dashboard</a>}
          <button
            onClick={() => {
              menu.open = false;
              settings.showModal();
            }}
          >
            {icon(UserRound)}Account
          </button>
          <button onClick={logout}>
            {icon(LogOut)}
            {visiting ? "Switch account" : "Sign out"}
          </button>
        </div>
      </details>
      <dialog
        class="memberDialog"
        aria-label="Account"
        ref={(el) => (settings = el)}
        onClick={close}
      >
        <section class="panel">
          <button aria-label="Close" class="quiet close" onClick={dismiss}>
            {icon(X)}
          </button>
          <Settings user={user} />
        </section>
      </dialog>
      {qr.live && (
        <dialog
          class="memberDialog qrDialog"
          aria-label="Your QR code"
          ref={qr.bind}
          onClick={close}
        >
          <section class="panel">
            <button aria-label="Close" class="quiet close" onClick={dismiss}>
              {icon(X, 20)}
            </button>
            <h2>{p.name}</h2>
            <p>@{p.handle}</p>
            <img src={qr.src()} alt="Your portfolio QR code" />
            <a class="button" download={p.handle + ".png"} href={qr.src()}>
              {icon(Download)}Save QR code
            </a>
          </section>
        </dialog>
      )}
    </div>
  );
}
function Home({ user }) {
  const p = user.page;
  const qr = makeQr(p);
  const [edit, toggle] = signal(!p),
    [modal, show] = signal(null),
    [list, set] = signal({ rows: [] }),
    [search, find] = signal(""),
    [copied, copy] = signal(false);
  let off,
    limit = 0;
  function load() {
    limit += 100;
    off?.();
    off = client.onUpdate(api.relay.inbox, { ...auth, limit }, set);
  }
  load();
  onCleanup(() => off?.());
  const visible = () =>
    list().rows.filter((r) =>
      [r.name, r.email, r.company, r.phone, r.linkedin, r.role, r.handle]
        .join(" ")
        .toLowerCase()
        .includes(search().trim().toLowerCase()),
    );
  function download() {
    const rows = [
      [
        "Name",
        "Email",
        "Company",
        "Phone",
        "LinkedIn",
        "Role",
        "Portfolio",
        "Connected",
      ],
      ...visible().map((r) => [
        r.name,
        r.email,
        r.company,
        r.phone,
        r.linkedin || "",
        r.role || "",
        r.handle ? link(r.handle) : "",
        new Date(r.time).toISOString(),
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map(
            (s) =>
              '"' + s.replace(/^\s*[=+@-]/, "'$&").replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "contacts.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  const selected = () => modal() && list().rows.find((r) => r.id === modal());
  function detail(m) {
    return (
      <>
        <h2>{m.name}</h2>
        <p>{[m.role, m.company].filter(Boolean).join(" · ")}</p>
        {m.handle && (
          <a
            class="button linkedin"
            href={link(m.handle)}
            target="_blank"
            rel="noopener noreferrer"
          >
            View portfolio {icon(ArrowUpRight)}
          </a>
        )}
        {m.email && <p>{m.email}</p>}
        {m.phone && <p>{m.phone}</p>}
        {!m.email && !m.phone && !m.linkedin && (
          <p>Contact details have not been shared back yet.</p>
        )}{" "}
        {m.linkedin && (
          <a
            class="button linkedin"
            href={m.linkedin}
            target="_blank"
            rel="noopener noreferrer"
          >
            View LinkedIn profile {icon(ArrowUpRight)}
          </a>
        )}
        {m.email && (
          <a class="button" href={"mailto:" + m.email}>
            Email contact
          </a>
        )}
        <button
          class="quiet"
          onClick={async () => {
            if (confirm("Remove this contact from your inbox?")) {
              await client.mutation(api.relay.remove, { ...auth, id: m.id });
              show(null);
            }
          }}
        >
          Remove contact
        </button>
      </>
    );
  }
  function dashboard() {
    const live = p.published && !p.suspended;
    return (
      <main>
        <section class="spread">
          <h1>Your portfolio</h1>
          <button onClick={() => toggle(true)}>Edit portfolio</button>
        </section>
        <article class={"hero " + p.theme}>
          <Wave />
          <div>
            {face(p)}
            <h2>{p.name}</h2>
            <small>{p.role}</small>
            <div class="actions">
              {live ? (
                <>
                  <a href={link(p.handle)} target="_blank">
                    View portfolio {icon(ArrowUpRight)}
                  </a>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(link(p.handle));
                      copy(true);
                      setTimeout(() => copy(false), 1600);
                    }}
                  >
                    {icon(Copy)}
                    {copied() ? "Copied" : "Copy link"}
                  </button>
                </>
              ) : (
                <span>{p.suspended ? "Suspended" : "Private draft"}</span>
              )}
            </div>
          </div>
          {live && (
            <button class="scan" onClick={() => qr.open()}>
              <img class="qr" src={qr.src()} alt="Portfolio QR code" />
            </button>
          )}
        </article>
        <section class="spread tools">
          <h3>
            Connections <strong>{visible().length}</strong>
          </h3>
          <label class="search">
            {icon(Search)}
            <input
              placeholder="Search contacts"
              onInput={(e) => find(e.target.value)}
            />
          </label>
          <button onClick={download}>{icon(Download)}Export CSV</button>
        </section>
        <div class="table">
          {() =>
            visible().length ? (
              visible().map((r) => (
                <button class="spread record" onClick={() => show(r.id)}>
                  <div class="who">
                    <b class="avatar">{initials(r.name)}</b>
                    <div>
                      {r.name}
                      <small>
                        {r.email ||
                          (r.handle ? "@" + r.handle : "Private profile")}
                      </small>
                    </div>
                  </div>
                  <span>{r.company}</span>
                  <small>{age(r.time)}</small>
                </button>
              ))
            ) : (
              <div class="empty">
                {icon(ScanLine, 28)}
                <h3>
                  {search()
                    ? "No matches"
                    : "Your connections will appear here"}
                </h3>
                <p>
                  Share your portfolio link or let someone scan your QR code.
                </p>
              </div>
            )
          }
        </div>
        {list().more && limit < 2000 && (
          <button onClick={load}>Load more</button>
        )}
      </main>
    );
  }
  return (
    <>
      {bar(<MemberTools user={user} qr={qr} />)}{" "}
      {() =>
        edit() ? (
          <Editor
            user={user}
            close={() => (p ? toggle(false) : location.reload())}
          />
        ) : (
          dashboard()
        )
      }
      {() =>
        selected() && (
          <div class="overlay" onClick={() => show(null)}>
            <section class="panel" onClick={(e) => e.stopPropagation()}>
              <button
                class="quiet close"
                aria-label="Close"
                onClick={() => show(null)}
              >
                {icon(X)}
              </button>
              {detail(selected())}
            </section>
          </div>
        )
      }
    </>
  );
}
function Root() {
  const [state, set] = signal(undefined);
  const byId = location.pathname.startsWith("/q/");
  const pub = byId || location.pathname.startsWith("/p/");
  if (!pub && (!token || (!admin && !read().claimed))) return <Access />;
  const [prefill, ready] = signal(
    pub && token && read().claimed ? undefined : null,
  );
  if (prefill() === undefined)
    client
      .query(api.relay.me, auth)
      .then((user) => ready(user?.card ?? null))
      .catch(() => ready(null));
  const off = client.onUpdate(
    pub ? api.relay.live : api.relay.me,
    pub ? { handle, byId } : auth,
    (value) => {
      if (pub && value && location.pathname !== "/p/" + value.handle)
        history.replaceState(
          null,
          "",
          "/p/" + value.handle + location.search + location.hash,
        );
      set(value);
    },
    () => set(null),
  );
  onCleanup(off);
  return (
    <div class="root">
      {() => {
        const data = state();
        if (data === undefined || prefill() === undefined)
          return <main>Opening Relay…</main>;
        if (pub)
          return data ? (
            <Portfolio active={data} initialCard={prefill()} />
          ) : (
            <main>
              {logo}
              <h1>This portfolio is unavailable.</h1>
            </main>
          );
        if (!data || !!data.admin !== admin) return <Access />;
        return admin ? <Admin /> : <Home user={data} />;
      }}
    </div>
  );
}
render(() => <Root />, document.getElementById("app"));
