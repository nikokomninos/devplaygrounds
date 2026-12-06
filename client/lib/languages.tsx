"use client";

/** Supplies the public supported-language catalog to creation and presentation. */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface Language {
  key: string;
  name: string;
  label: string;
  filename: string;
  editor_language: string;
  execution_available: boolean;
  starter: string;
}

// Saved records remain readable while the public catalog is loading or unavailable.
export const cpp: Language = {
  key: "cpp",
  name: "C++",
  label: "C++23",
  filename: "main.cpp",
  editor_language: "cpp",
  execution_available: true,
  starter:
    '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n    return 0;\n}\n',
};

export const python: Language = {
  key: "python",
  name: "Python",
  label: "Python 3.14",
  filename: "main.py",
  editor_language: "python",
  execution_available: true,
  starter: 'print("Hello, world!")\n',
};

export const javascript: Language = {
  key: "javascript",
  name: "JavaScript",
  label: "JavaScript (Node.js 26)",
  filename: "main.mjs",
  editor_language: "javascript",
  execution_available: true,
  starter: 'console.log("Hello, world!");\n',
};

interface LanguageCatalog {
  languages: Language[] | null;
  error: boolean;
  retry: () => void;
}

const Catalog = createContext<LanguageCatalog>({
  languages: [cpp, python, javascript],
  error: false,
  retry: () => {},
});

export function LanguagesProvider({ children }: { children: ReactNode }) {
  const [languages, setLanguages] = useState<Language[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/languages", {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load languages");

        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every(
            (item) =>
              item &&
              [
                "key",
                "name",
                "label",
                "filename",
                "editor_language",
                "starter",
              ].every((field) => typeof item[field] === "string") &&
              typeof item.execution_available === "boolean",
          )
        )
          throw new Error("Invalid language catalog");

        if (!controller.signal.aborted)
          setLanguages(data.filter((item) => item.execution_available));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });

    return () => controller.abort();
  }, [attempt]);

  return (
    <Catalog.Provider
      value={{
        languages,
        error,
        retry: () => {
          setError(false);
          setAttempt((value) => value + 1);
        },
      }}
    >
      {children}
    </Catalog.Provider>
  );
}

export function useLanguages() {
  return useContext(Catalog);
}

export function useLanguage(key: string) {
  const { languages } = useLanguages();
  return (
    languages?.find((language) => language.key === key) ??
    [cpp, python, javascript].find((language) => language.key === key) ?? {
      key,
      name: key,
      label: key,
      filename: "source",
      editor_language: "plaintext",
      execution_available: false,
      starter: "",
    }
  );
}
