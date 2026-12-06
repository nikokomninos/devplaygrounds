"""Languages available for authoring and execution; runtime tickets extend this catalog."""

LANGUAGES = {
    "cpp": {
        "key": "cpp", "name": "C++", "label": "C++23", "filename": "main.cpp",
        "editor_language": "cpp", "execution_available": True,
        "starter": '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n    return 0;\n}\n',
    },
    "python": {
        "key": "python", "name": "Python", "label": "Python 3.14", "filename": "main.py",
        "editor_language": "python", "execution_available": True,
        "starter": 'print("Hello, world!")\n',
    },
    "javascript": {
        "key": "javascript", "name": "JavaScript", "label": "JavaScript (Node.js 26)", "filename": "main.mjs",
        "editor_language": "javascript", "execution_available": True,
        "starter": 'console.log("Hello, world!");\n',
    },
}


def supported_language_keys():
    return [key for key, language in LANGUAGES.items() if language["execution_available"]]
