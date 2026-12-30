import { createHmac, timingSafeEqual } from "node:crypto";
import { object, slackEvents } from "@workflow/node-definitions";
import type { JsonObject } from "@workflow/types";
import { TriggerError } from "../event";
import type { SignedDelivery } from "./contracts";
import { validateEvent } from "./contracts";
export function slackInstallation() {
  const {
    SLACK_EVENTS_APP_ID: app,
    SLACK_EVENTS_TEAM_ID: team,
    SLACK_SIGNING_SECRET: secret,
  } = process.env;
  if (
    !app ||
    !team ||
    !secret ||
    !/^A[A-Z0-9]{7,20}$/.test(app) ||
    !/^T[A-Z0-9]{7,20}$/.test(team) ||
    secret.length < 32
  )
    return null;
  return { app, team, secret };
}
export function slackEnvelope({ raw, timestamp, signature }: SignedDelivery) {
  if (raw.length > 65536) throw new TriggerError(413, "Slack event too large.");
  const installation = slackInstallation();
  if (!installation)
    throw new TriggerError(404, "Slack Events is not configured.");
  const { app, team, secret } = installation;
  const unauthorized = new TriggerError(401, "Invalid Slack request.");
  if (
    !/^v0=[0-9a-f]{64}$/.test(signature) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Date.now() - Number(timestamp) * 1000) > 300000
  )
    throw unauthorized;
  const digest = createHmac("sha256", secret)
    .update(`v0:${timestamp}:`)
    .update(raw)
    .digest();
  if (!timingSafeEqual(digest, Buffer.from(signature.slice(3), "hex")))
    throw unauthorized;
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(raw));
  } catch {
    throw new TriggerError(400, "Invalid Slack JSON.");
  }
  if (!object(input) || JSON.stringify(input).includes(secret))
    throw new TriggerError(400, "Invalid Slack payload.");
  if (
    input.type === "url_verification" &&
    typeof input.challenge === "string" &&
    input.challenge.length <= 512
  )
    return input.challenge;
  if (
    input.type !== "event_callback" ||
    input.api_app_id !== app ||
    input.team_id !== team ||
    input.is_ext_shared_channel === true
  )
    throw unauthorized;
  return input;
}

export function slackEvent(input: JsonObject) {
  const e = input.event;
  if (
    !object(e) ||
    typeof e.type !== "string" ||
    !Object.hasOwn(slackEvents, e.type)
  )
    return null;
  if (e.bot_id || e.bot_profile || e.subtype || e.hidden || e.app_id)
    return null;
  let channel = e.channel;
  let user = e.user;
  const body: JsonObject = {};
  if (e.type === "channel_created") {
    if (!object(channel)) return null;
    body.name = channel.name;
    user = channel.creator;
    channel = channel.id;
  } else if (e.type.startsWith("reaction_")) {
    if (
      !object(e.item) ||
      e.item.type !== "message" ||
      typeof e.reaction !== "string"
    )
      return null;
    channel = e.item.channel;
    body.reaction = e.reaction;
    body.ts = e.item.ts;
  } else {
    if (
      typeof e.text !== "string" ||
      e.channel_type === "im" ||
      e.channel_type === "mpim"
    )
      return null;
    body.text = e.text;
    body.ts = e.ts;
    if (typeof e.thread_ts === "string") body.thread_ts = e.thread_ts;
  }
  if (
    typeof channel !== "string" ||
    !/^[CG][A-Z0-9]{7,20}$/.test(channel) ||
    typeof user !== "string"
  )
    return null;
  if (
    e.type === "channel_created"
      ? typeof body.name !== "string"
      : typeof body.ts !== "string"
  )
    return null;
  return validateEvent({
    id: input.event_id,
    type: e.type,
    body: { ...body, channel, user, team: input.team_id },
  });
}

export function slackSource() {
  const installation = slackInstallation();
  return installation ? `${installation.app}:${installation.team}` : null;
}
