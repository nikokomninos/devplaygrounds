from uuid import UUID, uuid4
import json
from pathlib import Path

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from api.models import Playground, User


def draft_payload(**changes):
    return {
        "request_id": str(uuid4()),
        "title": "Binary search",
        "description": "Find an item.",
        "language": "cpp",
        "markdown": "# Search\n\nKeep whitespace.\n",
        "source": "int main() {\n    return 0;\n}\n",
        "arguments": "  1 2 3\n",
        "tags": ["algorithms"],
        **changes,
    }


class PlaygroundTests(TestCase):
    def setUp(self):
        self.user = User.objects.create(clerk_user_id="author", username="alice")
        self.other = User.objects.create(clerk_user_id="other", username="bob")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def create_draft(self, **changes):
        response = self.client.post(
            "/api/playgrounds", draft_payload(**changes), format="json"
        )

        self.assertEqual(response.status_code, 201, response.content[:300])

        return response.json()

    def test_python_can_be_saved_reopened_published_and_filtered(self):
        saved = self.create_draft(language="python", source='print("Hello, world!")\n')
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}")

        self.assertEqual(reopened.json()["language"], "python")
        self.assertEqual(reopened.json()["language_label"], "Python 3.14")
        published = self.client.post(f"/api/playgrounds/{saved['id']}/publish", {"version": saved["version"]}, format="json")

        self.assertEqual(published.status_code, 200, published.content)
        public = APIClient()
        self.assertEqual(public.get(f"/api/playgrounds/{saved['id']}").json()["source"], 'print("Hello, world!")\n')
        result = public.get("/api/discovery?language=python").json()["playgrounds"]

        self.assertEqual([item["id"] for item in result["items"]], [saved["id"]])
        self.assertEqual(public.get("/api/discovery?language=cpp").json()["playgrounds"]["totalElements"], 0)

    def test_javascript_can_be_saved_reopened_published_and_filtered(self):
        saved = self.create_draft(language="javascript", source='console.log("Hello, world!")\n')
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}")

        self.assertEqual(reopened.json()["language"], "javascript")
        self.assertEqual(reopened.json()["language_label"], "JavaScript (Node.js 26)")
        published = self.client.post(f"/api/playgrounds/{saved['id']}/publish", {"version": saved["version"]}, format="json")

        self.assertEqual(published.status_code, 200, published.content)
        public = APIClient()
        self.assertEqual(public.get(f"/api/playgrounds/{saved['id']}").json()["source"], 'console.log("Hello, world!")\n')
        result = public.get("/api/discovery?language=javascript").json()["playgrounds"]

        self.assertEqual([item["id"] for item in result["items"]], [saved["id"]])
        self.assertEqual(public.get("/api/discovery?language=cpp").json()["playgrounds"]["totalElements"], 0)

    def test_author_can_create_and_reopen_a_private_draft(self):
        payload = draft_payload()
        response = self.client.post("/api/playgrounds", payload, format="json")
        self.assertEqual(response.status_code, 201)
        saved = response.json()
        self.assertEqual(str(UUID(saved["id"])), saved["id"])

        for field in ("title", "description", "language", "markdown", "source", "arguments", "tags"):
            self.assertEqual(saved[field], payload[field])

        self.assertEqual(saved["status"], "DRAFT")
        self.assertEqual(saved["version"], 1)
        self.assertIsNone(saved["published_at"])
        self.assertTrue(saved["created_at"])
        self.assertTrue(saved["updated_at"])
        self.assertNotIn("request_id", saved)
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}")
        self.assertEqual(reopened.status_code, 200)
        self.assertEqual(reopened.json(), saved)
        self.assertIn("no-store", reopened.headers["Cache-Control"])

    def test_arguments_save_exact_text_and_replace_stdin(self):
        payload = draft_payload()
        payload["arguments"] = '  --name "Ada Lovelace" \'\' $HOME ;  '
        response = self.client.post("/api/playgrounds", payload, format="json")
        self.assertEqual(response.status_code, 201, response.content[:300])
        saved = response.json()
        self.assertEqual(saved["arguments"], payload["arguments"])
        self.assertNotIn("stdin", saved)
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}")
        self.assertEqual(reopened.json()["arguments"], payload["arguments"])

    def test_invalid_arguments_are_rejected_without_changing_saved_content(self):
        saved = self.create_draft()
        payload = draft_payload(version=1)
        payload.pop("request_id")

        for arguments in ('"unfinished', "trailing\\", "x " * 65, "é" * 2049, "bad\0arg"):
            with self.subTest(arguments=arguments[:30]):
                response = self.client.put(
                    f"/api/playgrounds/{saved['id']}",
                    {**payload, "arguments": arguments}, format="json",
                )

                self.assertEqual(response.status_code, 400, response.content[:300])
                self.assertIn("arguments", response.json()["errors"])

        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}").json()
        self.assertEqual(reopened, saved)

    def test_shared_argument_examples_are_validated_through_the_api(self):
        examples = json.loads(
            (Path(__file__).resolve().parents[3] / "tests/fixtures/arguments.json").read_text()
        )

        for example in examples["valid"]:
            with self.subTest(text=example["text"]):
                saved = self.create_draft(arguments=example["text"])
                self.assertEqual(saved["arguments"], example["text"])

        for example in examples["invalid"]:
            with self.subTest(text=example["text"]):
                response = self.client.post(
                    "/api/playgrounds", draft_payload(arguments=example["text"]), format="json"
                )

                self.assertEqual(response.status_code, 400)
                self.assertIn("arguments", response.json()["errors"])

        response = self.client.post(
            "/api/playgrounds", draft_payload(stdin="discarded"), format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("stdin", response.json()["errors"])

    def test_management_requires_authentication_onboarding_and_ownership(self):
        saved = self.create_draft()
        path = f"/api/me/playgrounds/{saved['id']}"
        self.client.force_authenticate(user=self.other)
        hidden = self.client.get(path)
        self.assertEqual(hidden.status_code, 404)
        self.assertEqual(hidden.headers["Content-Type"], "application/problem+json")
        self.assertEqual(hidden.json()["status"], 404)
        self.assertIn("no-store", hidden.headers["Cache-Control"])
        self.client.force_authenticate(user=User.objects.create(clerk_user_id="new"))

        for method, url, payload in (
            ("get", path, None),
            ("post", "/api/playgrounds", draft_payload()),
        ):
            response = getattr(self.client, method)(url, payload, format="json")
            self.assertEqual(response.status_code, 403)
            self.assertEqual(response.json()["code"], "onboarding_required")

        self.client = APIClient()

        for method, url, payload in (
            ("get", path, None),
            ("post", "/api/playgrounds", draft_payload()),
        ):
            response = getattr(self.client, method)(url, payload, format="json")
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.headers["WWW-Authenticate"], "Bearer")
            self.assertEqual(response.headers["Content-Type"], "application/problem+json")
            self.assertIn("no-store", response.headers["Cache-Control"])

    def test_normalization_preserves_program_and_documentation_whitespace(self):
        saved = self.create_draft(
            title="  Search  ", description="  Description\n",
            markdown="  # Keep\n\n", source="  int main() {}\n", arguments=" \n\t",
            tags=[" Binary   Search ", "BINARY\tSEARCH", "_Edges-", "a__b"],
        )

        self.assertEqual(saved["title"], "Search")
        self.assertEqual(saved["description"], "Description")
        self.assertEqual(saved["tags"], ["_edges-", "a__b", "binary_search"])
        self.assertEqual(saved["markdown"], "  # Keep\n\n")
        self.assertEqual(saved["source"], "  int main() {}\n")
        self.assertEqual(saved["arguments"], " \n\t")

    def test_empty_drafts_and_omitted_initial_content_are_allowed(self):
        response = self.client.post(
            "/api/playgrounds", {"request_id": str(uuid4())}, format="json"
        )

        self.assertEqual(response.status_code, 201)
        saved = response.json()

        for field in ("title", "description", "markdown", "source", "arguments"):
            self.assertEqual(saved[field], "")

        self.assertEqual(saved["tags"], [])
        self.assertEqual(saved["language"], "cpp")

    def test_invalid_content_returns_field_problems_without_creating_drafts(self):
        invalid = [
            ("title", "x" * 121), ("description", "x" * 501),
            ("markdown", "x" * 50_001),
            ("source", "é" * 32_769), ("arguments", "é" * 2_049),
            ("language", "unsupported"), ("language", None),
            ("tags", ["a"]), ("tags", ["x" * 31]),
            ("tags", ["c++"]), ("tags", ["café"]),
            ("tags", [f"tag{i}" for i in range(6)]), ("tags", "not a list"),
            ("tags", [None]), ("tags", [123]),
            ("title", 42), ("description", False), ("source", None),
            ("markdown", ["text"]), ("source", "bad\x00source"),
            ("request_id", "invalid"),
            ("author", self.other.pk), ("author_id", self.other.pk),
            ("status", "PUBLISHED"), ("version", 8),
            ("published_at", "2026-11-03T00:00:00Z"), ("unknown", "value"),
        ]

        for field, value in invalid:
            with self.subTest(field=field, value=str(value)[:30]):
                response = self.client.post(
                    "/api/playgrounds", draft_payload(**{field: value}), format="json"
                )

                self.assertEqual(response.status_code, 400, response.content[:300])
                problem = response.json()
                self.assertEqual(problem["type"], "about:blank")
                self.assertEqual(problem["status"], 400)
                self.assertEqual(problem["code"], "validation_error")
                self.assertIn(field, problem["errors"])
                self.assertEqual(response.headers["Content-Type"], "application/problem+json")

        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 0)

    def test_limits_accept_exact_utf8_boundaries_and_deduplicate_before_tag_count(self):
        saved = self.create_draft(
            title="x" * 120, description="x" * 500, markdown="x" * 50_000,
            source="é" * 32_768, arguments="é" * 2_048, tags=["same"] * 6,
        )

        self.assertEqual(len(saved["source"].encode("utf-8")), 65_536)
        self.assertEqual(len(saved["arguments"].encode("utf-8")), 4096)
        self.assertEqual(saved["tags"], ["same"])

    def test_update_and_delete_require_current_version_and_preserve_failed_edits(self):
        saved = self.create_draft()
        path = f"/api/playgrounds/{saved['id']}"
        payload = draft_payload(title="Revised", tags=["new tag"], version=1)
        payload.pop("request_id")
        response = self.client.put(path, payload, format="json")
        self.assertEqual(response.status_code, 200, response.content[:300])
        revised = response.json()
        self.assertEqual(revised["version"], 2)
        self.assertEqual(revised["tags"], ["new_tag"])
        self.assertEqual(revised["created_at"], saved["created_at"])
        self.assertGreater(revised["updated_at"], saved["updated_at"])
        stale = self.client.put(path, payload, format="json")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["code"], "version_conflict")
        self.assertEqual(self.client.delete(path + "?version=1").status_code, 409)
        invalid = {**payload, "version": 2, "tags": ["invalid!"]}
        self.assertEqual(self.client.put(path, invalid, format="json").status_code, 400)
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}").json()
        self.assertEqual(reopened, revised)
        self.assertEqual(self.client.delete(path + "?version=2").status_code, 204)
        self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").status_code, 404)
        self.assertEqual(self.client.delete(path + "?version=2").status_code, 404)

    def test_creation_retries_recover_current_draft_and_never_resurrect_deleted_content(self):
        payload = draft_payload()
        first = self.client.post("/api/playgrounds", payload, format="json").json()
        update = {key: value for key, value in payload.items() if key != "request_id"}
        updated = self.client.put(
            f"/api/playgrounds/{first['id']}",
            {**update, "version": 1, "title": "Saved in another tab"}, format="json",
        ).json()

        retry = self.client.post("/api/playgrounds", payload, format="json")
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.json(), updated)
        self.client.force_authenticate(user=self.other)
        other = self.client.post("/api/playgrounds", payload, format="json")
        self.assertEqual(other.status_code, 201)
        self.assertNotEqual(other.json()["id"], first["id"])
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.delete(
            f"/api/playgrounds/{first['id']}?version=2"
        ).status_code, 204)
        deleted_retry = self.client.post("/api/playgrounds", payload, format="json")
        self.assertEqual(deleted_retry.status_code, 410)
        self.assertEqual(deleted_retry.json()["code"], "playground_deleted")

    def test_dashboard_lists_only_owned_summaries_with_filters_and_allowed_page_sizes(self):
        Playground.objects.bulk_create([
            Playground(id=UUID(int=i), author=self.user, title=f"Draft {i}")
            for i in range(1, 26)
        ] + [
            Playground(id=UUID(int=100), author=self.user, status="PUBLISHED", published_at=timezone.now()),
            Playground(author=self.other, title="Other author's private draft"),
        ])
        Playground.objects.filter(author=self.user).update(updated_at=timezone.now())
        response = self.client.get("/api/me/playgrounds")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual((data["page"], data["size"], data["totalElements"]), (0, 10, 26))
        self.assertEqual(len(data["items"]), 10)
        self.assertEqual(data["items"][0]["id"], str(UUID(int=100)))
        self.assertEqual(data["items"][1]["id"], str(UUID(int=25)))
        self.assertEqual(set(data["items"][0]), {
            "id", "title", "description", "language", "tags", "status", "updated_at", "version", "source_preview",
        })

        for size in (10, 25, 50):
            filtered = self.client.get(f"/api/me/playgrounds?status=DRAFT&size={size}").json()
            self.assertEqual(filtered["totalElements"], 25)
            self.assertTrue(all(item["status"] == "DRAFT" for item in filtered["items"]))
            self.assertEqual(len(filtered["items"]), min(size, 25))

        published = self.client.get("/api/me/playgrounds?status=PUBLISHED").json()
        self.assertEqual(published["totalElements"], 1)
        page = self.client.get("/api/me/playgrounds?page=1&size=25").json()
        self.assertEqual([item["id"] for item in page["items"]], [str(UUID(int=1))])
        empty = self.client.get("/api/me/playgrounds?page=3&size=25").json()
        self.assertEqual(empty["items"], [])
        self.assertEqual(empty["totalElements"], 26)

        for query in ("size=20", "size=51", "page=-1", "page=1.5", "page=bad", "status=PRIVATE"):
            with self.subTest(query=query):
                self.assertEqual(self.client.get("/api/me/playgrounds?" + query).status_code, 400)

    def test_dashboard_combines_language_and_status_before_pagination(self):
        Playground.objects.bulk_create([
            Playground(author=self.user, language="python", title=f"Python {i}")
            for i in range(12)
        ] + [
            Playground(author=self.user, language="python", status="PUBLISHED"),
            Playground(author=self.user, language="cpp"),
            Playground(author=self.other, language="python"),
        ])

        response = self.client.get("/api/me/playgrounds?language=python&status=DRAFT&page=1&size=10")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["totalElements"], 12)
        self.assertEqual(len(data["items"]), 2)
        self.assertTrue(all(item["language"] == "python" and item["status"] == "DRAFT" for item in data["items"]))

        empty = self.client.get("/api/me/playgrounds?language=javascript").json()

        self.assertEqual(empty["totalElements"], 0)
        self.assertEqual(empty["items"], [])
        self.assertEqual(self.client.get("/api/me/playgrounds?language=invalid").status_code, 400)

    def test_dashboard_sort_direction_ties_and_filters(self):
        from datetime import timedelta

        now = timezone.now()

        for i in range(12):
            item = Playground.objects.create(id=UUID(int=i + 1), author=self.user, title="Same", language="python")
            Playground.objects.filter(pk=item.pk).update(updated_at=now + timedelta(seconds=i))

        for field in ("updated", "created", "published", "title"):
            ascending = self.client.get(f"/api/me/playgrounds?sort={field}&order=asc&language=python&status=DRAFT&size=25").json()
            descending = self.client.get(f"/api/me/playgrounds?sort={field}&order=desc&language=python&status=DRAFT&size=25").json()

            self.assertEqual(ascending["items"][0]["id"], str(UUID(int=1)))
            self.assertEqual(descending["items"][0]["id"], str(UUID(int=12)))
            self.assertEqual(ascending["totalElements"], 12)
            self.assertEqual([item["id"] for item in ascending["items"]], list(reversed([item["id"] for item in descending["items"]])))

        page = self.client.get("/api/me/playgrounds?sort=updated&order=asc&page=1").json()

        self.assertEqual([item["id"] for item in page["items"]], [str(UUID(int=11)), str(UUID(int=12))])
        self.assertEqual(self.client.get("/api/me/playgrounds?order=invalid").status_code, 400)
        self.assertEqual(self.client.get("/api/me/playgrounds?sort=invalid").status_code, 400)

    def test_summary_excerpts_are_bounded_current_and_owner_only(self):
        for source, expected in (
            ("", ""),
            ("one\ntwo\nthree\nfour\nfive\nsix\nseven", "one\ntwo\nthree\nfour\nfive\nsix\n"),
            ("x" * 2000, "x" * 1024),
            ("€" * 500, "€" * 341),
        ):
            with self.subTest(source=source[:20]):
                saved = self.create_draft(source=source)
                item = self.client.get("/api/me/playgrounds").json()["items"][0]
                self.assertEqual(item["source_preview"], expected)
                self.assertNotIn("source", item)
                self.assertLessEqual(len(item["source_preview"].encode("utf-8")), 1024)
                self.assertLessEqual(len(item["source_preview"].splitlines()), 6)
                self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").json()["source"], source)

        payload = draft_payload(source="new source", version=1)
        payload.pop("request_id")
        self.assertEqual(self.client.put(f"/api/playgrounds/{saved['id']}", payload, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["items"][0]["source_preview"], "new source")
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["items"], [])
        self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").status_code, 404)

    def test_playground_cap_counts_all_statuses_but_not_retries_or_other_accounts(self):
        request_id = str(uuid4())
        saved = self.create_draft(request_id=request_id)
        Playground.objects.bulk_create([
            Playground(author=self.user, status="PUBLISHED", published_at=timezone.now())
            for _ in range(99)
        ])
        blocked = self.client.post("/api/playgrounds", draft_payload(), format="json")
        self.assertEqual(blocked.status_code, 409)
        self.assertEqual(blocked.json()["code"], "playground_limit")
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 100)
        retry = self.client.post("/api/playgrounds", {"request_id": request_id}, format="json")
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.json(), saved)
        self.client.force_authenticate(user=self.other)
        self.create_draft()
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.delete(
            f"/api/playgrounds/{saved['id']}?version=1"
        ).status_code, 204)
        self.create_draft()

    def test_languages_are_public_but_do_not_advertise_execution(self):
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION="Bearer invalid")
        response = self.client.get("/api/languages")
        self.assertEqual(response.status_code, 200)
        languages = response.json()
        self.assertEqual(len(languages), 3)
        self.assertEqual({key: languages[0][key] for key in ("key", "label", "filename", "execution_available")}, {
            "key": "cpp", "label": "C++23", "filename": "main.cpp", "execution_available": True,
        })
        self.assertEqual(languages[0]["name"], "C++")
        self.assertIn("return 0;", languages[0]["starter"])
        self.assertEqual(languages[1], {
            "key": "python", "name": "Python", "label": "Python 3.14", "filename": "main.py",
            "editor_language": "python", "execution_available": True, "starter": 'print("Hello, world!")\n',
        })

    def test_mutations_and_listing_enforce_access_even_for_invalid_payloads(self):
        saved = self.create_draft()
        path = f"/api/playgrounds/{saved['id']}"
        self.client.force_authenticate(user=self.other)

        for response in (
            self.client.put(path, {}, format="json"),
            self.client.delete(path),
            self.client.get(f"/api/me/playgrounds/{saved['id']}"),
        ):
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json()["code"], "not_found")

        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 0)

        for user, expected in ((User.objects.create(clerk_user_id="incomplete"), 403), (None, 401)):
            self.client = APIClient()

            if user:
                self.client.force_authenticate(user=user)

            for response in (
                self.client.get("/api/me/playgrounds"),
                self.client.put(path, {}, format="json"),
                self.client.delete(path + "?version=1"),
            ):
                self.assertEqual(response.status_code, expected)
                self.assertIn("no-store", response.headers["Cache-Control"])
                self.assertEqual(response.headers["Content-Type"], "application/problem+json")

    def test_bad_json_unknown_resources_and_unsupported_methods_use_problem_details(self):
        for identifier in (str(uuid4()), "not-a-uuid"):
            response = self.client.get(f"/api/me/playgrounds/{identifier}")
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json()["code"], "not_found")

        response = self.client.post("/api/playgrounds", "{", content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "parse_error")
        response = self.client.patch("/api/playgrounds", {}, format="json")
        self.assertEqual(response.status_code, 405)
        self.assertEqual(response.headers["Content-Type"], "application/problem+json")

    def test_incomplete_updates_invalid_versions_and_server_fields_do_not_change_content(self):
        saved = self.create_draft()
        path = f"/api/playgrounds/{saved['id']}"
        content = draft_payload(version=1)
        content.pop("request_id")
        invalid = [
            {**content, "version": value} for value in (None, 0, -1, True, 1.5, "bad")
        ] + [
            {key: value for key, value in content.items() if key != field}
            for field in content
        ] + [
            {**content, field: value} for field, value in (
                ("author", self.other.pk), ("status", "PUBLISHED"),
                ("request_id", str(uuid4())), ("id", str(uuid4())),
                ("created_at", "2020-01-01T00:00:00Z"), ("tags", ["invalid!"]),
            )
        ]

        for payload in invalid:
            self.assertEqual(self.client.put(path, payload, format="json").status_code, 400)

        for query in ("", "?version=0", "?version=-1", "?version=bad", "?version=1.5"):
            self.assertEqual(self.client.delete(path + query).status_code, 400)

        self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").json(), saved)

    def test_routes_accept_trailing_slashes_and_updated_drafts_move_to_top(self):
        first = self.create_draft()
        second = self.client.post("/api/playgrounds/", draft_payload(), format="json").json()
        before = self.client.get("/api/me/playgrounds/").json()
        self.assertEqual([item["id"] for item in before["items"]], [second["id"], first["id"]])
        content = draft_payload(version=1)
        content.pop("request_id")
        self.assertEqual(self.client.put(
            f"/api/playgrounds/{first['id']}/", content, format="json"
        ).status_code, 200)
        after = self.client.get("/api/me/playgrounds/").json()
        self.assertEqual([item["id"] for item in after["items"]], [first["id"], second["id"]])
        self.assertEqual(self.client.get(f"/api/me/playgrounds/{first['id']}/").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/playgrounds/{first['id']}/?version=2").status_code, 204)

    def test_invalid_json_shapes_and_missing_request_id_never_create_content(self):
        for body in ([], "text", None, {}):
            response = self.client.post("/api/playgrounds", body, format="json")
            self.assertEqual(response.status_code, 400)
            self.assertIn("errors", response.json())

        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 0)

    def test_oversized_page_number_returns_validation_instead_of_database_error(self):
        self.create_draft()
        response = self.client.get("/api/me/playgrounds?page=999999999999999999999999")
        self.assertEqual(response.status_code, 400)
        self.assertIn("page", response.json()["errors"])

    def test_saved_language_is_immutable_with_supported_test_catalog(self):
        from unittest.mock import patch
        from api.languages import LANGUAGES

        saved = self.create_draft()
        payload = draft_payload(language='python')
        payload.pop('request_id')
        payload['version'] = saved['version']

        with patch.dict(LANGUAGES, {'python': {**LANGUAGES['cpp'], 'key': 'python'}}):
            result = self.client.put(f"/api/playgrounds/{saved['id']}", payload, format='json')

        self.assertEqual(result.status_code, 400)
        self.assertIn('language', result.json()['errors'])
        self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").json()['language'], 'cpp')
