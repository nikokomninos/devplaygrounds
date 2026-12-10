"""Public discovery behavior through the HTTP boundary."""

from rest_framework.test import APIClient
from django.test import TestCase

from api.models import User
from api.tests.test_playgrounds import draft_payload


class DiscoveryTests(TestCase):
    def setUp(self):
        self.author = User.objects.create(clerk_user_id="discovery-author", username="alice", display_name="Alice Example")
        self.client = APIClient()
        self.client.force_authenticate(self.author)
        self.public = APIClient()

    def create(self, publish=True, **fields):
        saved = self.client.post("/api/playgrounds", draft_payload(**fields), format="json").json()

        if publish:
            self.client.post(f"/api/playgrounds/{saved['id']}/publish", {"version": 1}, format="json")

        return saved

    def test_sort_directions_include_relevance_and_dates(self):
        exact = self.create(title="sorting")
        other = self.create(title="Other", source="sorting")

        for field in ("relevance", "published", "updated"):
            ascending = self.public.get(f"/api/discovery?q=sorting&sort={field}&order=asc").json()["playgrounds"]
            descending = self.public.get(f"/api/discovery?q=sorting&sort={field}&order=desc").json()["playgrounds"]

            self.assertEqual(descending["items"][0]["id"], exact["id"] if field == "relevance" else other["id"])
            self.assertEqual(ascending["totalElements"], 2)
            self.assertEqual([item["id"] for item in ascending["items"]], [item["id"] for item in descending["items"]] if field == "relevance" else list(reversed([item["id"] for item in descending["items"]])))

        self.assertEqual(self.public.get("/api/discovery?order=invalid").status_code, 400)

    def test_browse_only_lists_published_with_author_and_counts(self):
        published = self.create(title="Public example")
        self.create(title="Secret draft", publish=False)
        result = self.public.get("/api/discovery").json()

        self.assertEqual(result["playgrounds"]["totalElements"], 1)
        self.assertEqual(result["playgrounds"]["items"][0]["id"], published["id"])
        self.assertEqual(result["playgrounds"]["items"][0]["author"]["username"], "alice")
        self.assertEqual(result["users"]["totalElements"], 0)

    def test_matching_is_literal_case_insensitive_and_all_words_can_cross_fields(self):
        found = self.create(title="Sorting C++", description="binary examples", source="std::vector<int> values; // 100% _ ++ <script>literal</script>")
        self.create(title="Unrelated", source="ordinary program")

        for query in ("SORT binary", "C++", "std::vector", "++", "%", "_", "s", "<script>"):
            with self.subTest(query=query):
                result = self.public.get("/api/discovery", {"q": query, "sort": "relevance"}).json()

                self.assertIn(found["id"], [item["id"] for item in result["playgrounds"]["items"]])

        result = self.public.get("/api/discovery", {"q": "%"}).json()
        self.assertEqual(result["playgrounds"]["totalElements"], 1)
        self.assertEqual(result["playgrounds"]["items"][0]["match"]["field"], "source")
        self.assertIn("100%", result["playgrounds"]["items"][0]["match"]["text"])
        self.assertEqual(self.public.get("/api/discovery", {"q": "Sorting missing"}).json()["playgrounds"]["totalElements"], 0)

    def test_scopes_ranking_and_all_tag_filter(self):
        body = self.create(title="Other", source="sorting")
        partial = self.create(title="Sorting examples", tags=["beginner"])
        exact = self.create(title="sorting", tags=["beginner", "algorithms"])
        result = self.public.get("/api/discovery", {"q": "sorting"}).json()

        self.assertEqual([item["id"] for item in result["playgrounds"]["items"]], [exact["id"], partial["id"], body["id"]])
        self.assertEqual(self.public.get("/api/discovery", {"q": "sorting", "scope": "title"}).json()["playgrounds"]["totalElements"], 2)
        self.assertEqual(self.public.get("/api/discovery", {"q": "sort", "scope": "tags"}).json()["playgrounds"]["totalElements"], 0)
        tagged = self.public.get("/api/discovery", {"q": "begin", "scope": "tags", "tags": ["beginner", "algorithms"], "language": "cpp"}).json()
        self.assertEqual([item["id"] for item in tagged["playgrounds"]["items"]], [exact["id"]])

    def test_users_include_empty_profiles_and_ignore_playground_filters(self):
        User.objects.create(clerk_user_id="zero", username="alice_zero", display_name="Alice")
        User.objects.create(clerk_user_id="bio", username="bob", bio="alice")
        User.objects.create(clerk_user_id="incomplete", username=None, display_name="alice")
        self.create()
        result = self.public.get("/api/discovery", {"q": "ALICE", "scope": "users", "tags": ["missing"]}).json()

        self.assertEqual([person["username"] for person in result["users"]["items"]], ["alice", "alice_zero"])
        self.assertEqual(result["users"]["items"][0]["published_playground_count"], 1)
        self.assertEqual(result["users"]["items"][1]["published_playground_count"], 0)
        self.assertEqual(result["playgrounds"]["totalElements"], 0)

    def test_visibility_transitions_refresh_results_counts_tags_and_dates(self):
        saved = self.create(title="Secret topic", tags=["private_tag"], publish=False)
        self.assertEqual(self.public.get("/api/discovery/tags").json(), [])
        self.assertEqual(self.client.get("/api/discovery", {"q": "Secret"}).json()["playgrounds"]["totalElements"], 0)
        published = self.client.post(f"/api/playgrounds/{saved['id']}/publish", {"version": 1}, format="json").json()
        other = self.create(title="Another", tags=["public_tag"])
        self.assertEqual(self.public.get("/api/discovery").json()["playgrounds"]["items"][0]["id"], other["id"])
        self.assertEqual(self.public.get("/api/discovery/tags", {"q": "private"}).json(), ["private_tag"])
        payload = draft_payload(title="Renamed", tags=["new_tag"], version=published["version"])
        payload.pop("request_id")
        updated = self.client.put(f"/api/playgrounds/{saved['id']}", payload, format="json").json()
        self.assertEqual(self.public.get("/api/discovery", {"q": "Secret"}).json()["playgrounds"]["totalElements"], 0)
        self.assertEqual(self.public.get("/api/discovery", {"sort": "updated"}).json()["playgrounds"]["items"][0]["id"], saved["id"])
        self.client.post(f"/api/playgrounds/{saved['id']}/unpublish", {"version": updated["version"]}, format="json")
        self.assertEqual(self.public.get("/api/discovery/tags").json(), ["public_tag"])
        self.client.post(f"/api/playgrounds/{saved['id']}/publish", {"version": updated["version"] + 1}, format="json")
        self.assertEqual(self.public.get("/api/discovery").json()["playgrounds"]["items"][0]["id"], saved["id"])
        deleted = self.client.delete(f"/api/playgrounds/{saved['id']}?version={updated['version'] + 2}")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.public.get("/api/discovery", {"q": "Renamed"}).json()["playgrounds"]["totalElements"], 0)

    def test_users_preview_pagination_and_validation(self):
        for index in range(12):
            User.objects.create(clerk_user_id=f"person-{index}", username=f"person_{index:02d}")

        preview = self.public.get("/api/discovery", {"q": "person", "page": 1}).json()["users"]
        self.assertEqual(len(preview["items"]), 5)
        self.assertEqual(preview["totalElements"], 12)
        self.assertEqual(preview["page"], 0)
        page = self.public.get("/api/discovery", {"q": "person", "scope": "users", "page": 1}).json()["users"]
        self.assertEqual([person["username"] for person in page["items"]], ["person_10", "person_11"])

        for params in ({"page": -1}, {"size": 7}, {"scope": "regex"}, {"language": "unsupported"}, {"tags": ["bad tag"]}, {"q": "x" * 501}):
            with self.subTest(params=params):
                self.assertEqual(self.public.get("/api/discovery", params).status_code, 400)


    def test_whole_title_beats_word_exact_match_and_author_is_searchable(self):
        exact = self.create(title="binary tree")
        self.create(title="binary", description="tree")
        result = self.public.get("/api/discovery", {"q": "binary tree"}).json()["playgrounds"]

        self.assertEqual(result["items"][0]["id"], exact["id"])
        authored = self.public.get("/api/discovery", {"q": "alice example"}).json()["playgrounds"]
        self.assertEqual(authored["totalElements"], 2)
        self.assertEqual(self.public.get("/api/discovery", {"q": "alice", "scope": "title"}).json()["playgrounds"]["totalElements"], 0)

    def test_hidden_author_and_description_matches_have_excerpts(self):
        self.create(title="Demonstration", description="ordinary " * 35 + "needle")
        author = self.public.get("/api/discovery", {"q": "Example"}).json()["playgrounds"]["items"][0]
        description = self.public.get("/api/discovery", {"q": "needle"}).json()["playgrounds"]["items"][0]

        self.assertIsNotNone(author["match"])
        self.assertEqual(author["match"]["field"], "author")
        self.assertIn("Alice Example", author["match"]["text"])
        self.assertIsNotNone(description["match"])
        self.assertEqual(description["match"]["field"], "description")
        self.assertIn("needle", description["match"]["text"])

    def test_every_repeated_language_is_validated(self):
        result = self.public.get('/api/discovery?language=unsupported&language=cpp')

        self.assertEqual(result.status_code, 400)

    def test_language_filters_use_or_with_supported_test_catalog(self):
        from unittest.mock import patch
        from api.languages import LANGUAGES

        cpp = self.create(title='C++ result')
        with patch.dict(LANGUAGES, {'python': {**LANGUAGES['cpp'], 'key': 'python'}}):
            python = self.create(title='Python result', language='python')
            result = self.public.get('/api/discovery?language=cpp&language=python&language=cpp').json()

            self.assertEqual({item['id'] for item in result['playgrounds']['items']}, {cpp['id'], python['id']})
