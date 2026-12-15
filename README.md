# devplaygrounds

devplaygrounds lets authors publish programming examples with Markdown
documentation and editable code. Readers can change and run examples without
changing the author's saved content, while authors sign in to manage their
playgrounds. Supported languages are C++23, Python, and JavaScript on Node.js.

The application uses Next.js, Django, PostgreSQL, and a Go execution worker.
Local development runs the application in Docker Compose, with a separate Lima
VM for the worker's Linux sandbox.

See the following for more information:

- [Project overview](docs/OVERVIEW.md)
- [Local development](docs/DEVELOPMENT.md)
- [Testing](docs/TESTING.md)
- [Execution and sandbox](docs/EXECUTION.md)
