# Playground authoring

A playground combines explanatory documentation with an editable program.

## Language

**Playground**:
An author-owned example containing documentation, source code, and optional
command-line arguments.

**Draft**:
A saved playground accessible only to its author, either before publication or
after unpublishing.
_Avoid_: Unsaved edits

**Unsaved edits**:
Changes in the editor that have not been explicitly saved, including changes to
a new playground.

**Published playground**:
A playground available for public reading and discovery. Its saved content is
live, so author saves update what readers see.

**Unpublishing**:
Returning a published playground to an author-private draft while preserving its
identity and URL.

**Public version**:
The number of a published playground's saved content state within its current
publication period. Publication or republishing starts at 1, and changes to
saved public content advance it.

**Author**:
The user who owns and manages a playground.

**Reader edits**:
Temporary changes a reader makes to a published example without changing the
author's saved content. Readers can edit and run code without signing in.

**Playground metadata**:
The title, description, tags, and language that identify and describe a
playground, separate from its documentation and source code. Titles and
descriptions may contain inline code.

**Code preview**:
A read-only excerpt of a playground's source code used to recognize or inspect
the example while browsing.

**Public discovery**:
Finding published playgrounds and public profiles through browsing or search.

**Search scope**:
The content searched by a query: All, Title, Tags, or Users. Users includes
public profiles whether or not they have published playgrounds.

**Generated documentation**:
Initial playground documentation derived from its title and description, before
the author writes or edits the documentation.

**Execution session**:
One run of a captured program and its arguments, including compilation,
interactive input/output, and termination. Later editor changes do not alter
that session.

**Playground language**:
The author-selected programming language and compiler/runtime family for a
playground. It can change before the first save and is fixed for saved drafts
and published playgrounds.

**Supported language**:
A language available for creating and running playgrounds on the platform.
Planned languages are not supported languages until their authoring and
execution support is ready.
