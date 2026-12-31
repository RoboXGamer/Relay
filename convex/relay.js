import { linkedinProfile } from "../linkedin.js";
import {
  mutation,
  query,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { v } from "convex/values";
import { card, profile } from "./schema";
async function hash(value) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
function digest(id, pin) {
  const pepper = process.env.RELAY_PEPPER;
  if (!pepper) throw Error("Missing pepper");
  return hash([pepper, id, pin].join(":"));
}
async function identify(ctx, token) {
  const h = await hash(token);
  const s = await ctx.db
    .query("sessions")
    .withIndex("by_hash", (q) => q.eq("hash", h))
    .unique();
  return s && s.expires > Date.now() ? ctx.db.get(s.visitor) : null;
}
async function start(ctx, visitor) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await ctx.db.insert("sessions", {
    hash: await hash(token),
    visitor,
    expires: Date.now() + 30 * 86400000,
  });
  return token;
}
const account = (ctx, email) =>
  ctx.db
    .query("visitors")
    .withIndex("by_login", (q) => q.eq("login", email.trim().toLowerCase()))
    .unique();
// Only return a public profile. Never replace a previously shared private card.
async function addReturnConnection(ctx, space, visitor, time) {
  const existing = await ctx.db
    .query("shares")
    .withIndex("by_visitor", (q) => q.eq("space", space).eq("visitor", visitor))
    .unique();
  if (existing) return false;
  await ctx.db.insert("shares", {
    space,
    visitor,
    time,
    owner: "",
    paired: true,
    publicOnly: true,
    card: { name: "Unavailable portfolio", email: "", phone: "", company: "" },
  });
  return true;
}
export const pairExisting = internalMutation({
  args: {},
  handler: async (ctx) => {
    let added = 0;
    for (const row of await ctx.db.query("shares").take(100)) {
      if (row.paired || row.publicOnly) continue;
      const recipient = ctx.db.normalizeId("visitors", row.space);
      if (!recipient || recipient === row.visitor) continue;
      if (await addReturnConnection(ctx, row.visitor, recipient, row.time))
        added++;
      await ctx.db.patch(row._id, { paired: true });
    }
    return { added };
  },
});
function connection(ctx, space, visitor) {
  return ctx.db
    .query("shares")
    .withIndex("by_visitor", (q) => q.eq("space", space).eq("visitor", visitor))
    .unique();
}
function visibleCard(r, sender) {
  const card = { ...r.card, ...sender?.publicInfo };
  if (r.publicOnly) return card;
  if (r.extraCompany && !card.company) card.company = r.card.company;
  for (const field of ["phone", "linkedin"]) {
    const change = sender?.[field + "Update"];
    if (r.card[field] && change && change.time > (r.addedAt?.[field] ?? r.time))
      card[field] = change.value;
  }
  return card;
}
const fields = ["email", "phone", "linkedin", "company"];
function missingFields(row, user) {
  const card = visibleCard(row, user);
  return fields.filter((k) => !card[k]?.trim());
}
export const shareMore = mutation({
  args: {
    token: v.string(),
    handle: v.string(),
    consent: v.literal(true),
    details: v.object({
      email: v.optional(v.string()),
      phone: v.optional(v.string()),
      linkedin: v.optional(v.string()),
      company: v.optional(v.string()),
    }),
  },
  handler: async (ctx, { token, handle, details }) => {
    const user = await identify(ctx, token),
      page = await resolveHandle(ctx, handle);
    if (
      !user ||
      user.admin ||
      !page?.profile.published ||
      page.suspended ||
      page.owner === user._id
    )
      return { error: 403 };
    const row = await connection(ctx, page.owner, user._id);
    if (!row) return { error: 409 };
    const missing = missingFields(row, user),
      addedAt = { ...row.addedAt },
      card = { ...row.card };
    const keys = Object.keys(details);
    if (!keys.length || keys.some((k) => !missing.includes(k)))
      return { error: 409 };
    for (const k of keys) {
      const value =
        k === "linkedin" ? linkedinProfile(details[k]) : details[k].trim();
      if (
        !value ||
        value.length > 120 ||
        (k === "email" && value !== user.card.email)
      )
        return { error: 400 };
      card[k] = value;
      if (k === "phone" || k === "linkedin") addedAt[k] = Date.now();
    }
    if (row.publicOnly) card.name = user.publicInfo?.name || user.card.name;
    await ctx.db.patch(row._id, {
      card,
      addedAt,
      extraCompany: !!row.extraCompany || keys.includes("company"),
      publicOnly: false,
      owner: page.handle,
    });
    return { ok: true };
  },
});
export const connectionStatus = query({
  args: {
    handle: v.string(),
    token: v.string(),
    detailed: v.optional(v.boolean()),
  },
  handler: async (ctx, { handle, token, detailed }) => {
    const user = await identify(ctx, token);
    const page = await resolveHandle(ctx, handle);
    if (!user || user.admin || !page?.profile.published || page.suspended)
      return "unknown";
    if (user._id === page.owner) return "self";
    const sent = await connection(ctx, page.owner, user._id);
    if (sent && detailed)
      return { missing: missingFields(sent, user), defaults: user.card };
    if (sent && !sent.publicOnly) return "shared";
    const received = await connection(ctx, user._id, page.owner);
    return received || sent ? "received" : "new";
  },
});
export const share = mutation({
  args: {
    owner: v.string(),
    token: v.optional(v.string()),
    card,
    consent: v.literal(true),
  },
  handler: async (ctx, { owner, token, card }) => {
    const dest = await resolveHandle(ctx, owner);
    if (!dest?.profile.published || dest.suspended) return { error: 404 };
    const space = dest.owner;
    const linkedin = linkedinProfile(card.linkedin);
    if (linkedin === null) return { error: 422 };
    card = { ...card, linkedin };
    if (
      !validEmail(card.email) ||
      !card.name.trim() ||
      !/^\S+@\S+\.\S+$/.test(card.email) ||
      Object.values(card).some((x) => x.length > 120)
    )
      return { error: 400 };
    const user = token ? await identify(ctx, token) : null;
    if (user?.admin || user?._id === space) return { error: 403 };
    if (token && !user) return { error: 401 };
    if (user?.login && user.login !== card.email.toLowerCase())
      return { error: 409 };
    const visitor = user ? user._id : await ctx.db.insert("visitors", { card });
    const prev = await connection(ctx, space, visitor);
    // A second tab can submit before it receives the first tab's update.
    if (prev && !prev.publicOnly) return { alreadyShared: true };
    if (user) await ctx.db.patch(visitor, { card });
    const data = {
      space,
      owner: dest.handle,
      visitor,
      card,
      time: Date.now(),
      paired: true,
    };
    if (prev) await ctx.db.replace(prev._id, data);
    else await ctx.db.insert("shares", data);
    await addReturnConnection(ctx, visitor, space, data.time);
    return {
      ...card,
      token: token || (await start(ctx, visitor)),
      claimed: !!user?.login,
    };
  },
});
export const claim = mutation({
  args: { token: v.string(), pin: v.string() },
  handler: async (ctx, { token, pin }) => {
    if (!/^\d{4}$/.test(pin)) return { error: 400 };
    const user = await identify(ctx, token);
    if (!user) return { error: 401 };
    const login = user.card.email.toLowerCase();
    if (!validEmail(login)) return { error: 400 };
    if (user.login || (await account(ctx, login))) return { error: 409 };
    await ctx.db.patch(user._id, {
      login,
      digest: await digest(user._id, pin),
    });
    return { claimed: true };
  },
});
export const login = mutation({
  args: { email: v.string(), pin: v.string(), admin: v.optional(v.boolean()) },
  handler: async (ctx, { email, pin, admin }) => {
    if (!/^\d{4}$/.test(pin) || email.length > 120) return { error: 400 };
    const user = await account(ctx, email);
    if (!user) return { error: 401 };
    if (!!user.admin !== !!admin) return { error: 401 };
    const now = Date.now(),
      active = user.until > now;
    if (active && user.attempts >= 5) return { error: 429 };
    if ((await digest(user._id, pin)) !== user.digest) {
      await ctx.db.patch(user._id, {
        attempts: active ? user.attempts + 1 : 1,
        until: active ? user.until : now + 900000,
      });
      return { error: 401 };
    }
    await ctx.db.patch(user._id, { attempts: 0, until: 0 });
    return { ...user.card, claimed: true, token: await start(ctx, user._id) };
  },
});

