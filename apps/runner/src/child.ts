import {
  failure,
  type Job,
  type Result,
  validJob,
  validValue,
} from "@workflow/sandbox";
import { getQuickJS } from "quickjs-emscripten";
import { program } from "./guest";

async function execute(job: Job): Promise<Result> {
  const quick = await getQuickJS();
  const vm = quick.newContext();
  try {
    const payload = vm.newString(JSON.stringify(job));
    vm.setProp(vm.global, "job", payload);
    payload.dispose();
    const response = vm.evalCode(program, "code-node.js", { type: "global" });
    if (response.error) {
      response.error.dispose();
      return failure("CODE_LIMIT");
    }
    try {
      if (vm.typeof(response.value) !== "string") return failure("CODE_OUTPUT");
      const encoded = vm.getString(response.value);
      if (
        encoded === "CODE_SYNTAX" ||
        encoded === "CODE_RUNTIME" ||
        encoded === "CODE_OUTPUT"
      )
        return failure(encoded);
      const value = JSON.parse(encoded);
      return validValue(value) ? { ok: true, value } : failure("CODE_OUTPUT");
    } finally {
      response.value.dispose();
    }
  } finally {
    vm.dispose();
  }
}
try {
  const job = await Bun.stdin.json();
  const result = validJob(job) ? await execute(job) : failure("CODE_INPUT");
  await Bun.write(Bun.stdout, JSON.stringify(result));
} catch {
  await Bun.write(Bun.stdout, JSON.stringify(failure("CODE_LIMIT")));
}
