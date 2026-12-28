"use server";
import type { NoticeAction, NoticeFeed } from "@workflow/contracts";
import { request } from "./client";
export async function notificationFeed(page: number, only: boolean) {
  return request<NoticeFeed>(
    "notifications?" +
      new URLSearchParams({ page: String(page), only: String(only) }),
  );
}
export async function changeNotification(action: NoticeAction, id?: string) {
  return request<{ changed: number }>("notifications", "POST", { action, id });
}
