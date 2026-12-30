import { createHmac, timingSafeEqual } from "node:crypto";
import { object } from "@workflow/node-definitions";
import { TriggerError } from "../event";
import type { SignedDelivery } from "./contracts";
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
