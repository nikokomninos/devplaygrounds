"""Parses playground arguments without shell expansion or command execution."""


def parse_arguments(text):
    """Returns argv; raises ValueError for malformed or oversized input."""

    if len(text.encode("utf-8")) > 4096:
        raise ValueError("Use at most 4,096 UTF-8 bytes.")

    if "\0" in text:
        raise ValueError("Arguments cannot contain null characters.")

    arguments = []
    current = ""
    quote = None
    escaped = False
    started = False

    for char in text:
        if escaped:
            current += char
            escaped = False
        elif char == "\\" and quote != "'":
            escaped = True
            started = True
        elif quote:
            if char == quote:
                quote = None
            else:
                current += char
        elif char in "\"'":
            quote = char
            started = True
        elif char in " \t\r\n":
            if started:
                arguments.append(current)
                current = ""
                started = False
        else:
            current += char
            started = True

    if quote:
        raise ValueError("Close the unfinished quote.")

    if escaped:
        raise ValueError("Add a character after the trailing backslash.")

    if started:
        arguments.append(current)

    if len(arguments) > 64:
        raise ValueError("Use at most 64 arguments.")

    return arguments
