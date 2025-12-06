"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Globe, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Language options
const languages = [
  {
    code: "en",
    name: "English",
    flag: "🇺🇸",
    nativeName: "English",
  },
  {
    code: "fil",
    name: "Filipino",
    flag: "🇵🇭",
    nativeName: "Filipino",
  },
];

// API function
async function updateLanguage(language: string): Promise<void> {
  return customInstance<void>({
    url: "/settings/language",
    method: "PATCH",
    data: { language },
  });
}

export function LanguageSelector() {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = React.useState(false);
  const [currentLanguage, setCurrentLanguage] = React.useState("en");

  // Load language from localStorage on mount
  React.useEffect(() => {
    const stored = localStorage.getItem("language");
    if (stored && languages.some((l) => l.code === stored)) {
      setCurrentLanguage(stored);
    }
  }, []);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: updateLanguage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-settings"] });
    },
  });

  // Handle language change
  const handleLanguageChange = (code: string) => {
    setCurrentLanguage(code);
    localStorage.setItem("language", code);
    setIsOpen(false);

    // Update on server
    updateMutation.mutate(code);

    // Reload page to apply new language
    // In a real app, this would use next-intl's locale switching
    window.location.reload();
  };

  const selectedLanguage = languages.find((l) => l.code === currentLanguage);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 gap-2 px-2"
          aria-label="Select language"
        >
          <span className="text-base">{selectedLanguage?.flag}</span>
          <Globe className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-1" align="end">
        <div className="space-y-0.5">
          {languages.map((lang) => (
            <button
              key={lang.code}
              onClick={() => handleLanguageChange(lang.code)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                currentLanguage === lang.code
                  ? "bg-blue-50 text-blue-700"
                  : "hover:bg-slate-100"
              )}
            >
              <span className="text-lg">{lang.flag}</span>
              <div className="flex-1 text-left">
                <div className="font-medium">{lang.name}</div>
                <div className="text-xs text-muted-foreground">
                  {lang.nativeName}
                </div>
              </div>
              {currentLanguage === lang.code && (
                <Check className="h-4 w-4 text-blue-600" />
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

