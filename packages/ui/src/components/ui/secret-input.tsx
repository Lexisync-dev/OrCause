"use client";
import { Eye, EyeOff } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { Button } from "./button";
import { Input } from "./input";
export function SecretInput(props: Omit<ComponentProps<"input">, "type">) {
  const [show, toggle] = useState(false);
  return (
    <fieldset
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
    >
      <Input
        autoComplete="new-password"
        spellCheck={false}
        {...props}
        type={show ? "text" : "password"}
        className="pr-10"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-1/2 right-1 -translate-y-1/2"
        disabled={props.disabled}
        aria-label={show ? "Hide secret" : "Show secret"}
        onClick={() => toggle(!show)}
      >
        {show ? <EyeOff /> : <Eye />}
      </Button>
    </fieldset>
  );
}