import { internal } from "./_generated/api";
const validEmail = (s) =>
  s.length <= 120 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) &&
  !s.toLowerCase().endsWith(".invalid");
const portfolio = (ctx, handle) =>
  ctx.db
    .query("portfolios")
    .withIndex("handle", (q) => q.eq("handle", handle))
    .unique();
const mine = (ctx, id) =>
  ctx.db
    .query("portfolios")
    .withIndex("owner", (q) => q.eq("owner", id))
    .unique();
const auth = { token: v.string() };
async function member(ctx, token, admin = false) {
  const u = await identify(ctx, token);
  if (!u?.login || !!u.admin !== admin) throw Error("Sign in required");
  return u;
}
export const register = mutation({
  args: { name: v.string(), email: v.string(), pin: v.string() },
  handler: async (ctx, { name, email, pin }) => {
    const login = email.trim().toLowerCase();
    if (
      !validEmail(login) ||
      !name.trim() ||
      name.length > 80 ||
      !/^\d{4}$/.test(pin)
    )
      return { error: 400 };
    if (await account(ctx, login)) return { error: 409 };
    const card = { email: login, name: name.trim(), phone: "", company: "" };
    const id = await ctx.db.insert("visitors", { card, login });
    await ctx.db.patch(id, { digest: await digest(id, pin) });
    return { ...card, token: await start(ctx, id), claimed: true };
  },
});
export const provision = internalMutation({
  args: { email: v.string(), pin: v.string() },
  handler: async (ctx, { email, pin }) => {
    if (
      !email.endsWith("@admin.relay.invalid") ||
      (await account(ctx, email)) ||
      !/^\d{4}$/.test(pin)
    )
      throw Error("Invalid");
    const id = await ctx.db.insert("visitors", {
      card: { name: "Administrator", email, phone: "", company: "" },
      admin: true,
      login: email,
    });
    await ctx.db.patch(id, { digest: await digest(id, pin) });
  },
});
export const logout = mutation({
  args: auth,
  handler: async (ctx, { token }) => {
    const h = await hash(token);
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_hash", (q) => q.eq("hash", h))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});
export const me = query({
  args: auth,
  handler: async (ctx, { token }) => {
    const user = await identify(ctx, token);
    if (!user?.login) return null;
    if (user.admin) return { admin: true };
    const page = await mine(ctx, user._id);
    const credential = await ctx.db
      .query("credentials")
      .withIndex("user", (q) => q.eq("user", user._id))
      .first();
    return {
      card: user.card,
      passkey: !!credential,
      page: page && {
        ...page.profile,
        handle: page.handle,
        qrId: page._id,
        suspended: page.suspended,
      },
    };
  },
});
const alias = (ctx, handle) =>
  ctx.db
    .query("aliases")
    .withIndex("handle", (q) => q.eq("handle", handle))
    .unique();
async function resolveHandle(ctx, handle) {
  const current = await portfolio(ctx, handle);
  if (current) return current;
  const previous = await alias(ctx, handle);
  return previous ? ctx.db.get(previous.page) : null;
}
export const live = query({
  args: { handle: v.string(), byId: v.optional(v.boolean()) },
  handler: async (ctx, { handle, byId }) => {
    const id = byId ? ctx.db.normalizeId("portfolios", handle) : null;
    const p = byId
      ? id
        ? await ctx.db.get(id)
        : null
      : await resolveHandle(ctx, handle);
    return p?.profile.published && !p.suspended
      ? { ...p.profile, handle: p.handle }
      : null;
  },
});
// Keep a small projection so inbox subscriptions never load full photos or drafts.
function summary(p, handle, suspended) {
  return p.published && !suspended
    ? { name: p.name, company: p.org, role: p.role, handle }
    : undefined;
}
export const backfillProfiles = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const batch = await ctx.db
      .query("portfolios")
      .paginate({ cursor, numItems: 40 });
    for (const p of batch.page) {
      const user = await ctx.db.get(p.owner);
      if (user && !user.admin)
        await ctx.db.patch(user._id, {
          publicInfo: summary(p.profile, p.handle, p.suspended),
        });
    }
    return batch.isDone ? null : batch.continueCursor;
  },
});
export const publish = mutation({
  args: {
    ...auth,
    handle: v.string(),
    profile,
    contact: v.optional(v.object({ phone: v.string(), linkedin: v.string() })),
  },
  handler: async (ctx, { token, handle, profile: p, contact }) => {
    const u = await member(ctx, token),
      old = await mine(ctx, u._id);
    if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(handle))
      return {
        error:
          "Use 3–30 letters, numbers or hyphens. Start with a letter or number.",
      };
    const previous = await alias(ctx, handle);
    if (
      old?.handle !== handle &&
      ((await portfolio(ctx, handle)) ||
        (previous && previous.page !== old?._id))
    )
      return { error: "That address is taken. Try another." };
    if (
      !p.name.trim() ||
      !p.role.trim() ||
      [p.name, p.role, p.org].some((x) => x.length > 80) ||
      p.bio.length > 400 ||
      p.links.length > 4 ||
      p.links.some(
        (l) =>
          !l.label.trim() ||
          l.label.length > 48 ||
          l.url.length > 500 ||
          !/^https:\/\/[^\s/]+/i.test(l.url),
      ) ||
      p.photo.length > 90000 ||
      (p.photo && !/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(p.photo))
    )
      return { error: "Check the fields. Links must start with https://." };
    const publicInfo = summary(p, handle, old?.suspended);
    const next = { ...u.card };
    if (publicInfo) {
      next.name = p.name;
      next.company = p.org;
    }
    const changes = { publicInfo, card: next };
    if (contact) {
      const phone = contact.phone.trim(),
        linkedin = linkedinProfile(contact.linkedin);
      if (linkedin === null || phone.length > 120)
        return { error: "Check your phone number and LinkedIn profile." };
      for (const [field, value] of Object.entries({ phone, linkedin })) {
        if (value !== (u.card[field] || "")) {
          changes[field + "Update"] = { value, time: Date.now() };
          next[field] = value;
        }
      }
    }
    await ctx.db.patch(u._id, changes);
    if (old) {
      if (old.handle !== handle) {
        if (previous) await ctx.db.delete(previous._id);
        await ctx.db.insert("aliases", { handle: old.handle, page: old._id });
      }
      await ctx.db.patch(old._id, { handle, profile: p });
    } else
      await ctx.db.insert("portfolios", {
        owner: u._id,
        handle,
        profile: p,
        suspended: false,
      });
    return { ok: true };
  },
});
export const inbox = query({
  args: { ...auth, limit: v.number() },
  handler: async (ctx, { token, limit }) => {
    const u = await identify(ctx, token);
    if (!u?.login || u.admin) return { rows: [], more: false };
    const n = Math.min(Math.max(1, Math.floor(limit)), 2000);
    const rows = await ctx.db
      .query("shares")
      .withIndex("by_space", (q) => q.eq("space", u._id))
      .order("desc")
      .take(n + 1);
    return {
      more: rows.length > n,
      rows: await Promise.all(
        rows.slice(0, n).map(async (r) => {
          const sender = await ctx.db.get(r.visitor);
          const card = visibleCard(r, sender);
          return { ...card, id: r._id, time: r.time };
        }),
      ),
    };
  },
});
export const remove = mutation({
  args: { ...auth, id: v.id("shares") },
  handler: async (ctx, { token, id }) => {
    const u = await member(ctx, token);
    if ((await ctx.db.get(id))?.space !== u._id) throw Error("Denied");
    await ctx.db.delete(id);
  },
});
export const directory = query({
  args: { ...auth, cursor: v.union(v.null(), v.string()) },
  handler: async (ctx, { token, cursor }) => {
    const admin = await identify(ctx, token);
    if (!admin?.admin) return { rows: [], next: null };
    const r = await ctx.db
      .query("portfolios")
      .order("desc")
      .paginate({ numItems: 25, cursor });
    return {
      next: r.isDone ? null : r.continueCursor,
      rows: r.page
        .filter((p) => p.profile.published)
        .map((p) => ({
          handle: p.handle,
          name: p.profile.name,
          suspended: p.suspended,
        })),
    };
  },
});
export const moderate = mutation({
  args: { ...auth, handle: v.string(), suspended: v.boolean() },
  handler: async (ctx, { token, handle, suspended }) => {
    await member(ctx, token, true);
    const p = await portfolio(ctx, handle);
    if (p) {
      await ctx.db.patch(p._id, { suspended });
      await ctx.db.patch(p.owner, {
        publicInfo: summary(p.profile, p.handle, suspended),
      });
    }
  },
});
export const change = mutation({
  args: { ...auth, pin: v.string() },
  handler: async (ctx, { token, pin }) => {
    const u = await member(ctx, token);
    if (!/^\d{4}$/.test(pin)) throw Error("Invalid MPIN");
    await ctx.db.patch(u._id, {
      digest: await digest(u._id, pin),
      attempts: 0,
      until: 0,
    });
    for (const session of await ctx.db
      .query("sessions")
      .withIndex("by_user", (q) => q.eq("visitor", u._id))
      .collect())
      await ctx.db.delete(session._id);
    return await start(ctx, u._id);
  },
});
export const begin = internalMutation({
  args: { token: v.optional(v.string()), challenge: v.string() },
  handler: async (ctx, { token, challenge }) => {
    const user = token ? await member(ctx, token) : null;
    const id = await ctx.db.insert("challenges", {
      challenge,
      user: user?._id,
    });
    await ctx.scheduler.runAfter(300000, internal.relay.expire, { id });
    return user?.login ?? null;
  },
});
export const expire = internalMutation({
  args: { id: v.id("challenges") },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get(id)) await ctx.db.delete(id);
  },
});
export const credential = internalQuery({
  args: { key: v.string() },
  handler: (ctx, { key }) =>
    ctx.db
      .query("credentials")
      .withIndex("key", (q) => q.eq("key", key))
      .unique(),
});
export const finish = internalMutation({
  args: {
    challenge: v.string(),
    key: v.string(),
    counter: v.number(),
    publicKey: v.optional(v.bytes()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, { challenge, key, counter, publicKey, token }) => {
    const ticket = await ctx.db
      .query("challenges")
      .withIndex("challenge", (q) => q.eq("challenge", challenge))
      .unique();
    if (!ticket || ticket._creationTime < Date.now() - 300000)
      throw Error("Expired");
    await ctx.db.delete(ticket._id);
    const cred = await ctx.db
      .query("credentials")
      .withIndex("key", (q) => q.eq("key", key))
      .unique();
    if (publicKey) {
      const u = await member(ctx, token);
      if (cred || ticket.user !== u._id) throw Error("Invalid");
      await ctx.db.insert("credentials", {
        user: u._id,
        key,
        counter,
        publicKey,
      });
      return true;
    }
    if (ticket.user || !cred || (cred.counter && counter <= cred.counter))
      throw Error("Invalid");
    await ctx.db.patch(cred._id, { counter });
    const user = await ctx.db.get(cred.user);
    return { ...user.card, claimed: true, token: await start(ctx, user._id) };
  },
});

export const clearFixture = internalMutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    if (!/^test-\d{13}$/.test(id)) throw Error("Invalid fixture");
    for (const prefix of ["", "guest"]) {
      const u = await account(ctx, prefix + id + "@example.org");
      if (!u || u.admin) continue;
      const p = await mine(ctx, u._id);
      if (p && p.handle !== (prefix ? "other-" : "") + id)
        throw Error("Unexpected data");
      if (p) {
        for (const a of await ctx.db
          .query("aliases")
          .withIndex("page", (q) => q.eq("page", p._id))
          .collect())
          await ctx.db.delete(a._id);
        await ctx.db.delete(p._id);
      }
      for (const r of await ctx.db
        .query("shares")
        .withIndex("by_space", (q) => q.eq("space", u._id))
        .collect())
        await ctx.db.delete(r._id);
      for (const s of await ctx.db
        .query("sessions")
        .withIndex("by_user", (q) => q.eq("visitor", u._id))
        .collect())
        await ctx.db.delete(s._id);
      for (const c of await ctx.db
        .query("credentials")
        .withIndex("user", (q) => q.eq("user", u._id))
        .collect())
        await ctx.db.delete(c._id);
      await ctx.db.delete(u._id);
    }
  },
});
