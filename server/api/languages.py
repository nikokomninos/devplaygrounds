"""Languages available for authoring and execution; runtime tickets extend this catalog."""

LANGUAGES = {
    "cpp": {
        "key": "cpp", "name": "C++", "label": "C++23", "filename": "main.cpp",
        "editor_language": "cpp", "execution_available": True,
        "starter": '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n    return 0;\n}\n',
    },
}


def supported_language_keys():
    return [key for key, language in LANGUAGES.items() if language["execution_available"]]
