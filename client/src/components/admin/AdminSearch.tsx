import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/queryClient";

export function AdminSearch<T>({ scope, children, renderResult, initialQuery = "" }: {
  scope: "orders" | "inbox";
  children: ReactNode;
  renderResult: (result: T, query: string) => ReactNode;
  initialQuery?: string;
}) {
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const label = scope === "orders" ? "Search orders" : "Search mail";
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin-search", scope, query],
    enabled: Boolean(query),
    retry: false,
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/admin/${scope}?q=${encodeURIComponent(query)}`);
      return response.json() as Promise<T[]>;
    },
  });

  return (
    <>
      <form role="search" aria-label={label} className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = input.trim();
          if (next && next === query) void refetch();
          else setQuery(next);
        }}>
        <label className="block min-w-48 flex-1 text-sm font-medium">
          {label}
          <Input type="search" className="mt-1" value={input} maxLength={200}
            placeholder="Email address, order number or name"
            onChange={(event) => {
              setInput(event.target.value);
              if (!event.target.value.trim()) setQuery("");
            }} />
        </label>
        <Button type="submit" disabled={!input.trim()}>Search</Button>
        {(input || query) && <Button type="button" variant="outline" onClick={() => {
          setInput("");
          setQuery("");
        }}>Clear</Button>}
      </form>
      {query ? (
        <div className="divide-y overflow-hidden rounded-3xl border border-border bg-white">
          {isFetching ? <p role="status" className="p-4">Searching all folders…</p>
            : isError ? <p role="alert" className="p-4 text-destructive">Search failed. Please try again.</p>
            : data?.length ? (
              <>
                <p role="status" className="p-4 text-sm text-muted-foreground">{data.length} matching {data.length === 1 ? "result" : "results"} across all folders</p>
                {data.map((result) => renderResult(result, query))}
              </>
            ) : <p role="status" className="p-4">No matches across all folders.</p>}
        </div>
      ) : children}
    </>
  );
}
