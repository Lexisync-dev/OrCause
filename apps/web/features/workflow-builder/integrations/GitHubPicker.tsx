import { Button, Choice, ChoiceOption, Input, Label } from "@workflow/ui";
import { githubOptions } from "../../../lib/api/credentials";
import { useApiMutation } from "../../../lib/query/useApi";
export function GitHubPicker({
  bot,
  repository = "",
  label,
  id,
  value,
  select,
}: {
  bot?: string;
  repository?: string;
  label: string;
  id: string;
  value: string;
  select: (value: string) => void;
}) {
  const list = useApiMutation(githubOptions);
  const load = (page: number) => {
    if (bot) list.mutate([bot, repository, page]);
  };
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-1">
        <Input
          id={id}
          placeholder={repository ? "main" : "owner/repository"}
          value={value}
          onChange={(e) => select(e.target.value.trim())}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!bot || list.isPending}
          onClick={() => load(1)}
          aria-label={`Browse ${label}`}
        >
          {list.isPending ? "Loading…" : "Browse"}
        </Button>
      </div>
      {list.data && (
        <>
          <Choice
            className="w-full"
            aria-label={`Choose ${label}`}
            value={list.data.items.includes(value) ? value : ""}
            onValueChange={select}
          >
            <ChoiceOption value="" disabled>
              {list.data.items.length ? "Select from GitHub" : "No results"}
            </ChoiceOption>
            {list.data.items.map((item) => (
              <ChoiceOption key={item} value={item}>
                {item}
              </ChoiceOption>
            ))}
          </Choice>
          {list.data.next && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => load(list.data?.next ?? 1)}
            >
              Next page
            </Button>
          )}
        </>
      )}
      {list.error && (
        <span className="text-xs text-destructive" role="alert">
          {list.error.message}
        </span>
      )}
    </div>
  );
}
