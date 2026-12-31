"use node";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { randomBytes } from "node:crypto";
const origin = () =>
  process.env.CONVEX_CLOUD_URL?.includes("incredible-lynx-135")
    ? "http://localhost:4173"
    : "https://connectrelay.netlify.app";
export const begin = action({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, { token }) => {
    const rpID = new URL(origin()).hostname,
      challenge = randomBytes(32);
    const userName = await ctx.runMutation(internal.relay.begin, {
      token,
      challenge: challenge.toString("base64url"),
    });
    return userName
      ? generateRegistrationOptions({
          rpID,
          rpName: "Relay",
          userName,
          challenge,
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
        })
      : generateAuthenticationOptions({
          rpID,
          challenge,
          userVerification: "required",
        });
  },
});
export const finish = action({
  args: {
    token: v.optional(v.string()),
    challenge: v.string(),
    response: v.any(),
  },
  handler: async (ctx, { token, challenge, response }) => {
    const expectedOrigin = origin(),
      key = response.id;
    const options = {
      response,
      expectedOrigin,
      expectedRPID: new URL(expectedOrigin).hostname,
      expectedChallenge: challenge,
      requireUserVerification: true,
    };
    if (token) {
      const r = await verifyRegistrationResponse(options);
      if (!r.verified || r.registrationInfo.credential.id !== key)
        throw Error("Denied");
      const { counter, publicKey } = r.registrationInfo.credential;
      return ctx.runMutation(internal.relay.finish, {
        token,
        key,
        challenge,
        counter,
        publicKey: Uint8Array.from(publicKey).buffer,
      });
    }
    const record = await ctx.runQuery(internal.relay.credential, { key });
    if (!record) throw Error("Unknown credential");
    const r = await verifyAuthenticationResponse({
      ...options,
      credential: {
        id: key,
        publicKey: new Uint8Array(record.publicKey),
        counter: record.counter,
      },
    });
    if (!r.verified) throw Error("Denied");
    return ctx.runMutation(internal.relay.finish, {
      key,
      challenge,
      counter: r.authenticationInfo.newCounter,
    });
  },
});
