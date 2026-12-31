import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const card = v.object({
  name: v.string(),
  email: v.string(),
  company: v.string(),
  phone: v.string(),
  linkedin: v.optional(v.string()),
});
export const profile = v.object({
  name: v.string(),
  role: v.string(),
  org: v.string(),
  bio: v.string(),
  theme: v.union(v.literal("iris"), v.literal("mint"), v.literal("rose")),
  photo: v.string(),
  links: v.array(v.object({ label: v.string(), url: v.string() })),
  published: v.boolean(),
});
export default defineSchema({
  aliases: defineTable({ handle: v.string(), page: v.id("portfolios") })
    .index("handle", ["handle"])
    .index("page", ["page"]),
  challenges: defineTable({
    challenge: v.string(),
    user: v.optional(v.id("visitors")),
  }).index("challenge", ["challenge"]),
  credentials: defineTable({
    user: v.id("visitors"),
    key: v.string(),
    publicKey: v.bytes(),
    counter: v.number(),
  })
    .index("key", ["key"])
    .index("user", ["user"]),
  portfolios: defineTable({
    owner: v.id("visitors"),
    handle: v.string(),
    profile,
    suspended: v.boolean(),
  })
    .index("owner", ["owner"])
    .index("handle", ["handle"]),
  visitors: defineTable({
    publicInfo: v.optional(
      v.object({
        name: v.string(),
        role: v.string(),
        company: v.string(),
        handle: v.string(),
      }),
    ),
    phoneUpdate: v.optional(v.object({ value: v.string(), time: v.number() })),
    linkedinUpdate: v.optional(
      v.object({ value: v.string(), time: v.number() }),
    ),
    card,
    admin: v.optional(v.boolean()),
    login: v.optional(v.string()),
    digest: v.optional(v.string()),
    attempts: v.optional(v.number()),
    until: v.optional(v.number()),
  }).index("by_login", ["login"]),
  sessions: defineTable({
    hash: v.string(),
    visitor: v.id("visitors"),
    expires: v.number(),
  })
    .index("by_hash", ["hash"])
    .index("by_user", ["visitor"]),
  shares: defineTable({
    addedAt: v.optional(
      v.object({
        phone: v.optional(v.number()),
        linkedin: v.optional(v.number()),
      }),
    ),
    extraCompany: v.optional(v.boolean()),
    publicOnly: v.optional(v.boolean()),
    paired: v.optional(v.boolean()),
    space: v.string(),
    owner: v.string(),
    visitor: v.id("visitors"),
    card,
    time: v.number(),
  })
    .index("by_space", ["space", "time"])
    .index("by_visitor", ["space", "visitor"])
    .index("by_recipient", ["space", "owner", "visitor"]),
});
