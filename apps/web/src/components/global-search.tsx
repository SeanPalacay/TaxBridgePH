"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import {
  Search,
  FileText,
  User,
  Key,
  Clock,
  Loader2,
  Command,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
interface SearchResult {
  id: string;
  type: "invoice" | "user" | "key" | "audit";
  title: string;
  subtitle: string;
  url: string;
}

// Mock search API
async function search(query: string): Promise<SearchResult[]> {
  if (!query || query.length < 2) return [];

  // In production, this would call the actual search API
  await new Promise((resolve) => setTimeout(resolve, 300));

  // Mock results
  const mockResults: SearchResult[] = [
    {
      id: "1",
      type: "invoice",
      title: `INV-${query.toUpperCase()}-001`,
      subtitle: "Invoice • Created 2 days ago",
      url: "/dashboard/invoices/1",
    },
    {
      id: "2",
      type: "invoice",
      title: `INV-${query.toUpperCase()}-002`,
      subtitle: "Invoice • Transmitted",
      url: "/dashboard/invoices/2",
    },
  ];

  return mockResults.filter(
    (r) =>
      r.title.toLowerCase().includes(query.toLowerCase()) ||
      r.subtitle.toLowerCase().includes(query.toLowerCase())
  );
}

// Icon by type
function getResultIcon(type: string) {
  switch (type) {
    case "invoice":
      return <FileText className="h-4 w-4" />;
    case "user":
      return <User className="h-4 w-4" />;
    case "key":
      return <Key className="h-4 w-4" />;
    case "audit":
      return <Clock className="h-4 w-4" />;
    default:
      return <FileText className="h-4 w-4" />;
  }
}

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [debouncedQuery] = useDebounce(query, 300);
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  // Search query
  const { data: results = [], isLoading } = useQuery({
    queryKey: ["search", debouncedQuery],
    queryFn: () => search(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
  });

  // Keyboard shortcut
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Handle result selection
  const handleSelect = (result: SearchResult) => {
    router.push(result.url);
    setOpen(false);
    setQuery("");
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < results.length - 1 ? prev + 1 : 0
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : results.length - 1
        );
        break;
      case "Enter":
        e.preventDefault();
        if (results[selectedIndex]) {
          handleSelect(results[selectedIndex]);
        }
        break;
      case "Escape":
        setOpen(false);
        break;
    }
  };

  // Reset selection when results change
  React.useEffect(() => {
    setSelectedIndex(0);
  }, [results]);

  return (
    <>
      {/* Trigger Button */}
      <Button
        variant="outline"
        className="relative h-9 w-9 p-0 xl:h-10 xl:w-60 xl:justify-start xl:px-3 xl:py-2"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4 xl:mr-2" />
        <span className="hidden xl:inline-flex">Search...</span>
        <kbd className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 xl:flex">
          <Command className="h-3 w-3" />K
        </kbd>
      </Button>

      {/* Search Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0 shadow-lg sm:max-w-[550px]">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search invoices, users, keys..."
              className="h-12 border-0 px-0 focus-visible:ring-0 focus-visible:ring-offset-0"
              autoFocus
            />
            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>

          {/* Results */}
          <div className="max-h-[300px] overflow-y-auto p-2">
            {query.length < 2 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                Type at least 2 characters to search...
              </div>
            ) : results.length === 0 && !isLoading ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                No results found for "{query}"
              </div>
            ) : (
              <div className="space-y-1">
                {results.map((result, index) => (
                  <button
                    key={result.id}
                    onClick={() => handleSelect(result)}
                    className={cn(
                      "w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      index === selectedIndex
                        ? "bg-blue-50 text-blue-900"
                        : "hover:bg-slate-100"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-md",
                        index === selectedIndex
                          ? "bg-blue-100 text-blue-600"
                          : "bg-slate-100 text-slate-500"
                      )}
                    >
                      {getResultIcon(result.type)}
                    </div>
                    <div className="flex-1 truncate">
                      <div className="font-medium">{result.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {result.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
            <div className="flex gap-2">
              <kbd className="rounded border bg-muted px-1.5 py-0.5">↑↓</kbd>
              <span>Navigate</span>
              <kbd className="rounded border bg-muted px-1.5 py-0.5">↵</kbd>
              <span>Select</span>
            </div>
            <div>
              <kbd className="rounded border bg-muted px-1.5 py-0.5">Esc</kbd>
              <span className="ml-1">Close</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

